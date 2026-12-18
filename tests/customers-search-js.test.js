import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCustomerSearchField, customerMatchesSearchField,
  filterCustomersBySearchField, buildMohallaUserCounts,
  buildMohallaCardStats,
} from '../customer-search-filter.js';
import {
  normalizeCustomerStatusFilter, customerStatusDuesCents,
  customerHasOverdueBill, customerIsSuspended, customerIsNew,
  filterCustomersByStatus,
} from '../customer-status-filter.js';
import {
  mohallaNameFilterKey, resolveMohallaFilter, mohallaNameMatches,
  mohallaNameQueryMatches, findCustomersByMohallaAndName,
  mohallaNameFilterSummaryText, mohallaFilterOptionsHtml,
} from '../mohalla-name-filter.js';

// Pattern-fake data only; no real customer data.
const cust = {
  id: 'seed-102', customerNumber: 102, name: 'Ali Raza',
  nameUrdu: 'علی رضا', phone: '0341-5277081', mohalla: 'BANII', area: 'BANII',
};
const alloc = { forMonth: () => ({ balanceDueCents: 100000, billAmountCents: 100000 }) };

test('1 search field ids fold separators, fullwidth and invisible chars', () => {
  assert.equal(normalizeCustomerSearchField('user-id'), 'userid');
  assert.equal(normalizeCustomerSearchField('USER ID'), 'userid');
  assert.equal(normalizeCustomerSearchField('ＭＯＢＩＬＥ'), 'mobile');
  assert.equal(normalizeCustomerSearchField('mo\u200bbile'), 'mobile');
  assert.equal(normalizeCustomerSearchField('bogus'), 'name');
});
test('2 mobile stored without trunk 0 matches the local form', () => {
  assert.equal(customerMatchesSearchField({ ...cust, phone: '3415277081' }, 'mobile', '0341527'), true);
  assert.equal(customerMatchesSearchField(cust, 'mobile', '0092'), false);
  assert.equal(customerMatchesSearchField(cust, 'mobile', '5277'), true);
});
test('3 userid exact digit-string compare, stored hash and ZWSP fold', () => {
  assert.equal(customerMatchesSearchField({ ...cust, customerNumber: '#102' }, 'userid', '10\u200b2'), true);
  assert.equal(customerMatchesSearchField(
    { id: 'x', customerNumber: '9007199254740992' }, 'userid', '9007199254740993'), false);
  assert.equal(customerMatchesSearchField(cust, 'userid', '۱۰۲'), true);
  assert.equal(customerMatchesSearchField(cust, 'userid', '103'), false);
});
test('4 name search folds Urdu/Arabic keyboard variants and invisibles', () => {
  assert.equal(customerMatchesSearchField(cust, 'name', 'علي'), true);
  assert.equal(customerMatchesSearchField({ ...cust, name: 'Ali\u200b Raza' }, 'name', 'Ali Raza'), true);
  assert.equal(customerMatchesSearchField({ ...cust, nameUrdu: 'علـی رضا' }, 'name', 'علی'), true);
});
test('5 mohalla counts exclude deleted/cancelled/opted-out/archived variants', () => {
  const counts = buildMohallaUserCounts([
    { id: 'a', mohalla: 'BANII' },
    { id: 'b', mohalla: 'BANII', deleted: true },
    { id: 'c', mohalla: 'BANII', status: 'cancelled' },
    { id: 'd', mohalla: 'BANII', archived: 'archived' },
    { id: 'e', mohalla: 'BANII', optedOut: true },
    { id: 'f', mohalla: 'BANII', archived: 'false' },
  ]);
  assert.equal(counts.length, 1);
  assert.equal(counts[0].count, 2);
});
test('6 mohalla counts: whitespace mohalla falls back to area, duplicate id once', () => {
  const counts = buildMohallaUserCounts([
    { id: 'a', mohalla: '  ', area: 'BARRIAN' },
    { id: 'a', mohalla: 'BANII' },
    { mohalla: 'BANII' },
    { mohalla: 'BANII' },
  ]);
  assert.equal(counts.length, 2);
  assert.equal(counts.reduce((n, row) => n + row.count, 0), 3);
});
test('7 card stats: free-flag variants, Urdu-digit month is one bill', () => {
  const stats = buildMohallaCardStats([
    { id: 'a', mohalla: 'BANII', isFreeConnection: 'true', bills: [{ month: '2026-12' }] },
    { id: 'b', mohalla: 'BANII', bills: [{ month: '2026-12' }, { month: '۲۰۲۶-۱۲' }, { month: ' 2026-12 ' }] },
    { id: 'b', mohalla: 'BANII', bills: [{ month: '2026-12' }] },
  ], alloc, '۲۰۲۶-۱۲');
  assert.equal(stats[0].count, 2);
  assert.equal(stats[0].freeCount, 1);
  assert.equal(stats[0].unpaidPKR, 1000);
  assert.equal(stats[0].billedCount, 1);
});
test('8 search filter lists a duplicated customer id once, no-id rows kept', () => {
  const rows = filterCustomersBySearchField([
    { id: 'a', name: 'Ali' }, { id: 'a', name: 'Ali' },
    { name: 'Ali' }, { name: 'Ali' },
  ], 'name', 'Ali');
  assert.equal(rows.length, 3);
});
test('9 status filter ids fold invisible and fullwidth chars', () => {
  assert.equal(normalizeCustomerStatusFilter('paid\u200b-up'), 'paid-up');
  assert.equal(normalizeCustomerStatusFilter('ＯＶＥＲＤＵＥ'), 'overdue');
  assert.equal(normalizeCustomerStatusFilter('bogus'), 'all');
});
test('10 new: Urdu-digit month and slash date in, bad time and year 0000 out', () => {
  assert.equal(customerIsNew({ addedOn: '2026/12/05' }, '۲۰۲۶-۱۲'), true);
  assert.equal(customerIsNew({ addedOn: '2026-12-05T25:99' }, '2026-12'), false);
  assert.equal(customerIsNew({ addedOn: '0000-12-05' }, '0000-12'), false);
  assert.equal(customerIsNew({ addedOn: '2026-12-05T09:30:00.000Z' }, '2026-12'), true);
});
test('11 suspended id fold: case, spaces, ZWSP and Urdu digits', () => {
  assert.equal(customerIsSuspended({ id: 'CUST-۱۰۲' }, [' cust-102 ']), true);
  assert.equal(customerIsSuspended({ id: 'cu\u200bst-1' }, new Set(['CUST-1'])), true);
  assert.equal(customerIsSuspended({ id: 'cust-2' }, ['cust-1']), false);
});
test('12 dues: the same month in Urdu digits/spaces is one bill', () => {
  assert.equal(customerStatusDuesCents(
    { id: 'a', bills: [{ month: '2026-12' }, { month: '۲۰۲۶-۱۲' }, { month: ' 2026-12 ' }] },
    alloc), 100000);
});
test('13 status filter lists a duplicated customer id once, no-id rows kept', () => {
  assert.equal(filterCustomersByStatus(
    [{ id: 'a' }, { id: 'A' }, {}, {}], 'all').length, 3);
});
test('14 overdue folds Urdu-digit bill month and reference date', () => {
  assert.equal(customerHasOverdueBill(
    { id: 'a', bills: [{ month: '۲۰۲۶-۱۱' }] }, alloc, '۲۰۲۶-۱۲-۱۹'), true);
});
test('15 mohalla key folds punctuation and invisible chars', () => {
  assert.equal(mohallaNameFilterKey('PULL-SIDE'), mohallaNameFilterKey('Pull Side'));
  assert.equal(mohallaNameFilterKey('Bani\u200b'), 'banii');
  assert.equal(mohallaNameFilterKey('Mohalla: Bani'), 'banii');
});
test('16 mohalla match: whitespace fallback, Urdu name, word order', () => {
  assert.equal(mohallaNameMatches({ mohalla: ' ', area: 'BANII' }, 'Bani'), true);
  assert.equal(mohallaNameQueryMatches({ name: 'Ali Raza', nameUrdu: 'علی رضا' }, 'علي'), true);
  assert.equal(mohallaNameQueryMatches({ name: 'Ali Raza' }, 'Raza Ali'), true);
});
test('17 finder excludes gone records, keeps archived-false, dedupes id', () => {
  const found = findCustomersByMohallaAndName([
    { id: 'a', name: 'Ali', mohalla: 'BANII', archived: 'false' },
    { id: 'a', name: 'Ali', mohalla: 'BANII' },
    { id: 'b', name: 'Bilal', mohalla: 'BANII', deleted: true },
    { id: 'c', name: 'Chen', mohalla: 'BANII', archived: 'yes' },
    { id: 'd', name: 'Danish', mohalla: 'BANII', status: 'deleted' },
  ], 'BANII', '');
  assert.deepEqual(found.map((c) => c.id), ['a']);
});
test('18 finder sorts same-name rows by numeric id', () => {
  const sorted = findCustomersByMohallaAndName([
    { id: '10', name: 'Ali', mohalla: 'BANII' },
    { id: '2', name: 'Ali', mohalla: 'BANII' },
  ], 'BANII', 'Ali');
  assert.deepEqual(sorted.map((c) => c.id), ['2', '10']);
});
test('19 summary strips newline/bidi forge and stray quotes', () => {
  const summary = mohallaNameFilterSummaryText([{}], 'BANII\nForged\u202e', 'Ali "x"');
  assert.ok(!/[\n\u202e]/.test(summary));
  assert.ok(summary.includes('BANII Forged'));
});
test('20 options dedupe variant spellings, one selected; resolve trims', () => {
  const html = mohallaFilterOptionsHtml(['BANII', 'Bani', ' BANII ', 'PULL\nSIDE'], 'Bani');
  assert.equal((html.match(/<option/g) || []).length, 3);
  assert.equal((html.match(/selected/g) || []).length, 1);
  assert.ok(!html.includes('\n'));
  assert.equal(resolveMohallaFilter('Bani', [' BANII ']), 'BANII');
});
