// Dues List JS batch (next28): month-end-wizard + revenue-stream-breakdown
// + fixed-overheads. Strict money (boolean never Rs. 1, Urdu digits and
// comma grouping readable, blank/placeholder always unset), duplicate ids
// canonical once, impossible months/dates dropped, voided in every
// spelling excluded ('false' stays live). Synthetic pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeOverheads, updateOverheadDefault, postOverhead,
  overheadPostingFor, bandwidthDueStatus
} from '../fixed-overheads.js';
import { buildRevenueStreamBreakdown } from '../revenue-stream-breakdown.js';
import {
  previousMonthKey, pktDateKeyOfInstant, buildMonthEndPreflight,
  monthEndWizardStepsHtml
} from '../month-end-wizard.js';

const REF = new Date('2026-10-27T12:00:00Z');
const emptyState = () => ({ customers: [], expenses: [] });

// ---------------------------------------------------------- fixed-overheads

test('overheads: strict money — boolean never Rs. 1, Urdu digits and commas readable', () => {
  assert.throws(
    () => postOverhead(emptyState(), { templates: [], postings: [] }, 'olt-wapda', { amount: true, date: '2026-10-10' }),
    /positive overhead amount/
  );
  const urdu = postOverhead(emptyState(), { templates: [], postings: [] }, 'olt-wapda', { amount: '۵۰۰۰', date: '2026-10-10' });
  assert.equal(urdu.state.expenses[0].amount, 5000);
  const comma = postOverhead(emptyState(), { templates: [], postings: [] }, 'olt-wapda', { amount: '35,000', date: '2026-10-10' });
  assert.equal(comma.state.expenses[0].amount, 35000);
});

test('overheads: blank/placeholder default amount clears (unset, never an error)', () => {
  const withDefault = { templates: [{ id: 'olt-wapda', defaultAmount: 5000 }], postings: [] };
  assert.deepEqual(updateOverheadDefault(withDefault, 'olt-wapda', '   ').templates, []);
  assert.deepEqual(updateOverheadDefault(withDefault, 'olt-wapda', 'Not set').templates, []);
});

test('overheads: posting whose month differs from its expense date is dropped', () => {
  const cleaned = sanitizeOverheads({ templates: [], postings: [
    { id: 'x', templateId: 'olt-wapda', month: '2026-10', expenseId: 'e1', amount: 100, date: '2026-09-05' }
  ] });
  assert.equal(cleaned.postings.length, 0);
});

test('overheads: duplicate posting id is canonical once; stale+repost pair survives', () => {
  const dup = sanitizeOverheads({ templates: [], postings: [
    { id: 'x', templateId: 'olt-wapda', month: '2026-10', expenseId: 'e1', amount: 100, date: '2026-10-05' },
    { id: 'x', templateId: 'olt-wapda', month: '2026-10', expenseId: 'e2', amount: 200, date: '2026-10-06' }
  ] });
  assert.equal(dup.postings.length, 1);
  assert.equal(dup.postings[0].amount, 100);
  const pair = { templates: [], postings: [
    { id: 'a', templateId: 'olt-wapda', month: '2026-10', expenseId: 'gone', amount: 100, date: '2026-10-05' },
    { id: 'b', templateId: 'olt-wapda', month: '2026-10', expenseId: 'e2', amount: 200, date: '2026-10-06' }
  ] };
  const live = overheadPostingFor(pair,
    { customers: [], expenses: [{ id: 'e2', date: '2026-10-06', amount: 200, category: 'Electricity' }] },
    'olt-wapda', '2026-10');
  assert.equal(live.id, 'b');
});

test('overheads: direct expense clears banner only when real, live and readable', () => {
  const empty = { templates: [], postings: [] };
  const withExpense = (row) => bandwidthDueStatus({ customers: [], expenses: [row] }, empty, REF).due;
  assert.equal(withExpense({ id: 'e', date: '2026-10-03', amount: 0, category: 'Nayatel bill' }), true);
  assert.equal(withExpense({ id: 'e', date: '2026-10-99', amount: 35000, category: 'Nayatel bill' }), true);
  assert.equal(withExpense({ id: 'e', date: '2026-10-03', amount: 35000, category: 'Nayatel bill', voided: true }), true);
  assert.equal(withExpense({ id: 'e', date: '2026-10-03', amount: 35000, category: 'Nayatel bill', voided: 'true' }), true);
  assert.equal(withExpense({ id: 'e', date: '2026-10-03', amount: '۳۵۰۰۰', category: 'Nayatel bill', voided: 'false' }), false);
});

test('overheads: empty expenseId never proves a posting is live', () => {
  const data = { templates: [], postings: [
    { id: 'x', templateId: 'olt-wapda', month: '2026-10', expenseId: '', amount: 100, date: '2026-10-05' }
  ] };
  const state = { customers: [], expenses: [{ id: '', date: '2026-10-05', amount: 100, category: 'Electricity' }] };
  assert.equal(overheadPostingFor(data, state, 'olt-wapda', '2026-10'), null);
});

// ------------------------------------------------------- revenue-stream

