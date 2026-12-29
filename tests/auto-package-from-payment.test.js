/**
 * auto-package-from-payment.test.js — Owner feature (2026-10-29):
 * the package follows the fee taken for the customer's latest month.
 *
 * The owner's words: "jab kisi customer ka bill pay ho jata hai to usko
 * automatically uska package patch ho jana chahiye — kisi bande ne
 * payment ki 2000, to uska bill/package automatically 2000 ho jana
 * chahiye, na ke manual baar baar set karna pare." His concrete case is
 * customer #2 AWAIS on his Customers list: "Package not set" yet two
 * recorded receipts — payments exist, the package was never set, so
 * future bills have nothing to build on. The follow-up update: the
 * package keeps following month by month — package set to 2,000 this
 * month, next month the fee is taken at 1,000 -> the package becomes
 * 1,000 and the month after bills 1,000 with no manual change.
 *
 * The decision line is the bill's state BEFORE the payment (the
 * persisted state the operator was looking at):
 *  - month not priced yet -> the collect creates-and-settles the month
 *    at the entered amount: the fee taken for the month (receipts net
 *    of SISP-43 ticket-charge portions, advances excluded) becomes the
 *    package, and the month's bill is priced at that fee;
 *  - month already priced -> the payment moves the package ONLY when
 *    it covers the priced amount in full. A partial payment is a
 *    partial payment (Sharafat 65): the package stays, the bill
 *    keeps its price, and the remainder stays due. User decision
 *    2026-12-04 supersedes the 2026-11-12 rule that repriced a
 *    priced bill to the taken fee (a 1,000 payment toward a
 *    generated 2,000 bill used to leave the bill at 1,000, nothing
 *    still due); see the two priced-month tests below.
 *
 * Pins: owner example 1 (package-less pays 2,000 -> package 2,000, next
 * month bills 2,000), owner example 2 (2,000 -> next month taken at
 * 1,000 -> bill and package 1,000, following month bills 1,000), the
 * priced-month partial (a partial payment on a priced month moves
 * nothing — the package stays, the bill keeps its price, the
 * remainder stays due), previous months' arrears survive the reprice
 * untouched, a same-amount month (strict no-op, no churn), the
 * fee-component rule (ticket charges stripped), a lump sum on an
 * unpriced month (the untagged collect IS the fee decision — prepay
 * belongs in Advance), advance-only (no follow), FREE (no follow), a
 * manually priced bill (a full payment of a hand-priced bill sets the
 * package; the reprice is a no-op at the same amount), an older-month
 * payment (latest-month guard), a voided trigger (no follow), and the
 * storage round-trip.
 * Synthetic data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createInitialState, addCustomer, updateCustomerProfile, generateMonthlyBillsThroughCurrentMonth,
  addPayment, saveBillMonth, calculatePaymentAllocations, persistState, readState,
  autoPackageFromPayment, monthFeeTakenCents, AUTO_PACKAGE_STAFF_NAME
} from '../core.js';
import { recordAdvancePayment } from '../advance-payment.js';
import { executeQuickCollection } from '../nav-quick-collect.js';
import { voidPayment } from '../payment-void-audit.js';
import { TRANSLATIONS } from '../nav-language.js';

const SEP_15 = new Date(2026, 8, 15, 12);
const SEP_20 = new Date(2026, 8, 20, 12);
const OCT_2 = new Date(2026, 9, 2, 12);
const OCT_5 = new Date(2026, 9, 5, 12);
const OCT_10 = new Date(2026, 9, 10, 12);
const OCT_29 = new Date(2026, 9, 29, 12);
const NOV_2 = new Date(2026, 10, 2, 12);
const store = () => { const data = new Map(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };

const customerOf = state => state.customers[0];
const billOf = (state, month) => state.customers[0].bills.find(b => b.month === month);
const balanceOf = (state, month) => calculatePaymentAllocations(state).forMonth(state.customers[0].id, month)?.balanceDueCents;

/** Package-less synthetic customer (the AWAIS shape). */
const packagelessState = () => createInitialState(['Awais Tester']);

