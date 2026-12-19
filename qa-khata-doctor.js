// SISP-36: Offline Data Integrity Doctor & Cross-Ledger Reconciliation Check
// ("Khata Doctor" — ڈیٹا ڈاکٹر اور کھاتہ آڈٹ ٹول).
//
// Problem: the ledger lives only in this browser. Balances are always
// derived, never stored, so a silently corrupted record (a bill amount
// edited outside the audited flows, a kist plan counter out of range, a
// payment pointing at a settlement that no longer exists, a NaN that
// slipped into a money field) changes what a customer "owes" with no
// warning anywhere. The Khata Doctor is the offline audit that catches
// that: one click recomputes every customer's pending balance from the
// raw ledger entries and cross-checks the independent records that are
// supposed to agree with each other.
//
// The ledger-derived balance follows the spec formula per customer,
// applied bill by bill in month order with the app's own semantics:
//   pendingBalance = Sum(Bills + Kists) - Sum(Valid Payments) - Sum(Concessions) - Sum(Referral Credits) - Sum(Feeder Host Credits) - Sum(Deposit Offsets) - Sum(Bad-Debt Write-Offs)
// where a bill's charge is dueAmount (which already includes its kist
// lines) + lateFee + shiftingFee, concessions reduce that bill's charge,
// a SISP-40 referral credit (bill.referralCreditAmount) reduces it the
// same way (capped at the post-concession due), a SISP-50
// disconnection deposit offset (bill.depositOffsetAmount) reduces what
// remains, as does a SISP-111 cross-customer credit
// transfer stamped on the bill (bill.creditTransferInAmount), while
// credit a customer transferred OUT to another customer
// (bill.creditTransferOut stamps) leaves the carried-credit pool at
// its source bill so it can never be counted twice, and a SISP-64 bad-debt write-off
// (bill.badDebtWriteOffAmount) stamped on a churned customer's bill
// reduces it the same way,
// payment discounts count as payment-side reductions, excess payment on
// one bill carries forward as credit to later bills only, and VOIDED
// payments (SISP-34) are never valid payments — they are excluded from
// every sum here, exactly like core.js recordedAmount / allocations do.
//
// Cross-checks (each against an INDEPENDENT record, never the same
// number compared with itself):
//   * Cached balance: Auto-Repair stores the last verified balance per
//     customer in sisp_khata_doctor_v1 (see backup-store.js) together
//     with a fingerprint of the ledger it was derived from. While the
//     fingerprint still matches, a cached balance that differs from the
//     ledger-derived balance is a warning — something rewrote the cache
//     or the derivation inputs without touching the ledger. When the
//     fingerprint differs, the ledger legitimately moved since the last
//     verification and the cache is simply stale (repaired by re-running
//     Auto-Repair, which re-baselines it — never a warning).
//   * Bill provenance: a priced bill with a priceSnapshot must satisfy
//     dueAmount === priceSnapshot + manual-correction deltas + kistTotal.
//     The audited flows (cycle, saveBillMonth, kist adoption) preserve
//     this identity; a silent edit breaks it.
//   * Settlement references: every payment.settlementIds entry must
//     exist in sisp_shop_settlements_v1, and a payment's settled amount
//     can never exceed the payment itself.
//   * Kist plans: 0 <= monthsPaid <= monthsBilled <= totalMonths on the
//     RAW stored plan, and every billed kist line must reference a plan
//     that exists on the customer.
//   * Void log: every voided payment must have its record in
//     sisp_voided_payments_v1, and every void record must point at a
//     payment that is actually voided.
//   * NaN scan: no money/count field the doctor reads may be NaN or
//     non-finite (an empty/null dueAmount is the legitimate "unpriced"
//     marker, not a NaN).
//
// READ-ONLY: runKhataDoctor never mutates its input. The only writes in
// this feature happen inside repairKhataDoctor, which the UI calls ONLY
// from the explicit Auto-Repair button and ONLY after a storage-safety
// snapshot (PR #459 Layer A) has been saved. Repair fixes only what is
// deterministic: NaN money fields are zeroed (a NaN dueAmount becomes
// the unpriced marker null), out-of-range plan counters are clamped via
// installment-plan.js's own sanitizer, and the cached balances are
// rewritten from the exact ledger-derived values. Anything the doctor
// cannot prove (a broken bill provenance, a dangling settlement
// reference) is reported, never guessed at or rewritten.
//
// Tests use synthetic data only; no customer, bill or payment data is
// ever fabricated here.

