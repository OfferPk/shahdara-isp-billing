/**
 * december-paid-due-history.test.js — owner bug report 2026-12-16
 * (pattern only, synthetic figures): November bill paid, December
 * bill not paid, yet the customer showed Paid, appeared Paid up in
 * Collect, and was absent from the due list. Root cause: the
 * December bill was missing/unpriced (price-schedule gap), so there
 * was no open December balance anywhere — Collect's Paid pool read
 * "has bills + zero dues" as settled. Fix: the missing/unpriced
 * current month is a real due at the known price (helper in core),
 * the generator prices/generates it from the saved selling amount
 * for established billing, Collect and the due list both surface
 * it, and a genuine advance covering it stays Paid. Plus the
 * receipt-history seam: name tap opens month-by-month history.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePaymentAllocations, derivedBillStatus, generateMonthlyBillsThroughCurrentMonth, missingCurrentMonthBillDue } from '../core.js';
import { calculateTopDefaulters } from '../dashboard-top-defaulters.js';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';
import { customerPaymentHistory } from '../receipt-finder.js';

let n = 0;
const bill = (month, dueAmount, payments = [], extra = {}) => ({ id: `b${++n}`, month, dueAmount, status: 'pending', payments, ...extra });
const pay = (amount, date, extra = {}) => ({ id: `p${++n}`, amount, date, method: 'Cash', ...extra });
const cust = (bills, extra = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern Customer', serviceStatus: 'active',
  monthlySellingAmount: 1000,
  monthlyPriceSchedule: [{ amount: 1000, effectiveMonth: '2026-01' }],
  bills, ...extra
});
const REF = new Date('2026-12-16T12:00:00Z');

for (const [label, bills] of [
  ['December bill missing', [bill('2026-11', 1000, [pay(1000, '2026-11-10')])]],
  ['December bill unpriced', [bill('2026-11', 1000, [pay(1000, '2026-11-10')]), bill('2026-12', null)]],
  ['December bill zero unflagged', [bill('2026-11', 1000, [pay(1000, '2026-11-10')]), bill('2026-12', 0)]]
]) {
  test(`November paid + ${label}: December due, Collect due, due list lists it`, () => {
    const customer = cust(bills);
    const state = { customers: [customer] };
    const allocations = calculatePaymentAllocations(state);
    const missing = missingCurrentMonthBillDue(customer, '2026-12', allocations);
    assert.equal(missing.amountCents, 100000, 'December is due at the known price');
    const due = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
    assert.equal(due.accounts.length, 1, 'customer appears in the due list');
    assert.equal(due.accounts[0].totalOutstanding, 1000);
    assert.deepEqual(due.accounts[0].unpaidMonths.map((m) => m.month), ['2026-12']);
    assert.equal(getPendingCollectionCustomers(state, '', 'paid', REF).length, 0, 'not Paid up in Collect');
    const collectDue = getPendingCollectionCustomers(state, '', 'all-dues', REF);
    assert.equal(collectDue.length, 1, 'Collect dues include the customer');
    assert.equal(collectDue[0].totalDues, 1000);
  });
}

test('generator creates/prices December from the selling amount when the schedule has no applicable entry', () => {
  const future = cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')])], { monthlyPriceSchedule: [{ amount: 1000, effectiveMonth: '2027-01' }] });
  const generated = generateMonthlyBillsThroughCurrentMonth({ customers: [future] }, REF).customers[0];
  assert.deepEqual(generated.bills.map((b) => b.month).sort(), ['2026-11', '2026-12'], 'only December is created, no backfill');
  assert.equal(generated.bills.find((b) => b.month === '2026-12').dueAmount, 1000);

  const unpriced = cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')]), bill('2026-12', null)], { monthlyPriceSchedule: [{ amount: 1000, effectiveMonth: '2027-01' }] });
  const priced = generateMonthlyBillsThroughCurrentMonth({ customers: [unpriced] }, REF).customers[0];
  assert.equal(priced.bills.find((b) => b.month === '2026-12').dueAmount, 1000, 'existing unpriced December priced in place');

  const neverBilled = cust([], { monthlyPriceSchedule: [] });
  const untouched = generateMonthlyBillsThroughCurrentMonth({ customers: [neverBilled] }, REF).customers[0];
  assert.equal(untouched.bills.length, 0, 'never-billed customer gets no invented bill');
});

test('genuine advance covering a missing December bill stays Paid', () => {
  const customer = cust([bill('2026-11', 1000, [pay(2000, '2026-11-10')])]);
  const state = { customers: [customer] };
  const allocations = calculatePaymentAllocations(state);
  assert.equal(missingCurrentMonthBillDue(customer, '2026-12', allocations).amountCents, 0);
  assert.equal(calculateTopDefaulters(state, { referenceDate: REF, limit: null }).accounts.length, 0);
  assert.equal(getPendingCollectionCustomers(state, '', 'paid', REF).length, 1, 'advance holder stays Paid up');
});

test('partial November payment is unchanged: December priced bill stays due', () => {
  const customer = cust([bill('2026-11', 1000, [pay(400, '2026-11-10')]), bill('2026-12', 1000)]);
  const state = { customers: [customer] };
  const allocations = calculatePaymentAllocations(state);
  assert.equal(missingCurrentMonthBillDue(customer, '2026-12', allocations), null, 'priced December is owned by allocations');
  assert.equal(derivedBillStatus(customer, customer.bills[0], allocations), 'partial');
  assert.equal(calculateTopDefaulters(state, { referenceDate: REF, limit: null }).accounts[0].totalOutstanding, 1600);
});

test('receipt history rows: months, payment dates, voided marked, missing December shown due', () => {
  const customer = cust([
    bill('2026-10', 1000, [pay(1000, '2026-10-09')]),
    bill('2026-11', 1000, [pay(1000, '2026-11-10'), pay(500, '2026-11-11', { voided: true })])
  ]);
  const allocations = calculatePaymentAllocations({ customers: [customer] });
  const rows = customerPaymentHistory(customer, {
    statusForBill: (b) => ({ status: derivedBillStatus(customer, b, allocations), balanceDueCents: allocations.forMonth('c1', b.month)?.balanceDueCents ?? null }),
    missingMonthDue: missingCurrentMonthBillDue(customer, '2026-12', allocations)
  });
  assert.deepEqual(rows.map((r) => r.month), ['2026-12', '2026-11', '2026-10'], 'newest month first');
  assert.equal(rows[0].status, 'pending');
  assert.equal(rows[0].balanceDueCents, 100000);
  assert.equal(rows[0].missingBill, true);
  assert.equal(rows[1].status, 'paid');
  assert.equal(rows[1].paidTotal, 1000, 'voided payment never counted');
  assert.equal(rows[1].payments[0].voided, true, 'voided payment listed and marked');
  assert.equal(rows[1].payments[1].date, '2026-11-10');
});

test('name tap wiring: accessible button, dialog, history opener', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(app.includes('data-receipt-history-open'), 'name carries the history tap hook');
  assert.ok(app.includes('class="receipt-finder-name receipt-history-name" type="button"'), 'name is a real button');
  assert.ok(app.includes('openReceiptHistoryDialog(button.dataset.customerId)'), 'tap opens the history');
  assert.ok(html.includes('id="receiptHistoryDialog"'), 'history dialog exists');
  assert.ok(styles.includes('.receipt-history-name {'), 'tap target styled');
  assert.ok(/\.receipt-history-name \{[^}]*min-height: 44px/.test(styles), '44px tap target');
});
