/**
 * receipt-remaining-300-partial.test.js — Receipt remaining balance after
 * a partial Quick Collect payment on a priced month.
 *
 * Reported case (2026-12-04): a 2,700 payment on a priced 3,000 bill
 * printed Remaining PKR 0 + "Bill settled in full" — the payment was
 * silently treated as a package change (the package followed to 2,700
 * and the bill was repriced to 2,700), so the 300 remainder vanished
 * from the ledger, not just from the receipt.
 *
 * User decision 2026-12-04 (superseding the 2026-11-12 priced-month
 * follow): a partial payment is a partial payment (Sharafat 65) — it
 * never moves the package and never reprices the bill. The remainder
 * stays due, the receipt says so, and the next month still bills at
 * the package price. Intentional downgrades go through the explicit
 * package-change control instead.
 *
 * Synthetic data only — generic placeholders, no real customer data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth,
  saveBillMonth,
  calculatePaymentAllocations,
  applyConcessionToBill,
} from '../core.js';
import {
  executeQuickCollection,
  getCustomerPaymentDefaults,
} from '../nav-quick-collect.js';
import { firstFiniteRemainingPayable } from '../receipt-money.js';
import {
  receiptPreviewFor,
  receiptPreviewLineText,
} from '../receipt-preview.js';

const DEC_2 = new Date(2026, 11, 2, 12);
const DEC_4 = new Date(2026, 11, 4, 12);
const JAN_2 = new Date(2027, 0, 2, 12);
const OCT_2 = new Date(2026, 9, 2, 12);
const OCT_10 = new Date(2026, 9, 10, 12);

const customerOf = (state) => state.customers[0];
const billOf = (state, month) => state.customers[0].bills.find((b) => b.month === month);
const balanceOf = (state, month) => calculatePaymentAllocations(state).forMonth(state.customers[0].id, month)?.balanceDueCents;

/** Customer on a 3,000 package with the December bill priced at 3,000. */
function decemberPricedState() {
  let state = createInitialState(['Test Customer']);
  state = updateCustomerProfile(state, 'seed-001', {
    monthlySellingAmount: 3000, packageSpeed: '15Mbps Unlimited', mohalla: 'Test Mohalla',
  }, DEC_2);
  state = generateMonthlyBillsThroughCurrentMonth(state, DEC_2);
  return state;
}

function collectDecember(state, amount, transactionId) {
  return executeQuickCollection(state, {
    customerId: 'seed-001', month: '2026-12', amount, date: '2026-12-04',
    method: 'Easypaisa', transactionId,
  }, DEC_4);
}

test('T1 (reported case): 2,700 paid on a priced 3,000 Dec bill leaves 300 due — receipt 300 + partial, bill stays 3,000, package stays 3,000, January bills 3,000', () => {
  const before = decemberPricedState();
  assert.equal(Number(billOf(before, '2026-12').dueAmount), 3000, 'December bill priced at the package price before the payment');
  assert.equal(getCustomerPaymentDefaults(before, 'seed-001', DEC_4, null)?.payableTotal, 3000);
  const historyLength = customerOf(before).packageHistory.length;
  const { nextState, receipt } = collectDecember(before, 2700, 'TESTTID0001');
  assert.equal(receipt.packageAutoSet, null, 'no follow on a partial payment');
  const customer = customerOf(nextState);
  assert.equal(customer.monthlySellingAmount, 3000);
  assert.equal(customer.packageSpeed, '15Mbps Unlimited');
  assert.equal(customer.packageHistory.length, historyLength, 'no plan change recorded');
  assert.equal(Number(billOf(nextState, '2026-12').dueAmount), 3000, 'the priced bill keeps its price');
  assert.equal(balanceOf(nextState, '2026-12'), 30000, '300 still due on the month');
  assert.equal(receipt.payableRemaining, 300, 'the receipt agrees: partial, 300 still owed');
  assert.equal(receipt.newTotalDues, 300);
  assert.equal(receipt.newBalanceDue, 300);
  assert.equal(receipt.isSettled, false);
  // The next month still bills at the package price with no manual step.
  const january = generateMonthlyBillsThroughCurrentMonth(nextState, JAN_2);
  assert.equal(Number(billOf(january, '2027-01').dueAmount), 3000);
});

test('T2 (accumulation): 1,500 then 1,200 on the same 3,000 bill moves nothing either time — 300 remains after the second', () => {
  const before = decemberPricedState();
  const first = collectDecember(before, 1500, 'TESTTID0002');
  assert.equal(first.receipt.packageAutoSet, null, 'no follow on the first partial');
  assert.equal(first.receipt.payableRemaining, 1500);
  assert.equal(Number(billOf(first.nextState, '2026-12').dueAmount), 3000);
  assert.equal(balanceOf(first.nextState, '2026-12'), 150000, '1,500 still due after the first partial');
  const second = collectDecember(first.nextState, 1200, 'TESTTID0003');
  assert.equal(second.receipt.packageAutoSet, null, 'no follow on the second partial either');
  const customer = customerOf(second.nextState);
  assert.equal(customer.monthlySellingAmount, 3000);
  assert.equal(Number(billOf(second.nextState, '2026-12').dueAmount), 3000, 'the priced bill keeps its price through both partials');
  assert.equal(balanceOf(second.nextState, '2026-12'), 30000, '300 still due after 1,500 + 1,200');
  assert.equal(second.receipt.payableRemaining, 300);
  assert.equal(second.receipt.isSettled, false);
  const january = generateMonthlyBillsThroughCurrentMonth(second.nextState, JAN_2);
  assert.equal(Number(billOf(january, '2027-01').dueAmount), 3000);
});