import { canonicalize, crc32Hex } from './backup-health.js';
import { billKistTotal, sanitizeInstallmentPlan } from './installment-plan.js';
import { isZeroPricedBill, paymentAddonChargeCents, paymentManualBaqayaCents, paymentTicketChargeCents, prepayTermsOf } from './core.js';


export const KHATA_DOCTOR_VERSION = 1;

// Damaged-row guards (dues khata/revenue/notes batch): money may be
// stored as Urdu/Arabic digits or with thousands commas, a placeholder
// ('Not set') is the unset marker rather than corrupt money, and a
// boolean is never a rupee amount. Urdu joining marks are untouched.
const foldDigits = (value) => String(value)
  .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
  .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
const PLACEHOLDER_RE = /^(not set|n\/a|none|null|undefined|-+)$/i;
function moneyNumber(value) {
  if (typeof value === 'boolean' || value === null || value === undefined) return NaN;
  if (typeof value === 'string') {
    const clean = foldDigits(value).replace(/[,\u066C\s]/g, '');
    if (!clean || PLACEHOLDER_RE.test(clean)) return NaN;
    return Number(clean);
  }
  return Number(value);
}
const cents = (value) => {
  const amount = moneyNumber(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
};
const centsNonNeg = (value) => Math.max(0, cents(value));
const rupees = (value) => Math.round((Number(value) || 0) * 100) / 100;
const canonicalId = (value) => {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const clean = foldDigits(value).trim();
  return clean && !PLACEHOLDER_RE.test(clean) ? clean : null;
};
// Voided in every stored spelling; 'false'/'no'/'0' stay live.
const isVoidedPayment = (payment) => payment?.voided === true || payment?.voided === 1
  || (typeof payment?.voided === 'string' && /^(true|yes|voided|1)$/i.test(payment.voided.trim()));
const billsOfCustomer = (customer) => (Array.isArray(customer?.bills) ? customer.bills : []).filter(Boolean);
const paymentsOfBill = (bill) => (Array.isArray(bill?.payments) ? bill.payments : []).filter(Boolean);
const counterNumber = (value) => (typeof value === 'boolean' ? NaN : moneyNumber(value));
function planRangeBroken(plan) {
  const totalMonths = counterNumber(plan?.totalMonths);
  const monthsBilled = counterNumber(plan?.monthsBilled);
  const monthsPaid = counterNumber(plan?.monthsPaid);
  return !Number.isFinite(totalMonths) || totalMonths < 1
    || !Number.isFinite(monthsBilled) || !Number.isFinite(monthsPaid)
    || !Number.isInteger(totalMonths) || !Number.isInteger(monthsBilled) || !Number.isInteger(monthsPaid)
    || monthsPaid < 0 || monthsBilled < 0 || monthsPaid > monthsBilled || monthsBilled > totalMonths;
}

// A stored money field is "corrupt" when it carries a value that is
// neither empty/placeholder (the legitimate unset marker) nor a finite
// number. Urdu-digit and comma amounts are readable money, not corrupt.
function isCorruptMoney(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string' && (!value.trim() || PLACEHOLDER_RE.test(value.trim()))) return false;
  return !Number.isFinite(moneyNumber(value));
}

function isPricedBill(bill) {
  // Sharafat 18: mirror the engine — a flagged zero bill is priced,
  // so the Doctor's ledger balance agrees with the allocation engine
  // (its payments settle the bill instead of floating as credit).
  if (isZeroPricedBill(bill)) return true;
  const amount = moneyNumber(bill?.dueAmount);
  return Number.isFinite(amount) && amount > 0;
}

const validPaymentsOf = (bill) => paymentsOfBill(bill)
  .filter((payment) => !isVoidedPayment(payment))
  .sort((a, b) => String(a?.date ?? '').localeCompare(String(b?.date ?? '')) || String(a?.id ?? '').localeCompare(String(b?.id ?? '')));

/**
 * Ledger-derived pending balance for one customer, in cents, following
 * the spec formula with the app's allocation semantics (see header).
 * Also returns the component sums so the report can show its working.
 */
export function computeLedgerBalance(customer) {
  const bills = billsOfCustomer(customer).sort((a, b) => foldDigits(a.month ?? '').localeCompare(foldDigits(b.month ?? '')));
  const seenPaymentIds = new Set();
  let balanceCents = 0;
  let chargesCents = 0;
  let paymentsCents = 0;
  let discountsCents = 0;
  let concessionsCents = 0;
  let referralCreditsCents = 0;
  let feederHostCreditsCents = 0;
  let depositOffsetsCents = 0;
  let creditTransfersInCents = 0;
  let creditTransfersOutCents = 0;
  let badDebtWriteOffsCents = 0;
  let creditCents = 0;
  // SISP-111: the carried-credit amount this bill's transfer-out
  // stamps actually remove from the pool. The engine deducts each
  // stamp from the exact source payment's pending entry; this scalar
  // pool reaches the same total by deducting the stamps of a bill
  // right after that bill's own credit has been added, clamped so
  // the pool never goes negative on edited data.
  const applyTransferOutStamps = (bill) => {
    const stamped = (Array.isArray(bill?.creditTransferOut) ? bill.creditTransferOut : [])
      .reduce((sum, item) => sum + centsNonNeg(item?.amount || 0), 0);
    if (!(stamped > 0)) return;
    const applied = Math.min(stamped, creditCents);
    creditTransfersOutCents += applied;
    creditCents -= applied;
  };
  for (const bill of bills) {
    // A payment id stored twice (same bill or across months) is one
    // receipt, counted once at its first occurrence.
    const payments = validPaymentsOf(bill).filter((payment) => {
      const id = canonicalId(payment?.id);
      if (!id) return true;
      if (seenPaymentIds.has(id)) return false;
      seenPaymentIds.add(id);
      return true;
    });
    if (!isPricedBill(bill)) {
      // Unpriced bill: nothing can be applied yet, so every valid receipt
      // is unused credit carried forward (core.js allocation rule) —
      // except a receipt's SISP-43 ticket-charge portion, which the
      // tickets consumed and which never becomes credit.
      // SISP-61: a prepay's upfront discount is coverage, not a
      // discount on any bill — on an unpriced bill it is unused credit
      // in full, exactly like the engine's rule.
      creditCents += payments.reduce((sum, payment) => sum + Math.max(0, centsNonNeg(payment.amount) - paymentTicketChargeCents(payment) - paymentAddonChargeCents(payment) - paymentManualBaqayaCents(payment)) + (prepayTermsOf(payment) ? centsNonNeg(payment.discount || 0) : 0), 0);
      applyTransferOutStamps(bill);

      continue;
    }
    const chargeCents = centsNonNeg(bill.dueAmount) + centsNonNeg(bill.lateFee || 0) + centsNonNeg(bill.shiftingFee || 0);
    const concessionCents = Math.min(centsNonNeg(bill.concessionAmount || 0), chargeCents);
    chargesCents += chargeCents;
    concessionsCents += concessionCents;
    let dueCents = Math.max(0, chargeCents - concessionCents);
    // FU1b: a SISP-40 referral credit waives part of the bill exactly
    // like a concession — the cycle stamps referralCreditAmount
    // without rewriting dueAmount, and the allocation engine subtracts
    // it — capped here at the post-concession due so stacked waivers
    // can never take the bill below zero.
    const referralCreditCents = Math.min(centsNonNeg(bill.referralCreditAmount || 0), dueCents);
    referralCreditsCents += referralCreditCents;
    dueCents -= referralCreditCents;
    // SISP-97 (folded into the FU1b merge): a feeder-host bijli credit
    // waives part of the bill exactly like a referral credit — the
    // cycle stamps feederHostCreditAmount without rewriting dueAmount
    // and the allocation engine subtracts it — capped here at the
    // remaining due so stacked waivers can never take the bill below
    // zero.
    const feederHostCreditCents = Math.min(centsNonNeg(bill.feederHostCreditAmount || 0), dueCents);
    feederHostCreditsCents += feederHostCreditCents;
    dueCents -= feederHostCreditCents;
    // SISP-50: a disconnection deposit offset waives part of the bill
    // exactly like a concession (clamped so it can never take the bill
    // below zero after the concession).
    const depositOffsetCents = Math.min(centsNonNeg(bill.depositOffsetAmount || 0), dueCents);
    depositOffsetsCents += depositOffsetCents;
    dueCents -= depositOffsetCents;
    // SISP-111: a cross-customer credit transfer stamped on this bill
    // satisfies part of the due exactly like a deposit offset
    // (clamped so it can never take the bill below zero after the
    // offset) — the engine's allocation rule, mirrored.
    const creditTransferInCents = Math.min(centsNonNeg(bill.creditTransferInAmount || 0), dueCents);
    creditTransfersInCents += creditTransferInCents;
    dueCents -= creditTransferInCents;
    // SISP-64: a bad-debt write-off waives what is left of the bill
    // exactly like a deposit offset (clamped so it can never take the
    // bill below zero after the offset above).
    const badDebtCents = Math.min(centsNonNeg(bill.badDebtWriteOffAmount || 0), dueCents);
    badDebtWriteOffsCents += badDebtCents;
    dueCents -= badDebtCents;
    const appliedCreditCents = Math.min(creditCents, dueCents);
    creditCents -= appliedCreditCents;
    dueCents -= appliedCreditCents;
    for (const payment of payments) {
      // SISP-61: a prepay's upfront discount never reduces this bill
      // and is never counted as a bill discount — the engine converts
      // it into advance coverage, so here it joins the carried credit
      // in full (after the cash below, mirroring the engine's order;
      // totals are identical either way).
      const isPrepay = prepayTermsOf(payment) !== null;
      const discountCents = isPrepay ? 0 : Math.min(centsNonNeg(payment.discount || 0), dueCents);
      if (discountCents > 0) { discountsCents += discountCents; dueCents -= discountCents; }
      // SISP-43: only the bill portion of a receipt applies to the bill
      // or becomes credit — the ticket-charge portion settled field
      // work. paymentsCents still reports the full valid cash received.
      // SISP-106: the boost-charge portion is excluded identically.
      const billPortionCents = Math.max(0, centsNonNeg(payment.amount) - paymentTicketChargeCents(payment) - paymentAddonChargeCents(payment) - paymentManualBaqayaCents(payment));

      const appliedCents = Math.min(billPortionCents, dueCents);
      paymentsCents += centsNonNeg(payment.amount);
      dueCents -= appliedCents;
      const excessCents = billPortionCents - appliedCents;
      if (excessCents > 0) creditCents += excessCents;
      if (isPrepay) creditCents += centsNonNeg(payment.discount || 0);
    }
    applyTransferOutStamps(bill);
    balanceCents += dueCents;
  }
  return { balanceCents, chargesCents, paymentsCents, discountsCents, concessionsCents, referralCreditsCents, feederHostCreditsCents, depositOffsetsCents, creditTransfersInCents, creditTransfersOutCents, badDebtWriteOffsCents, creditCents };
}

/**
 * Stable fingerprint of one customer's ledger (bills, payments, plans).
 * The cached-balance check only trusts the cache while this fingerprint
 * is unchanged — any legitimate ledger movement re-baselines instead of
 * warning. Key order is canonicalized; bills/payments are sorted first
 * so storage order alone never changes the fingerprint.
 */
export function ledgerFingerprint(customer) {
  const bills = billsOfCustomer(customer)
    .sort((a, b) => foldDigits(a.month ?? '').localeCompare(foldDigits(b.month ?? '')))
    .map((bill) => ({
      ...bill,
      payments: paymentsOfBill(bill).sort((a, b) => String(a?.id ?? '').localeCompare(String(b?.id ?? '')))
    }));
  const plans = (Array.isArray(customer?.installmentPlans) ? customer.installmentPlans : [])
    .sort((a, b) => String(a?.id ?? '').localeCompare(String(b?.id ?? '')));
  return crc32Hex(canonicalize({ bills, plans }));
}

/** Build the cache object Auto-Repair persists (exact ledger-derived values). */
export function buildKhataDoctorCache(state, now = new Date()) {
  const balances = {};
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    if (!customer?.id) continue;
    balances[customer.id] = {
      balanceCents: computeLedgerBalance(customer).balanceCents,
      fingerprint: ledgerFingerprint(customer)
    };
  }
  return {
    version: KHATA_DOCTOR_VERSION,
    updatedAt: (() => { const stamp = now instanceof Date ? now : new Date(now); return Number.isNaN(stamp.getTime()) ? new Date().toISOString() : stamp.toISOString(); })(),
    balances
  };
}

