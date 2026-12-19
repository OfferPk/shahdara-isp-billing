import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../picker-dues.js';
import * as A from '../add-payment-dues-buttons.js';
import * as C from '../cost-per-customer.js';
const cust = (id, extra = {}) => ({ id, name: 'Pattern', ...extra });
const cost = (expenses, extra = {}) => C.buildCostPerCustomer({
  month: '2026-11', expenses, activeCustomerCount: 10, packages: [], ...extra,
});
test('1 picker placeholder id never matches', () => {
  assert.deepEqual([...P.pickerDuesTextForMatches(
    [cust('undefined'), cust('n/a')], [{ id: 'undefined' }, { id: 'n/a' }]).keys()], []);
});
test('2 picker leading-zero numeric id matches', () => {
  assert.deepEqual([...P.pickerDuesTextForMatches([cust('001')], [{ id: 1 }]).keys()], ['1']);
});
test('3 picker canceled spelling and punctuated status are inactive', () => {
  assert.deepEqual([...P.pickerDuesTextForMatches([cust('c1', { status: 'canceled' })], ['c1']).keys()], []);
  assert.deepEqual([...P.pickerDuesTextForMatches([cust('c1', { status: 'cancelled.' })], ['c1']).keys()], []);
});
test('4 picker string archived/deleted flags are inactive', () => {
  assert.deepEqual([...P.pickerDuesTextForMatches([cust('c1', { archived: 'true' })], ['c1']).keys()], []);
  assert.deepEqual([...P.pickerDuesTextForMatches([cust('c1', { isDeleted: 'yes' })], ['c1']).keys()], []);
});
test('5 picker placeholder deletedAt does not hide a live customer', () => {
  assert.deepEqual([...P.pickerDuesTextForMatches([cust('c1', { deletedAt: 'undefined' })], ['c1']).keys()], ['c1']);
});
test('6 picker label punctuation dedupes and placeholder label drops', () => {
  assert.equal(P.pickerDuesText({ duesCents: 100, statusLabels: ['Overdue.', 'Overdue', 'N/A.'] }),
    'PKR 1 bill dues · Overdue');
});
test('7 picker tatweel label variant dedupes', () => {
  assert.equal(P.pickerDuesText({ duesCents: 100, statusLabels: ['Over\u0640due', 'Overdue'] }),
    'PKR 1 bill dues · Overdue');
});
test('8 add-payment plus sign and trailing dot fold', () => {
  assert.equal(A.addPaymentDuesFigures({ fullDues: '+1500' }).full, 1500);
  assert.equal(A.addPaymentDuesFigures({ fullDues: '1500.' }).full, 1500);
});
test('9 add-payment Rs/PKR prefix and slash-dash suffix fold', () => {
  assert.equal(A.addPaymentDuesFigures({ fullDues: 'Rs 1500' }).full, 1500);
  assert.equal(A.addPaymentDuesFigures({ fullDues: 'PKR 1,500/-' }).full, 1500);
});
test('10 add-payment space and fullwidth-comma grouping fold', () => {
  assert.equal(A.addPaymentDuesFigures({ fullDues: '1 500' }).full, 1500);
  assert.equal(A.addPaymentDuesFigures({ fullDues: '1\uff0c500' }).full, 1500);
});
test('11 add-payment trailing-zero paisa folds, sub-paisa refused', () => {
  assert.equal(A.addPaymentDuesFigures({ fullDues: '1500.500' }).full, 1500.5);
  assert.equal(A.addPaymentDuesFigures({ fullDues: '1500.501' }).full, null);
});
test('12 cost fullwidth digits fold in month date amount and count', () => {
  assert.equal(C.isValidCostMonth('\uff12\uff10\uff12\uff16-\uff11\uff11'), true);
  assert.deepEqual(C.isValidCostDate('\uff12\uff10\uff12\uff16-\uff11\uff11-\uff10\uff15'),
    { year: 2026, month: 11, day: 5 });
  assert.equal(cost([{ date: '2026-11-05', amount: '\uff11\uff10\uff10\uff10', category: 'Rent' }],
    { activeCustomerCount: '\uff11\uff10' }).costPerCustomer, 100);
});
test('13 cost slash and short month canonicalise, bad month refused', () => {
  assert.equal(cost([], { month: '2026/11' }).month, '2026-11');
  assert.equal(cost([], { month: '2026-1' }).month, '2026-01');
  assert.equal(C.isValidCostMonth('2026/13'), false);
});
test('14 cost slash date and zoned datetime keep their date', () => {
  assert.deepEqual(C.isValidCostDate('2026/11/5'), { year: 2026, month: 11, day: 5 });
  assert.deepEqual(C.isValidCostDate('2026-11-05T10:00:00Z'), { year: 2026, month: 11, day: 5 });
  assert.equal(C.isValidCostDate('2026-11-05T25:00:00Z'), null);
});
test('15 cost filename folds Urdu-digit month to ASCII', () => {
  assert.equal(C.costPerCustomerFilename('\u06f2\u06f0\u06f2\u06f6-\u06f1\u06f1'),
    'cost-per-customer-2026-11.csv');
});
test('16 cost bad grouping amount refused, valid grouping kept', () => {
  assert.equal(cost([{ date: '2026-11-05', amount: '8,00,0', category: 'Rent' }]).recurringTotal, 0);
  assert.equal(cost([{ date: '2026-11-05', amount: '8,000', category: 'Rent' }]).recurringTotal, 8000);
});
test('17 cost plus-signed amount folds', () => {
  assert.equal(cost([{ date: '2026-11-05', amount: '+8000', category: 'Rent' }]).recurringTotal, 8000);
});
test('18 cost placeholder category capital and package never stand', () => {
  assert.equal(cost([{ date: '2026-11-05', amount: 100, category: 'undefined' }])
    .recurringByCategory[0].category, 'Other expenses');
  assert.deepEqual(C.parseCapitalCategories(['undefined', 'Rent', 'N/A']), ['Rent']);
  assert.equal(C.normalizeCostPackage({ name: 'undefined', price: 1000 }), null);
});
test('19 cost array-shaped package and expense refused', () => {
  const pkg = []; pkg.name = 'Pattern'; pkg.price = 1000;
  assert.equal(C.normalizeCostPackage(pkg), null);
  const row = []; row.date = '2026-11-05'; row.amount = 100; row.category = 'Rent';
  assert.equal(cost([row]).recurringTotal, 0);
});
test('20 cost punctuated/opted-out/string-deleted expense excluded', () => {
  for (const extra of [{ status: 'cancelled.' }, { status: 'opted out' }, { deleted: 'true' }]) {
    assert.equal(cost([{ date: '2026-11-05', amount: 100, category: 'Rent', ...extra }])
      .recurringTotal, 0, JSON.stringify(extra));
  }
});