/** Customer on a PKR 2,000 package from September, September bill priced and paid in full. */
function septemberSettledState() {
  let state = createInitialState(['Downgrade Tester']);
  state = updateCustomerProfile(state, 'seed-001', { monthlySellingAmount: 2000, packageSpeed: '5Mbps / 200GB' }, SEP_15);
  state = generateMonthlyBillsThroughCurrentMonth(state, SEP_15);
  state = addPayment(state, 'seed-001', '2026-09', { date: '2026-09-20', amount: 2000, method: 'Cash' }, SEP_20);
  return state;
}

test('example 1 (AWAIS): package-less customer pays 2,000 -> package 2,000, bill stands at 2,000, next month bills 2,000', () => {
  const before = packagelessState();
  assert.equal(customerOf(before).monthlySellingAmount, null);
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 2000, date: '2026-10-10', method: 'Cash'
  }, OCT_10);
  assert.deepEqual(receipt.packageAutoSet, { fee: 2000, packageLabel: '5Mbps / 200GB' });
  const customer = customerOf(nextState);
  assert.equal(customer.monthlySellingAmount, 2000);
  assert.equal(customer.packageSpeed, '5Mbps / 200GB');
  // The month stands at the taken fee and its receipt settles it.
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 2000);
  assert.equal(balanceOf(nextState, '2026-10'), 0);
  // Attributable through the normal package-history record.
  const history = customer.packageHistory;
  assert.equal(history.length, 1);
  assert.equal(history[0].staffName, AUTO_PACKAGE_STAFF_NAME);
  assert.equal(history[0].oldMonthlyRate, null);
  assert.equal(history[0].newMonthlyRate, 2000);
  // Next month's bill generates at the followed fee with no manual step.
  const november = generateMonthlyBillsThroughCurrentMonth(nextState, NOV_2);
  assert.equal(Number(billOf(november, '2026-11').dueAmount), 2000);
});

test('example 2 (Batch23 QC1): package 2,000, missing month known-priced 2,000, 1,000 taken is a PARTIAL — bill and package stay 2,000, remainder due', () => {
  // Batch23 QC1 supersedes the old example-2 reading for a
  // KNOWN-price missing month: the payable already showed 2,000, so
  // 1,000 against it is a partial exactly as on a priced bill
  // (2026-12-04 rule) — it must not silently reprice the month,
  // move the package and erase the remainder/waada. An intentional
  // downgrade goes through the explicit package-change control;
  // unknown-price months keep the fee-decision follow (example 1).
  const before = septemberSettledState();
  assert.equal(customerOf(before).monthlySellingAmount, 2000);
  assert.equal(billOf(before, '2026-10'), undefined, 'October not priced yet in the pre-payment state');
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 1000, date: '2026-10-05', method: 'Cash'
  }, OCT_5);
  assert.equal(receipt.packageAutoSet, null);
  const customer = customerOf(nextState);
  assert.equal(customer.monthlySellingAmount, 2000);
  // October's bill stands at its known price; 1,000 remains due.
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 2000);
  assert.equal(balanceOf(nextState, '2026-10'), 100000);
  assert.equal(receipt.payableRemaining, 1000);
  // The following month still bills the standing package.
  const november = generateMonthlyBillsThroughCurrentMonth(nextState, NOV_2);
  assert.equal(Number(billOf(november, '2026-11').dueAmount), 2000);
});

// User decision 2026-12-04 (superseding the 2026-11-12 priced-month
// follow): a partial payment on an already-priced month is a partial
// payment (Sharafat 65) — it moves nothing. The package stays, the
// bill keeps its price, and the remainder stays due; "still owed"
// appears whenever the taken fee is below the priced amount.
test('priced month partial: 1,000 paid toward an already-generated 2,000 bill moves nothing — package stays 2,000, bill stays 2,000, 1,000 still due', () => {
  let before = septemberSettledState();
  before = generateMonthlyBillsThroughCurrentMonth(before, OCT_2);
  assert.equal(Number(billOf(before, '2026-10').dueAmount), 2000, 'October bill generated at the package price before the payment');
  const historyLength = customerOf(before).packageHistory.length;
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 1000, date: '2026-10-05', method: 'Cash'
  }, OCT_5);
  assert.equal(receipt.packageAutoSet, null, 'no follow on a partial payment');
  const customer = customerOf(nextState);
  assert.equal(customer.monthlySellingAmount, 2000);
  assert.equal(customer.packageSpeed, '5Mbps / 200GB');
  assert.equal(customer.packageHistory.length, historyLength, 'no plan change recorded');
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 2000, 'the priced bill keeps its price');
  assert.equal(balanceOf(nextState, '2026-10'), 100000, '1,000 still due on the month');
  assert.equal(receipt.payableRemaining, 1000, 'the receipt agrees: partial, 1,000 still owed');
  assert.equal(receipt.isSettled, false);
  // Next month still bills at the package price with no manual step.
  const november = generateMonthlyBillsThroughCurrentMonth(nextState, NOV_2);
  assert.equal(Number(billOf(november, '2026-11').dueAmount), 2000);
});