function issue(code, severity, message, repairable, details = {}) {
  return { code, severity, message, repairable, ...details };
}

function checkCustomer(customer, { settlementIds, cacheEntry }) {
  const issues = [];
  const bills = billsOfCustomer(customer);
  const plans = Array.isArray(customer?.installmentPlans) ? customer.installmentPlans : [];
  const planIds = new Set(plans.map((plan) => canonicalId(plan?.id)).filter(Boolean));

  // Duplicate bill months / payment ids corrupt every derivation.
  const seenMonths = new Set();
  const seenPaymentIds = new Set();
  for (const bill of bills) {
    const monthKey = foldDigits(bill.month ?? '').trim();
    if (monthKey && seenMonths.has(monthKey)) issues.push(issue('duplicate-bill-month', 'error', `Two bills stored for ${bill.month}.`, false, { month: bill.month }));
    if (monthKey) seenMonths.add(monthKey);
    for (const payment of paymentsOfBill(bill)) {
      const paymentId = canonicalId(payment?.id);
      if (paymentId && seenPaymentIds.has(paymentId)) issues.push(issue('duplicate-payment-id', 'error', `Payment ${payment.id} appears twice (again in ${bill.month}).`, false, { month: bill.month, paymentId: payment.id }));
      if (paymentId) seenPaymentIds.add(paymentId);
    }
  }

  for (const bill of bills) {
    // NaN scan over the money fields the doctor (and the app) reads.
    for (const field of ['dueAmount', 'lateFee', 'shiftingFee', 'concessionAmount', 'referralCreditAmount', 'feederHostCreditAmount', 'depositOffsetAmount', 'badDebtWriteOffAmount', 'creditTransferInAmount']) {
      if (isCorruptMoney(bill?.[field])) {
        issues.push(issue('nan-value', 'error', `Bill ${bill.month} has an unreadable ${field} value.`, true, { month: bill.month, field }));
      }
    }
    for (const payment of paymentsOfBill(bill)) {
      for (const field of ['amount', 'discount']) {
        if (isCorruptMoney(payment?.[field])) {
          issues.push(issue('nan-value', 'error', `Payment ${payment?.id ?? ''} in ${bill.month} has an unreadable ${field} value.`, true, { month: bill.month, paymentId: payment?.id ?? null, field }));
        }
      }
      // Settlement references must resolve against the settlement book.
      const refs = [...new Set((Array.isArray(payment?.settlementIds) ? payment.settlementIds : []).map(canonicalId).filter(Boolean))];
      for (const ref of refs) {
        if (!settlementIds.has(ref)) {
          issues.push(issue('settlement-ref-missing', 'error', `Payment ${payment?.id ?? ''} in ${bill.month} references settlement ${ref}, which is not in the settlement book.`, false, { month: bill.month, paymentId: payment?.id ?? null, settlementId: ref }));
        }
      }
      const settled = moneyNumber(payment?.shopSettledAmount ?? 0);
      const paymentAmount = moneyNumber(payment?.amount);
      if (Number.isFinite(settled) && Number.isFinite(paymentAmount) && settled > paymentAmount) {
        issues.push(issue('settlement-over-amount', 'error', `Payment ${payment?.id ?? ''} in ${bill.month} shows more cash settled than the payment itself.`, false, { month: bill.month, paymentId: payment?.id ?? null }));
      }
    }
    // Bill provenance: priceSnapshot + manual corrections + kist must
    // reproduce dueAmount exactly for priced, snapshot-carrying bills.
    if (isPricedBill(bill) && Number.isFinite(moneyNumber(bill.priceSnapshot)) && moneyNumber(bill.priceSnapshot) > 0) {
      const deltas = (Array.isArray(bill.amountHistory) ? bill.amountHistory : [])
        .filter((entry) => String(entry?.source ?? '').trim().toLowerCase() === 'manual correction' && Number.isFinite(moneyNumber(entry.previousAmount)) && Number.isFinite(moneyNumber(entry.newAmount)))
        .reduce((sum, entry) => sum + (cents(entry.newAmount) - cents(entry.previousAmount)), 0);
      const expectedCents = cents(bill.priceSnapshot) + deltas + cents(billKistTotal(bill));
      if (expectedCents !== cents(bill.dueAmount)) {
        issues.push(issue('bill-amount-mismatch', 'error', `Bill ${bill.month} amount Rs. ${rupees(cents(bill.dueAmount))} does not match its price snapshot + corrections + kist (Rs. ${rupees(expectedCents)}). It may have been edited outside the audited flows.`, false, { month: bill.month, expectedCents, actualCents: cents(bill.dueAmount) }));
      }
    }
    // Kist lines must reference a plan that exists on this customer.
    for (const line of (Array.isArray(bill.kistLines) ? bill.kistLines : [])) {
      if (canonicalId(line?.planId) && !planIds.has(canonicalId(line.planId))) {
        issues.push(issue('kist-line-orphan', 'error', `Bill ${bill.month} carries a kist line for plan ${line.planId}, which is not on this customer.`, false, { month: bill.month, planId: line.planId }));
      }
    }
  }

  // Kist plan counters: 0 <= monthsPaid <= monthsBilled <= totalMonths.
  for (const plan of plans) {
    if (planRangeBroken(plan)) {
      const repairable = sanitizeInstallmentPlan(plan) !== null;
      issues.push(issue('plan-range', 'error', `Kist plan "${plan?.itemTitle ?? plan?.id ?? ''}" has counters outside 0 <= paid <= billed <= total (paid ${plan?.monthsPaid}, billed ${plan?.monthsBilled}, total ${plan?.totalMonths}).`, repairable, { planId: plan?.id ?? null }));
    }
  }

  // Cached balance vs ledger-derived balance (fingerprint-gated).
  const ledger = computeLedgerBalance(customer);
  const fingerprint = ledgerFingerprint(customer);
  let cachedBalanceCents = null;
  let cacheStale = false;
  if (!cacheEntry) {
    cacheStale = true;
    issues.push(issue('balance-unverified', 'info', 'No verified balance on record yet — Auto-Repair baselines it from the ledger.', true));
  } else if (cacheEntry.fingerprint !== fingerprint) {
    cacheStale = true;
    issues.push(issue('balance-stale', 'info', 'Ledger changed since the last verified balance — Auto-Repair re-baselines it.', true));
  } else {
    const cachedNumber = moneyNumber(cacheEntry.balanceCents);
    cachedBalanceCents = Number.isFinite(cachedNumber) ? Math.round(cachedNumber) : cacheEntry.balanceCents;
    if (cachedBalanceCents !== ledger.balanceCents) {
      issues.push(issue('balance-mismatch', 'warning', `Cached balance Rs. ${rupees(cacheEntry.balanceCents)} does not match the ledger-derived balance Rs. ${rupees(ledger.balanceCents)}.`, true, { cachedBalanceCents: cacheEntry.balanceCents, ledgerBalanceCents: ledger.balanceCents }));
    }
  }

  return {
    customerId: customer?.id ?? null,
    customerNumber: customer?.customerNumber ?? null,
    name: customer?.name ?? '',
    ledgerBalanceCents: ledger.balanceCents,
    cachedBalanceCents,
    cacheStale,
    issues
  };
}

