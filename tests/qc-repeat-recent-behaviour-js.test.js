// Quick Collect repeat/recent/behaviour JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { repeatPaymentFormTarget, repeatPaymentHtml } from '../repeat-payment.js';
import {
  buildRecentPayments, buildRecentPaymentPills, filterRecentPayments,
} from '../recent-payments.js';
import {
  validBehaviourDate, normalizeBehaviourBillList, findBehaviourBill,
  recordBehaviourBill, behaviourBandLabel, behaviourSummaryForCustomer,
  behaviourSummaries, behaviourSummaryText, behaviourAllHtml, behaviourCsv,
} from '../payment-behaviour.js';

const st = (payments) => ({ customers: [{ id: 'cust-a', customerNumber: 1, name: 'Fake Ahmed', bills: [{ month: '2026-10', payments }] }] });
const pay = (id, date, amount, method = 'Cash', extra = {}) => ({ id, date, amount, method, ...extra });

test('1 repeat id folds Urdu digits and collapses spaces', () => {
  assert.equal(repeatPaymentFormTarget('cust-۱۲۳').customerId, 'cust-123');
  assert.equal(repeatPaymentFormTarget('cust  9').customerId, 'cust 9');
});
test('2 repeat id strips bidi/control marks', () => {
  assert.equal(repeatPaymentFormTarget('cu\u202Est-1\n').customerId, 'cust-1');
  assert.equal(repeatPaymentFormTarget('\u200B\u202E'), null);
});
test('3 repeat overlong id refused', () => {
  assert.equal(repeatPaymentFormTarget('x'.repeat(200)), null);
  assert.equal(repeatPaymentHtml({ customerId: 'x'.repeat(200), amount: '' }), '');
});
test('4 repeat html refuses extra carried fields and array target', () => {
  assert.equal(repeatPaymentHtml({ customerId: 'c1', amount: '', method: 'Cash' }), '');
  assert.equal(repeatPaymentHtml(Object.assign([], { customerId: 'c1', amount: '' })), '');
});
test('5 repeat html survives a throwing getter', () => {
  const target = Object.defineProperty({ amount: '' }, 'customerId', { get() { throw new Error('x'); } });
  assert.equal(repeatPaymentHtml(target), '');
});
test('6 recent calendar-invalid dates are skipped', () => {
  const rows = buildRecentPayments(st([
    pay('p1', '2026-02-31', 100), pay('p2', '2026-13-01', 100), pay('p3', '2026-10-05', 100),
  ]));
  assert.deepEqual(rows.map((r) => r.paymentId), ['p3']);
});
test('7 recent amount is strict, Urdu-digit string read', () => {
  const rows = buildRecentPayments(st([
    pay('a', '2026-10-01', -500), pay('b', '2026-10-02', true),
    pay('c', '2026-10-03', ''), pay('d', '2026-10-04', '۱۵۰۰'),
    pay('e', '2026-10-05', 0),
  ]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].paymentId, 'd');
  assert.equal(rows[0].amount, 1500);
});
test('8 recent duplicate paymentId is one row, later copy wins', () => {
  const rows = buildRecentPayments(st([
    pay('dup', '2026-10-01', 100), pay('dup', '2026-10-02', 200),
  ]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 200);
});
test('9 recent name/receipt forge marks stripped', () => {
  const state = { customers: [{ id: 'c1', customerNumber: 1, name: 'Fake\u202E Ahmed\nKhan', bills: [{ month: '2026-10', payments: [pay('p1', '2026-10-01', 100, 'Cash', { receiptNumber: 'RCP\u200B-1' })] }] }] };
  const row = buildRecentPayments(state)[0];
  assert.equal(row.customerName, 'Fake Ahmed Khan');
  assert.equal(row.receiptRef, 'RCP-1');
});
test('10 recent method variants canonicalise to one pill', () => {
  const rows = buildRecentPayments(st([
    pay('p1', '2026-10-01', 100, 'easypaisa'),
    pay('p2', '2026-10-02', 100, 'EASY PAISA'),
    pay('p3', '2026-10-03', 100, 'jazz cash'),
  ]));
  const pills = buildRecentPaymentPills(rows);
  assert.equal(pills.length, 2);
  assert.equal(pills.find((p) => p.key === 'method:Easypaisa').count, 2);
  assert.equal(pills.find((p) => p.key === 'method:JazzCash').count, 1);
});
test('11 recent recordedAt only strict ISO / positive stamp', () => {
  const rows = buildRecentPayments(st([
    pay('p1', '2026-10-01', 100, 'Cash', { recordedAt: 'Jan 5 2027' }),
    pay('p2', '2026-10-01', 100, 'Cash', { recordedAt: -5 }),
    pay('p3', '2026-10-01', 100, 'Cash', { recordedAt: '2026-10-01T10:00:00.000Z' }),
  ]));
  assert.equal(rows[0].paymentId, 'p3');
  assert.equal(rows.find((r) => r.paymentId === 'p1').recordedAtMs, null);
  assert.equal(rows.find((r) => r.paymentId === 'p2').recordedAtMs, null);
});
test('12 recent month/id/number types sanitised', () => {
  const state = { customers: [{ id: { x: 1 }, customerNumber: { y: 2 }, name: 'Fake', bills: [{ month: '2026-13', payments: [pay({ z: 3 }, '2026-10-01', 100)] }] }] };
  const row = buildRecentPayments(state)[0];
  assert.equal(row.customerId, '');
  assert.equal(row.paymentId, '');
  assert.equal(row.customerNumber, null);
  assert.equal(row.month, '');
});
test('13 recent filter ALL case, key spacing, pill label fallback', () => {
  const rows = [{ filterKey: 'method:Cash', paymentId: 'p1' }];
  assert.equal(filterRecentPayments(rows, 'ALL').length, 1);
  assert.equal(filterRecentPayments(rows, 'method: Cash').length, 1);
  assert.equal(buildRecentPaymentPills(rows)[0].label, 'Cash');
});
test('14 behaviour summary exact customer beats substring neighbour', () => {
  const list = [
    { id: '1', customer: 'Fake Ahmed', dueDate: '2026-10-05', paidDate: '2026-10-04' },
    { id: '2', customer: 'Fake Ahmed Khan', dueDate: '2026-10-05', paidDate: '2026-10-09' },
    { id: '3', customer: 'Fake Ahmed Khan', dueDate: '2026-09-05', paidDate: '2026-09-09' },
  ];
  assert.equal(behaviourSummaryForCustomer(list, 'Fake Ahmed').billsCounted, 1);
  assert.equal(behaviourSummaries(list).find((s) => s.customer === 'Fake Ahmed').billsCounted, 1);
});
test('15 behaviour id/name cleaned, Urdu-digit id dedupes', () => {
  const list = normalizeBehaviourBillList([
    { id: 'PB-۱۲', customer: 'Fake\u202E Ahmed\n', dueDate: '2026-10-05' },
  ]);
  assert.equal(list[0].id, 'PB-12');
  assert.equal(list[0].customer, 'Fake Ahmed');
  assert.notEqual(findBehaviourBill(list, 'PB-12'), null);
  assert.equal(recordBehaviourBill(list, { id: 'PB-12', customer: 'Other', dueDate: '2026-10-05' }).length, 1);
});
test('16 behaviour Arabic yeh/kaf fold into one summary', () => {
  const list = [
    { id: '1', customer: '\u0639\u0644\u064A', dueDate: '2026-10-05', paidDate: '2026-10-04' },
    { id: '2', customer: '\u0639\u0644\u06CC', dueDate: '2026-09-05', paidDate: '2026-09-04' },
  ];
  const sums = behaviourSummaries(list);
  assert.equal(sums.length, 1);
  assert.equal(sums[0].billsCounted, 2);
});
test('17 behaviour forged counts sanitised in text and table', () => {
  const forged = { customer: 'Fake', billsCounted: '<b>9</b>', paidEarly: -2, paidOnTime: NaN, paidLate: Infinity, unpaid: 'x', band: 'mixed' };
  assert.ok(!behaviourSummaryText(forged).includes('<b>'));
  assert.ok(behaviourSummaryText(forged).includes('0 bills counted'));
  assert.ok(!behaviourAllHtml([forged]).includes('<b>9</b>'));
});
test('18 behaviour csv formula guard and CR neutralised', () => {
  const csv = behaviourCsv([
    { customer: '=2+2', billsCounted: 1, paidEarly: 1, paidOnTime: 0, paidLate: 0, unpaid: 0, band: 'mixed' },
    { customer: 'Fake\rName', billsCounted: 1, paidEarly: 0, paidOnTime: 1, paidLate: 0, unpaid: 0, band: 'mixed' },
  ]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes('Fake Name'));
  assert.ok(!csv.includes('\r'));
});
test('19 behaviour table skips null rows, escapes single quote', () => {
  const html = behaviourAllHtml([null, { customer: "Fake'Ahmed", billsCounted: 1, paidEarly: 1, paidOnTime: 0, paidLate: 0, unpaid: 0, band: 'mixed' }]);
  assert.ok(html.includes('Fake&#39;Ahmed'));
});
test('20 behaviour year 0000 refused, band label canonical', () => {
  assert.equal(validBehaviourDate('0000-01-01'), false);
  assert.equal(behaviourBandLabel(' Usually-Early '), 'Usually early');
});