// User decision 2026-12-04: the partial guard touches ONLY the
// follow month. An unpaid earlier month (baqaya) keeps its own price
// and its own balance, and the current month's remainder stays due
// too — the receipt's still-owed figure carries both.
test('priced month partial: previous months arrears survive — and so does the current month remainder', () => {
  let before = createInitialState(['Arrears Tester']);
  before = updateCustomerProfile(before, 'seed-001', { monthlySellingAmount: 2000, packageSpeed: '5Mbps / 200GB' }, SEP_15);
  before = generateMonthlyBillsThroughCurrentMonth(before, SEP_15);
  assert.equal(Number(billOf(before, '2026-09').dueAmount), 2000, 'September bill generated at the package price');
  before = generateMonthlyBillsThroughCurrentMonth(before, OCT_2);
  assert.equal(Number(billOf(before, '2026-10').dueAmount), 2000, 'October bill generated at the package price');
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 1000, date: '2026-10-05', method: 'Cash'
  }, OCT_5);
  assert.equal(receipt.packageAutoSet, null, 'no follow on a partial payment');
  assert.equal(customerOf(nextState).monthlySellingAmount, 2000);
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 2000, 'October keeps its price');
  assert.equal(balanceOf(nextState, '2026-10'), 100000, 'October remainder still due');
  assert.equal(Number(billOf(nextState, '2026-09').dueAmount), 2000, 'September keeps its price');
  assert.equal(balanceOf(nextState, '2026-09'), 200000, 'September arrears still owed in full');
  assert.equal(receipt.payableRemaining, 3000, 'the receipt still-owed figure carries the baqaya plus the current remainder');
});

test('same-amount month: collecting the current fee on an unpriced month changes nothing and records no churn', () => {
  const before = septemberSettledState();
  // Move the fixture to a 1,000 package already settled in September is
  // overkill; instead: the October collect equals the current 2,000 fee.
  const customerBefore = customerOf(before);
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 2000, date: '2026-10-05', method: 'Cash'
  }, OCT_5);
  assert.equal(receipt.packageAutoSet, null);
  const customer = customerOf(nextState);
  assert.equal(customer.monthlySellingAmount, 2000);
  assert.equal(customer.packageSpeed, customerBefore.packageSpeed);
  assert.deepEqual(customer.monthlyPriceSchedule, customerBefore.monthlyPriceSchedule);
  assert.deepEqual(customer.packageHistory, customerBefore.packageHistory);
});

test('fee component only: a combined collect carrying a SISP-43 ticket charge follows the bill portion, never the lump sum', () => {
  const before = packagelessState();
  const after = addPayment(before, 'seed-001', '2026-10', {
    date: '2026-10-10', amount: 2500, method: 'Cash',
    ticketCharges: [{ ticketId: 'TKT-101', amount: 500 }]
  }, OCT_10);
  const payment = billOf(after, '2026-10').payments[0];
  assert.equal(monthFeeTakenCents(customerOf(after), '2026-10'), 200000, 'ticket portion is not bill money');
  const { nextState, autoPackage } = autoPackageFromPayment(before, after, 'seed-001', '2026-10', payment.id, OCT_10);
  assert.equal(autoPackage.fee, 2000);
  assert.equal(customerOf(nextState).monthlySellingAmount, 2000);
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 2000);
  assert.equal(balanceOf(nextState, '2026-10'), 0);
});

test('lump sum on an unpriced month: one untagged collect of 6,000 is the month fee decision (prepay belongs in Advance)', () => {
  const before = packagelessState();
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 6000, date: '2026-10-10', method: 'Cash'
  }, OCT_10);
  assert.equal(receipt.packageAutoSet.fee, 6000);
  assert.equal(customerOf(nextState).monthlySellingAmount, 6000);
  assert.equal(receipt.packageAutoSet.packageLabel, '', 'no catalogue package at 6,000 — custom fee, label untouched');
});

