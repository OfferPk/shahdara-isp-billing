// Plan 37 — Arrears repayment plan (dated instalments, current bill separate).
//
// A repayment schedule only, agreed by the operator: the arrears balance
// at agreement time split into dated instalments, each tracked as paid,
// due, or missed, while the current month's bill stays due on its own
// date. This is a schedule and a tracker — not a discount, not a waiver,
// not a billing recalculation — and it never rewrites a past bill, a
// payment total, or a Waada promise.
//
// What this module never holds: no bill field, no payment-ledger field,
// no Waada field. Recording a payment against an instalment marks that
// instalment paid and nothing else; the operator still records the real
// payment through the normal payment flow. A missed instalment appears
// in the plan and in a Waada-style follow-up queue (customer, due date,
// amount outstanding) — the queue is a working list, it writes no Waada
// record and never changes a Waada promise (Plan O keeps those).
//
// A plan can be closed early only by full payment or by an
// operator-recorded reason; closing changes only the plan's own status.
//
// Pure and import-free: every helper takes plain data and returns new
// data. The caller owns storage (the app keeps plans in their own
// localStorage store); nothing here touches localStorage, a bill, a
// payment, or a Waada record.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const stripBidi = (value) => String(value ?? '').replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u00AD\u0640\u200B-\u200F\u2060-\u2064]/g, '');
const foldDigits = (value) => String(value).normalize('NFKC')
  .replace(/[\uFE0F\u20E3]/g, '')
  .replace(/[\uFF10-\uFF19\u0966-\u096F\u09E6-\u09EF]/g, (ch) => {
    const code = ch.codePointAt(0);
    if (code >= 0x0966 && code <= 0x096f) return String(code - 0x0966);
    if (code >= 0x09e6 && code <= 0x09ef) return String(code - 0x09e6);
    return String(code - 0xff10);
  })
  .replace(/[\u06F0-\u06F9\u0660-\u0669]/g,
    (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)))
  .replace(/[\uFF0D\u2212]/g, '-');
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
// A placeholder is an exact word, never a substring: Urdu/compound
// spellings (نامعلوم۔, معلوم نہیں, unknown:) are nobody, while a
// single-letter id like "a" is a real customer.
const PLACEHOLDERS = new Set(['', '-', '--', '—', 'unknown', 'tbd', 'n/a', 'na', 'n.a', 'null', 'undefined', 'none', 'نامعلوم', 'معلوم نہیں', '?', 'not recorded', 'not available']);
const arabicFold = (value) => value.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ہ');
const placeholderKey = (value) => arabicFold(stripBidi(value)).trim().toLowerCase()
  .replace(/\s+/g, ' ').replace(/[\s.:۔!]+$/g, '');
const isPlaceholder = (value) => typeof value === 'string' && PLACEHOLDERS.has(placeholderKey(value));
const text = (value) => (typeof value === 'string' ? stripBidi(value).normalize('NFKC').trim() : '');
// Alternate stored keys are read separately: a throwing, blank or
// placeholder primary field never hides the value underneath.
function pickField(obj, keys) {
  for (const key of keys) {
    const value = safeGet(obj, key);
    if (value === undefined || value === null || value === '') continue;
    if (isPlaceholder(value)) continue;
    return value;
  }
  return undefined;
}
// Fix 9: numeric ids from storage match their string form. A
// placeholder id is no identity; bidi marks never ride in an id.
const idText = (value) => {
  const raw = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : text(value);
  return isPlaceholder(raw) ? '' : raw;
};
// Canonical identity for comparison only (stored form is kept):
// C-001, c-1 and fullwidth variants are the same customer/plan.
const canonicalId = (value) => foldDigits(idText(value)).toLowerCase().replace(/\s+/g, '')
  .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
const round2 = (value) => Math.round(value * 100) / 100;

