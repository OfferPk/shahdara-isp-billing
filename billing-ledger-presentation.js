// Billing & Ledger redesign (2026-11-11) — presentation-only helpers
// for the profile Billing & Ledger tab. Pure: no storage, no DOM, no
// network, no clock. The helpers decide WHAT the redesign shows; the
// renderers in app.js decide WHERE it goes.
//
// - Payment-method groups (§3): which form fields a method shows,
//   and which submitted values survive when the operator switches
//   method mid-form (a Cash payment never carries a stale TID from
//   an earlier Digital attempt, and vice versa).
// - Filtered history summary + type legend (§1): figures over the
//   already-filtered shown rows, using the same signed-movement rule
//   the monthly grouping uses (charges + refunds billed; payments,
//   advances and adjustments paid; overpayment credit moves nothing;
//   adjustment credit paid; voided moves nothing).
// - Short entry reference (§2): a receipt-shaped ref prints whole;
//   internal ids (UUIDs, the makeId shape) stay hidden.
//
// Settlement rule (binding, §2.7): per-row settlement is the running
// balance after that entry (fullHistoryRunningNote); account
// settlement is the last entry's running balance; bill settlement is
// derivedBillStatus. Never derive one from another.
import { isDigitalPaymentMethod } from './core.js';
import { FULL_HISTORY_TYPE_LABELS, fullHistoryRunningNote } from './full-history-list.js';
import { formatMonthlyGroupingAmount, historyMonthlyGroupingTotals } from './history-monthly-grouping.js';
import { formatReceiptDisplayNumber } from './receipt-sequence.js';

// A receipt-shaped reference: RCPT-<customer number>-<YYYYMM>-<seq>,
// the only entry reference the operator can read back. Anything
// else (UUIDs from makeId, blank, malformed) is an internal id.
const RECEIPT_REF_PATTERN = /^RCPT-\d+-\d{6}-\d+$/;

