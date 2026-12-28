// Advance payments (owner feature, 2026-10-29): record money a customer
// pays BEFORE the bill it belongs to — the real case is a customer whose
// October bill is already Paid sending November's money on 29 October.
// The payment must be recorded NOW and stay clearly tagged as advance, so
// it adjusts against the next generated bill.
//
// This module deliberately builds NO parallel credit system. The SISP-2
// allocation engine in core.js already turns any receipt beyond a bill's
// balance into pending credit and carries it forward into later generated
// bills (calculatePaymentAllocations: excess -> pendingCreditCents ->
// carry-forward), and the billing-cycle engine reads exactly that figure
// as advanceCredit (arrearsAndAdvance in billing-cycle.js). What was
// missing was the explicit, tagged path: this module records the tagged
// payment (kind: 'advance') through the same addPayment pipeline, so
// receipts, Transactions, the SISP-33 FIFO and SISP-34 void all keep
// working on it exactly like any other payment — and the operator entry
// points (profile payment form, Quick Collect) refuse an UNTAGGED
// payment against an already-paid bill via normalPaymentBlockReason
// below, directing the operator here instead. The engine itself keeps
// its long-standing excess-recording semantics (method totals count
// actual receipts; SISP-43 settles charges after a bill is paid), so the
// guard lives at the entry points, never inside addPayment.
//
// Month targeting (2026-10-29, the SISP-61 core): the operator also
// marks WHICH month the advance is for (targetMonth on the record).
// The engine reserves a targeted credit for its month — it adjusts
// automatically the moment that month's bill exists (bills are
// generated on the 5th in the owner's routine, and allocations are
// computed live, so there is nothing extra to run or click). This is
// an offline PWA: no code runs while the app is closed, so the
// "auto-adjust on the 5th" is exactly this derived-allocation truth,
// never a scheduler.
//
// Tests use synthetic data only; no customer, bill or payment data is
// ever fabricated here.
import { addPayment, calculatePaymentAllocations, monthsForHistory, ADVANCE_PAYMENT_KIND, isAdvancePayment, advancePaymentTargetMonth, prepayTermsOf, findDuplicatePaymentReference } from './core.js';

export { ADVANCE_PAYMENT_KIND, isAdvancePayment, advancePaymentTargetMonth };

// Fix 15 (shared with advance-prepay.js): plain-decimal money only at
// the advance entry points. Urdu/Arabic-Indic digits fold to ASCII;
// hex ('0x10' -> 16), exponent, bool (true -> PKR 1) and array forms
// are refused here instead of being coerced by Number() inside core,
// and >2 decimal places is refused, never rounded into existence.
// Returns rupees as a number, or null when the value is not money.
export function parseAdvanceMoney(value, { allowZero = false } = {}) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) return null;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents)) return null;
    if (Math.abs(value * 100 - cents) > 1e-6) return null;
    return cents / 100;
  }
  if (typeof value !== 'string') return null;
  const folded = value.trim()
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
  if (!/^\d+(\.\d{1,2})?$/.test(folded)) return null;
  const cents = Math.round(Number(folded) * 100);
  if (!Number.isSafeInteger(cents) || (!allowZero && cents < 1)) return null;
  return cents / 100;
}