// 29 Mbps tier (user decision 2026-12-02): a 3,999 payment on the latest
// month auto-follows the customer to the new tier — fee AND label set,
// proving the tier is live, not just listed.
test('a 3,999 payment on the latest month auto-follows to 29Mbps Unlimited', () => {
  const before = packagelessState();
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 3999, date: '2026-10-10', method: 'Cash'
  }, OCT_10);
  assert.equal(receipt.packageAutoSet.fee, 3999);
  assert.equal(customerOf(nextState).monthlySellingAmount, 3999);
  assert.equal(receipt.packageAutoSet.packageLabel, '29Mbps Unlimited', 'fee 3,999 matches the new catalogue tier, label set');
});

test('advance-only: a tagged advance never sets a package (Quick Collect path and recordAdvancePayment)', () => {
  const before = packagelessState();
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 2000, date: '2026-10-29', method: 'Cash', kind: 'advance'
  }, OCT_29);
  assert.equal(receipt.packageAutoSet, null);
  assert.equal(customerOf(nextState).monthlySellingAmount, null);
  const viaProfile = recordAdvancePayment(before, 'seed-001', { amount: 2000, date: '2026-10-29', method: 'Cash' }, OCT_29);
  assert.equal(customerOf(viaProfile.nextState).monthlySellingAmount, null);
  assert.equal((customerOf(viaProfile.nextState).packageHistory ?? []).length, 0);
});

test('FREE connection: a payment never gives a free customer a package fee', () => {
  let before = createInitialState([]);
  before = addCustomer(before, 'Free Tester', OCT_5, { isFreeConnection: true });
  const free = before.customers.find(c => c.name === 'Free Tester');
  assert.equal(free.isFreeConnection, true);
  const after = addPayment(before, free.id, '2026-10', { date: '2026-10-10', amount: 2000, method: 'Cash' }, OCT_10);
  const payment = after.customers.find(c => c.id === free.id).bills.find(b => b.month === '2026-10').payments[0];
  const { autoPackage } = autoPackageFromPayment(before, after, free.id, '2026-10', payment.id, OCT_10);
  assert.equal(autoPackage, null);
  assert.equal(after.customers.find(c => c.id === free.id).monthlySellingAmount, null);
});

// A hand-priced bill is still a priced month, so its payment follows
// the fee taken. A full payment reprices nothing — the bill already
// stands at the taken fee — so the reprice is a no-op and the bill
// settles normally.
test('manually priced bill: a full payment of a hand-priced 1,500 bill sets the package to 1,500 and the bill stands at 1,500', () => {
  let before = packagelessState();
  before = saveBillMonth(before, 'seed-001', { month: '2026-10', dueAmount: 1500, status: 'pending' }, OCT_2);
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 1500, date: '2026-10-10', method: 'Cash'
  }, OCT_10);
  assert.deepEqual(receipt.packageAutoSet, { fee: 1500, packageLabel: '5Mbps / 150GB' });
  assert.equal(customerOf(nextState).monthlySellingAmount, 1500);
  assert.equal(customerOf(nextState).packageSpeed, '5Mbps / 150GB');
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 1500, 'the hand-priced bill stands at its own price');
  assert.equal(balanceOf(nextState, '2026-10'), 0, 'the hand-priced bill itself settles normally');
  const november = generateMonthlyBillsThroughCurrentMonth(nextState, NOV_2);
  assert.equal(Number(billOf(november, '2026-11').dueAmount), 1500);
});

test('latest-month guard: paying an older unpriced month never rewrites the package', () => {
  let before = packagelessState();
  before = addPayment(before, 'seed-001', '2026-09', { date: '2026-09-10', amount: 1000, method: 'Cash' }, SEP_15);
  before = addPayment(before, 'seed-001', '2026-10', { date: '2026-10-03', amount: 1000, method: 'Cash' }, OCT_5);
  const after = addPayment(before, 'seed-001', '2026-09', { date: '2026-10-06', amount: 500, method: 'Cash' }, OCT_10);
  const payment = billOf(after, '2026-09').payments.at(-1);
  const { autoPackage } = autoPackageFromPayment(before, after, 'seed-001', '2026-09', payment.id, OCT_10);
  assert.equal(autoPackage, null);
  assert.equal(customerOf(after).monthlySellingAmount, null);
});

