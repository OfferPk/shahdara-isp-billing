// Transaction partial settlement preview (Plan 385): while the
// operator types a part-payment on the transaction entry form, the
// preview shows which bills the typed amount will settle — which in
// full, which partly, and what remains on each — so the customer
// hears, before paying, exactly which months this money settles.
//
// The preview is computed from the allocation rules (Plan 102):
// the payment lands on the target bill first; untargeted leftover
// then settles earlier unpaid arrears oldest-first before flowing
// forward to later bills in month order (December-paid bug fix —
// arrears money must not masquerade as advance and mark a later
// month Paid while older bills stand).
// An advance-tagged payment reserves its leftover for the advance
// target month instead: after the target bill, the leftover only
// reaches bills at or after that month, exactly as the engine holds
// reserved credit until the target month arrives.
//
// Plan 626: the preview counts the pending charges too — manual
// baqaya, ticket charges and speed-boost fees the caller already
// planned with the save's own planners — so a payment of exactly
// the payable total no longer previews the charge money as
// "left over". The leftover after the bill walk feeds the planned
// charges in engine order; a charge settles only in full, never
// split, exactly as the planners settle it on save.
//
// The preview only reads. It settles nothing, reserves no number,
// and changes no bill, payment, or customer record by itself: the
// caller supplies the pre-save balances from the allocation engine
// and the typed amount, and previewing twice returns the same lines
// with the records byte-identical. It builds no second allocator and
// changes no allocation rule: it walks the engine's own remaining
// balances in the engine's own order.
//
// The module never reads storage, the clock, the network, or the
// page. Inputs are never mutated. Money is integer cents throughout,
// PKR only, never converted.


// Dues re-audit 2: stored/imported spellings rescue. Slash/dot/
// single-digit months and dates, tatweel/bracket canonical text,
// compound placeholders, fallback fields, Rs/PKR amounts and safe
// flag spellings read plainly. Canonical exact values win first,
// ambiguous text refuses, pure Urdu is never a placeholder, a
// stored spelling is never rewritten, and absurd years refuse.
function foldFullwidthAscii(value) {
  return String(value).replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}
