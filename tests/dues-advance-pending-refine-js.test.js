import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdvanceDashboard } from '../advance-dashboard.js';
import {
  calculatePendingClearance,
  pendingClearanceCountText,
  renderDashboardPendingClearance
} from '../dashboard-pending-clearance.js';
import {
  normalizeLedgerRefine,
  ledgerRefineMatches,
  searchLedgerByRefine,
  ledgerRefineSummary
} from '../ledger-refine-search.js';

// Pattern-fake data only.
const cust = (id, payments, extra = {}) => ({
  id,
  customerNumber: extra.n ?? 1,
  name: extra.name ?? 'Holder A',
  mohalla: extra.mohalla ?? 'Mohalla A',
  ...(extra.archived !== undefined ? { archived: extra.archived } : {}),
  bills: [{ month: '2026-10', dueAmount: extra.due ?? 0, payments }]
});
const advPay = (id, amount, date = '2026-12-05', extra = {}) => ({ id, amount, date, kind: 'advance', ...extra });
const clr = (paymentId) => ({
  id: 'clr-' + paymentId, paymentId, customer: 'Cust A', method: 'cheque',
  status: 'pending', dateRecorded: '2026-12-02'
});
const pay = (id, amount, extra = {}) => ({ id, amount, date: '2026-12-02', method: 'Bank Transfer', ...extra });
const entry = (extra = {}) => ({
  customerName: 'Raza Ahmed', paidBy: '', collectionMohalla: 'Mohalla A',
  method: 'Cash', amount: 1000, ...extra
});

test('advance: Urdu-digit month, date and amount fold to the same figure', () => {
  const state = { customers: [cust('c1', [advPay('p1', '۱۵۰۰', '۲۰۲۶-۱۲-۰۵')])] };
  assert.equal(buildAdvanceDashboard(state, '۲۰۲۶-۱۲').collectedThisMonthCents, 150000);
});

test('advance: comma amount counts; boolean, array, hex, negative and junk amounts do not', () => {
  const state = { customers: [cust('c1', [
    advPay('p1', '1,500'), advPay('p2', true), advPay('p3', [2000]),
    advPay('p4', '0x10'), advPay('p5', -500), advPay('p6', '1500abc'), advPay('p7', '')
  ])] };
  assert.equal(buildAdvanceDashboard(state, '2026-12').collectedThisMonthCents, 150000);
});

test('advance: invalid calendar dates and invalid months never count', () => {
  const state = { customers: [cust('c1', [advPay('p1', 1000, '2026-12-99'), advPay('p2', 1000, '2026-02-30')])] };
  assert.equal(buildAdvanceDashboard(state, '2026-12').collectedThisMonthCents, 0);
  const badMonth = { customers: [cust('c1', [advPay('p1', 1000, '2026-13-01')])] };
  assert.equal(buildAdvanceDashboard(badMonth, '2026-13').collectedThisMonthCents, 0);
});

test('advance: a duplicate payment id counts once in the collected figure', () => {
  const customer = cust('c1', [advPay('p1', 1000)]);
  customer.bills.push({ month: '2026-11', dueAmount: 0, payments: [advPay('p1', 1000)] });
  assert.equal(buildAdvanceDashboard({ customers: [customer] }, '2026-12').collectedThisMonthCents, 100000);
});

test('advance: a duplicate customer row is one holder, held once', () => {
  const customer = cust('c1', [advPay('p1', 1000)]);
  const summary = buildAdvanceDashboard({ customers: [customer, { ...customer }] }, '2026-12');
  assert.equal(summary.heldTotalCents, 100000);
  assert.equal(summary.holders.length, 1);
});

test('advance: placeholder name and mohalla read blank; customer numbers sort by their digits', () => {
  const summary = buildAdvanceDashboard({ customers: [
    cust('c1', [advPay('p1', 1000)], { n: '10', name: 'Holder B' }),
    cust('c2', [advPay('p2', 1000)], { n: '9a', name: 'N/A', mohalla: '-' })
  ] }, '2026-12');
  assert.equal(summary.holders[0].customerId, 'c2');
  assert.equal(summary.holders[0].customerName, '');
  assert.equal(summary.holders[0].mohalla, '');
});

test('advance: damaged rows and a throwing name getter never break the builder', () => {
  const evil = cust('cx', [advPay('px', 500)]);
  Object.defineProperty(evil, 'name', { get() { throw new Error('x'); } });
  const summary = buildAdvanceDashboard(
    { customers: [null, 'x', [], evil, cust('c1', [null, 'y', advPay('p1', 1000)])] }, '2026-12');
  assert.equal(summary.collectedThisMonthCents, 150000);
  assert.equal(summary.holders.length, 2);
});

test('advance: every voided spelling is excluded and a written false stays live', () => {
  const state = { customers: [cust('c1', [
    advPay('p1', 1000, '2026-12-05', { voided: 'true' }),
    advPay('p2', 1000, '2026-12-05', { voided: 1 }),
    advPay('p3', 1000, '2026-12-05', { voided: 'yes' }),
    advPay('p4', 1000, '2026-12-05', { voided: 'false' })
  ])] };
  assert.equal(buildAdvanceDashboard(state, '2026-12').collectedThisMonthCents, 100000);
});