function shiftMonthKey(month, delta) {
  const [year, number] = String(month).split('-').map(Number);
  const index = year * 12 + number - 1 + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * The month an advance recorded today is FOR, by default: the month
 * after the current one — the owner's case (paying on 29 October, the
 * money is November's). 'YYYY-MM' in the app's own month convention
 * (monthsForHistory's first entry is the current billing month).
 */
export function defaultAdvanceTargetMonth(referenceDate = new Date()) {
  return shiftMonthKey(monthsForHistory(referenceDate)[0], 1);
}

// Chief order 2026-12-28: Quick Collect billing-month auto-detect.
// The cutoff day from which a settled customer's payment is plainly
// next month's money (28 December payment counts in January). The
// rule, in order — money safety first, the calendar second:
//   1. An open bill for the payment month or earlier wins: the
//      oldest due is settled first, even on/after the cutoff (a
//      28 December payment against an unpaid December bill is
//      December's money, never silently January's).
//   2. An open future bill (already generated) is the month.
//   3. Non-bill dues only (manual baqaya / ticket / boost charges):
//      the payment month itself — charges are not next month's bill.
//   4. Nothing due: the money can only be advance for the next
//      month, on/after the cutoff by the owner's rule and before it
//      as an early advance (the long-standing advance default).
// The operator can always override the detected month manually; this
// helper only chooses the starting point and names its reason.
export const BILLING_MONTH_CUTOFF_DAY = 28;

export function detectBillingMonth({ paymentDate = '', earliestUnpaidMonth = null, hasNonBillDues = false } = {}, referenceDate = new Date()) {
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(String(paymentDate ?? ''))
    ? String(paymentDate)
    : monthsForHistory(referenceDate)[0] + '-01';
  const payMonth = dateText.slice(0, 7);
  const day = Number(dateText.slice(8, 10)) || 1;
  const unpaid = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(earliestUnpaidMonth ?? ''))
    ? String(earliestUnpaidMonth) : null;
  if (unpaid && unpaid <= payMonth) {
    return { month: unpaid, kind: 'due', reason: unpaid === payMonth ? 'current-due' : 'oldest-due', cutoffDay: BILLING_MONTH_CUTOFF_DAY };
  }
  if (unpaid && unpaid > payMonth) {
    return { month: unpaid, kind: 'advance', reason: 'future-bill', cutoffDay: BILLING_MONTH_CUTOFF_DAY };
  }
  if (hasNonBillDues === true) {
    return { month: payMonth, kind: 'due', reason: 'charges-only', cutoffDay: BILLING_MONTH_CUTOFF_DAY };
  }
  return {
    month: shiftMonthKey(payMonth, 1),
    kind: 'advance',
    reason: day >= BILLING_MONTH_CUTOFF_DAY ? 'month-end' : 'settled-advance',
    cutoffDay: BILLING_MONTH_CUTOFF_DAY
  };
}

// Chief 2026-12-28 (receipt wazahat): jab bakaya zero ho aur payment
// advance ho to woh agle mahine ka bill hai — receipt billing month,
// dues aur next due date teeno isi ek logic se. The latest month a
// customer's non-voided advance payments are FOR; the next due month
// is the month after it (January advance paid 28 Dec -> next due in
// February, never 5 January). Null when no targeted advance exists.
export function latestAdvanceTargetMonth(customer) {
  let latest = null;
  for (const bill of Array.isArray(customer?.bills) ? customer.bills : []) {
    for (const payment of Array.isArray(bill?.payments) ? bill.payments : []) {
      if (payment?.voided === true) continue;
      const target = advancePaymentTargetMonth(payment);
      if (target && (!latest || target > latest)) latest = target;
    }
  }
  return latest;
}

export function nextDueMonthAfterAdvance(customer, fallbackMonth) {
  const latest = latestAdvanceTargetMonth(customer);
  if (!latest) return fallbackMonth;
  const after = shiftMonthKey(latest, 1);
  return after > fallbackMonth ? after : fallbackMonth;
}

/**
 * The target months the advance entry points offer: the current month
 * first, then the following months (spanMonths entries in total). The
 * operator can always move the pre-selected default (next month) to
 * the current month or a later one; past months are never offered —
 * money cannot be marked for a month that has already closed.
 *
 * @returns {string[]} ascending 'YYYY-MM' month keys.
 */
export function advanceTargetMonthOptions(referenceDate = new Date(), spanMonths = 6) {
  const current = monthsForHistory(referenceDate)[0];
  // Fix 13: span is a plain count — Urdu digits count, but bool/hex/
  // array coercion (true -> 1 option, '0x3' -> 3) falls back to 6.
  const spanText = typeof spanMonths === 'string'
    ? spanMonths.trim().replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0)).replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    : spanMonths;
  const spanNumber = typeof spanText === 'number' || (typeof spanText === 'string' && /^\d+$/.test(spanText))
    ? Number(spanText) : NaN;
  const span = Number.isFinite(spanNumber) ? Math.max(1, Math.min(12, Math.trunc(spanNumber))) : 6;
  return Array.from({ length: span }, (_, i) => shiftMonthKey(current, i));
}

/**
 * The customer's current advance balance, in cents: the unapplied credit
 * the allocation engine is holding for future bills. This is the single
 * source for the profile "Unused advance credit" figure — the same sum
 * the billing cycle will consume as advanceCredit on the next cycle.
 */
export function advanceBalanceCents(state, customerId, allocations = null) {
  if (!state || !Array.isArray(state.customers)) return 0;
  // Fix 12: a malformed caller-supplied allocation map is recomputed
  // from state, and damaged rows (null, negative, NaN, string/bool
  // cents) never throw or corrupt the balance figure.
  const allocs = allocations && allocations.byPaymentId instanceof Map
    ? allocations : calculatePaymentAllocations(state);
  let total = 0;
  for (const row of allocs.byPaymentId.values()) {
    if (!row || row.customerId !== customerId) continue;
    if (Number.isSafeInteger(row.unappliedCreditCents) && row.unappliedCreditCents > 0) {
      total += row.unappliedCreditCents;
      if (!Number.isSafeInteger(total)) return Number.MAX_SAFE_INTEGER;
    }
  }
  return total;
}