/** True only for a real calendar date (2026-02-30 is rejected, never guessed). */
const canonicalDate = (value) => {
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value).trim();
  if (!DATE_RE.test(folded) || folded.startsWith('0000-')) return null;
  const parsed = new Date(`${folded}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === folded ? folded : null;
};
export function isValidRepaymentDate(value) {
  return canonicalDate(value) !== null;
}
// Stored/typed dates may carry slash separators or a single-digit
// month/day; they canonicalise on reading while the strict check
// above stays strict. Ambiguous shapes still refuse.
const readingDate = (value) => {
  const strict = canonicalDate(value);
  if (strict) return strict;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value).trim().replace(/\//g, '-');
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(folded);
  if (!m) return null;
  return canonicalDate(`${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
};
// A typed count/sequence: plain, Urdu/keycap digits, #2, 2nd. Boolean
// and fractional shapes refuse.
const typedCount = (value) => {
  if (Number.isInteger(value)) return value;
  if (typeof value !== 'string') return null;
  const folded = foldDigits(value).trim().replace(/^#/, '').replace(/(?:st|nd|rd|th)$/i, '').replace(/[.:۔]+$/g, '').trim();
  return /^\d+$/.test(folded) ? Number(folded) : null;
};

/**
 * A money amount is a positive finite number, rounded to two decimals.
 * Numeric strings are accepted ("3000" → 3000); zero, negative,
 * non-finite and non-numeric values are null, never stored as zero.
 */
const parseMoney = (value) => {
  // Grouping commas (western/lakh), valid space grouping, Rs:/PKR,
  // lakh/hazar words and Urdu/fullwidth/keycap/Indic digits read as
  // written; hex/scientific and malformed grouping never do.
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let folded = stripBidi(foldDigits(value)).replace(/٫/g, '.').replace(/٬/g, ',').trim();
  folded = folded.replace(/^(?:rs\.?|pkr)\s*:?\s*/i, '').replace(/\s*(?:\/-|روپے)$/i, '').trim();
  let multiplier = 1;
  const word = folded.match(/\s*(lakh|lac|لاکھ|crore|کروڑ|hazar|hazaar|ہزار)$/i);
  if (word) {
    multiplier = /lakh|lac|لاکھ/i.test(word[1]) ? 100000 : /crore|کروڑ/i.test(word[1]) ? 10000000 : 1000;
    folded = folded.slice(0, word.index).trim();
  }
  const plain = /^\d+(?:\.\d*)?$|^\.\d+$/.test(folded);
  const comma = /^\d{1,3}(?:,\d{2,3})+(?:\.\d*)?$/.test(folded);
  const space = /^(?:\d{1,3}(?: \d{3})+|\d{1,2}(?: \d{2})* \d{3})(?:\.\d*)?$/.test(folded);
  if (!plain && !comma && !space) return null;
  const num = multiplier * Number(folded.replace(/[, ]/g, ''));
  return Number.isFinite(num) ? num : null;
};
export function normalizeRepaymentAmount(value) {
  // Fix 8: strict decimal money only — no hex/scientific coercion,
  // nothing that rounds to zero, no unsafe cents, nothing absurd.
  const num = parseMoney(value);
  if (num === null || num <= 0 || num > 1e12) return null;
  const rounded = round2(num);
  return rounded > 0 && Number.isSafeInteger(Math.round(rounded * 100)) ? rounded : null;
}

/** Whole days between two valid dates (later − earlier); null when either is invalid. */
export function repaymentDaysBetween(earlier, later) {
  if (!readingDate(earlier) || !readingDate(later)) return null;
  const a = new Date(`${readingDate(earlier)}T00:00:00Z`).getTime();
  const b = new Date(`${readingDate(later)}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function daysInMonth(year, monthNumber) {
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/**
 * Monthly due dates starting from `firstDate`: one date per month, the
 * day clamped to the month's length (31st → 28th/29th/30th in a shorter
 * month, never an invalid date). Returns null for an invalid first
 * date or a non-positive count — never a half-formed schedule.
 */
export function monthlyDueDates(firstDate, count) {
  if (!readingDate(firstDate)) return null;
  // Fix 12: a schedule is capped and never runs past year 9999.
  count = typedCount(count);
  if (count === null || count < 1 || count > 120) return null;
  const [year, month, day] = readingDate(firstDate).split('-').map(Number);
  const dates = [];
  for (let i = 0; i < count; i += 1) {
    const totalMonths = (year * 12 + (month - 1)) + i;
    const y = Math.floor(totalMonths / 12);
    const m = (totalMonths % 12) + 1;
    const d = Math.min(day, daysInMonth(y, m));
    if (y > 9999) return null;
    dates.push(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return dates;
}

/**
 * One normalised instalment, or null when it cannot be one: a
 * non-positive amount is rejected outright, never stored as zero.
 * An invalid due date becomes null (flagged by validation, never
 * guessed); a paid amount is clamped to the instalment amount, never
 * above it. `sequence` is the instalment's 1-based position in its
 * plan, assigned by the caller (or by the split helper).
 */
export function normalizeRepaymentInstalment(value, sequence = 0) {
  if (!value || typeof value !== 'object') return null;
  let amount = null;
  for (const key of ['amount', 'amountPkr', 'amount_pkr']) {
    amount = normalizeRepaymentAmount(safeGet(value, key));
    if (amount !== null) break;
  }
  if (amount === null) return null;
  let paidAmount = 0;
  // Fix 8 (cont.): paid amounts use the same strict decimal guard; a
  // damaged written figure falls through to the alternate field.
  let paidNum = null;
  for (const key of ['paidAmount', 'paid_amount', 'paid']) {
    paidNum = parseMoney(safeGet(value, key));
    if (paidNum !== null) break;
  }
  if (paidNum !== null && paidNum <= 1e12) paidAmount = Math.min(amount, Math.max(0, round2(paidNum)));
  const seq = typedCount(sequence);
  return {
    sequence: seq !== null && seq >= 1 ? seq : 0,
    dueDate: readingDate(pickField(value, ['dueDate', 'due_date', 'date'])),
    amount,
    paidAmount,
  };
}

/**
 * One normalised plan, or null when it cannot be one: a missing
 * customer id or a non-positive arrears balance is rejected outright,
 * never stored half-formed. An invalid agreement date becomes null
 * (never guessed); instalments that cannot normalise are dropped, and
 * validation (below) reports the resulting sum gap. Status is open
 * unless explicitly closed; a close reason is trimmed, never invented.
 */
export function normalizeRepaymentPlan(value) {
  if (!value || typeof value !== 'object') return null;
  const customerId = idText(pickField(value, ['customerId', 'customer_id', 'customerID']));
  let arrearsBalance = null;
  for (const key of ['arrearsBalance', 'arrears_balance', 'balance']) {
    arrearsBalance = normalizeRepaymentAmount(safeGet(value, key));
    if (arrearsBalance !== null) break;
  }
  if (!customerId || arrearsBalance === null) return null;
  const instalments = [];
  let rawInstalments = null;
  for (const key of ['instalments', 'installments', 'instalmentList']) {
    const candidate = safeGet(value, key);
    if (Array.isArray(candidate)) { rawInstalments = candidate; break; }
  }
  if (Array.isArray(rawInstalments)) {
    const rows = [];
    rawInstalments.forEach((entry, index) => {
      const storedSeq = entry && typeof entry === 'object'
        ? typedCount(pickField(entry, ['sequence', 'seq', 'no'])) : null;
      const clean = normalizeRepaymentInstalment(entry, storedSeq ?? index + 1);
      if (clean) rows.push(clean);
    });
    // A stored sequence is the instalment's identity and is kept when
    // every row carries a distinct one; a duplicate set is ambiguous
    // and renumbers by position instead of paying the wrong row.
    const seqs = rows.map((row) => row.sequence);
    const distinct = seqs.every((seq) => seq >= 1 && seq <= 10000) && new Set(seqs).size === seqs.length;
    rows.forEach((row, index) => instalments.push(distinct ? row : { ...row, sequence: index + 1 }));
  }
  const reason = text(pickField(value, ['closeReason', 'close_reason', 'reason']));
  const statusText = placeholderKey(text(pickField(value, ['status', 'state'])));
  const closedFlag = safeGet(value, 'closed') === true || safeGet(value, 'isClosed') === true;
  return {
    id: idText(pickField(value, ['id', 'planId', 'plan_id'])),
    customerId,
    arrearsBalance,
    agreedAt: readingDate(pickField(value, ['agreedAt', 'agreed_at', 'agreementDate'])),
    instalments,
    // Fix 9 (cont.): a stored ' Closed ' is still closed, and the
    // common stored aliases (done/completed/بند) mean the same.
    status: closedFlag || ['closed', 'close', 'done', 'completed', 'complete', 'finished', 'بند', 'مکمل']
      .includes(statusText) ? 'closed' : 'open',
    closeReason: isPlaceholder(reason) ? '' : reason,
  };
}

/** A caller-owned list, normalised: rejects dropped, inputs never mutated. */
export function normalizeRepaymentPlans(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const entry of list) {
    const clean = normalizeRepaymentPlan(entry);
    if (!clean) continue;
    // Fix 10: a duplicated stored plan row counts once (first copy
    // wins, matching the backup register), so the follow-up queue
    // never doubles it.
    if (clean.id && out.some((item) => canonicalId(item.id) === canonicalId(clean.id))) continue;
    out.push(clean);
  }
  return out;
}

export function findRepaymentPlan(plans, id) {
  const key = idText(id);
  if (!key) return null;
  return normalizeRepaymentPlans(plans).find((plan) => canonicalId(plan.id) === canonicalId(key)) ?? null;
}

/**
 * Upsert: a plan with an id matching an existing plan replaces it;
 * a plan without an id, or with a new id, is appended. Inputs are
 * never mutated.
 */
export function upsertRepaymentPlan(plans, plan) {
  const next = normalizeRepaymentPlans(plans);
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) return next;
  if (!clean.id) return [...next, clean];
  return [...next.filter((entry) => canonicalId(entry.id) !== canonicalId(clean.id)), clean];
}

/** Remove a plan by id; an unknown id leaves the list unchanged. */
export function removeRepaymentPlan(plans, id) {
  const key = idText(id);
  const next = normalizeRepaymentPlans(plans);
  if (!key) return next;
  return next.filter((entry) => canonicalId(entry.id) !== canonicalId(key));
}

/**
 * Split an arrears balance into dated instalments: the balance divided
 * across the given due dates, with any remainder cents on the last
 * instalment, so the instalments sum exactly to the balance. Returns
 * null for a non-positive balance, an empty date list, or any invalid
 * date — never a half-formed schedule.
 */
export function splitArrearsIntoInstalments(balance, dueDates) {
  const total = normalizeRepaymentAmount(balance);
  if (total === null) return null;
  if (!Array.isArray(dueDates) || dueDates.length === 0) return null;
  if (!dueDates.every((date) => readingDate(date))) return null;
  // Fix 11: chronological, no duplicate dates, no zero instalments.
  const sortedDates = dueDates.map((date) => readingDate(date)).sort();
  if (new Set(sortedDates).size !== sortedDates.length) return null;
  const totalCents = Math.round(total * 100);
  const count = sortedDates.length;
  if (totalCents < count) return null;
  const base = Math.floor(totalCents / count);
  const instalments = sortedDates.map((dueDate, index) => {
    const cents = index === count - 1 ? totalCents - base * (count - 1) : base;
    return { sequence: index + 1, dueDate, amount: round2(cents / 100), paidAmount: 0 };
  });
  return instalments;
}

/**
 * One instalment's status against `today`:
 * - paid: fully paid (paid amount reaches the instalment amount);
 * - missed: not fully paid and its due date is before today;
 * - due: everything else (including an undated instalment, which can
 *   never be overdue, and a day with no valid today to judge by).
 * A partially paid instalment past its date is missed — it is still owed.
 */
export function instalmentStatus(instalment, today = '') {
  const clean = normalizeRepaymentInstalment(instalment, pickField(instalment, ['sequence', 'seq', 'no']) ?? 0);
  if (!clean) return 'due';
  if (clean.paidAmount >= clean.amount) return 'paid';
  const todayCanon = readingDate(today);
  if (clean.dueDate && todayCanon && clean.dueDate < todayCanon) return 'missed';
  return 'due';
}

/** A plan's instalments with their status attached; inputs never mutated. */
export function planInstalmentStatuses(plan, today = '') {
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) return [];
  return clean.instalments.map((entry) => ({ ...entry, status: instalmentStatus(entry, today) }));
}

/** Totals for one plan: paid, remaining, and counts by instalment status. */
export function planTotals(plan, today = '') {
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) {
    return {
      arrearsBalance: 0, paidTotal: 0, remainingTotal: 0,
      instalmentCount: 0, paidCount: 0, dueCount: 0, missedCount: 0, fullyPaid: false,
    };
  }
  const rows = planInstalmentStatuses(clean, today);
  const paidTotal = round2(rows.reduce((sum, row) => sum + row.paidAmount, 0));
  return {
    arrearsBalance: clean.arrearsBalance,
    paidTotal,
    remainingTotal: round2(Math.max(0, clean.arrearsBalance - paidTotal)),
    instalmentCount: rows.length,
    paidCount: rows.filter((row) => row.status === 'paid').length,
    dueCount: rows.filter((row) => row.status === 'due').length,
    missedCount: rows.filter((row) => row.status === 'missed').length,
    fullyPaid: rows.length > 0 && rows.every((row) => row.status === 'paid'),
  };
}

/**
 * Record a payment against one instalment: returns a new plan plus how
 * much was applied and how much is left over. The applied amount never
 * exceeds what the instalment still owes; the excess is reported, not
 * silently spread to other instalments and not written to any bill.
 * An invalid amount, an unknown sequence, or an already-paid
 * instalment applies nothing (the amount comes back as excess when it
 * was a real payment, so the operator still holds it). No bill, payment
 * ledger, or Waada record is touched — this module holds none of those.
 */
export function recordInstalmentPayment(plan, sequence, amount) {
  const clean = normalizeRepaymentPlan(plan);
  const parsed = normalizeRepaymentAmount(amount);
  if (!clean) return { plan: null, applied: 0, excess: parsed ?? 0 };
  if (parsed === null) return { plan: clean, applied: 0, excess: 0 };
  // Fix 13: a closed plan takes no payment; the money stays excess.
  if (clean.status === 'closed') return { plan: clean, applied: 0, excess: parsed };
  const seq = typedCount(sequence);
  const target = clean.instalments.find((entry) => entry.sequence === seq);
  if (!target) return { plan: clean, applied: 0, excess: parsed };
  const owed = round2(target.amount - target.paidAmount);
  if (owed <= 0) return { plan: clean, applied: 0, excess: parsed };
  const applied = Math.min(parsed, owed);
  const next = {
    ...clean,
    instalments: clean.instalments.map((entry) => (
      entry.sequence === seq ? { ...entry, paidAmount: round2(entry.paidAmount + applied) } : entry
    )),
  };
  return { plan: next, applied, excess: round2(parsed - applied) };
}

/**
 * A plan may close early only when every instalment is paid, or when
 * the operator records a reason. Anything else stays open.
 */
export function canCloseRepaymentPlan(plan, reason = '') {
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) return false;
  // Fix 14: 'all instalments paid' only closes when they actually
  // cover the arrears — a sum gap still needs an operator reason.
  const instalmentCents = clean.instalments.reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0);
  if (planTotals(clean).fullyPaid && instalmentCents >= Math.round(clean.arrearsBalance * 100)) return true;
  return text(reason) !== '' && !isPlaceholder(text(reason));
}

/**
 * Close a plan when allowed: fully paid plans close with "Paid in
 * full" unless the operator gave a reason; otherwise the reason is
 * recorded. A plan that may not close is returned unchanged.
 */
export function closeRepaymentPlan(plan, reason = '') {
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) return null;
  // Fix 14 (cont.): an already-closed plan keeps its first reason.
  if (clean.status === 'closed') return clean;
  if (!canCloseRepaymentPlan(clean, reason)) return clean;
  const note = (isPlaceholder(text(reason)) ? '' : text(reason)) || (planTotals(clean).fullyPaid ? 'Paid in full' : '');
  return { ...clean, status: 'closed', closeReason: note };
}

/**
 * Validate a plan: the instalments must sum exactly to the arrears
 * balance (to two decimals), every instalment must be dated, and the
 * plan must carry at least one instalment. A closed plan that is
 * neither fully paid nor reasoned is also reported. Returns
 * { valid, issues[] } — never throws on bad input.
 */
export function validateRepaymentPlan(plan) {
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) return { valid: false, issues: ['Not a valid repayment plan.'] };
  const issues = [];
  if (clean.instalments.length === 0) issues.push('The plan has no instalments.');
  const sum = round2(clean.instalments.reduce((total, entry) => total + entry.amount, 0));
  if (sum !== clean.arrearsBalance) {
    issues.push(`Instalments sum to ${sum}, not the arrears balance ${clean.arrearsBalance}.`);
  }
  if (clean.instalments.some((entry) => !entry.dueDate)) {
    issues.push('Every instalment needs a due date.');
  }
  const dueDates = clean.instalments.map((entry) => entry.dueDate).filter(Boolean);
  if (new Set(dueDates).size !== dueDates.length) {
    issues.push('Duplicate instalment due dates need fixing.');
  }
  if (clean.status === 'closed' && !planTotals(clean).fullyPaid && !clean.closeReason) {
    issues.push('A closed plan needs full payment or an operator-recorded reason.');
  }
  return { valid: issues.length === 0, issues };
}

/**
 * The Waada-style follow-up queue: one row per missed instalment across
 * all plans, oldest due date first, then customer, then sequence.
 * This is a working list only — it creates no Waada record and changes
 * no Waada promise; the operator follows up from here and records any
 * real promise through the normal Waada flow.
 */
export function missedInstalmentFollowUps(plans, today = '') {
  const rows = [];
  for (const plan of normalizeRepaymentPlans(plans)) {
    if (plan.status === 'closed') continue;
    for (const entry of planInstalmentStatuses(plan, today)) {
      if (entry.status !== 'missed') continue;
      rows.push({
        planId: plan.id,
        customerId: plan.customerId,
        sequence: entry.sequence,
        dueDate: entry.dueDate,
        amount: entry.amount,
        paidAmount: entry.paidAmount,
        outstanding: round2(entry.amount - entry.paidAmount),
        daysOverdue: repaymentDaysBetween(entry.dueDate, readingDate(today) ?? today) ?? 0,
      });
    }
  }
  rows.sort((a, b) => (
    (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0)
    || (a.customerId < b.customerId ? -1 : a.customerId > b.customerId ? 1 : 0)
    || (a.sequence - b.sequence)
  ));
  return rows;
}

/** Plain-words summary for one plan. */
export function repaymentPlanSummaryText(plan, today = '') {
  const clean = normalizeRepaymentPlan(plan);
  if (!clean) return 'No repayment plan.';
  const totals = planTotals(clean, today);
  const state = clean.status === 'closed'
    ? `Closed${clean.closeReason ? ` — ${clean.closeReason}` : ''}`
    : `${totals.missedCount} missed, ${totals.dueCount} due, ${totals.paidCount} paid`;
  return `Arrears ${money(clean.arrearsBalance)}, paid ${money(totals.paidTotal)}, remaining ${money(totals.remainingTotal)} across ${totals.instalmentCount} instalments. ${state}.`;
}

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Lakh grouping for big figures (150000 -> 1,50,000); small figures
// keep their plain form so existing summaries read the same.
const money = (value) => (Math.abs(value) >= 100000
  ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  : String(value));

/**
 * Escaped panel HTML: one block per plan (instalments with a Mark paid
 * button each, close button for open plans) plus the missed-instalment
 * follow-up queue. Never throws on bad input.
 */
function safeName(names, customerId) {
  // Fix 15: null names / prototype keys never leak a function. A
  // placeholder name falls back to the id; bidi marks are stripped;
  // a throwing name getter never breaks the panel. A name keyed by a
  // respelled id (c-001 for C-1) is the same customer.
  try {
    if (names && typeof names === 'object') {
      for (const key of Object.keys(names)) {
        if (canonicalId(key) !== canonicalId(customerId)) continue;
        let value;
        try { value = names[key]; } catch { continue; }
        if (typeof value === 'string' && value.trim() && !isPlaceholder(value)) return stripBidi(value).trim();
        if (typeof value === 'number' && Number.isFinite(value)) return String(value);
      }
    }
  } catch { /* fall through to the id */ }
  return customerId;
}

export function repaymentPlanHtml(plans, { names = {}, today = '' } = {}) {
  const list = normalizeRepaymentPlans(plans);
  if (list.length === 0) return '<p>No repayment plans yet.</p>';
  const followUps = missedInstalmentFollowUps(list, today);
  const blocks = list.map((plan) => {
    const totals = planTotals(plan, today);
    const name = safeName(names, plan.customerId);
    const validation = validateRepaymentPlan(plan);
    const rows = planInstalmentStatuses(plan, today).map((entry) => {
      const payButton = plan.status === 'open' && entry.status !== 'paid'
        ? ` <button type="button" class="secondary-button btn-sm" data-repayment-pay="${escapeHtml(plan.id)}:${entry.sequence}">Mark paid</button>`
        : '';
      return `<tr><td>${entry.sequence}</td><td>${escapeHtml(entry.dueDate ?? 'Not set')}</td><td>${money(entry.amount)}</td><td>${money(entry.paidAmount)}</td><td>${entry.status}</td><td>${payButton}</td></tr>`;
    }).join('');
    const closeButton = plan.status === 'open'
      ? ` <button type="button" class="secondary-button btn-sm" data-repayment-close="${escapeHtml(plan.id)}">Close plan</button>`
      : '';
    const issues = validation.valid ? '' : `<p>⚠️ ${escapeHtml(validation.issues.join(' '))}</p>`;
    return `<div><h4>${escapeHtml(name)} — ${escapeHtml(repaymentPlanSummaryText(plan, today))}</h4>${issues}<table><thead><tr><th>#</th><th>Due</th><th>Amount</th><th>Paid</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table><p>Paid ${money(totals.paidTotal)} of ${money(totals.arrearsBalance)}, remaining ${money(totals.remainingTotal)}.${closeButton}</p></div>`;
  }).join('');
  const queue = followUps.length === 0
    ? '<p>No missed instalments in the follow-up queue.</p>'
    : `<ul>${followUps.map((row) => `<li>${escapeHtml(safeName(names, row.customerId))} — instalment ${row.sequence} due ${escapeHtml(row.dueDate)}: ${money(row.outstanding)} outstanding, ${row.daysOverdue} days overdue.</li>`).join('')}</ul>`;
  return `${blocks}<h4>Missed-instalment follow-up queue</h4>${queue}`;
}

/** CSV for all plans (one row per instalment) plus the follow-up queue. */
export function repaymentPlanCsv(plans, { names = {}, today = '' } = {}) {
  const list = normalizeRepaymentPlans(plans);
  const quote = (value) => {
    // Fix 15 (cont.): spreadsheet formula injection from a stored name.
    let cell = stripBidi(value ?? '');
    if (typeof value === 'string' && /^[ \t]*[=+\-@]/.test(cell)) cell = `'${cell}`;
    return `"${cell.replace(/"/g, '""')}"`;
  };
  const lines = ['customerId,customerName,planId,agreedAt,arrearsBalance,sequence,dueDate,amount,paidAmount,status,planStatus'];
  for (const plan of list) {
    for (const entry of planInstalmentStatuses(plan, today)) {
      lines.push([
        plan.customerId, safeName(names, plan.customerId) === plan.customerId ? '' : safeName(names, plan.customerId), plan.id, plan.agreedAt ?? '',
        plan.arrearsBalance, entry.sequence, entry.dueDate ?? '', entry.amount,
        entry.paidAmount, entry.status, plan.status,
      ].map(quote).join(','));
    }
  }
  return lines.join('\n');
}

export function repaymentPlanFilename() {
  return 'repayment-plans.csv';
}