function stripMarks2(value) {
  return String(value).replace(/[\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}
function unwrapText(value) {
  const raw = stripMarks2(foldFullwidthAscii(value)).trim();
  const hadLead = /^[\[\({]/.test(raw);
  const noLead = raw.replace(/^[\[\({\s]+/, '');
  return (hadLead ? noLead.replace(/[\]\)\}\s.\u06d4]+$/, '') : noLead.replace(/[.\u06d4]+$/, '')).trim();
}
function isCompoundPlaceholder(value) {
  if (typeof value !== 'string') return false;
  const cleaned = unwrapText(value).toLowerCase();
  if (!cleaned) return true;
  const tokens = cleaned.replace(/n\/a/g, ' na ').split(/[\s\/\-–—|,;:]+/).filter(Boolean);
  const bad = new Set(['null', 'undefined', 'nan', 'none', 'na', 'unknown', 'tbd', '__proto__', 'constructor', 'prototype', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645']);
  return tokens.length > 0 && tokens.every((t) => bad.has(t));
}
function flagOn2(value) {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', '1', 'yes', 'on', '\u06c1\u0627\u06ba', '\u062c\u06cc \u06c1\u0627\u06ba'].includes(unwrapText(value).toLowerCase());
}

const STRICT_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function formatAmountDefault(cents) {
  const rupees = Math.round(cents) / 100;
  return `PKR ${rupees.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}


function asciiDigits(value) {
  return value
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    });
}
// A damaged record whose field getter throws must never crash the
// preview; the field simply reads as absent.
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
const PLACEHOLDERS = new Set(['', '-', '\u2014', 'unknown', 'tbd', 'n/a', 'na', 'null', 'undefined', 'none', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '?']);
function strictNumber(value) {
  // Grouping commas (western or lakh), fullwidth/Urdu digits and the
  // Arabic separators read as written; an absurd figure is refused.
  let amount = null;
  if (typeof value === 'number') amount = Number.isFinite(value) ? value : null;
  else if (typeof value === 'string') {
    const text = asciiDigits(foldFullwidthAscii(value)).trim()
      .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '')
      .replace(/\u066b/g, '.').replace(/\u066c/g, ',').trim();
    if (/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(text)) amount = Number(text.replace(/,/g, ''));
  }
  if (amount === null || !Number.isFinite(amount) || Math.abs(amount) > 1e14) return null;
  return amount;
}
function cleanText(value, cap) {
  if (typeof value !== 'string') return '';
  // Bidi/zero-width marks strip away and a placeholder label is no
  // label at all; truncation never splits a surrogate pair.
  const text = unwrapText(value.normalize('NFKC'))
    .replace(/[\u200b\u200e\u200f\u2060\ufeff\u202a-\u202e\u2066-\u2069]+/g, '')
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (PLACEHOLDERS.has(text.toLowerCase()) || isCompoundPlaceholder(text)) return '';
  return text.slice(0, cap).replace(/[\ud800-\udbff]$/, '').trim();
}

function validMonth(value) {
  if (typeof value !== 'string') return '';
  const cleaned = unwrapText(asciiDigits(value));
  const m = /^(\d{4})[-\/.](\d{1,2})$/.exec(cleaned);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]);
  if (year < 1 || year > 2100 || month < 1 || month > 12) return '';
  return `${m[1]}-${String(month).padStart(2, '0')}`;
}

function positiveCents(value) {
  const amount = strictNumber(value);
  if (amount === null) return 0;
  const cents = Math.round(amount);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : 0;
}
function safeFormat(formatAmount, cents) {
  if (typeof formatAmount === 'function' && formatAmount !== formatAmountDefault) {
    try {
      const text = formatAmount(cents);
      if (typeof text === 'string' && cleanText(text, 80)) return cleanText(text, 80);
    } catch { /* fall through to the default figure */ }
  }
  return formatAmountDefault(cents);
}

/** A strict YYYY-MM month as "November 2026", or '' when unusable. */
export function settlementPreviewMonthLabel(month) {
  const match = STRICT_MONTH.exec(validMonth(month));
  if (!match) return '';
  return `${MONTH_NAMES[Number(match[2]) - 1]} ${match[1]}`;
}

/**
 * Walk the typed amount over the customer's open bills and say, per
 * bill, how much of it settles that bill and what remains on it.
 *
 * Input: { bills, targetMonth, amountCents, advanceTargetMonth, charges }.
 * bills is the customer's priced bills as { month, balanceDueCents },
 * in any order — one entry per month is enough, duplicates merge by
 * summing their remaining balances, and entries with no usable month
 * or no positive remaining balance are left out, never guessed.
 * targetMonth is the bill month the payment will be recorded on.
 * amountCents is the typed amount in integer cents. advanceTargetMonth
 * is the advance target month when the payment is advance-tagged, or
 * '' when it is not.
 * charges (Plan 626) is an optional array of already-planned charges
 * as { label, amountCents, balanceCents } — the amount this payment
 * settles on that charge and the charge's full remaining balance
 * (equal for whole-only ticket/addon charges; larger for a
 * part-settled baqaya entry) — in the engine settle order (baqaya,
 * ticket, addon). The caller plans them with the save's own
 * planners against the save's remainder, so they are never guessed
 * here: the module only walks the bill-walk leftover over them.
 *
 * Returns { lines, leftoverCents, totalAppliedCents } — plus a
 * chargeLines field ONLY when charges settle, so a bill-only preview
 * keeps the exact pinned shape. Each line is
 * { month, balanceDueCents, appliedCents, remainingCents, status },
 * with status 'settled' when the applied amount covers the whole
 * remaining balance and 'partial' when part of it stays open. Each
 * charge line is { label, amountCents, balanceCents, appliedCents,
 * remainingCents, status } with the same settled/partial rule.
 * Lines run in the order the money reaches them: the target bill first,
 * then later bills in month order, then the planned charges in engine
 * order. leftoverCents is the typed amount no open bill or planned
 * charge takes. An amount that is not a positive number, a target
 * month that is not strict YYYY-MM, or a customer with no open bill
 * and no planned charge previews nothing at all.
 */

/**
 * Walk a leftover over already-planned charges, in engine order.
 * A charge settles only in full — the caller planned it against
 * the save's remainder, which never exceeds the leftover the bill
 * walk leaves, so every planned charge settles here; the guard only
 * protects a caller that hands the module more than the walk
 * leaves. Returns the settled charge lines and the leftover after
 * them. A charge line never claims a full settlement it did not
 * make: a part-settled baqaya entry reads as partial.
 */
function walkPlannedCharges(plannedCharges, leftoverCents) {
  const chargeLines = [];
  let left = leftoverCents;
  for (const charge of plannedCharges) {
    if (left < charge.amountCents) break;
    chargeLines.push({
      label: charge.label,
      amountCents: charge.amountCents,
      balanceCents: charge.balanceCents,
      appliedCents: charge.amountCents,
      remainingCents: charge.balanceCents - charge.amountCents,
      status: charge.amountCents === charge.balanceCents ? 'settled' : 'partial',
    });
    left -= charge.amountCents;
  }
  return { chargeLines, leftoverCents: left };
}

export function settlementPreview(input) {
  const empty = { lines: [], leftoverCents: 0, totalAppliedCents: 0 };
  if (!input || typeof input !== 'object') return empty;
  const amountCents = positiveCents(safeGet(input, 'amountCents'));
  if (amountCents <= 0) return empty;
  const targetMonth = validMonth(safeGet(input, 'targetMonth'));
  if (!targetMonth) return empty;
  let advanceTargetMonth = validMonth(safeGet(input, 'advanceTargetMonth'));
  if (advanceTargetMonth && advanceTargetMonth < targetMonth) advanceTargetMonth = '';

  // Plan 626: keep only usable planned charges — a charge with no
  // label or no positive amount is left out, never guessed.
  const plannedCharges = [];
  const rawCharges = safeGet(input, 'charges');
  for (const charge of Array.isArray(rawCharges) ? rawCharges : []) {
    const amount = positiveCents(safeGet(charge, 'amountCents'));
    const label = cleanText(safeGet(charge, 'label') ?? safeGet(charge, 'name') ?? safeGet(charge, 'title'), 80);
    if (!label || amount <= 0) continue;
    const balance = Math.max(positiveCents(safeGet(charge, 'balanceCents')) || amount, amount);
    if (plannedCharges.some((c) => c.label.toLowerCase() === label.toLowerCase() && c.amountCents === amount && c.balanceCents === balance)) continue;
    plannedCharges.push({ label, amountCents: amount, balanceCents: balance });
  }

  // One row per month, oldest first; duplicate months merge by
  // summing what is still owed, so a month is never counted twice.
  const byMonth = new Map();
  const rawBills = safeGet(input, 'bills');
  for (const bill of Array.isArray(rawBills) ? rawBills : []) {
    const month = validMonth(safeGet(bill, 'month') ?? safeGet(bill, 'billMonth'));
    const balance = positiveCents(safeGet(bill, 'balanceDueCents') ?? safeGet(bill, 'balanceCents'));
    if (!month || balance <= 0) continue;
    const merged = (byMonth.get(month) ?? 0) + balance;
    if (Number.isSafeInteger(merged)) byMonth.set(month, merged);
  }
  const open = [...byMonth.entries()]
    .map(([month, balanceDueCents]) => ({ month, balanceDueCents }))
    .sort((a, b) => a.month.localeCompare(b.month));
  if (open.length === 0) {
    // Plan 626: no open bill — but a planned charge still settles
    // from the whole amount (the save's remainder is the amount
    // minus zero dues). Without planned charges the preview is
    // nothing at all, exactly as before.
    if (plannedCharges.length === 0) return empty;
    const walked = walkPlannedCharges(plannedCharges, amountCents);
    if (walked.chargeLines.length === 0) return empty;
    return {
      lines: [],
      chargeLines: walked.chargeLines,
      leftoverCents: walked.leftoverCents,
      totalAppliedCents: amountCents - walked.leftoverCents,
    };
  }

  // The order the money reaches the bills: the target bill first,
  // then (untargeted only) earlier arrears oldest-first, then later
  // bills in month order. An advance-tagged payment holds its
  // leftover back until the advance target month, so arrears and
  // later bills before that month never see it.
  const ordered = [];
  const target = open.find((bill) => bill.month === targetMonth);
  if (target) ordered.push(target);
  if (!advanceTargetMonth) {
    for (const bill of open) {
      if (bill.month < targetMonth) ordered.push(bill);
    }
  }
  for (const bill of open) {
    if (bill.month <= targetMonth) continue;
    if (advanceTargetMonth && bill.month < advanceTargetMonth) continue;
    ordered.push(bill);
  }

  let left = amountCents;
  const lines = [];
  for (const bill of ordered) {
    if (left <= 0) break;
    const appliedCents = Math.min(left, bill.balanceDueCents);
    if (appliedCents <= 0) continue;
    lines.push({
      month: bill.month,
      balanceDueCents: bill.balanceDueCents,
      appliedCents,
      remainingCents: bill.balanceDueCents - appliedCents,
      status: appliedCents === bill.balanceDueCents ? 'settled' : 'partial',
    });
    left -= appliedCents;
  }
  // Plan 626: the leftover after the bill walk feeds the planned
  // charges in engine order.
  const walked = walkPlannedCharges(plannedCharges, left);
  const result = {
    lines,
    leftoverCents: walked.leftoverCents,
    totalAppliedCents: amountCents - walked.leftoverCents,
  };
  // The chargeLines field appears only when charges settle — a
  // bill-only preview keeps the exact pinned shape { lines,
  // leftoverCents, totalAppliedCents } (Plan 385 deepEqual).
  if (walked.chargeLines.length > 0) result.chargeLines = walked.chargeLines;
  return result;
}

/**
 * One preview line in plain words, for reading aloud to the customer:
 * "November 2026: PKR 3,000 settled in full" or "October 2026:
 * PKR 1,500 of PKR 3,000 — PKR 1,500 remains".
 */
export function settlementPreviewLineText(line, formatAmount = formatAmountDefault) {
  if (!line || typeof line !== 'object') return '';
  if (Array.isArray(line)) return '';
  const label = settlementPreviewMonthLabel(safeGet(line, 'month'));
  if (!label) return '';
  const appliedCents = positiveCents(safeGet(line, 'appliedCents'));
  const balanceCents = positiveCents(safeGet(line, 'balanceDueCents'));
  if (appliedCents <= 0 || balanceCents <= 0) return '';
  const applied = safeFormat(formatAmount, appliedCents);
  if (appliedCents >= balanceCents) return `${label}: ${applied} settled in full`;
  return `${label}: ${applied} of ${safeFormat(formatAmount, balanceCents)} — ${safeFormat(formatAmount, balanceCents - appliedCents)} remains`;
}

/**
 * One settled charge in plain words, for reading aloud to the
 * customer (Plan 626): "Ticket charge (TKT-1042): PKR 500 settled
 * in full" or "Manual baqaya (MBQ-101): PKR 150 of PKR 300 —
 * PKR 150 remains". A charge line never claims a full settlement
 * it did not make: a part-settled baqaya entry reads as partial,
 * exactly like a bill line. Module-private on purpose — the
 * markup is its only caller, and the module keeps exactly the
 * five exports Plan 385 pins.
 */
function settlementPreviewChargeLineText(chargeLine, formatAmount = formatAmountDefault) {
  if (!chargeLine || typeof chargeLine !== 'object') return '';
  if (Array.isArray(chargeLine)) return '';
  const label = cleanText(safeGet(chargeLine, 'label'), 80);
  if (!label) return '';
  const appliedCents = positiveCents(safeGet(chargeLine, 'appliedCents'));
  const balanceCents = positiveCents(safeGet(chargeLine, 'balanceCents'));
  if (appliedCents <= 0 || balanceCents <= 0) return '';
  const applied = safeFormat(formatAmount, appliedCents);
  if (appliedCents >= balanceCents) return `${label}: ${applied} settled in full`;
  return `${label}: ${applied} of ${safeFormat(formatAmount, balanceCents)} — ${safeFormat(formatAmount, balanceCents - appliedCents)} remains`;
}

/**
 * The leftover amount in plain words: what the typed amount leaves
 * after every open bill it reaches. An advance-tagged payment names
 * the month the leftover is reserved for; an ordinary payment says
 * only that it is left over after all open bills — never an advance,
 * never a credit, because that choice is a later plan's. Plan 626:
 * once charges settle, "after all open bills" is wrong — the money
 * is left after the bills AND the charges — so the plain wording
 * names both. Callers that pass no fourth argument keep the exact
 * old text.
 */
export function settlementPreviewLeftoverText(leftoverCents, advanceTargetMonth = '', formatAmount = formatAmountDefault, chargesSettled = false) {
  const leftover = positiveCents(leftoverCents);
  if (leftover <= 0) return '';
  const target = settlementPreviewMonthLabel(advanceTargetMonth);
  if (target) return `${safeFormat(formatAmount, leftover)} left over — reserved for ${target}`;
  if (flagOn2(chargesSettled)) return `${safeFormat(formatAmount, leftover)} left over after all open bills and charges`;
  return `${safeFormat(formatAmount, leftover)} left over after all open bills`;
}

/**
 * The preview as escaped HTML for the entry form, or '' when there
 * is nothing to show. Every value is escaped, so a damaged record
 * can never inject markup into the form. Plan 626: each settled
 * charge is its own line, in engine order, after the bill lines.
 */
export function settlementPreviewMarkup(preview, advanceTargetMonth = '', formatAmount = formatAmountDefault) {
  const rawChargeLines = safeGet(preview, 'chargeLines');
  const chargeLines = Array.isArray(rawChargeLines) ? rawChargeLines : [];
  const rawLines = safeGet(preview, 'lines');
  if (!preview || !Array.isArray(rawLines) || (rawLines.length === 0 && chargeLines.length === 0)) return '';
  const items = rawLines
    .map((line) => settlementPreviewLineText(line, formatAmount))
    .filter(Boolean)
    .map((text) => `<li>${escapeHtml(text)}</li>`)
    .join('');
  const chargeItems = chargeLines
    .map((line) => settlementPreviewChargeLineText(line, formatAmount))
    .filter(Boolean)
    .map((text) => `<li>${escapeHtml(text)}</li>`)
    .join('');
  const leftover = settlementPreviewLeftoverText(safeGet(preview, 'leftoverCents'), advanceTargetMonth, formatAmount, chargeLines.length > 0);
  const leftoverItem = leftover ? `<li>${escapeHtml(leftover)}</li>` : '';
  if (!items && !chargeItems && !leftoverItem) return '';
  return `<ul class="psp-lines">${items}${chargeItems}${leftoverItem}</ul>`;
}