/**
 * Run the full diagnostic. READ-ONLY: the input state, settlements,
 * void log and cache are never mutated.
 *
 * @param state       the app ledger state ({ customers: [...] })
 * @param settlements sisp_shop_settlements_v1 records (array)
 * @param voidPayments sisp_voided_payments_v1 records (array)
 * @param cache       sanitized doctor cache from backup-store.js (or null)
 */
export function runKhataDoctor(state, { settlements = [], voidPayments = [], cache = null } = {}) {
  const settlementIds = new Set((Array.isArray(settlements) ? settlements : []).map((record) => canonicalId(record?.id)).filter(Boolean));
  const cacheBalances = cache?.balances && typeof cache.balances === 'object' ? cache.balances : {};
  const customers = [];
  const globalIssues = [];

  const cacheByCanonicalId = new Map(Object.entries(cacheBalances).map(([id, entry]) => [canonicalId(id) ?? id, entry]));
  const voidedPaymentIds = new Set();
  for (const customer of (Array.isArray(state?.customers) ? state.customers : [])) {
    customers.push(checkCustomer(customer, { settlementIds, cacheEntry: cacheByCanonicalId.get(canonicalId(customer?.id)) ?? cacheBalances[customer?.id] ?? null }));
    for (const bill of billsOfCustomer(customer)) {
      for (const payment of paymentsOfBill(bill)) {
        const paymentId = canonicalId(payment?.id);
        if (isVoidedPayment(payment) && paymentId) voidedPaymentIds.add(paymentId);
      }
    }
  }

  // Void log cross-check, both directions.
  const loggedVoidIds = new Set((Array.isArray(voidPayments) ? voidPayments : []).map((record) => canonicalId(record?.paymentId)).filter(Boolean));
  for (const paymentId of voidedPaymentIds) {
    if (!loggedVoidIds.has(paymentId)) {
      globalIssues.push(issue('void-log-missing', 'warning', `Payment ${paymentId} is marked voided but has no record in the void log.`, false, { paymentId }));
    }
  }
  for (const record of (Array.isArray(voidPayments) ? voidPayments : [])) {
    if (canonicalId(record?.paymentId) && !voidedPaymentIds.has(canonicalId(record.paymentId))) {
      globalIssues.push(issue('void-log-orphan', 'warning', `Void log record for payment ${record.paymentId} does not match any voided payment.`, false, { paymentId: record.paymentId }));
    }
  }

  const allIssues = [...globalIssues, ...customers.flatMap((row) => row.issues)];
  const count = (severity) => allIssues.filter((entry) => entry.severity === severity).length;
  return {
    version: KHATA_DOCTOR_VERSION,
    healthy: count('error') === 0 && count('warning') === 0,
    summary: {
      customersChecked: customers.length,
      errors: count('error'),
      warnings: count('warning'),
      infos: count('info'),
      repairable: allIssues.filter((entry) => entry.repairable).length,
      totalLedgerBalanceCents: customers.reduce((sum, row) => sum + row.ledgerBalanceCents, 0)
    },
    customers,
    issues: globalIssues
  };
}

