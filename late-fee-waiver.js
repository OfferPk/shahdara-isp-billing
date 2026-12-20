/**
 * late-fee-waiver.js — SISP-101: 1-Click Late-Fee Waiver (lateFeeWaived)
 * & Audit Log in the Quick Collect modal.
 *
 * The owner rule: when a customer pays the FULL principal of a bill that
 * carries a late fee, the collector may forgive the fee with one tick in
 * Quick Collect. The waiver is recorded three ways, so it can never
 * become invisible or unrecoverable:
 *
 *   1. On the PAYMENT (this module's record shape): lateFeeWaived: true,
 *      waivedAmount (the fee that was on the bill, in rupees) and
 *      waivedLateFee — a reversal stamp capturing the bill's exact
 *      pre-waiver fee fields { month, lateFee, lateFeeAppliedAt,
 *      lateFeeReason }, mirroring the SISP-34 clearedWaada stamp. The
 *      stamp is data, not behaviour: voiding (payment-void-audit.js) or
 *      undoing (nav-quick-collect.js) the payment restores exactly this
 *      fee, and core's deletePayment refuses to delete a waiver payment
 *      whose fee has not been restored first.
 *   2. On the BILL: core's waiveLateFeeFromBill zeroes bill.lateFee and
 *      appends an audited amountHistory entry (type 'late_fee_waived').
 *      THAT is where the deduction lands — the allocation engine reads
 *      bill.lateFee, so the customer-visible balance drops by the fee
 *      exactly once, through the same shipped path as a profile waiver.
 *      (The engine's concession/referral subtraction is a separate,
 *      already-owned fix — this feature never touches it.)
 *   3. On the RECEIPT: buildPaymentReceipt reads the payment stamp and
 *      every layout (A4, thermal 58/80 HTML, PNG, ESC/POS, WhatsApp)
 *      prints a "Late Fee Waived: -PKR X" line. The waived fee is never
 *      a payment amount, so cash/method totals count only money that
 *      was actually received.
 *
 * This module imports nothing on purpose (the payment-void-audit.js
 * precedent), so core.js can import its reader/sanitizer without a
 * module cycle. lateFeeWaiverOf below is the single sanitization point:
 * a partial or corrupt waiver record reads as NO waiver, never as a
 * partial one — mirroring core's prepayTermsOf rule, so a damaged
 * record can never mint a fee restoration or a receipt line.
 *
 * Money is handled in integer cents at the planning boundary; the
 * stored waivedAmount is rupees rounded to cents, like every other
 * payment field core sanitizes.
 *
 * Tests use synthetic data only.
 */

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;


