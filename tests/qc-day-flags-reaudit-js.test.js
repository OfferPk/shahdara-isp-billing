// qc-day-flags-reaudit-js.test.js — Quick Collect payment-day-advisor
// + unusual-payment-flags re-audit JS batch (20 fixes).
// Synthetic pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  qualifyingPaymentDays, paymentDayOfMonth, paymentDayHabit,
  habitCoversDay, filterLikelyToPayEntries,
} from '../payment-day-advisor.js';
import {
  normalizePaymentRow, normalizeUnusualFlagSettings, normalizeClearedList,
  buildUnusualFlags, flagsFiltered, buildFlagSummary, flagsCsv,
  formatCents, mohallaKey, removeCleared,
} from '../unusual-payment-flags.js';

const cust = (payments) => ({ id: 'c1', bills: [{ id: 'b1', payments }] });
const pay = (id, date, amount = 3000, extra = {}) => ({ id, date, amount, ...extra });
const bills = [{ billId: 'B-1', customerId: 'C-1', billAmountCents: 150000 }];
const base = (o = {}) => ({
  paymentId: 'P-1', customerId: 'C-1', customerName: 'Fake One', mohalla: 'Bani',
  billId: 'B-1', date: '2026-10-05', amountCents: 150000, ...o,
});

test('1 advisor: grouped, currency and Urdu-digit amounts count, exponent refused', () => {
  assert.deepEqual(qualifyingPaymentDays(cust([
    pay('a', '2026-07-11', '1,500'), pay('b', '2026-08-12', 'Rs. 2,000'),
    pay('c', '2026-09-13', '۱۵۰۰'), pay('d', '2026-10-14', '1e3'),
  ])), [11, 12, 13]);
});
test('2 advisor: datetime, Urdu-digit and fullwidth dates read, DMY slash refused', () => {
  assert.equal(paymentDayOfMonth('2026-07-11T09:30:00'), 11);
  assert.equal(paymentDayOfMonth('2026-07-12 09:30'), 12);
  assert.equal(paymentDayOfMonth('۲۰۲۶-۰۷-۱۳'), 13);
  assert.equal(paymentDayOfMonth('２０２６-０７-１４'), 14);
  assert.equal(paymentDayOfMonth('25/07/2026'), null);
  assert.equal(paymentDayOfMonth('2026-02-31'), null);
});
test('3 advisor: placeholder payment id is no key, distinct payments both count', () => {
  assert.deepEqual(qualifyingPaymentDays(cust([
    pay('null', '2026-07-11'), pay('null', '2026-08-12'),
    pay('-', '2026-09-13'), pay('-', '2026-10-14'),
  ])), [11, 12, 13, 14]);
});
test('4 advisor: fullwidth and numeric/string payment ids dedupe as one', () => {
  const c = { bills: [
    { payments: [pay('p1', '2026-07-11'), pay(123, '2026-08-12')] },
    { payments: [pay('ｐ１', '2026-07-11'), pay('123', '2026-08-12'), pay('p2', '2026-09-20')] },
  ] };
  assert.deepEqual(qualifyingPaymentDays(c), [11, 12, 20]);
});
test('5 advisor: voided spelling variants excluded, false/0 still count', () => {
  assert.deepEqual(qualifyingPaymentDays(cust([
    pay('a', '2026-07-11', 3000, { voided: 'true' }),
    pay('b', '2026-08-12', 3000, { voided: 'VOIDED' }),
    pay('c', '2026-09-13', 3000, { voided: 1 }),
    pay('d', '2026-10-14', 3000, { voided: 'false' }),
    pay('e', '2026-11-15', 3000, { voided: 0 }),
  ])), [14, 15]);
});
test('6 advisor: damaged bills/payments getters read separately', () => {
  const badCust = {};
  Object.defineProperty(badCust, 'bills', { get() { throw new Error('boom'); } });
  assert.deepEqual(qualifyingPaymentDays(badCust), []);
  const badBill = {};
  Object.defineProperty(badBill, 'payments', { get() { throw new Error('boom'); } });
  const c = { bills: [badBill, { payments: [pay('a', '2026-07-11'), pay('b', '2026-08-12')] }] };
  assert.deepEqual(qualifyingPaymentDays(c), [11, 12]);
});
test('7 advisor: Urdu-digit and fullwidth day inside the window', () => {
  const habit = paymentDayHabit(cust([pay('a', '2026-07-11'), pay('b', '2026-08-12')]));
  assert.equal(habitCoversDay(habit, '۱۱'), true);
  assert.equal(habitCoversDay(habit, '１１'), true);
  assert.equal(habitCoversDay({ windowStart: '10', windowEnd: 12 }, 11), false);
});
test('8 advisor: field filter numeric/fullwidth ids, damaged entry survives', () => {
  const mid = { ...cust([pay('a', '2026-07-11'), pay('b', '2026-08-12')]), id: '123' };
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('boom'); } });
  assert.deepEqual(
    filterLikelyToPayEntries([bad, { id: 123 }, { id: 'ghost' }], [mid], 11).map((e) => e.id),
    [123],
  );
  assert.equal(filterLikelyToPayEntries([{ id: '123' }], new Map([['１２３', mid]]), 11).length, 1);
});
test('9 flags: placeholder customer refused, placeholder fields cleaned', () => {
  assert.equal(normalizePaymentRow(base({ customerId: 'null' })), null);
  const row = normalizePaymentRow(base({
    customerName: '-', mohalla: '(n/a)', channel: 'null', reference: '-',
  }));
  assert.equal(row.customerName, '');
  assert.equal(row.mohalla, '');
  assert.equal(row.channel, '');
  assert.equal(row.reference, '');
});
test('10 flags: grouped/currency/Urdu-digit amounts and string cents read once', () => {
  assert.equal(normalizePaymentRow(base({ amountCents: undefined, amount: '1,500' })).amountCents, 150000);
  assert.equal(normalizePaymentRow(base({ amountCents: undefined, amount: 'Rs. 1,500.50' })).amountCents, 150050);
  assert.equal(normalizePaymentRow(base({ amountCents: undefined, amount: '۱۵۰۰' })).amountCents, 150000);
  assert.equal(normalizePaymentRow(base({ amountCents: '150,000', amount: undefined })).amountCents, 150000);
});
test('11 flags: slash, datetime and Urdu-digit dates canonical, impossible refused', () => {
  assert.equal(normalizePaymentRow(base({ date: '2026/10/05' })).date, '2026-10-05');
  assert.equal(normalizePaymentRow(base({ date: '2026-10-06T09:30:00' })).date, '2026-10-06');
  assert.equal(normalizePaymentRow(base({ date: '۲۰۲۶-۱۰-۰۷' })).date, '2026-10-07');
  assert.equal(normalizePaymentRow(base({ date: '2026-02-30' })), null);
});
test('12 flags: fullwidth ids dedupe, match bill and cleared list', () => {
  const rows = [base({ amountCents: 100000 }), base({ paymentId: 'Ｐ-１', amountCents: 100000 })];
  assert.equal(buildUnusualFlags({ payments: rows, bills }).length, 1);
  const matched = buildUnusualFlags({
    payments: [base({ billId: 'Ｂ-１', customerId: 'Ｃ-１', amountCents: 100000 })], bills,
  });
  assert.equal(matched[0].billAmountCents, 150000);
  assert.equal(buildUnusualFlags({
    payments: [base({ amountCents: 100000 })], bills, clearedPaymentIds: ['Ｐ-１'],
  }).length, 0);
});
test('13 flags: damaged getters read separately, rest of list survives', () => {
  const r1 = base({ amountCents: 100000 });
  Object.defineProperty(r1, 'customerName', { get() { throw new Error('boom'); } });
  const r2 = base({ paymentId: 'P-2', amountCents: undefined, amount: 1000 });
  Object.defineProperty(r2, 'amountCents', { get() { throw new Error('boom'); } });
  assert.equal(buildUnusualFlags({ payments: [r1, r2], bills }).length, 2);
});
test('14 flags: settings percent, Urdu-digit and grouped forms read, boolean default', () => {
  const s = normalizeUnusualFlagSettings({
    tolerancePercent: '10%', noBillThresholdCents: '50,000', sameDayThreshold: '٣',
  });
  assert.deepEqual(s, { tolerancePercent: 10, noBillThresholdCents: 50000, sameDayThreshold: 3 });
  assert.equal(normalizeUnusualFlagSettings({ tolerancePercent: '۲۵' }).tolerancePercent, 25);
  assert.equal(normalizeUnusualFlagSettings({ tolerancePercent: true }).tolerancePercent, 10);
});
test('15 flags: Urdu mohalla prefix, tatweel and heh variants share one key', () => {
  assert.equal(mohallaKey('محلہ بنی'), mohallaKey('بنی'));
  assert.equal(mohallaKey('Baniـ'), 'bani');
  assert.equal(mohallaKey('محلہ چریا'), mohallaKey('چریا'));
  assert.equal(mohallaKey('JABBIYAAA'), 'jabbiyaa');
});
test('16 flags: reason filter variants canonical, summary counts once per flag', () => {
  const flags = buildUnusualFlags({ payments: [base({ billId: '', amountCents: 100000 })], bills });
  assert.equal(flagsFiltered(flags, { reason: 'No Bill' }).length, 1);
  assert.equal(flagsFiltered(flags, { reason: 'no-bill' }).length, 1);
  const forged = [{ reasons: ['no_bill', 'NO_BILL', 'no-bill'], mohalla: 'Bani' }];
  assert.equal(buildFlagSummary(forged).byReason.no_bill, 1);
});
test('17 flags: CSV pipe formula guard, formatCents string cents', () => {
  const flags = buildUnusualFlags({
    payments: [base({ customerName: '|2+2', amountCents: 100000 })], bills,
  });
  assert.ok(flagsCsv(flags).includes("'|2+2"));
  assert.equal(formatCents('150000'), 'Rs. 1,500');
  assert.equal(formatCents('۱۵۰۰۰۰'), 'Rs. 1,500');
});
test('18 flags: cleared placeholders cleaned, grouped amount, fullwidth dedupe', () => {
  const list = normalizeClearedList([
    { paymentId: 'P-1', reviewedBy: 'null', reason: '-', date: '2026/10/06', amountCents: '1,000' },
    { paymentId: 'Ｐ-１', reviewedBy: 'Owner', reason: 'ok', date: '2026-10-07', amountCents: 2000 },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].reviewedBy, 'Owner');
  assert.equal(removeCleared(list, 'P-1').length, 0);
  const cleaned = normalizeClearedList([
    { paymentId: 'P-9', reviewedBy: 'null', reason: '-', date: '2026/10/06', amountCents: '1,000' },
  ]);
  assert.equal(cleaned[0].reviewedBy, '');
  assert.equal(cleaned[0].date, '2026-10-06');
  assert.equal(cleaned[0].amountCents, 1000);
});
test('19 flags: billMonth variants canonical, placeholder cleaned', () => {
  assert.equal(normalizePaymentRow(base({ billMonth: '2026/10' })).billMonth, '2026-10');
  assert.equal(normalizePaymentRow(base({ billMonth: 'Oct 2026' })).billMonth, '2026-10');
  assert.equal(normalizePaymentRow(base({ billMonth: '2026-10-01' })).billMonth, '2026-10');
  assert.equal(normalizePaymentRow(base({ billMonth: 'null' })).billMonth, '');
});
test('20 flags: Urdu channel names and separator spellings canonical', () => {
  assert.equal(normalizePaymentRow(base({ channel: 'نقد' })).channel, 'Cash');
  assert.equal(normalizePaymentRow(base({ channel: 'ایزی پیسہ' })).channel, 'Easypaisa');
  assert.equal(normalizePaymentRow(base({ channel: 'جاز کیش' })).channel, 'JazzCash');
  assert.equal(normalizePaymentRow(base({ channel: 'easy-paisa' })).channel, 'Easypaisa');
});