/** The customer's current advance balance in rupees (see above). */
export function advanceBalance(state, customerId) {
  return advanceBalanceCents(state, customerId) / 100;
}

/**
 * SISP-194: the advance-credit figures ONE payment receipt must print —
 * "Advance Credit Applied: X • Remaining Advance Balance: Y" — or null
 * when the receipt involves no advance money at all (the caller then
 * renders nothing, so ordinary receipts stay byte-identical).
 *
 * Which receipts qualify (the trigger): the payment is itself an
 * advance-tagged payment (PR #488 lineage — recorded with this
 * payment), OR advance credit was applied to the bill this payment
 * settles (consumed by this bill). Two exclusions, both deliberate:
 *  - SISP-61 prepay payments: a prepay IS an advance-kind record (its
 *    terms ride a targeted advance), but its receipt already prints its
 *    own gross / discount / cash lines — the advance line must never
 *    double-print there. A later bill that spends pool credit a prepay
 *    funded still shows the line (see "applied" below): the pool is
 *    one engine pool, the same one advanceBalanceCents reports.
 *  - Voided payments (SISP-34): the engine excludes them from
 *    allocations entirely, so a voided advance contributes nothing and
 *    its receipt shows no credit line.
 *
 * The figures are the engine's own, never a parallel computation:
 *  - applied: when the bill consumed credit, the bill summary's
 *    creditAppliedCents — the allocation engine's attribution of
 *    pending credit to this bill (the same figure buildPaymentReceipt
 *    already reads as the receipt's carry-in). When the bill consumed
 *    none and the payment is advance-tagged, the credit THIS payment
 *    generated: its allocation ledger's excessCents (the bill portion
 *    left after same-month settlement, forwarded into the pool).
 *  - remaining: the advance balance still held for the customer AFTER
 *    this payment, point-in-time — NOT today's balance when an old
 *    receipt is reprinted. Derived the honest way: a scoped re-run of
 *    the allocation engine over a truncated ledger (bills before this
 *    bill's month whole; this bill's payments cut at this payment in
 *    the engine's own date/id processing order; later bills dropped),
 *    read back through advanceBalanceCents, so the figure can never
 *    disagree with the engine or with the profile advance balance as
 *    it stood at that moment.
 *
 * Amounts are returned in cents (exact) and rupees (receipt-model
 * convention). Pure: the customer record is never mutated.
 */
export function advanceCreditForReceipt(customer, bill, payment) {
  if (!customer || !bill || !payment) return null;
  if (payment.voided === true) return null;
  if (prepayTermsOf(payment)) return null;
  const allocations = calculatePaymentAllocations({ customers: [customer] });
  const summary = allocations.forMonth(customer.id, bill.month);
  const creditAppliedCents = Math.max(0, Number(summary?.creditAppliedCents) || 0);
  if (!isAdvancePayment(payment) && creditAppliedCents <= 0) return null;

  const bills = Array.isArray(customer.bills) ? customer.bills : [];
  const matchingBill = bills.find(row => row === bill || (row?.id && bill.id && row.id === bill.id)) ?? bill;
  const engineOrder = (a, b) => String(a?.date ?? '').localeCompare(String(b?.date ?? ''))
    || String(a?.id ?? '').localeCompare(String(b?.id ?? ''));
  const livePayments = (Array.isArray(matchingBill.payments) ? matchingBill.payments : [])
    .filter(row => row?.voided !== true)
    .sort(engineOrder);
  const selectedIndex = livePayments.findIndex(row => row === payment
    || (row?.id && payment.id && row.id === payment.id));
  const scopedBill = selectedIndex >= 0
    ? { ...matchingBill, payments: livePayments.slice(0, selectedIndex + 1) }
    : matchingBill;
  const scopedCustomer = {
    ...customer,
    bills: [...bills.filter(row => String(row?.month ?? '') < String(bill.month ?? '')), scopedBill]
  };
  const scopedAllocations = calculatePaymentAllocations({ customers: [scopedCustomer] });
  // Fix 12 (cont.): receipt credit figures are never negative, whatever a
  // damaged ledger row claims.
  const remainingCents = Math.max(0, advanceBalanceCents({ customers: [scopedCustomer] }, customer.id, scopedAllocations));
  const ledger = scopedAllocations.byPaymentId.get(payment.id);
  const generatedCents = Math.max(0, Number(ledger?.excessCents) || 0);
  const appliedCents = creditAppliedCents > 0 ? creditAppliedCents : generatedCents;
  const toAmount = (value) => Number((value / 100).toFixed(2));
  return {
    appliedCents,
    remainingCents,
    applied: toAmount(appliedCents),
    remaining: toAmount(remainingCents)
  };
}