test('pending: junk amounts never NaN the total; comma and Urdu amounts count', () => {
  const state = { customers: [cust('c1', [
    pay('p1', 'abc'), pay('p2', '1,500'), pay('p3', '۵۰۰'),
    pay('p4', true), pay('p5', [700]), pay('p6', '0x10')
  ])] };
  assert.deepEqual(
    calculatePendingClearance(state, [clr('p1'), clr('p2'), clr('p3'), clr('p4'), clr('p5'), clr('p6')]),
    { amountCents: 200000, count: 2 });
});

test('pending: every voided spelling is excluded and a written false stays live', () => {
  const state = { customers: [cust('c1', [
    pay('p1', 1000, { voided: 'true' }), pay('p2', 1000, { voided: 'yes' }),
    pay('p3', 1000, { voided: 'false' })
  ])] };
  assert.deepEqual(calculatePendingClearance(state, [clr('p1'), clr('p2'), clr('p3')]),
    { amountCents: 100000, count: 1 });
});

test('pending: damaged bills and payments containers never throw', () => {
  const state = { customers: [
    { id: 'c1', bills: {} }, { id: 'c2', bills: [{ payments: {} }] },
    null, 'x', cust('c3', [pay('p1', 1000)])
  ] };
  assert.deepEqual(calculatePendingClearance(state, [clr('p1')]), { amountCents: 100000, count: 1 });
});

test('pending: a numeric payment id matches its text form; a placeholder id never matches', () => {
  const state = { customers: [cust('c1', [pay(123, 1000), pay('N/A', 500)])] };
  assert.deepEqual(calculatePendingClearance(state, [clr('123'), clr('N/A')]),
    { amountCents: 100000, count: 1 });
});

test('pending: archived spellings are excluded and a written false stays live', () => {
  const state = { customers: [
    cust('c1', [pay('p1', 1000)], { archived: 'true' }),
    cust('c2', [pay('p2', 1000)], { archived: 'false' })
  ] };
  assert.deepEqual(calculatePendingClearance(state, [clr('p1'), clr('p2')]),
    { amountCents: 100000, count: 1 });
});

test('pending: a live duplicate replaces a voided first copy of the same payment', () => {
  const state = { customers: [
    cust('c1', [pay('p1', 1000, { voided: true })]),
    cust('c2', [pay('p1', 1000)])
  ] };
  assert.deepEqual(calculatePendingClearance(state, [clr('p1')]), { amountCents: 100000, count: 1 });
});

test('pending: a damaged summary is sanitized in the count line and the render', () => {
  assert.equal(pendingClearanceCountText({ count: '1' }), pendingClearanceCountText({ count: 1 }));
  assert.equal(pendingClearanceCountText({ count: NaN }), pendingClearanceCountText({ count: 0 }));
  assert.equal(pendingClearanceCountText(null), pendingClearanceCountText({ count: 0 }));
  const els = {};
  const doc = { getElementById: (id) => els[id] ?? (els[id] = { textContent: '', hidden: false }) };
  renderDashboardPendingClearance(doc, { amountCents: '150000', count: '0' });
  assert.equal(els.pclPendingTotal.textContent, 'PKR 1,500');
  assert.equal(els.pendingClearanceSection.hidden, true);
});

test('refine summary: voided spellings and damaged rows skip; strict amounts, paisa-exact total', () => {
  assert.deepEqual(ledgerRefineSummary([
    entry(), entry({ voided: 'true' }), entry({ voided: 'yes' }),
    entry({ voided: 'false', amount: '1,500' }), entry({ amount: '۵۰۰' }),
    entry({ amount: true }), entry({ amount: [9] }), entry({ amount: -200 }),
    null, 'x', []
  ]), { count: 6, total: 3000 });
  assert.equal(ledgerRefineSummary([entry({ amount: 0.1 }), entry({ amount: 0.2 })]).total, 0.3);
});

test('refine: placeholder and non-text fields never fake-match', () => {
  assert.equal(ledgerRefineMatches(
    entry({ customerName: 'N/A', collectionMohalla: '---', method: 'Unknown' }), 'n/a'), false);
  assert.equal(ledgerRefineMatches(
    entry({ customerName: ['Raza'], paidBy: true, collectionMohalla: 12345, method: ['Cash'] }), 'raza'), false);
  assert.equal(ledgerRefineMatches(entry({ customerName: '', paidBy: true }), 'true'), false);
});

test('refine: zero-width and diacritic spellings fold to the plain name', () => {
  assert.equal(normalizeLedgerRefine('\u200b\u200c\u200d').active, false);
  assert.equal(ledgerRefineMatches(entry({ customerName: 'Ra\u200bza Ahmed' }), 'raza'), true);
  assert.equal(ledgerRefineMatches(entry({ customerName: 'Rāza Ahmed' }), 'raza'), true);
});

test('refine: method terms match through punctuation', () => {
  assert.equal(ledgerRefineMatches(entry({ method: 'Bank Transfer' }), 'bank-transfer'), true);
  assert.equal(ledgerRefineMatches(entry({ method: 'Cash' }), 'cash,'), true);
});

test('refine: a throwing getter entry never breaks search or summary', () => {
  const evil = {};
  Object.defineProperty(evil, 'customerName', { get() { throw new Error('x'); } });
  assert.equal(searchLedgerByRefine([evil, entry()], 'raza').length, 1);
  assert.equal(ledgerRefineSummary([evil, entry()]).count, 2);
});