test('latest-month guard (late payment): a November payment recorded in December does not move the package', () => {
  // The package-picker blind spot, pinned as documented behaviour: the
  // follow only fires for the customer's latest month, so a late payment
  // for last month never heals a split or bill-only record — the picker
  // derivation (not the follow) is what keeps the UI truthful meanwhile.
  const NOV_20 = new Date(2026, 10, 20, 12);
  const DEC_2 = new Date(2026, 11, 2, 12);
  let before = createInitialState(['Late Payment Tester']);
  before = updateCustomerProfile(before, 'seed-001', { monthlySellingAmount: 3000, packageSpeed: '15Mbps Unlimited' }, SEP_15);
  before = generateMonthlyBillsThroughCurrentMonth(before, SEP_15);
  before = saveBillMonth(before, 'seed-001', { month: '2026-11', dueAmount: 1000, status: 'pending', packageId: '3mbps-100gb' }, NOV_2);
  before = generateMonthlyBillsThroughCurrentMonth(before, DEC_2);
  const after = addPayment(before, 'seed-001', '2026-11', { date: '2026-12-02', amount: 1000, method: 'Cash' }, DEC_2);
  const payment = billOf(after, '2026-11').payments.at(-1);
  const { autoPackage } = autoPackageFromPayment(before, after, 'seed-001', '2026-11', payment.id, DEC_2);
  assert.equal(autoPackage, null);
  assert.equal(customerOf(after).packageSpeed, '15Mbps Unlimited', 'the stale label survives the late payment');
  assert.equal(customerOf(after).monthlySellingAmount, 3000, 'the fee survives too — only the picker derivation reads it');
});

test('voided trigger: a voided payment cannot move the package', () => {
  let before = packagelessState();
  const after = addPayment(before, 'seed-001', '2026-10', { date: '2026-10-10', amount: 2000, method: 'Cash' }, OCT_10);
  const payment = billOf(after, '2026-10').payments[0];
  const { state: voided } = voidPayment(after, 'seed-001', '2026-10', payment.id, { voidReason: 'Test void' });
  const { autoPackage } = autoPackageFromPayment(before, voided, 'seed-001', '2026-10', payment.id, OCT_10);
  assert.equal(autoPackage, null);
  assert.equal(customerOf(voided).monthlySellingAmount, null);
});

test('storage round-trip: the auto-set package, label, schedule and history survive save/load', () => {
  const before = packagelessState();
  const { nextState } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 2000, date: '2026-10-10', method: 'Cash'
  }, OCT_10);
  const storage = store();
  persistState(nextState, storage);
  const loaded = readState(storage);
  const customer = customerOf(loaded);
  assert.equal(customer.monthlySellingAmount, 2000);
  assert.equal(customer.packageSpeed, '5Mbps / 200GB');
  assert.equal(customer.packageHistory.length, 1);
  assert.equal(customer.packageHistory[0].staffName, AUTO_PACKAGE_STAFF_NAME);
  assert.ok(customer.monthlyPriceSchedule.some(e => Number(e.amount) === 2000));
  assert.equal(Number(billOf(loaded, '2026-10').dueAmount), 2000);
});

test('i18n + wiring: the auto-set note exists in both dictionaries and both entry points call the follow', () => {
  for (const lang of ['en', 'ur']) {
    assert.equal(typeof TRANSLATIONS[lang].pkg_auto_set_note, 'string', `${lang} missing pkg_auto_set_note`);
    assert.ok(TRANSLATIONS[lang].pkg_auto_set_note.includes('{amount}'), `${lang} note keeps the amount placeholder`);
  }
  const qc = readFileSync(new URL('../nav-quick-collect.js', import.meta.url), 'utf8');
  assert.ok(qc.includes('autoPackageFromPayment(pricedBaseState, nextState'), 'Quick Collect (and Field Mode / Bulk / Group through it) applies the follow from the priced base state (Batch23 QC1)');
  assert.ok(qc.includes("t('pkg_auto_set_note'"), 'the receipt card prints the note through t()');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('autoPackageFromPayment(stateBeforePayment, state'), 'the profile payment form applies the follow from its pre-payment state');
});
