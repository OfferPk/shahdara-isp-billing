import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validChargeMonth, chargeAmountCents, normalizeChargeSchedule,
  normalizeChargeScheduleList, upsertChargeSchedule, markInstalmentPaid,
  scheduleView, billLineForSchedule, chargeScheduleCsv,
} from '../charge-instalments.js';
import {
  normalizeInstalmentDefault, normalizeInstalmentDefaultList,
  findInstalmentDefault, instalmentDefaultsForSchedule,
  markInstalmentPaidLate, instalmentDefaultCsv,
} from '../instalment-default.js';
import {
  isValidBillMonth, buildReceivablesAgeing, ageingCsv,
} from '../receivables-ageing.js';

// Pattern-fake data only. Dues re-audit 2: slash/dot/single-digit
// month+date, tatweel/bracket canonical, compound placeholder,
// fallback fields, Rs/PKR amounts. Strict public validators and
// stored spellings stay exactly as pinned before.
const S = (o = {}) => ({ id: 'S1', customerId: 'C1', customerName: 'Pattern Fake', label: 'Install fee', amountCents: 300000, instalmentCount: 3, firstMonth: '2026-11', paidInstalments: [], ...o });
const N = (o = {}) => ({ id: 'D1', scheduleRef: 'S1', dueDate: '2026-11-05', amountMissed: 1000, dateNoted: '2026-11-06', nextStep: 'Call', customer: 'Pattern Fake', ...o });
const E = (o = {}) => ({ customerId: 'c1', customerName: 'Pattern Fake', mohalla: 'Bani', billMonth: '2026-11', amount: 500000, ...o });

test('C1 charge slash/dot/single-digit month canonical, validator stays strict', () => {
  assert.equal(normalizeChargeSchedule(S({ firstMonth: '2026/11' })).firstMonth, '2026-11');
  assert.equal(normalizeChargeSchedule(S({ firstMonth: '2026.1' })).firstMonth, '2026-01');
  assert.equal(scheduleView(S(), '2026.11').instalments[0].status, 'due');
  assert.equal(billLineForSchedule(S(), '2026/11').index, 1);
  assert.equal(validChargeMonth('2026-1'), false);
});

test('C2 charge tatweel/bracket id and customer dedupe and upsert once', () => {
  assert.equal(normalizeChargeScheduleList([S(), S({ id: '[sـ1].' })]).length, 1);
  const merged = upsertChargeSchedule([S()], S({ id: '[s1].', customerId: '[c1].', paidInstalments: [1] }));
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].paidInstalments, [1]);
});

test('C3 charge Rs/PKR amount reads plainly', () => {
  assert.equal(chargeAmountCents({ amount: 'Rs 3,000' }), 300000);
  assert.equal(normalizeChargeSchedule(S({ amountCents: 'PKR 300,000' })).totalCents, 300000);
});

test('C4 charge compound placeholder refused, pure Urdu label kept', () => {
  assert.equal(normalizeChargeSchedule(S({ label: 'undefined / null' })), null);
  assert.equal(normalizeChargeSchedule(S({ id: 'null / undefined' })), null);
  assert.equal(normalizeChargeSchedule(S({ label: 'ٹکٹ فیس' })).label, 'ٹکٹ فیس');
});

test('C5 charge fallback fields rescue an imported schedule', () => {
  const clean = normalizeChargeSchedule({ id: 'S9', customer_id: 'C9', name: 'Install fee', amountCents: 300000, count: 3, startMonth: '2026-11' });
  assert.equal(clean.customerId, 'C9');
  assert.equal(clean.label, 'Install fee');
  assert.equal(clean.instalmentCount, 3);
  assert.equal(clean.firstMonth, '2026-11');
});

test('C6 charge bracket/tatweel paid indexes and mark read plainly', () => {
  assert.deepEqual(normalizeChargeSchedule(S({ paidInstalments: ['[1].', '٢'] })).paidInstalments, [1, 2]);
  assert.deepEqual(markInstalmentPaid(S(), '[2].').paidInstalments, [2]);
});

test('C7 charge CSV tatweel formula label neutralised', () => {
  const csv = chargeScheduleCsv([S({ label: 'ـ=cmd' })], '2026-11');
  assert.ok(csv.includes(`"'=cmd"`));
  assert.equal(csv.includes('ـ='), false);
});

test('D1 default slash/dot/single-digit dates canonical', () => {
  const note = normalizeInstalmentDefault(N({ dueDate: '2026/11/5', dateNoted: '2026.11.6' }));
  assert.equal(note.dueDate, '2026-11-05');
  assert.equal(note.dateNoted, '2026-11-06');
  assert.equal(markInstalmentPaidLate([N()], 'D1', '2026/11/7')[0].paidDate, '2026-11-07');
});

