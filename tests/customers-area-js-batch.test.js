import test from 'node:test';
import assert from 'node:assert/strict';

import {
  areaChipMatches, sortAreaRowsByDueDesc, sliceAreaRows, buildAreaJumpOptions,
} from '../area-analytics-module.js';
import {
  areaFilterKey, resolveAreaFilter, customerAreaKey, customerInArea,
  customerMatchesAreaFilter, buildAreaOperationsView, areaOperationsViewHtml,
} from '../area-operations.js';

// Customers area JS batch — 20 verified fixes, fake data only.
const alloc = (entries) => ({ forMonth: (id, month) => entries[`${id}|${month}`] ?? null });
const cust = (over = {}) => ({ id: 'c1', customerNumber: 1, name: 'Fake One', phone: '0300', mohalla: 'BANI', bills: [], ...over });
const view = (customers, entries = {}, over = {}) => buildAreaOperationsView({
  customers, allocations: alloc(entries), currentMonth: '2026-12', area: 'BANI', todayStr: '2026-12-18', ...over,
});
const billed = { 'c1|2026-12': { balanceDueCents: 100000, billAmountCents: 100000 } };
const withBill = () => cust({ bills: [{ month: '2026-12', dueDate: '2026-12-05', payments: [] }] });

test('1 chip: Urdu-digit still-due is pending, not cleared', () => {
  assert.equal(areaChipMatches('۱۰۰', 'pending'), true);
  assert.equal(areaChipMatches('۱۰۰', 'cleared'), false);
});
test('2 chip: bool/hex/Infinity still-due is garbage, not pending', () => {
  for (const bad of [true, '0x10', Infinity, {}, null]) assert.equal(areaChipMatches(bad, 'pending'), false);
});
test('3 chip: overpaid (negative) mohalla is cleared', () => {
  assert.equal(areaChipMatches(-500, 'cleared'), true);
  assert.equal(areaChipMatches(-500, 'pending'), false);
});
test('4 sort: Urdu-digit due orders first; garbage/throwing dueOf is safe', () => {
  const rows = [{ k: 'a', d: '۹۰۰' }, { k: 'b', d: 100 }, { k: 'c', d: true }];
  assert.deepEqual(sortAreaRowsByDueDesc(rows, (r) => r.d).map((r) => r.k), ['a', 'b', 'c']);
  assert.deepEqual(sortAreaRowsByDueDesc(rows).map((r) => r.k), ['a', 'b', 'c']);
  assert.deepEqual(sortAreaRowsByDueDesc(rows, () => { throw new Error('x'); }).map((r) => r.k), ['a', 'b', 'c']);
});
test('5 slice: negative/NaN/bool/float topN sanitized', () => {
  assert.deepEqual(sliceAreaRows([1, 2, 3], false, -1), []);
  assert.deepEqual(sliceAreaRows([1, 2, 3], false, NaN), [1, 2, 3]);
  assert.deepEqual(sliceAreaRows([1, 2, 3], false, true), [1, 2, 3]);
  assert.deepEqual(sliceAreaRows([1, 2, 3], false, 2.9), [1, 2]);
  assert.deepEqual(sliceAreaRows([1, 2, 3], false, '۲'), [1, 2]);
});
test('6 jump options: duplicate/blank/non-string keys dropped, label falls back', () => {
  const options = buildAreaJumpOptions([
    { key: 'bani', label: 'Bani' }, { key: 'bani', label: 'Again' }, { key: '', label: 'Blank' },
    { key: 5 }, { label: 'NoKey' }, null, { key: 'thali' },
  ]);
  assert.deepEqual(options, [
    { key: 'bani', label: 'Bani' }, { key: 'thali', label: 'thali' },
    { key: '__unassigned__', label: 'Unassigned' },
  ]);
});
test('7 area selection: non-string is blank, not a fake mohalla', () => {
  assert.equal(areaFilterKey(true), null);
  assert.equal(areaFilterKey(123), null);
  assert.equal(resolveAreaFilter({}), null);
});
test('8 customer area: blank/non-string mohalla falls back to area', () => {
  assert.equal(customerAreaKey({ mohalla: '   ', area: 'BANI' }), 'banii');
  assert.equal(customerAreaKey({ mohalla: true, area: 'BANI' }), 'banii');
  assert.equal(customerAreaKey({ mohalla: 123, area: 'BANI' }), 'banii');
});
test('9 in-area: ALL / padded / non-string key matches everyone', () => {
  assert.equal(customerInArea({ mohalla: 'BANI' }, 'ALL'), true);
  assert.equal(customerInArea({ mohalla: 'BANI' }, ' all '), true);
  assert.equal(customerInArea({ mohalla: 'BANI' }, 123), true);
  assert.equal(customerInArea({ mohalla: 'BANI' }, 'thali'), false);
});
test('10 area search: valid area behind garbage mohalla still matches', () => {
  assert.equal(customerMatchesAreaFilter({ mohalla: 123, area: 'BANI' }, 'bani'), true);
  assert.equal(customerMatchesAreaFilter({ mohalla: 'BANI' }, true), true);
});
test('11 duplicate customer record counted once', () => {
  const v = view([withBill(), withBill()], billed);
  assert.deepEqual([v.customerCount, v.duesPKR, v.billedCount, v.defaulterCount], [1, 1000, 1, 1]);
});
test('12 duplicate bill month counted once', () => {
  const v = view([cust({ bills: [{ month: '2026-12', payments: [] }, { month: '2026-12', payments: [] }] })], billed);
  assert.deepEqual([v.duesPKR, v.billedCount, v.defaulters[0].unpaidMonthsCount], [1000, 1, 1]);
});
test('13 payment guards: bool/hex/negative/bad-day rejected, Urdu accepted, dup id once', () => {
  const dup = { id: 'p1', date: '2026-12-07', amount: 300 };
  const v = view([cust({ bills: [{ month: '2026-11', payments: [
    { date: '2026-12-02', amount: true }, { date: '2026-12-03', amount: '0x10' },
    { date: '2026-12-04', amount: '۵۰۰' }, { date: '2026-12-05', amount: -200 },
    { date: '2026-12-99', amount: 700 }, { date: '2026-02-30', amount: 700 },
    dup, { ...dup },
  ] }] })]);
  assert.deepEqual([v.collectionsPKR, v.collectionReceiptCount], [800, 2]);
});
test("14 archived only excludes on a real flag ('false' string stays)", () => {
  assert.equal(view([cust({ archived: 'false', bills: [{ month: '2026-12', payments: [] }] })], billed).customerCount, 1);
  assert.equal(view([cust({ archived: true, bills: [{ month: '2026-12', payments: [] }] })], billed).customerCount, 0);
});
test('15 balance/bill-amount finite guards', () => {
  const v = view([withBill()], { 'c1|2026-12': { balanceDueCents: Infinity, billAmountCents: 'garbage' } });
  assert.deepEqual([v.duesPKR, v.billedCount, v.paidCount], [0, 0, 0]);
  const paid = view([withBill()], { 'c1|2026-12': { balanceDueCents: '۰', billAmountCents: '۱۰۰۰۰۰' } });
  assert.deepEqual([paid.billedCount, paid.paidCount, paid.paidPct], [1, 1, 100]);
});
test('16 invalid due date falls back to month-05; invalid month bill ignored', () => {
  const v = view([cust({ bills: [
    { month: '2026-11', dueDate: 'garbage', payments: [] },
    { month: '2026-13', payments: [] },
  ] })], {
    'c1|2026-11': { balanceDueCents: 10000, billAmountCents: 10000 },
    'c1|2026-13': { balanceDueCents: 10000, billAmountCents: 10000 },
  });
  assert.equal(v.defaulters[0].unpaidMonthsCount, 1);
  assert.equal(v.defaulters[0].unpaidMonths[0].dueYmd, '2026-11-05');
  assert.ok(Number.isFinite(v.defaulters[0].oldestOverdueDays));
});
test('17 promise amount guards: Urdu accepted, bool/negative excluded', () => {
  const v = view([
    cust({ promiseDate: '2026-12-01', promiseAmount: '۵۰۰' }),
    cust({ id: 'c2', customerNumber: 2, promiseDate: '2026-12-01', promiseAmount: -300 }),
    cust({ id: 'c3', customerNumber: 3, promiseDate: '2026-12-01', promiseAmount: true }),
  ]);
  assert.equal(v.promisedPKR, 500);
  assert.equal(v.promises.find((r) => r.id === 'c3').promiseAmount, null);
});
test('18 month/today normalization: padded and Urdu-digit month match', () => {
  assert.equal(view([withBill()], billed, { currentMonth: ' 2026-12 ' }).billedCount, 1);
  const v = view([withBill()], billed, { currentMonth: '۲۰۲۶-۱۲', todayStr: 'garbage' });
  assert.equal(v.billedCount, 1);
  assert.equal(v.defaulters[0].oldestOverdueDays, 0);
});
test('19 HTML escapes every interpolated figure', () => {
  const html = areaOperationsViewHtml({
    validArea: true, area: { stored: 'BANI' }, month: '2026-12',
    customerCount: '<script>x</script>', freeCount: 0, duesPKR: '<b>1</b>',
    billedCount: 1, paidCount: 0, paidPct: 0, collectionsPKR: 0, collectionReceiptCount: 0,
    promiseCount: 1, promisedPKR: 5, defaulters: [],
    promises: [{ name: 'F', customerNumber: null, promiseDate: '2026-12-01', isOverdue: true, overdueDays: '<i>3</i>', ageBand: '<u>1-3</u>', promiseAmount: 5 }],
    sources: 's',
  });
  assert.ok(!html.includes('<script>') && !html.includes('<b>1</b>') && !html.includes('<i>3</i>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
test('20 name/phone normalization and Urdu customer-number sort', () => {
  const a = cust({ id: 'a', customerNumber: '۱۲', name: '   ', phone: {}, bills: [{ month: '2026-12', payments: [] }] });
  const b = cust({ id: 'b', customerNumber: 3, name: 'Fake Bee', bills: [{ month: '2026-12', payments: [] }] });
  const v = view([a, b], {
    'a|2026-12': { balanceDueCents: 10000, billAmountCents: 10000 },
    'b|2026-12': { balanceDueCents: 10000, billAmountCents: 10000 },
  });
  // Same dues, same overdue: number 3 sorts before Urdu-digit 12.
  assert.deepEqual(v.defaulters.map((r) => r.id), ['b', 'a']);
  assert.equal(v.defaulters[1].name, 'Unnamed Subscriber');
  assert.equal(v.defaulters[1].phone, '');
});
