/* Plan 555: the ONE shared money format for receipt surfaces, and the
 * net arrears balance the receipt's "Baqi Rehta" row shows.
 *
 * The problem: four receipt formatters printed the same rupees
 * differently — HTML formatAmount (receipt.js) used toLocaleString()
 * with no locale and no fraction digits, PNG money() (png-receipt.js)
 * the same, split-tender formatAmount and the QC WhatsApp draft used
 * toLocaleString('en-PK') with default fractions, while formatPKR
 * (core.js) uses en-PK min-0/max-2 — so PKR 292.50 printed as
 * "PKR 292.5" on HTML/PNG/WhatsApp and "PKR 292.50" in the profile
 * draft, and a null package price printed as an invented "PKR 0".
 *
 * formatReceiptMoney is formatPKR's formatting (en-PK: whole rupees
 * print bare, fractional rupees keep two digits — 292.5 reads 292.50)
 * with a receipt-appropriate missing figure: null/undefined/empty/
 * non-finite renders as "—", never PKR 0. formatPKR itself is
 * untouched — it still returns 'Not set' for null, which is the
 * profile/draft convention, not a receipt figure.
 *
 * netArrearsBalanceRupees answers the other half of Plan 555: the
 * arrears block's "Baqi Rehta" must agree with the receipt's own
 * Balance Due field. buildArrearsBreakdown's stored balanceDue is
 * gross of every bill-field waiver (by house convention — the stored
 * shape is untouched), while buildPaymentReceipt nets them all into
 * balanceDueCents, so the receipt's own balance is the figure: when
 * balanceDueCents is known it IS the net balance, and the arrears row
 * shows it. When the balance is unknown (balanceDueCents null) the
 * fallback is the breakdown's gross minus all six bill-field waivers
 * — the SISP-30 display netting the thermal slip already did for five
 * of the six (concession, referral, deposit offset, credit transfer,
 * feeder-host credit), now including the polish #23 first-month tag —
 * clamped at 0. When neither figure exists there is no balance to
 * show, and the function returns null instead of a guessed zero.
 */

const RECEIPT_MONEY_WHOLE_FORMATTER = new Intl.NumberFormat('en-PK', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const RECEIPT_MONEY_FRACTION_FORMATTER = new Intl.NumberFormat('en-PK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});


// QC receipt JS batch: one plain-decimal reader for receipt figures.
// Boolean/array/hex/exponent values are not money (true is not PKR 1,
// '0x10' is not PKR 16); Urdu/Arabic digits and grouped text read as
// typed, exactly like the Quick Collect amount fields.
function receiptMoneyNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // Re-audit: fullwidth digits/grouping and the Urdu thousands
  // separator read as typed; bidi/invisible marks never ride along.
  // Re-audit 1955: currency words (Rs. / PKR / روپے), the Pakistani
  // /- notation, lakh grouping, the Arabic decimal separator, space
  // grouping and fullwidth signs read as typed; a placeholder after
  // a currency word and exponent spellings stay refused.
  const cleaned = value.trim()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u06f0-\u06f9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\uff10-\uff19]/g, (ch) => String(ch.charCodeAt(0) - 0xff10))
    .replace(/\u066c/g, ',')
    .replace(/\uff0c/g, ',')
    .replace(/\uff0e/g, '.')
    .replace(/\u066b/g, '.')
    .replace(/\uff0b/g, '+')
    .replace(/[\uff0d\u2212]/g, '-')
    .replace(/^(?:pkr|rs\.?|روپے)\s*/i, '')
    .replace(/\s*(?:pkr|rs\.?|روپے)$/i, '')
    .replace(/\/-$/, '')
    .replace(/\s+/g, '');
  if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3}|\d+)(?:\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(num) ? num : null;
}