const clone = (value) => (typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value)));

/**
 * Auto-Repair. Pure: returns the repaired state plus the rebuilt cache.
 * The caller MUST have saved a storage-safety snapshot before calling
 * this (the UI enforces it) and persists both results itself.
 *
 * Deterministic fixes only:
 *   - corrupt money fields zeroed (a corrupt dueAmount becomes null,
 *     the unpriced marker — the bill keeps its payments as credit);
 *   - out-of-range kist plan counters clamped via the plan sanitizer
 *     (only when the sanitizer can rebuild the plan);
 *   - the cached balances rewritten from the exact ledger-derived
 *     balances of the REPAIRED state.
 * Everything else is reported back in `remaining` for a human to fix.
 */
export function repairKhataDoctor(state, { settlements = [], voidPayments = [], cache = null, now = new Date() } = {}) {
  const next = clone(state ?? { customers: [] });
  if (!Array.isArray(next.customers)) next.customers = [];
  const fixes = [];
  for (const customer of next.customers) {
    for (const bill of billsOfCustomer(customer)) {
      if (!bill) continue;
      for (const field of ['lateFee', 'shiftingFee', 'concessionAmount', 'referralCreditAmount', 'feederHostCreditAmount', 'depositOffsetAmount', 'badDebtWriteOffAmount', 'creditTransferInAmount']) {
        if (isCorruptMoney(bill[field])) { bill[field] = 0; fixes.push(`Zeroed unreadable ${field} on ${customer.name ?? customer.id} bill ${bill.month}.`); }
      }
      if (isCorruptMoney(bill.dueAmount)) { bill.dueAmount = null; fixes.push(`Marked ${customer.name ?? customer.id} bill ${bill.month} unpriced — its amount was unreadable.`); }
      for (const payment of paymentsOfBill(bill)) {
        if (isCorruptMoney(payment.amount)) { payment.amount = 0; fixes.push(`Zeroed unreadable amount on payment ${payment.id ?? ''} (${customer.name ?? customer.id}, ${bill.month}).`); }
        if (isCorruptMoney(payment.discount)) { payment.discount = 0; fixes.push(`Zeroed unreadable discount on payment ${payment.id ?? ''} (${customer.name ?? customer.id}, ${bill.month}).`); }
      }
    }
    if (Array.isArray(customer?.installmentPlans)) {
      customer.installmentPlans = customer.installmentPlans.map((plan) => {
        if (!planRangeBroken(plan)) return plan;
        const sanitized = sanitizeInstallmentPlan(plan);
        if (!sanitized) return plan;
        fixes.push(`Clamped kist counters for "${plan.itemTitle ?? plan.id}" to paid ${sanitized.monthsPaid} / billed ${sanitized.monthsBilled} / total ${sanitized.totalMonths}.`);
        return { ...plan, monthsBilled: sanitized.monthsBilled, monthsPaid: sanitized.monthsPaid, totalMonths: sanitized.totalMonths };
      });
    }
  }
  const rebuiltCache = buildKhataDoctorCache(next, now);
  const previousBalances = cache?.balances ?? {};
  let baselined = 0;
  for (const customer of next.customers) {
    const entry = rebuiltCache.balances[customer?.id];
    const previous = previousBalances[customer?.id];
    if (entry && (!previous || previous.balanceCents !== entry.balanceCents || previous.fingerprint !== entry.fingerprint)) baselined += 1;
  }
  if (baselined > 0) fixes.push(`Restored ${baselined} cached balance(s) to the exact ledger-derived values.`);
  const remainingReport = runKhataDoctor(next, { settlements, voidPayments, cache: rebuiltCache });
  const remaining = [...remainingReport.issues, ...remainingReport.customers.flatMap((row) => row.issues)]
    .filter((entry) => entry.severity === 'error' || entry.severity === 'warning');
  return { state: next, cache: rebuiltCache, fixes, remaining };
}