test('T3 (credit-covered): a 3,000 bill with a 300 concession, paid 2,700, settles at 0 AND the package stays 3,000', () => {
  let before = decemberPricedState();
  before = applyConcessionToBill(before, 'seed-001', '2026-12', { amount: 300, reason: 'Test concession' }, DEC_2);
  assert.equal(Number(billOf(before, '2026-12').concessionAmount), 300);
  const { nextState, receipt } = collectDecember(before, 2700, 'TESTTID0004');
  // The guard compares against the GROSS dueAmount, so the concession
  // never masquerades as a package change.
  assert.equal(receipt.packageAutoSet, null, 'no follow — the shortfall was covered by the concession, not by a downgrade');
  assert.equal(customerOf(nextState).monthlySellingAmount, 3000);
  assert.equal(Number(billOf(nextState, '2026-12').dueAmount), 3000, 'the gross bill price stands');
  assert.equal(balanceOf(nextState, '2026-12'), 0, 'net settled: 2,700 paid + 300 concession');
  assert.equal(receipt.payableRemaining, 0, 'the receipt correctly reads 0 — the 300 was covered, not owed');
  assert.equal(receipt.isSettled, true);
});

test('T4 (Awais regression): a package-less customer paying 2,000 on an unpriced month still follows to a 2,000 package', () => {
  const before = createInitialState(['Awais Tester']);
  assert.equal(customerOf(before).monthlySellingAmount, null);
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 2000, date: '2026-10-10', method: 'Cash',
  }, OCT_10);
  assert.deepEqual(receipt.packageAutoSet, { fee: 2000, packageLabel: '5Mbps / 200GB' });
  const customer = customerOf(nextState);
  assert.equal(customer.monthlySellingAmount, 2000);
  assert.equal(customer.packageSpeed, '5Mbps / 200GB');
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 2000);
  assert.equal(balanceOf(nextState, '2026-10'), 0);
  const november = generateMonthlyBillsThroughCurrentMonth(nextState, new Date(2026, 10, 2, 12));
  assert.equal(Number(billOf(november, '2026-11').dueAmount), 2000);
});

test('T5 (hand-priced regression): a full payment of a hand-priced 1,500 bill still sets the package to 1,500', () => {
  let before = createInitialState(['Hand Priced Tester']);
  before = saveBillMonth(before, 'seed-001', { month: '2026-10', dueAmount: 1500, status: 'pending' }, OCT_2);
  const { nextState, receipt } = executeQuickCollection(before, {
    customerId: 'seed-001', month: '2026-10', amount: 1500, date: '2026-10-10', method: 'Cash',
  }, OCT_10);
  assert.deepEqual(receipt.packageAutoSet, { fee: 1500, packageLabel: '5Mbps / 150GB' });
  assert.equal(customerOf(nextState).monthlySellingAmount, 1500);
  assert.equal(customerOf(nextState).packageSpeed, '5Mbps / 150GB');
  assert.equal(Number(billOf(nextState, '2026-10').dueAmount), 1500, 'the hand-priced bill stands at its own price');
  assert.equal(balanceOf(nextState, '2026-10'), 0, 'the hand-priced bill itself settles normally');
});

test('T6 (preview–receipt agreement): the confirm-step preview and the saved receipt agree at 300 for the partial case', () => {
  const before = decemberPricedState();
  // The confirm step's figure, built the way the modal builds it:
  // payableTotal at form open minus the amount being paid.
  const previewRemainingCents = Math.max(0, Math.round((getCustomerPaymentDefaults(before, 'seed-001', DEC_4, null)?.payableTotal ?? 0) * 100) - Math.round(2700 * 100));
  assert.equal(previewRemainingCents, 30000, 'the preview shows 300 remaining before save');
  const preview = receiptPreviewFor({
    customer: customerOf(before),
    amount: 2700,
    amountWords: 'Two thousand seven hundred',
    method: 'Easypaisa',
    receiptNumber: 'TEST-1',
    date: '2026-12-04',
    billMonth: '2026-12',
    remainingBalanceCents: previewRemainingCents,
    area: 'Test Mohalla',
    salesTaxCents: null,
    split: false,
  });
  assert.equal(preview.remainingBalanceCents, 30000);
  assert.match(receiptPreviewLineText(preview), /Remaining balance: PKR 300/);
  const { receipt } = collectDecember(before, 2700, 'TESTTID0005');
  assert.equal(receipt.payableRemaining * 100, preview.remainingBalanceCents, 'the saved receipt agrees with the preview — the exact contradiction this bug created');
});

test('T7 (image figure): the canvas reads 300 for the partial receipt — and 0 for a genuinely settled one', () => {
  const before = decemberPricedState();
  const { receipt } = collectDecember(before, 2700, 'TESTTID0006');
  assert.equal(firstFiniteRemainingPayable(receipt), 300, 'the image figure is the 300 remainder, not 0');
  const settled = collectDecember(decemberPricedState(), 3000, 'TESTTID0007');
  assert.equal(settled.receipt.payableRemaining, 0);
  assert.equal(settled.receipt.isSettled, true);
  assert.equal(firstFiniteRemainingPayable(settled.receipt), 0, 'a full payment still reads 0 + settled');
});