// A receipt figure past safe cents is corrupt, never printed as an
// imprecise giant; a sub-cent figure is not a remaining balance.
function receiptMoneySafeRupees(value) {
  return value !== null && Math.abs(value * 100) <= Number.MAX_SAFE_INTEGER;
}
function receiptMoneyWholeCents(value) {
  return receiptMoneySafeRupees(value)
    && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

export function formatReceiptMoneyFigure(value) {
  const parsed = receiptMoneyNumber(value);
  if (!receiptMoneySafeRupees(parsed)) return '—';
  // Round to whole cents first: a sub-cent figure never prints 0.00.
  const rounded = Math.round(parsed * 100) / 100;
  const num = rounded === 0 ? 0 : rounded; // never PKR -0
  // Exactly formatPKR's rule (core.js): whole rupees print bare
  // (PKR 300), fractional rupees keep two digits (PKR 292.50) — a
  // min-0/max-2 formatter would drop the trailing zero (292.5).
  return (Number.isInteger(num) ? RECEIPT_MONEY_WHOLE_FORMATTER : RECEIPT_MONEY_FRACTION_FORMATTER).format(num);
}

export function formatReceiptMoney(value) {
  const figure = formatReceiptMoneyFigure(value);
  return figure === '—' ? '—' : `PKR ${figure}`;
}

// Plan 566: the canonical remaining figure, finite-guarded. The three
// receipt surfaces (success card, WhatsApp draft, PNG slip) used to
// read `payableRemaining ?? newTotalDues ?? newBalanceDue ?? 0` —
// but `??` catches missing fields, never non-finite ones: a NaN /
// Infinity first field rode straight through and poisoned the
// fallbacks (a NaN payableRemaining hid a finite newTotalDues 500;
// Infinity printed a "PKR —" row). First FINITE field wins,
// defaulting to 0 — the spec's guard-to-0. (T3: this claims settled
// for a hand-built non-finite receipt; the live flow is finite by
// construction, so the guard only ever fires on hand-built/test
// receipts.) A null/undefined field is skipped, like `??` skipped
// it; any other value is read through Number() and kept only when
// finite, so numeric strings keep the old chain's effective value.
function receiptMoneyField(record, field) {
  try { return record?.[field]; } catch { return undefined; }
}

export function firstFiniteRemainingPayable(receipt) {
  if (!receipt || typeof receipt !== 'object') return 0;
  for (const field of ['payableRemaining', 'newTotalDues', 'newBalanceDue']) {
    // Each money field is read on its own: a damaged getter on one
    // field never hides a later real figure.
    const raw = receiptMoneyField(receipt, field);
    if (raw === null || raw === undefined) continue;
    const value = receiptMoneyNumber(raw);
    // Blank/boolean/hex/array fields are skipped like missing ones,
    // and a negative, unsafe, or sub-cent remaining never hides a
    // later real figure.
    if (value !== null && value >= 0 && receiptMoneyWholeCents(value)) return value;
  }
  return 0;
}

// The six bill-field waivers buildPaymentReceipt nets into
// balanceDueCents (SISP-30 concession, SISP-40 referral credit,
// SISP-50 deposit offset, SISP-111 credit transfer, SISP-97
// feeder-host credit, polish #23 first-month tag).
const WAIVER_FIELDS = [
  'concessionAmount',
  'referralCreditAmount',
  'depositOffsetAmount',
  'creditTransferInAmount',
  'feederHostCreditAmount',
  'firstMonthWaivedAmount',
];

export function netArrearsBalanceRupees(receipt) {
  if (!receipt || typeof receipt !== 'object') return null;
  // Re-audit: stored cents may arrive as a plain digit string
  // (Urdu/fullwidth included); unsafe cents are unknown, not a
  // giant balance. A fractional cent still rounds (pinned).
  const cents = receiptMoneyNumber(receiptMoneyField(receipt, 'balanceDueCents'));
  if (cents !== null && Math.abs(cents) <= Number.MAX_SAFE_INTEGER) {
    return Math.max(0, Math.round(cents)) / 100;
  }
  const breakdown = receiptMoneyField(receipt, 'arrearsBreakdown');
  if (!breakdown || typeof breakdown !== 'object') return null;
  const gross = receiptMoneyNumber(receiptMoneyField(breakdown, 'balanceDue'));
  if (!receiptMoneySafeRupees(gross)) return null;
  let net = gross;
  for (const field of WAIVER_FIELDS) {
    // Waivers are read separately too, and an unsafe waiver is
    // ignored rather than zeroing a real balance.
    const waiver = receiptMoneyNumber(receiptMoneyField(receipt, field));
    if (waiver !== null && waiver > 0 && receiptMoneySafeRupees(waiver)) net -= waiver;
  }
  return Math.max(0, net);
}