const bill = (month, overrides = {}) => ({
  id: `bill-${month}`, month, dueAmount: 3000, dueDate: `${month}-05`, status: 'pending',
  payments: [], generated: true, priceSnapshot: 3000,
  createdAt: '2026-09-01T00:00:00.000Z', amountHistory: [], ...overrides
});
const customer = (id, bills, overrides = {}) => ({
  id, customerNumber: 7, name: `Synthetic ${id}`, archived: false, billingStartMonth: null,
  monthlyPriceSchedule: [{ effectiveMonth: '2026-08', amount: 3000 }],
  installmentPlans: [], bills, ...overrides
});
const payment = (id, overrides = {}) => ({ id, date: '2026-10-06', amount: 0, method: 'Cash', ...overrides });

test('revenue: strict money — Urdu digits readable, boolean never Rs. 1', () => {
  const urdu = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { payments: [payment('p1', { amount: '۳۰۰۰' })] })])] }, '2026-10');
  assert.equal(urdu.totalCents, 300000);
  const bool = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { payments: [payment('p1', { amount: true })] })])] }, '2026-10');
  assert.equal(bool.totalCents, 0);
  const fee = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10')], { addedOn: '2026-10-02', connectionFee: '۱۵۰۰' })] }, '2026-10');
  assert.equal(fee.connectionCents, 150000);
  const boolFee = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10')], { addedOn: '2026-10-02', connectionFee: true })] }, '2026-10');
  assert.equal(boolFee.connectionCents, 0);
  const shifting = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { shiftingFee: '۵۰۰', payments: [payment('p1', { amount: 3500 })] })])] }, '2026-10');
  assert.equal(shifting.shiftingCents, 50000);
});

test('revenue: negative payment is not collected cash', () => {
  const data = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { payments: [payment('p1', { amount: -3000 })] })])] }, '2026-10');
  assert.equal(data.totalCents, 0);
  assert.equal(data.paymentCount, 0);
});

test('revenue: impossible payment date never enters a stream', () => {
  const data = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { payments: [payment('p1', { amount: 3000, date: '2026-10-99' })] })])] }, '2026-10');
  assert.equal(data.totalCents, 0);
  assert.equal(data.paymentCount, 0);
});

test('revenue: duplicate payment id counted once', () => {
  const data = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { payments: [payment('p1', { amount: 3000 }), payment('p1', { amount: 3000 })] })])] }, '2026-10');
  assert.equal(data.totalCents, 300000);
  assert.equal(data.paymentCount, 1);
});

test('revenue: duplicate customer record contributes fee and payments once', () => {
  const record = () => customer('c1',
    [bill('2026-10', { payments: [payment('p1', { amount: 3000 })] })],
    { addedOn: '2026-10-02', connectionFee: 1500 });
  const data = buildRevenueStreamBreakdown({ customers: [record(), record()] }, '2026-10');
  assert.equal(data.connectionCents, 150000);
  assert.equal(data.totalCents, 450000);
  assert.equal(data.paymentCount, 1);
});

test('revenue: impossible month is honest zeros', () => {
  const data = buildRevenueStreamBreakdown(
    { customers: [customer('c1', [bill('2026-10', { payments: [payment('p1', { amount: 3000, date: '2026-13-06' })] })])] }, '2026-13');
  assert.equal(data.totalCents, 0);
  assert.equal(data.paymentCount, 0);
});

// -------------------------------------------------------- month-end wizard

test('wizard: Urdu-digit and space-padded month keys are honoured', () => {
  assert.equal(previousMonthKey('۲۰۲۶-۰۱'), '2025-12');
  const report = buildMonthEndPreflight({
    state: emptyState(), month: ' 2026-10 ',
    referenceDate: new Date('2026-12-03T10:00:00Z')
  });
  assert.equal(report.month, '2026-10');
});

test('wizard: year-zero month never produces a broken previous key', () => {
  assert.equal(previousMonthKey('0000-01'), '');
  assert.equal(previousMonthKey('0001-01'), '');
});

test('wizard: impossible instant date is null, never rolled over', () => {
  assert.equal(pktDateKeyOfInstant('2026-02-30T10:00:00.000Z'), null);
  assert.equal(pktDateKeyOfInstant('2026-10-31T19:30:00.000Z'), '2026-11-01');
});

test('wizard: epoch-number backup record is honoured', () => {
  const report = buildMonthEndPreflight({
    state: emptyState(),
    backupRecord: { lastExportAt: Date.parse('2026-11-01T06:00:00.000Z') },
    month: '2026-10', referenceDate: new Date('2026-11-03T10:00:00Z')
  });
  assert.equal(report.steps.find((step) => step.id === 'backup').status, 'pass');
});

test('wizard: step status is whitelisted, never raw HTML injection', () => {
  const html = monthEndWizardStepsHtml({
    month: '2026-10',
    steps: [{ id: 'shops', status: 'x"><script>alert(1)</script>', unsettledShops: [], totalUnsettled: 0 }]
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('month-end-wizard-step--warn'));
});
