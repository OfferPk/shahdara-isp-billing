// Plan 111 (Plan 101-202) — Late fee policy record.
//
// Late fees, when charged, feel arbitrary because no written policy
// says when they apply, how much they are, or when they stop. This
// module is that written policy — and nothing more:
//
//   - one policy record: name, grace days, fee amount and/or a fee
//     basis stated in plain words, a maximum fee, which bills it
//     applies to (packages, or all bills), and an effective date;
//   - a late fee on a bill always names the policy and effective
//     date behind it, so the collector can explain it calmly
//     instead of defending a figure invented at the door;
//   - fees never apply to a bill before the policy's effective
//     date, and never during a recorded one-time extension
//     (Plan 38), which pauses a single bill;
//   - waiving a fee goes through the approval limits (Plan 110):
//     a waiver record here only ever references a Plan 110
//     approval id — it never grants anything by itself.
//
// What this module is NOT:
//   - It charges no fee and rewrites no bill. lateFeeForBill only
//     answers whether a fee applies and how much; the fee itself
//     is still posted through its own existing path, never here.
//   - It never reads or rewrites Plan 38 extensions or Plan 110
//     approvals. Extensions and approvals arrive as caller-supplied
//     data (an extension's extended due date, an approval's id),
//     and this module names no extension or approval store.
//   - No past bill gains a fee retroactively: a bill whose due
//     date is before the policy's effective date never qualifies,
//     and a policy effective after the assessment date never
//     applies either.
//
// Pure and import-free: no storage, no DOM, no network, no other
// module. Money is integer cents throughout; a *Cents figure is
// used as-is, while a plain rupees figure converts to cents
// exactly once on the way in.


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