function asciiDigits(value) {
  return String(value)
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
      const code = ch.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    });
}
const stripBidi = (value) => String(value ?? '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
const safeGet = (obj, key) => { try { return obj?.[key]; } catch { return undefined; } };
const PLACEHOLDERS = new Set(['', '-', '—', 'unknown', 'tbd', 'n/a', 'na', 'null', 'undefined', 'none', 'نامعلوم', '?']);
const isPlaceholder = (value) => PLACEHOLDERS.has(stripBidi(value).trim().toLowerCase().replace(/\u0640/g, ''));
const canonicalId = (value) => asciiDigits(String(value ?? '')).trim().toLowerCase().replace(/\s+/g, '')
  .replace(/\d+/g, (run) => run.replace(/^0+(?=\d)/, ''));
function canonicalMonth(value) {
  if (typeof value !== 'string') return '';
  const m = /^(\d{4})-(\d{1,2})$/.exec(asciiDigits(value).trim());
  if (!m || Number(m[1]) < 1 || Number(m[2]) < 1 || Number(m[2]) > 12) return '';
  return `${m[1]}-${String(Number(m[2])).padStart(2, '0')}`;
}
function strictNumber(value) {
  // Grouping commas (western/lakh), fullwidth/Urdu digits and the
  // Arabic decimal separator read as written.
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const text = asciiDigits(value).replace(/\u066b/g, '.').replace(/\u066c/g, ',').trim();
  if (!/^-?(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?$/.test(text)) return null;
  const amount = Number(text.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}
function cleanText(value, cap) {
  if (typeof value !== 'string') return '';
  const cleaned = stripBidi(value).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, cap).trim();
  return isPlaceholder(cleaned) ? '' : cleaned;
}

function moneyOrNull(value) {
  const amount = strictNumber(value);
  if (amount === null || Math.abs(amount) > 1e12) return null;
  const cents = Math.round(amount * 100);
  return Number.isSafeInteger(cents) ? cents / 100 : null;
}
function validLocalMinute(value) {
  if (typeof value !== 'string') return '';
  const text = asciiDigits(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})?$/.exec(text);
  if (!m) return '';
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  const hour = Number(m[4]); const minute = Number(m[5]); const second = Number(m[6] || 0);
  if (year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return '';
  const offset = m[7];
  if (offset && offset !== 'Z') {
    const offHour = Number(offset.slice(1, 3)); const offMinute = Number(offset.slice(4, 6));
    if (offHour > 14 || offMinute > 59) return '';
  }
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day >= 1 && day <= days ? text : '';
}

// The planning boundary speaks integer cents already (the allocation
// engine's summary fields), so this only validates and rounds — it
// never rescales.
function centsOrNull(value) {
  const amount = strictNumber(value);
  if (amount === null || Math.abs(amount) > 1e14) return null;
  const cents = Math.round(amount);
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Backup amountHistory entries are validated against the strict
 * 'YYYY-MM-DDTHH:mm' local format (core's parseLocalDateTime), so every
 * timestamp this feature writes into amountHistory uses exactly that
 * shape — built from local wall-clock getters, like core's own
 * localDateTimeValue.
 */
export function formatLocalMinute(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * The reversal stamp a waiver payment carries: the bill's fee fields
 * exactly as they were before the waiver. Strictly shaped — a stamp
 * with a bad month, a non-positive fee or wrong-typed fields is not a
 * stamp at all (returns null), so a corrupt record can never steer a
 * restoration.
 */
export function sanitizeWaivedLateFeeStamp(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const month = canonicalMonth(safeGet(value, 'month'));
  if (!month) return null;
  const lateFee = moneyOrNull(safeGet(value, 'lateFee'));
  if (lateFee === null || lateFee <= 0) return null;
  let lateFeeAppliedAt = null;
  const rawAppliedAt = safeGet(value, 'lateFeeAppliedAt');
  if (rawAppliedAt !== null && rawAppliedAt !== undefined && rawAppliedAt !== '') {
    lateFeeAppliedAt = validLocalMinute(rawAppliedAt);
    if (!lateFeeAppliedAt) return null;
  }
  const lateFeeReason = cleanText(safeGet(value, 'lateFeeReason'), 100);
  return { month, lateFee, lateFeeAppliedAt, lateFeeReason };
}

/**
 * The single sanitization point for the waiver record shape. Returns
 * { waivedAmount, stamp } only for a complete, sane record:
 * lateFeeWaived === true, a positive waivedAmount (rupees) and a valid
 * reversal stamp. Anything partial or malformed reads as null — the
 * payment is then an ordinary payment everywhere (receipts, guards,
 * void), exactly like a legacy record.
 */
export function lateFeeWaiverOf(payment) {
  if (!payment || typeof payment !== 'object' || Array.isArray(payment)) return null;
  if (safeGet(payment, 'lateFeeWaived') !== true) return null;
  const waivedAmount = moneyOrNull(safeGet(payment, 'waivedAmount'));
  if (waivedAmount === null || waivedAmount <= 0) return null;
  const stamp = sanitizeWaivedLateFeeStamp(safeGet(payment, 'waivedLateFee'));
  if (!stamp) return null;
  if (Math.round(waivedAmount * 100) !== Math.round(stamp.lateFee * 100)) return null;
  return { waivedAmount, stamp };
}

/** Captures the reversal stamp from a bill that currently carries a fee. */
export function waivedLateFeeStampFor(bill) {
  if (!bill || typeof bill !== 'object') return null;
  return sanitizeWaivedLateFeeStamp({
    month: safeGet(bill, 'month'),
    lateFee: safeGet(bill, 'lateFee'),
    lateFeeAppliedAt: safeGet(bill, 'lateFeeAppliedAt') ?? null,
    lateFeeReason: safeGet(bill, 'lateFeeReason') ?? ''
  });
}

/**
 * The full-principal gate, in cents, from the allocation summary of the
 * target bill BEFORE the payment:
 *
 *   balanceDueCents — what the engine says is still owed on the bill
 *                     (null for an unpriced bill → never eligible);
 *   lateFeeCents    — the bill's late fee as the engine counted it.
 *
 * The fee still outstanding is min(fee, balance): money already
 * received may have covered part of the fee, and only the outstanding
 * part can still be waived. The principal still owed is the rest.
 * Eligible ⇔ a fee is outstanding AND the incoming payment covers the
 * full principal still owed. waivedAmountCents is the bill's whole
 * lateFee — the amount waiveLateFeeFromBill removes from the bill and
 * the amount the audit trail and receipt report.
 */
export function planLateFeeWaiver(input = {}) {
  const bill = safeGet(input, 'bill') ?? null;
  const balanceDueCents = safeGet(input, 'balanceDueCents') ?? null;
  const lateFeeCents = safeGet(input, 'lateFeeCents') ?? null;
  const paymentAmountCents = safeGet(input, 'paymentAmountCents') ?? null;
  if (!bill || typeof bill !== 'object' || Array.isArray(bill) || !canonicalMonth(safeGet(bill, 'month'))) return { eligible: false, reason: 'no-bill' };
  const feeCents = centsOrNull(lateFeeCents);
  if (feeCents === null || feeCents <= 0) return { eligible: false, reason: 'no-late-fee' };
  const rawBillFee = safeGet(bill, 'lateFee');
  if (rawBillFee !== null && rawBillFee !== undefined && rawBillFee !== '') {
    const billFee = moneyOrNull(rawBillFee);
    if (billFee === null || Math.round(billFee * 100) !== feeCents) return { eligible: false, reason: 'no-late-fee' };
  }
  const balanceCents = centsOrNull(balanceDueCents);
  if (balanceCents === null || balanceCents <= 0) return { eligible: false, reason: 'nothing-due' };
  const outstandingFeeCents = Math.min(feeCents, balanceCents);
  if (outstandingFeeCents <= 0) return { eligible: false, reason: 'nothing-due' };
  const principalDueCents = balanceCents - outstandingFeeCents;
  const paidCents = centsOrNull(paymentAmountCents);
  if (paidCents === null || paidCents <= 0 || paidCents < principalDueCents) {
    return { eligible: false, reason: 'partial-principal', principalDueCents, outstandingFeeCents, waivedAmountCents: feeCents, balanceDueCents: balanceCents };
  }
  return { eligible: true, reason: 'full-principal', principalDueCents, outstandingFeeCents, waivedAmountCents: feeCents, balanceDueCents: balanceCents };
}

/** Human-readable refusal for a waiver that fails the gate (modal + API). */
export function lateFeeWaiverRefusal(plan) {
  switch (safeGet(plan, 'reason')) {
    case 'no-bill':
      return 'Late fee waiver needs a saved bill for the selected month.';
    case 'no-late-fee':
      return 'This bill has no late fee to waive.';
    case 'nothing-due':
      return 'Nothing is due on this bill, so there is no late fee left to waive.';
    case 'partial-principal':
      return 'The late fee can only be waived when the full principal is paid.';
    default:
      return 'The late fee cannot be waived for this payment.';
  }
}

/**
 * Reverses a waiver on the bill its stamp names: restores the exact
 * pre-waiver fee fields and appends an audited amountHistory entry
 * (type 'late_fee_restored'). Used by the Quick Collect undo before the
 * payment is deleted (core's deletePayment refuses otherwise).
 *
 * Never clobbers: when the bill is missing, or a late fee is already
 * back on it (re-applied by the owner, or restored by an earlier
 * reversal), the state is returned unchanged — the same guard the
 * SISP-34 void applies to promise restoration. Pure: the input state
 * is never mutated.
 *
 * Returns { state, restored } so callers can report honestly.
 */
export function restoreWaivedLateFee(state, customerId, payment, { changedAt = null, note = 'Late fee restored (payment undone)' } = {}) {
  const waiver = lateFeeWaiverOf(payment);
  const customers = safeGet(state, 'customers');
  if (!waiver || !state || !Array.isArray(customers)) return { state, restored: false };
  // Canonical identity/month: C-001 finds C-1, an Urdu-digit bill
  // month finds its stamp. A junk or negative fee already on the
  // bill is never clobbered by a restoration.
  const customerIndex = customers.findIndex((c) => c && typeof c === 'object' && !Array.isArray(c)
    && canonicalId(safeGet(c, 'id')) === canonicalId(customerId) && Array.isArray(safeGet(c, 'bills')));
  const customer = customerIndex >= 0 ? customers[customerIndex] : null;
  const bills = customer ? safeGet(customer, 'bills') : [];
  const billIndex = customer ? bills.findIndex((b) => b && typeof b === 'object' && !Array.isArray(b)
    && canonicalMonth(safeGet(b, 'month')) === waiver.stamp.month) : -1;
  const bill = billIndex >= 0 ? bills[billIndex] : null;
  if (!customer || !bill) return { state, restored: false };
  const rawFee = safeGet(bill, 'lateFee');
  let previousLateFee = 0;
  if (rawFee !== null && rawFee !== undefined && rawFee !== '') {
    const parsedFee = moneyOrNull(rawFee);
    if (parsedFee === null || parsedFee !== 0) return { state, restored: false };
    previousLateFee = parsedFee;
  }
  const stamp = waiver.stamp;
  const rawHistory = safeGet(bill, 'amountHistory');
  const amountHistory = Array.isArray(rawHistory) ? [...rawHistory] : [];
  amountHistory.push({
    changedAt: validLocalMinute(changedAt) || formatLocalMinute(),
    type: 'late_fee_restored',
    previousLateFee,
    lateFee: stamp.lateFee,
    note: cleanText(note, 200) || 'Late fee restored (payment undone)'
  });
  const restoredBill = {
    ...bill,
    lateFee: stamp.lateFee,
    lateFeeAppliedAt: stamp.lateFeeAppliedAt,
    lateFeeReason: stamp.lateFeeReason,
    amountHistory
  };
  return {
    state: {
      ...state,
      customers: customers.map((c, ci) => ci !== customerIndex ? c : {
        ...c,
        bills: bills.map((b, bi) => bi !== billIndex ? b : restoredBill)
      })
    },
    restored: true
  };
}
