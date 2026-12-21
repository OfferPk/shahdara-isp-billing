// Quick Collect repeat/recent/behaviour re-audit JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { repeatPaymentFormTarget, repeatPaymentHtml } from '../repeat-payment.js';
import {
  buildRecentPayments, buildRecentPaymentPills, filterRecentPayments,
} from '../recent-payments.js';
import {
  validBehaviourDate, normalizeBehaviourBill, normalizeBehaviourBillList,
  findBehaviourBill, recordBehaviourBill, removeBehaviourBill,
  behaviourBandLabel, behaviourSummaries, behaviourSummaryText, behaviourCsv,
} from '../payment-behaviour.js';

const st = (payments, cust = {}) => ({ customers: [{ id: 'cust-a', customerNumber: 1, name: 'Fake Ahmed', ...cust, bills: [{ month: '2026-10', payments }] }] });
const pay = (id, date, amount, method = 'Cash', extra = {}) => ({ id, date, amount, method, ...extra });

test('1 repeat placeholder customer id refused', () => {
  assert.equal(repeatPaymentFormTarget('null'), null);
  assert.equal(repeatPaymentFormTarget('(n/a)'), null);
  assert.equal(repeatPaymentHtml({ customerId: '-', amount: '' }), '');
});
test('2 repeat fullwidth customer id folds', () => {
  assert.equal(repeatPaymentFormTarget('ｃｕｓｔ-１２３').customerId, 'cust-123');
});
test('3 repeat joiner/variation marks stripped', () => {
  assert.equal(repeatPaymentFormTarget('cu\u200Dst\u200C-1\uFE0F\u00AD').customerId, 'cust-1');
});
test('4 recent grouped/currency/Arabic-decimal amount read', () => {
  const rows = buildRecentPayments(st([
    pay('a', '2026-10-01', '1,500'), pay('b', '2026-10-02', 'Rs. 2,000'),
    pay('c', '2026-10-03', '١٥٠٠٫٥٠'),
  ]));
  assert.equal(rows.length, 3);
  assert.equal(rows.find((r) => r.paymentId === 'a').amount, 1500);
  assert.equal(rows.find((r) => r.paymentId === 'b').amount, 2000);
  assert.equal(rows.find((r) => r.paymentId === 'c').amount, 1500.5);
});
test('5 recent exponent/hex/Infinity amount refused', () => {
  assert.equal(buildRecentPayments(st([
    pay('a', '2026-10-01', '1e3'), pay('b', '2026-10-02', '0x10'),
    pay('c', '2026-10-03', 'Infinity'),
  ])).length, 0);
});
test('6 recent slash and ISO-datetime date read, impossible refused', () => {
  const rows = buildRecentPayments(st([
    pay('a', '2026/10/05', 100), pay('b', '2026-10-06T10:00:00Z', 100),
    pay('c', '2026/02/31', 100),
  ]));
  assert.deepEqual(rows.map((r) => r.date), ['2026-10-06', '2026-10-05']);
});
test('7 recent Urdu and separator method canonical', () => {
  const rows = buildRecentPayments(st([
    pay('a', '2026-10-01', 100, 'نقد'), pay('b', '2026-10-02', 100, 'ایزی پیسہ'),
    pay('c', '2026-10-03', 100, 'جاز کیش'), pay('d', '2026-10-04', 100, 'EASY-PAISA.'),
  ]));
  const m = Object.fromEntries(rows.map((r) => [r.paymentId, r.method]));
  assert.deepEqual(m, { a: 'Cash', b: 'Easypaisa', c: 'JazzCash', d: 'Easypaisa' });
});
test('8 recent placeholder fields cleaned, receipt falls back', () => {
  const rows = buildRecentPayments({ customers: [{ id: 'c1', customerNumber: 1, name: 'null', bills: [{ month: '2026-10', payments: [pay('p1', '2026-10-01', 100, '-', { paidBy: 'n/a', receiptNumber: 'null', permanentReceiptNumber: 'RCP-9' })] }] }] });
  assert.equal(rows[0].customerName, '');
  assert.equal(rows[0].method, '');
  assert.equal(rows[0].paidBy, '');
  assert.equal(rows[0].receiptRef, 'RCP-9');
});
test('9 recent numeric receipt survives, fullwidth id dedupes', () => {
  const rows = buildRecentPayments(st([
    pay('ｐ-１', '2026-10-01', 100, 'Cash', { receiptNumber: 12345 }),
    pay('p-1', '2026-10-02', 200),
  ]));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, 200);
  const single = buildRecentPayments(st([pay('x', '2026-10-01', 100, 'Cash', { receiptNumber: 12345 })]));
  assert.equal(single[0].receiptRef, '12345');
});
test('10 recent negative/zero/float customerNumber null', () => {
  const mk = (n) => buildRecentPayments(st([pay('p', '2026-10-01', 100)], { customerNumber: n }))[0].customerNumber;
  assert.equal(mk(-5), null);
  assert.equal(mk(0), null);
  assert.equal(mk('12.5'), null);
  assert.equal(mk('۱۲'), 12);
});
test('11 recent recordedAt epoch-seconds and space-ISO rank', () => {
  const sec = Math.floor(Date.parse('2026-10-01T12:00:00Z') / 1000);
  const rows = buildRecentPayments(st([
    pay('a', '2026-10-01', 100, 'Cash', { recordedAt: sec }),
    pay('b', '2026-10-01', 100, 'Cash', { recordedAt: '2026-10-01 10:00:00Z' }),
  ]));
  assert.equal(rows[0].paymentId, 'a');
  assert.equal(rows[0].recordedAtMs, sec * 1000);
  assert.equal(rows[1].recordedAtMs, Date.parse('2026-10-01T10:00:00Z'));
});
test('12 recent damaged getters read separately', () => {
  const badAmt = Object.defineProperty(pay('bad', '2026-10-02', 100), 'amount', { get() { throw new Error('x'); } });
  const badName = { id: 'c2', customerNumber: 2, bills: [{ month: '2026-10', payments: [pay('ok', '2026-10-03', 100)] }] };
  Object.defineProperty(badName, 'name', { get() { throw new Error('x'); } });
  const rows = buildRecentPayments({ customers: [...st([badAmt, pay('good', '2026-10-01', 100)]).customers, badName] });
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.paymentId === 'ok').customerName, '');
  assert.ok(rows.find((r) => r.paymentId === 'good'));
});
test('13 recent filter/pill case canonical, empty shop no pill', () => {
  const rows = [
    { filterKey: 'method:cash', method: 'cash', paymentId: 'a' },
    { filterKey: 'method:Cash', method: 'Cash', paymentId: 'b' },
    { filterKey: 'shop:', shop: '', paymentId: 'c' },
  ];
  assert.equal(filterRecentPayments(rows, 'METHOD:Cash').length, 2);
  const pills = buildRecentPaymentPills(rows);
  assert.equal(pills.length, 1);
  assert.equal(pills[0].count, 2);
});
test('14 behaviour placeholder refused, placeholder paidDate unpaid', () => {
  assert.equal(normalizeBehaviourBill({ id: 'null', customer: 'Fake', dueDate: '2026-10-05' }), null);
  assert.equal(normalizeBehaviourBill({ id: '1', customer: '-', dueDate: '2026-10-05' }), null);
  assert.equal(normalizeBehaviourBill({ id: '2', customer: 'Fake', dueDate: '2026-10-05', paidDate: 'n/a' }).paidDate, '');
});
test('15 behaviour numeric/fullwidth id find/record/remove', () => {
  const list = normalizeBehaviourBillList([{ id: 12, customer: 'Fake', dueDate: '2026-10-05' }]);
  assert.equal(list[0].id, '12');
  assert.notEqual(findBehaviourBill(list, '１２'), null);
  assert.equal(recordBehaviourBill(list, { id: '12', customer: 'Other', dueDate: '2026-10-05' }).length, 1);
  assert.equal(removeBehaviourBill(list, 12).length, 0);
});
test('16 behaviour Urdu-digit/slash date canonical', () => {
  assert.equal(validBehaviourDate('۲۰۲۶-۱۰-۰۵'), true);
  const note = normalizeBehaviourBill({ id: '1', customer: 'Fake', dueDate: '2026/10/05', paidDate: '۲۰۲۶-۱۰-۰۴' });
  assert.equal(note.dueDate, '2026-10-05');
  assert.equal(note.paidDate, '2026-10-04');
});
test('17 behaviour heh/tatweel variants one summary', () => {
  const list = [
    { id: '1', customer: 'احم\u0640د', dueDate: '2026-10-05', paidDate: '2026-10-04' },
    { id: '2', customer: 'احمد', dueDate: '2026-09-05', paidDate: '2026-09-04' },
    { id: '3', customer: 'فاطم\u0647', dueDate: '2026-10-05', paidDate: '2026-10-04' },
    { id: '4', customer: 'فاطم\u06C1', dueDate: '2026-09-05', paidDate: '2026-09-04' },
  ];
  const sums = behaviourSummaries(list);
  assert.equal(sums.length, 2);
  assert.ok(sums.every((s) => s.billsCounted === 2));
});
test('18 behaviour band separator/word variants canonical', () => {
  assert.equal(behaviourBandLabel('usually_early'), 'Usually early');
  assert.equal(behaviourBandLabel('USUALLY LATE'), 'Usually late');
  assert.equal(behaviourBandLabel('mixed-pattern'), 'Mixed pattern');
  assert.equal(behaviourBandLabel('no payments'), 'No payments recorded yet');
});
test('19 behaviour string counts read, damaged getter separate', () => {
  const s = { customer: 'Fake', billsCounted: '۳', paidEarly: '2', paidOnTime: 1, unpaid: 0, band: 'usually-early' };
  Object.defineProperty(s, 'paidLate', { get() { throw new Error('x'); } });
  const text = behaviourSummaryText(s);
  assert.ok(text.includes('3 bills counted'));
  assert.ok(text.includes('2 early'));
  assert.ok(text.includes('1 on time'));
});
test('20 behaviour csv spaced and pipe formula guard', () => {
  const csv = behaviourCsv([
    { customer: ' =2+2', billsCounted: 1, paidEarly: 1, paidOnTime: 0, paidLate: 0, unpaid: 0, band: 'mixed' },
    { customer: '|calc', billsCounted: 1, paidEarly: 0, paidOnTime: 1, paidLate: 0, unpaid: 0, band: 'mixed' },
  ]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes("'|calc"));
});