function cleanText(value) {
  if (value === null || value === undefined) return '';
  // Bidi/zero-width/control marks strip away; spaces collapse so a
  // double-spaced package name is the same package.
  return stripMarks2(String(value).normalize('NFKC'))
    .replace(/[\u200b\u200e\u200f\u2060\ufeff\u202a-\u202e\u2066-\u2069]+/g, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function safeGet(obj, key) {
  try { return obj?.[key]; } catch { return undefined; }
}
const PLACEHOLDERS = new Set(['', '-', '\u2014', 'unknown', 'tbd', 'n/a', 'na', 'null', 'undefined', 'none', '\u0646\u0627\u0645\u0639\u0644\u0648\u0645', '?']);
function isPlaceholder(text) {
  return PLACEHOLDERS.has(String(text ?? '').toLowerCase()) || isCompoundPlaceholder(String(text ?? ''));
}
function canonicalId(value) {
  if (typeof value !== 'string') return '';
  const text = unwrapText(cleanText(value));
  return isPlaceholder(text) ? '' : text.toLowerCase();
}

// Identity and explanation fields must arrive as real text: a
// numeric or boolean id/name/basis is a forged record, not a
// policy the collector can explain at the door.
function strictText(value) {
  if (typeof value !== 'string') return '';
  const text = cleanText(value);
  return isPlaceholder(text) ? '' : text;
}

// Urdu/Arabic-Indic digits typed on a phone keypad are the same
// figure, never a silently dropped fee.
function foldDigits(value) {
  return String(value)
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function csvCell(value) {
  const raw = String(value ?? '').normalize('NFKC');
  const text = /^\s*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatMoney(cents) {
  if (cents === null || cents === undefined) return 'not set';
  const sign = cents < 0 ? '-' : '';
  return `${sign}PKR ${Math.abs(cents / 100).toLocaleString('en-US')}`;
}

function parseFigure(value) {
  // Grouping commas (western or lakh), fullwidth/Urdu digits and the
  // Arabic separators read as written; anything else is no figure.
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = foldDigits(foldFullwidthAscii(cleanText(value))).trim()
    .replace(/^(?:rs\.?|pkr)\s*/i, '').replace(/\s*(?:rs\.?|pkr|\u0631\u0648\u067e\u06d2)$/i, '')
    .replace(/\u066b/g, '.').replace(/\u066c/g, ',');
  if (!/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}
function toCents(value) {
  if (value === null || value === undefined || value === '') return null;
  const amount = parseFigure(value);
  if (amount === null) return typeof value === 'string' && cleanText(value) ? NaN : null;
  const cents = Math.round(amount * 100);
  return Math.abs(cents) > 1e14 ? NaN : cents;
}

function toCentsField(raw, centsRaw) {
  // A *Cents figure is already cents and is used as-is; only a plain
  // rupees figure converts (exactly once) via toCents.
  if (centsRaw !== null && centsRaw !== undefined && centsRaw !== '') {
    const amount = parseFigure(centsRaw);
    if (amount !== null) {
      const cents = Math.round(amount);
      return Math.abs(cents) > 1e14 ? NaN : cents;
    }
    // A damaged cents figure never resurrects a stale rupees figure
    // beside it; the record reads as no fixed fee, never a guess.
    if (typeof centsRaw === 'string' && cleanText(centsRaw)) return NaN;
  }
  return toCents(raw);
}

/** A strict YYYY-MM-DD date that really exists on the calendar. */
function canonicalDate(value) {
  if (typeof value !== 'string') return '';
  const cleaned = unwrapText(foldDigits(cleanText(value)));
  const m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(cleaned);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  if (year < 1 || year > 2100 || month < 1 || month > 12 || day < 1) return '';
  const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (day > (leap ? 29 : 28)) return '';
  } else if (day > daysInMonth) return '';
  return `${m[1]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function validLateFeeDate(value) {
  const text = canonicalDate(typeof value === 'string' ? value : cleanText(value));
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (day > (leap ? 29 : 28)) return false;
  } else if (day > daysInMonth) {
    return false;
  }
  return true;
}

function daysBetween(earlier, later) {
  const a = new Date(`${earlier}T00:00:00Z`).getTime();
  const b = new Date(`${later}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function splitList(value) {
  // Only real text names a package: a numeric or placeholder entry
  // is dropped, never stored as a package the policy applies to.
  const items = Array.isArray(value) ? value : (typeof value === 'string' ? value.split(',') : []);
  return items
    .filter((v) => typeof v === 'string')
    .map((v) => cleanText(v))
    .filter((v) => v && !isPlaceholder(v));
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = item.toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(item); }
  }
  return out;
}

/**
 * Normalise one late-fee policy. Returns null when half-formed:
 * no id, blank name, blank fee basis, a negative grace-days figure,
 * a non-positive fee or maximum, or an impossible effective date.
 * A policy needs a fee amount OR a basis in plain words; the basis
 * text is always required so the fee is explainable at the door.
 * appliesToPackages empty means the policy applies to all bills.
 */
export function normalizeLateFeePolicy(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = strictText(safeGet(raw, 'id'));
  const name = strictText(safeGet(raw, 'name'));
  const basis = strictText(safeGet(raw, 'basis') || safeGet(raw, 'feeBasis'));
  const effectiveDate = canonicalDate(strictText(safeGet(raw, 'effectiveDate') ?? safeGet(raw, 'effectiveFrom')));
  if (!id || !name || !basis || !validLateFeeDate(effectiveDate)) return null;
  let graceDays = 0;
  const rawGrace = safeGet(raw, 'graceDays');
  if (rawGrace !== null && rawGrace !== undefined && rawGrace !== '') {
    if (typeof rawGrace === 'boolean') return null;
    const folded = typeof rawGrace === 'string' ? foldDigits(rawGrace.trim()) : rawGrace;
    if (typeof folded === 'string' && !/^\d+$/.test(folded)) return null;
    const num = Number(folded);
    if (!Number.isFinite(num) || num < 0 || num > 3660 || Math.floor(num) !== num) return null;
    graceDays = num;
  }
  const feeCents = toCentsField(safeGet(raw, 'feeAmount'), safeGet(raw, 'feeCents'));
  if (Number.isNaN(feeCents) || (feeCents !== null && feeCents <= 0)) return null;
  const maximumCents = toCentsField(safeGet(raw, 'maximumFee'), safeGet(raw, 'maximumFeeCents'));
  if (Number.isNaN(maximumCents) || (maximumCents !== null && maximumCents <= 0)) return null;
  return {
    id,
    name,
    graceDays,
    feeCents,
    basis,
    maximumFeeCents: maximumCents,
    appliesToPackages: dedupe(splitList(safeGet(raw, 'appliesToPackages') ?? safeGet(raw, 'appliesTo') ?? '')),
    effectiveDate,
  };
}

export function normalizeLateFeePolicyList(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawList) {
    const policy = normalizeLateFeePolicy(raw);
    if (!policy) continue;
    const key = canonicalId(policy.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(policy);
  }
  return out;
}

/** Upsert by id; a half-formed policy leaves the list exactly unchanged. */
export function upsertLateFeePolicy(list, raw) {
  const base = normalizeLateFeePolicyList(list);
  const policy = normalizeLateFeePolicy(raw);
  if (!policy) return base;
  const next = base.filter((p) => canonicalId(p.id) !== canonicalId(policy.id));
  next.push(policy);
  return next;
}

export function removeLateFeePolicy(list, id) {
  const wanted = canonicalId(id);
  if (!wanted) return normalizeLateFeePolicyList(list);
  return normalizeLateFeePolicyList(list).filter((p) => canonicalId(p.id) !== wanted);
}

export function findLateFeePolicy(list, id) {
  const wanted = canonicalId(id);
  if (!wanted) return null;
  return normalizeLateFeePolicyList(list).find((p) => canonicalId(p.id) === wanted) ?? null;
}

/**
 * The policy in force on a date: the latest effective date on or
 * before that date. A policy effective after the date never applies.
 */
export function policyForDate(list, date) {
  if (!validLateFeeDate(date)) return null;
  const policies = normalizeLateFeePolicyList(list).filter((p) => p.effectiveDate <= canonicalDate(cleanText(date)));
  if (!policies.length) return null;
  policies.sort((a, b) => (a.effectiveDate < b.effectiveDate ? 1 : a.effectiveDate > b.effectiveDate ? -1 : a.id.localeCompare(b.id)));
  return policies[0];
}

function extensionMatches(extension, bill) {
  if (!extension || typeof extension !== 'object') return false;
  // Canonical identity only: case variants match, a placeholder id
  // matches nothing, so an extension never pauses the wrong bill.
  const extBillId = canonicalId(safeGet(extension, 'billId'));
  const billId = canonicalId(safeGet(bill, 'billId') ?? safeGet(bill, 'id'));
  if (extBillId && billId) return extBillId === billId;
  const extMonth = unwrapText(foldDigits(cleanText(safeGet(extension, 'billMonth')))).replace(/[\/.]/g, '-');
  const billMonth = unwrapText(foldDigits(cleanText(safeGet(bill, 'billMonth')))).replace(/[\/.]/g, '-');
  const extCustomer = canonicalId(safeGet(extension, 'customerId'));
  const billCustomer = canonicalId(safeGet(bill, 'customerId'));
  if (extMonth && billMonth && extCustomer && billCustomer) {
    return extMonth === billMonth && extCustomer === billCustomer;
  }
  return false;
}

/**
 * Answer whether a late fee applies to one bill on one assessment
 * date. The bill is caller-supplied plain data ({ dueDate,
 * billMonth/billId, customerId, package }); extensions are
 * caller-supplied Plan 38 records ({ extendedDueDate, ... }) —
 * nothing is read from any store here.
 *
 * Returns { applies, reason, feeCents, policyId, policyName,
 * effectiveDate, daysOverdue, graceDays, effectiveDueDate }.
 * feeCents is null when the policy states only a basis in plain
 * words and no fixed amount — the fee is then named, not priced,
 * by this answer. A bill already paid is never charged: pass
 * bill.paid === true and the answer is "already paid".
 */
export function lateFeeForBill(input) {
  const policies = safeGet(input, 'policies');
  const bill = safeGet(input, 'bill');
  const extensions = safeGet(input, 'extensions') ?? [];
  const asOf = canonicalDate(cleanText(safeGet(input, 'asOfDate')));
  const empty = (reason) => ({
    applies: false, reason, feeCents: null, policyId: null,
    policyName: null, effectiveDate: null, daysOverdue: null,
    graceDays: null, effectiveDueDate: null,
  });
  if (!bill || typeof bill !== 'object') return empty('No bill supplied.');
  if (!validLateFeeDate(asOf)) return empty('Assessment date is not a real date.');
  const dueDate = canonicalDate(cleanText(safeGet(bill, 'dueDate')));
  if (!validLateFeeDate(dueDate)) return empty('Bill due date is not a real date.');
  const rawPaid = safeGet(bill, 'paid');
  const paidMark = typeof rawPaid === 'string' ? unwrapText(cleanText(rawPaid)).toLowerCase() : rawPaid;
  if (paidMark === true || paidMark === 1
    || ['1', 'true', 'yes', 'paid', 'settled', 'clear', 'cleared', '\u0627\u062f\u0627 \u0634\u062f\u06c1', '\u0627\u062f\u0627'].includes(paidMark)) {
    return empty('Bill already paid.');
  }
  const policy = policyForDate(policies, asOf);
  if (!policy) return empty('No late-fee policy in force on this date.');
  if (dueDate < policy.effectiveDate) {
    return { ...empty('Bill due before the policy effective date.'), policyId: policy.id, policyName: policy.name, effectiveDate: policy.effectiveDate };
  }
  const packages = policy.appliesToPackages;
  const billPackage = cleanText(safeGet(bill, 'package') ?? safeGet(bill, 'packageName'));
  if (packages.length && (!billPackage || !packages.some((p) => p.toLowerCase() === billPackage.toLowerCase()))) {
    return { ...empty(billPackage ? 'Policy does not apply to this bill package.' : 'Bill package is unknown, so a package-scoped policy cannot charge it.'), policyId: policy.id, policyName: policy.name, effectiveDate: policy.effectiveDate };
  }
  let effectiveDue = dueDate;
  // The latest genuine extension wins; an "extension" ending
  // before the due date extends nothing and is ignored, so it
  // can never pull the fee earlier.
  const extendedDates = (Array.isArray(extensions) ? extensions : [])
    .filter((e) => extensionMatches(e, bill))
    .map((e) => canonicalDate(cleanText(safeGet(e, 'extendedDueDate') ?? safeGet(e, 'extendedDate'))))
    .filter((d) => validLateFeeDate(d) && d > dueDate)
    .sort();
  const extended = extendedDates[extendedDates.length - 1];
  if (extended) {
    if (asOf <= extended) {
      return { ...empty('Bill inside a recorded extension.'), policyId: policy.id, policyName: policy.name, effectiveDate: policy.effectiveDate, effectiveDueDate: extended };
    }
    effectiveDue = extended;
  }
  const daysOverdue = daysBetween(effectiveDue, asOf);
  if (daysOverdue <= policy.graceDays) {
    return { ...empty(daysOverdue <= 0 ? 'Bill not yet due.' : 'Bill inside the grace period.'), policyId: policy.id, policyName: policy.name, effectiveDate: policy.effectiveDate, daysOverdue, graceDays: policy.graceDays, effectiveDueDate: effectiveDue };
  }
  let feeCents = policy.feeCents;
  if (feeCents !== null && policy.maximumFeeCents !== null && feeCents > policy.maximumFeeCents) {
    feeCents = policy.maximumFeeCents;
  }
  return {
    applies: true,
    reason: feeCents === null
      ? `Late fee applies under "${policy.name}" (effective ${policy.effectiveDate}): ${policy.basis}. No fixed amount in the policy — set the amount through the existing path.`
      : `Late fee of ${formatMoney(feeCents)} under "${policy.name}" (effective ${policy.effectiveDate}).`,
    feeCents,
    policyId: policy.id,
    policyName: policy.name,
    effectiveDate: policy.effectiveDate,
    daysOverdue,
    graceDays: policy.graceDays,
    effectiveDueDate: effectiveDue,
  };
}

/**
 * Record a late-fee waiver. This grants nothing by itself: a waiver
 * is refused outright without a Plan 110 approval id and a reason,
 * so waiving always goes through the approval limits. A duplicate
 * waiver id is refused and the list is left unchanged.
 */
export function normalizeLateFeeWaiver(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = strictText(safeGet(raw, 'id'));
  const billId = strictText(safeGet(raw, 'billId') ?? safeGet(raw, 'billMonth'));
  const customerId = strictText(safeGet(raw, 'customerId'));
  const approvalId = strictText(safeGet(raw, 'approvalId'));
  const reason = strictText(safeGet(raw, 'reason'));
  const date = canonicalDate(strictText(safeGet(raw, 'date')));
  if (!id || !billId || !customerId || !approvalId || !reason || !validLateFeeDate(date)) return null;
  const feeCents = toCentsField(safeGet(raw, 'feeAmount'), safeGet(raw, 'feeCents'));
  if (feeCents === null || Number.isNaN(feeCents) || feeCents <= 0) return null;
  return { id, billId, customerId, approvalId, reason, date, feeCents };
}

export function normalizeLateFeeWaiverList(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of rawList) {
    const waiver = normalizeLateFeeWaiver(raw);
    if (!waiver) continue;
    const key = canonicalId(waiver.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(waiver);
  }
  return out;
}

/** Add a waiver; a half-formed or duplicate id leaves the list unchanged. */
export function addLateFeeWaiver(list, raw) {
  const base = normalizeLateFeeWaiverList(list);
  const waiver = normalizeLateFeeWaiver(raw);
  if (!waiver) return base;
  if (base.some((w) => canonicalId(w.id) === canonicalId(waiver.id))) return base;
  return [...base, waiver];
}

export function removeLateFeeWaiver(list, id) {
  const wanted = canonicalId(id);
  if (!wanted) return normalizeLateFeeWaiverList(list);
  return normalizeLateFeeWaiverList(list).filter((w) => canonicalId(w.id) !== wanted);
}

export function waiversForCustomer(list, customerId) {
  const wanted = canonicalId(customerId);
  if (!wanted) return [];
  return normalizeLateFeeWaiverList(list).filter((w) => canonicalId(w.customerId) === wanted);
}

export function lateFeePolicySummaryText(policies) {
  const list = normalizeLateFeePolicyList(policies);
  if (!list.length) return 'No late-fee policy recorded yet.';
  return list.map((p) => {
    const applies = p.appliesToPackages.length ? `applies to ${p.appliesToPackages.join(', ')}` : 'applies to all bills';
    const fee = p.feeCents === null ? `basis: ${p.basis}` : `${formatMoney(p.feeCents)}${p.maximumFeeCents !== null ? `, capped at ${formatMoney(p.maximumFeeCents)}` : ''} (${p.basis})`;
    return `${p.name}: ${p.graceDays} grace days, ${fee}, ${applies}, effective ${p.effectiveDate}.`;
  }).join(' ');
}

export function lateFeePolicyHtml(policy) {
  const p = normalizeLateFeePolicy(policy);
  if (!p) return '';
  const fee = p.feeCents === null ? escapeHtml(p.basis) : `${escapeHtml(formatMoney(p.feeCents))}${p.maximumFeeCents !== null ? ` (capped at ${escapeHtml(formatMoney(p.maximumFeeCents))})` : ''} — ${escapeHtml(p.basis)}`;
  return `<div><strong>${escapeHtml(p.name)}</strong> — ${p.graceDays} grace days · ${fee} · ${p.appliesToPackages.length ? `applies to ${escapeHtml(p.appliesToPackages.join(', '))}` : 'applies to all bills'} · effective ${escapeHtml(p.effectiveDate)}</div>`;
}

export function lateFeeResultHtml(result) {
  if (!result || typeof result !== 'object') return '';
  const feeCents = safeGet(result, 'feeCents');
  const fee = safeGet(result, 'applies') === true
    ? (feeCents === null || feeCents === undefined ? 'Fee applies (amount per policy basis, not fixed)' : `Fee: ${escapeHtml(formatMoney(feeCents))}`)
    : 'No fee applies';
  const policyName = cleanText(safeGet(result, 'policyName'));
  return `<div>${escapeHtml(fee)}${policyName ? ` — policy "${escapeHtml(policyName)}" (effective ${escapeHtml(cleanText(safeGet(result, 'effectiveDate')))})` : ''} · ${escapeHtml(cleanText(safeGet(result, 'reason')))}</div>`;
}

export function lateFeePolicyCsv(policies) {
  const header = 'id,name,graceDays,feeCents,basis,maximumFeeCents,appliesToPackages,effectiveDate';
  const rows = normalizeLateFeePolicyList(policies).map((p) => [
    p.id, p.name, p.graceDays, p.feeCents ?? '', p.basis, p.maximumFeeCents ?? '', p.appliesToPackages.join(';'), p.effectiveDate,
  ].map(csvCell).join(','));
  return [header, ...rows].join('\n');
}

export function lateFeePolicyFilename() {
  return 'late-fee-policies.csv';
}