/**
 * The owner-rule guard for the NORMAL payment paths: returns 'fully-paid'
 * when recording an ordinary (untagged) payment for `month` would
 * double-record against a bill that is already fully paid — its priced
 * allocation balance is zero — and null when the payment may proceed.
 * Unpriced bills (balance unknown: the receipt is held as credit, the
 * long-standing advance-before-pricing behaviour) and months with no
 * bill yet are never blocked. The tagged advance path is the explicit
 * exception and never consults this guard. Pure; shared by the profile
 * payment form and the Quick Collect sheet so both enforce one rule.
 */
export function normalPaymentBlockReason(state, customerId, month) {
  // Fix 14: damaged state shapes read as "no block", never a throw on
  // the Quick Collect / profile payment paths.
  if (!state || !Array.isArray(state.customers)) return null;
  const customer = state.customers.find(c => c && c.id === customerId);
  if (!customer || !Array.isArray(customer.bills)) return null;
  const bill = customer.bills.find(b => b && b.month === month);
  if (!bill) return null;
  const summary = calculatePaymentAllocations(state).forMonth(customerId, month);
  if (summary && Number.isFinite(summary.balanceDueCents) && summary.balanceDueCents <= 0) return 'fully-paid';
  return null;
}

/**
 * Records an advance payment for a customer through the existing payment
 * pipeline. The payment is attached to the CURRENT billing month (the
 * month shown in the profile's Current Billing section): the engine first
 * settles any balance still due on that month, and the remainder becomes
 * advance credit for the next generated bill — the engine's real FIFO
 * semantics, pinned by tests.
 *
 * fields: { amount, date, method, paidBy?, note?, transactionId?,
 *           referenceOverrideReason?, screenshot?, targetMonth? } —
 * validated by core's validatePayment via addPayment, with the advance
 * tag forced here so a caller can never record an "advance" that lands
 * untagged. targetMonth is the month the money is FOR (advance month
 * targeting): validatePayment keeps it only as a strictly valid
 * 'YYYY-MM' on the tagged record, and the allocation engine reserves
 * the credit for that month (see advancePaymentTargetMonth in core).
 *
 * @returns {{ nextState: Object, payment: Object, month: string }}
 */
export function recordAdvancePayment(state, customerId, fields = {}, referenceDate = new Date()) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    throw new Error('Enter the advance payment details.');
  }
  const amount = parseAdvanceMoney(fields.amount);
  if (amount === null) throw new Error('Amount must be greater than zero.');
  const cleanFields = { ...fields, amount };
  if (fields.discount !== undefined && fields.discount !== null && fields.discount !== '') {
    const discount = parseAdvanceMoney(fields.discount, { allowZero: true });
    if (discount === null) throw new Error('Discount must be a plain amount.');
    cleanFields.discount = discount;
  }
  // Fix 16: double submit with the same transaction reference is one
  // transfer, not two advances. A voided original does not block
  // re-recording (undo consistency — core's finder skips voided), and
  // an explicit override reason is the operator's confirmed repeat.
  const reference = fields.transactionId ?? fields.reference;
  const override = typeof fields.referenceOverrideReason === 'string' && fields.referenceOverrideReason.trim() !== '';
  if (reference && !override && findDuplicatePaymentReference(state, reference)) {
    throw new Error('This transaction reference is already recorded. Check for a duplicate advance.');
  }
  const month = monthsForHistory(referenceDate)[0];
  const before = Array.isArray(state?.customers) ? state.customers.find(c => c && c.id === customerId) : null;
  const beforeBill = Array.isArray(before?.bills) ? before.bills.find(b => b && b.month === month) : null;
  const beforeCount = Array.isArray(beforeBill?.payments) ? beforeBill.payments.length : 0;
  const nextState = addPayment(state, customerId, month, { ...cleanFields, kind: ADVANCE_PAYMENT_KIND }, referenceDate);
  const customer = nextState.customers.find(c => c.id === customerId);
  const bill = customer?.bills?.find(b => b.month === month);
  const payments = Array.isArray(bill?.payments) ? bill.payments : [];
  // Fix 16 (cont.): addPayment appends — the recorded payment is the new last
  // row. Identifying it by "id not seen before" threw AFTER recording
  // when an existing row already carried the same id, leaving money
  // recorded with no receipt/undo handle returned.
  const payment = payments.length > beforeCount ? payments[payments.length - 1] : null;
  if (!payment) throw new Error('Advance payment was not recorded.');
  return { nextState, payment, month };
}
