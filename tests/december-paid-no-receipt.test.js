/**
 * december-paid-no-receipt.test.js — owner bug report (pattern only,
 * synthetic figures): the current month read Paid with no receipt and
 * balance 0 although its bill was unpaid, and the customer was absent
 * from the due list. Root cause: a late collection recorded against a
 * later month minted untargeted excess credit that flowed FORWARD past
 * older unpaid arrears and settled the current month — arrears money
 * masquerading as advance. Fix: untargeted excess settles earlier
 * unpaid bills oldest-first before flowing forward; targeted advance
 * credit stays reserved for its month; genuine advance (no arrears)
 * still marks the next month Paid. A payment id copied onto two bills
 * is counted once, never twice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePaymentAllocations, derivedBillStatus } from '../core.js';
import { calculateTopDefaulters } from '../dashboard-top-defaulters.js';
import { currentBillPresentation } from '../profile-ui.js';

let n = 0;
const bill = (month, dueAmount, payments = []) => ({ id: `b${++n}`, month, dueAmount, status: 'pending', payments });
const pay = (amount, date, extra = {}) => ({ id: `p${++n}`, amount, date, method: 'Cash', ...extra });
const customer = (bills) => ({ id: 'c1', customerNumber: 1, name: 'Pattern Customer', serviceStatus: 'active', bills });
const REF = new Date('2026-12-15T12:00:00Z');

test('late arrears collection no longer marks the current month Paid', () => {
  // Six months billed at 1,000; only 5,300 ever received, recorded
  // late against the September/October bills. December has no receipt
  // and no genuine advance covers it: it must read due, not Paid.
  const cust = customer([
    bill('2026-07', 1000),
    bill('2026-08', 1000),
    bill('2026-09', 1000, [pay(2000, '2026-10-28'), pay(2000, '2026-10-28')]),
    bill('2026-10', 1000, [pay(1300, '2026-10-29')]),
    bill('2026-11', 1000),
    bill('2026-12', 1000)
  ]);
  const state = { customers: [cust] };
  const allocations = calculatePaymentAllocations(state);
  const december = cust.bills.at(-1);
  assert.equal(allocations.forMonth('c1', '2026-07').balanceDueCents, 0, 'oldest arrears settled first');
  assert.equal(allocations.forMonth('c1', '2026-08').balanceDueCents, 0);
  assert.equal(allocations.forMonth('c1', '2026-12').balanceDueCents, 70000, 'December keeps its real remaining due');
  assert.notEqual(derivedBillStatus(cust, december, allocations), 'paid');
  const presentation = currentBillPresentation(cust, '2026-12', allocations);
  assert.equal(presentation.receivedAmountLabel, 'No receipts');
  assert.notEqual(presentation.statusLabel, 'Paid');
  assert.equal(presentation.balanceDueCents, 70000);
  const due = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
  assert.equal(due.accounts.length, 1, 'customer appears in the due list');
  assert.equal(due.accounts[0].totalOutstanding, 700);
  assert.deepEqual(due.accounts[0].unpaidMonths.map(m => m.month), ['2026-12']);
});

test('genuine advance with no arrears still marks the next month Paid', () => {
  const cust = customer([
    bill('2026-11', 1000, [pay(2000, '2026-11-03')]),
    bill('2026-12', 1000)
  ]);
  const allocations = calculatePaymentAllocations({ customers: [cust] });
  assert.equal(allocations.forMonth('c1', '2026-12').balanceDueCents, 0);
  assert.equal(allocations.forMonth('c1', '2026-12').creditAppliedCents, 100000);
  assert.equal(derivedBillStatus(cust, cust.bills.at(-1), allocations), 'paid');
  const due = calculateTopDefaulters({ customers: [cust] }, { referenceDate: REF, limit: null });
  assert.equal(due.accounts.length, 0);
});

test('targeted advance stays reserved and never backfills arrears', () => {
  const cust = customer([
    bill('2026-11', 1000),
    bill('2026-10', 1000, [pay(2000, '2026-10-29', { kind: 'advance', targetMonth: '2026-12' })]),
    bill('2026-12', 1000)
  ]);
  const allocations = calculatePaymentAllocations({ customers: [cust] });
  assert.equal(allocations.forMonth('c1', '2026-11').balanceDueCents, 100000, 'November arrears untouched by reserved money');
  assert.equal(allocations.forMonth('c1', '2026-12').balanceDueCents, 0, 'targeted month served');
  assert.equal(derivedBillStatus(cust, cust.bills.at(-1), allocations), 'paid');
});

test('a payment id copied onto two bills is counted once', () => {
  const shared = pay(2000, '2026-10-28');
  const cust = customer([
    bill('2026-09', 1000, [shared]),
    bill('2026-10', 1000, [shared]),
    bill('2026-11', 1000),
    bill('2026-12', 1000)
  ]);
  const allocations = calculatePaymentAllocations({ customers: [cust] });
  assert.equal(allocations.forMonth('c1', '2026-12').balanceDueCents, 100000, 'no phantom credit from the copy');
  assert.equal(derivedBillStatus(cust, cust.bills.at(-1), allocations), 'pending');
});

test('excess on an unpriced bill backfills arrears before flowing forward', () => {
  const cust = customer([
    bill('2026-10', 1000),
    bill('2026-11', null, [pay(1500, '2026-11-10')]),
    bill('2026-12', 1000)
  ]);
  const allocations = calculatePaymentAllocations({ customers: [cust] });
  assert.equal(allocations.forMonth('c1', '2026-10').balanceDueCents, 0);
  assert.equal(allocations.forMonth('c1', '2026-12').balanceDueCents, 50000);
});