// Shared guards: Urdu/Arabic-Indic digits mean the same digits, and
// only a finite number or a plain integer string is cents — booleans
// (true -> 1 cent), hex strings ('0x10' -> 16) and Infinity read as 0.
function presentationDigits(value) {
  return String(value ?? '')
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

function presentationCents(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : 0;
  if (typeof value === 'string') {
    const normalized = presentationDigits(value).trim();
    return /^-?\d+$/.test(normalized) ? Number(normalized) : 0;
  }
  return 0;
}

const HISTORY_TYPES = ['charge', 'payment', 'advance', 'credit', 'refund', 'adjustment'];

// Entry type: case/padding variants mean the same type ('CHARGE' is a
// charge, not a payment); anything unknown reads as payment, the same
// rule the type class already documented.
function presentationType(entry) {
  const type = typeof entry?.type === 'string' ? entry.type.trim().toLowerCase() : '';
  return HISTORY_TYPES.includes(type) ? type : 'payment';
}

/** The form group a payment method belongs to: 'digital' for the
 *  wallet/bank methods, 'cash' for Cash, the four shop-cash methods,
 *  and a blank method (the form opens on the Cash group until a
 *  method is picked). */
export function paymentMethodGroup(method) {
  // Only a real method string can be digital; an object whose
  // toString() says 'JazzCash', a boolean or a number is not a method.
  return typeof method === 'string' && isDigitalPaymentMethod(method) ? 'digital' : 'cash';
}

/** True when the operator actually chose a cross-payer: a customer
 *  picked in the select, or a payer name typed in the text field.
 *  An untouched third-party group (blank select, blank name) rides
 *  nothing, whatever the method. */
export function paymentFormCrossPayerChosen(crossPayment) {
  if (!crossPayment || typeof crossPayment !== 'object' || Array.isArray(crossPayment)) return false;
  const id = crossPayment.payerCustomerId;
  const idChosen = (typeof id === 'string' && id.trim() !== '')
    || (typeof id === 'number' && Number.isFinite(id) && id > 0);
  const nameChosen = typeof crossPayment.payerName === 'string' && crossPayment.payerName.trim() !== '';
  return idChosen || nameChosen;
}

/**
 * Submit-time group filter (§3.3): drop the values whose group does
 * not match the chosen method, and drop an unchosen cross-payer
 * note. Hidden fields keep their DOM values while the operator
 * toggles (nothing is cleared on hide); the drop happens here, at
 * submit, so a mis-tap never loses a typed value and a saved payment
 * never carries a stale value from another group. The input object
 * is never mutated; fields that do not survive read as undefined,
 * the same "absent" shape addPayment already accepts. Always-visible
 * fields (amount, method, date, bill month, discount, category,
 * promise, Urdu note) always survive.
 */
export function filterPaymentFormFieldsForMethod(method, input) {
  // A non-object input (array/string) carries no form fields; spreading
  // it used to invent numeric keys on the submitted payment.
  const fields = input && typeof input === 'object' && !Array.isArray(input) ? { ...input } : {};
  const group = paymentMethodGroup(method);
  if (group === 'digital') {
    // A digital payment never carries Cash-group notes from an
    // earlier Cash attempt (paid-by, collected-by/place/mohalla,
    // large-cash approval — the validator needs none of it for a
    // non-cash method).
    fields.paidBy = undefined;
    fields.collectedBy = undefined;
    fields.collectionPlace = undefined;
    fields.collectionMohalla = undefined;
    fields.largeCashApproval = undefined;
  } else {
    // A cash payment never carries a TID, sender name/digits or
    // proof screenshot from an earlier Digital attempt.
    fields.transactionId = undefined;
    fields.senderTitle = undefined;
    fields.senderDigits = undefined;
    fields.screenshot = undefined;
  }
  if (!paymentFormCrossPayerChosen(fields.crossPayment)) {
    fields.crossPayment = undefined;
  }
  return fields;
}

// The owed wording, shared by the filtered summary and the legend:
// a negative still-owed is a credit month, never "Still owed -PKR X"
// (the same wording the monthly grouping table uses after §6.3).
export function historyOwedText(stillOwedCents) {
  const owed = presentationCents(stillOwedCents);
  if (owed >= 0) return `Still owed ${formatMonthlyGroupingAmount(owed)}`;
  return `Credit ${formatMonthlyGroupingAmount(-owed)}`;
}

/**
 * Filtered summary headline (§1.4): totals over the shown rows only
 * — "N entries · Billed PKR X · Paid PKR Y · Still owed PKR Z".
 * When nothing is filtered the shown rows ARE the full history, so
 * the line equals the monthly table's Totals footer by construction.
 * The first summary line (full-history account figure) is untouched;
 * this line is additive, below it.
 */
export function filteredHistorySummaryText(shown) {
  // Null / non-object rows are not entries: they neither count in the
  // headline nor move the totals.
  const list = (Array.isArray(shown) ? shown : [])
    .filter((entry) => entry && typeof entry === 'object');
  const totals = historyMonthlyGroupingTotals(list);
  const count = list.length === 1 ? '1 entry' : `${list.length} entries`;
  return `${count} · Billed ${formatMonthlyGroupingAmount(totals.billedCents)} · Paid ${formatMonthlyGroupingAmount(totals.paidCents)} · ${historyOwedText(totals.stillOwedCents)}`;
}

/**
 * Type + status legend (§1.5): the six type words with their counts
 * over the shown rows, in the list's own type order. A voided count
 * is appended only when > 0 — voided rows stay struck-through and
 * move nothing.
 */
export function historyTypeLegendText(shown) {
  const list = Array.isArray(shown) ? shown : [];
  const counts = {};
  let voided = 0;
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const type = presentationType(entry);
    counts[type] = (counts[type] ?? 0) + 1;
    if (entry.voided === true) voided += 1;
  }
  const parts = HISTORY_TYPES.map(
    (type) => `${FULL_HISTORY_TYPE_LABELS[type]} ${counts[type] ?? 0}`,
  );
  if (voided > 0) parts.push(`Voided: ${voided} — shown struck-through, moves nothing`);
  return parts.join(' · ');
}

/**
 * Short entry reference (§2.3): a receipt-shaped ref prints whole;
 * an internal id prints nothing. A payment entry carrying the global
 * sequence shows it as #NNNN — the Ref slot takes the sequence
 * directly, so the RCPT pattern below needs no change. The annotation
 * key ({type}:{ref}) and the receipt-number search already use the
 * same ref, so the rule stays in one place.
 */
export function historyEntryShortRef(entry) {
  if (entry && Number.isSafeInteger(entry.receiptSequence) && entry.receiptSequence > 0) {
    return formatReceiptDisplayNumber(entry);
  }
  // A ref typed back in lowercase or Urdu digits is the same receipt;
  // it prints in the canonical RCPT-... ASCII shape.
  const ref = presentationDigits(typeof entry?.ref === 'string' ? entry.ref : '')
    .trim().toUpperCase();
  return RECEIPT_REF_PATTERN.test(ref) ? ref : '';
}

/** The running-balance note for one entry, for the annotation
 *  form's option text (§7.2): the same note the list row already
 *  carries ("Settled" / "Still owed PKR X" / "Credit PKR X"), so
 *  two same-amount entries tell apart. */
export function historyEntryRunningNoteText(entry) {
  return fullHistoryRunningNote(presentationCents(entry?.runningBalanceCents));
}

/** The type class for one history row (§2.1): the left border and
 *  type word take the type's token colour in CSS. Unknown types
 *  read as payment. */
export function historyEntryTypeClass(entry) {
  return `hist-type-${presentationType(entry)}`;
}