test('D2 default tatweel/bracket id and reference are the same note', () => {
  assert.equal(normalizeInstalmentDefaultList([N(), N({ id: '[dـ1].' })]).length, 1);
  assert.equal(findInstalmentDefault([N()], '[d1].').id, 'D1');
  assert.equal(instalmentDefaultsForSchedule([N()], '[s1].').length, 1);
});

test('D3 default Rs/PKR amount missed reads plainly', () => {
  assert.equal(normalizeInstalmentDefault(N({ amountMissed: 'Rs 1,000.50' })).amountMissed, 1000.5);
  assert.equal(normalizeInstalmentDefault(N({ amountMissed: 'PKR 800' })).amountMissed, 800);
});

test('D4 default compound placeholder refused, pure Urdu step kept', () => {
  assert.equal(normalizeInstalmentDefault(N({ nextStep: 'undefined / null' })), null);
  assert.equal(normalizeInstalmentDefault(N({ scheduleRef: 'null / na' })), null);
  assert.equal(normalizeInstalmentDefault(N({ nextStep: 'کال کریں' })).nextStep, 'کال کریں');
});

test('D5 default fallback fields rescue an imported note', () => {
  const note = normalizeInstalmentDefault({ id: 'D9', scheduleId: 'S9', dueDate: '2026-11-05', amount: 1000, dateNoted: '2026-11-06', action: 'Call', customerName: 'Pattern Fake' });
  assert.equal(note.scheduleRef, 'S9');
  assert.equal(note.amountMissed, 1000);
  assert.equal(note.nextStep, 'Call');
  assert.equal(note.customer, 'Pattern Fake');
});

test('D6 default bracket/slash paid date closes, early paid stays open', () => {
  assert.equal(normalizeInstalmentDefault(N({ paidDate: '[2026/11/7].' })).status, 'paid late');
  assert.equal(normalizeInstalmentDefault(N({ paidDate: '2026/11/1' })).status, 'open');
});

test('D7 default CSV tatweel formula cells neutralised', () => {
  const csv = instalmentDefaultCsv([N({ nextStep: 'ـ=cmd', customer: 'ـ@cmd' })]);
  assert.ok(csv.includes(`'=cmd`));
  assert.ok(csv.includes(`'@cmd`));
  assert.equal(csv.includes('ـ='), false);
  assert.equal(csv.includes('ـ@'), false);
});

test('A1 ageing slash/dot bill and as-of month canonical, validator strict', () => {
  const view = buildReceivablesAgeing([E({ billMonth: '2026/10' })], '2026.11');
  assert.equal(view.valid, true);
  assert.equal(view.asOfMonth, '2026-11');
  assert.equal(view.buckets.one.amount, 500000);
  assert.deepEqual(view.buckets.one.customers[0].billMonths, ['2026-10']);
  assert.equal(isValidBillMonth('2026/11'), false);
});

test('A2 ageing tatweel/bracket customer and mohalla group once', () => {
  const view = buildReceivablesAgeing([E(), E({ customerId: '[cـ1].', mohalla: '[Bani].' })], '2026-11');
  assert.equal(view.customerCount, 1);
  assert.equal(view.buckets.current.customers.length, 1);
  assert.equal(view.mohallaTotals.length, 1);
});

test('A3 ageing Rs/PKR amount counts, never vanishes', () => {
  assert.equal(buildReceivablesAgeing([E({ amount: 'Rs 500,000' })], '2026-11').totalOutstanding, 500000);
  assert.equal(buildReceivablesAgeing([E({ amount: 'PKR 500000' })], '2026-11').totalOutstanding, 500000);
});

test('A4 ageing compound placeholder mohalla/customer cleaned, Urdu kept', () => {
  const view = buildReceivablesAgeing([E({ mohalla: 'undefined / null', customerName: 'null / na' })], '2026-11');
  assert.equal(view.mohallaTotals[0].key, 'UNASSIGNED');
  assert.equal(view.buckets.current.customers[0].customerName, '');
  const urdu = buildReceivablesAgeing([E({ mohalla: 'بانی' })], '2026-11');
  assert.equal(urdu.mohallaTotals[0].label, 'بانی');
});

test('A5 ageing fallback fields rescue an imported entry', () => {
  const view = buildReceivablesAgeing([{ customer_id: 'c9', name: 'Pattern Fake', area: 'Bani', month: '2026-10', balanceDueCents: 500000 }], '2026-11');
  assert.equal(view.totalOutstanding, 500000);
  assert.equal(view.buckets.one.amount, 500000);
  assert.equal(view.customerCount, 1);
  assert.equal(view.buckets.one.customers[0].customerName, 'Pattern Fake');
});

test('A6 ageing CSV tatweel formula neutralised, slash month canonical', () => {
  const entry = E({ customerName: 'ـ=cmd', billMonth: '2026/10' });
  const csv = ageingCsv(buildReceivablesAgeing([entry], '2026-11'), [entry]);
  assert.ok(csv.includes(`'=cmd`));
  assert.ok(csv.includes('2026-10'));
  assert.equal(csv.includes('ـ='), false);
});
