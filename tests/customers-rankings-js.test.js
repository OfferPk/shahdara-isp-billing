import test from 'node:test';
import assert from 'node:assert/strict';
import { customerSearchRank, rankCustomerSearchResults } from '../search-result-ranking.js';
import {
  buildCostPerCustomer, parseCapitalCategories, normalizeCostPackages,
  costPerCustomerSummaryText, costPerCustomerCsv,
  isValidCostDate, isValidCostMonth,
} from '../cost-per-customer.js';

// Customers rankings/cost JS batch: 20 verified fixes, pattern-fake
// data only. Ranking fixes 1-10, cost fixes 11-20.
const ids = (list) => list.map((c) => c?.id);
const base = {
  month: '2026-11', activeCustomerCount: 100,
  packages: [{ name: '5Mbps', price: 1000 }], capitalCategories: ['OLT'],
  expenses: [{ date: '2026-11-03', amount: 8000, category: 'Electricity' }],
};

test('1 duplicate customer id (spacing/case variant) lists once', () => {
  assert.deepEqual(ids(rankCustomerSearchResults([
    { id: 'a', name: 'Ahmed' }, { id: ' A ', name: 'Ahmed' }, { id: 'b', name: 'Ahmed Raza' },
  ], 'ahmed')), ['a', 'b']);
});

test('2 null/non-record entries are dropped, never rendered', () => {
  assert.equal(rankCustomerSearchResults([null, 'x', { id: 'a', name: 'Ahmed' }], 'ahmed').length, 1);
});

test('3 deleted/opt-out records never rank; archived still ranks', () => {
  assert.deepEqual(ids(rankCustomerSearchResults([
    { id: 'd', name: 'Ahmed', deleted: true },
    { id: 'o', name: 'Ahmed', optOut: true },
    { id: 's', name: 'Ahmed', status: 'deleted' },
    { id: 'k', name: 'Ahmed', archived: true },
  ], 'ahmed')), ['k']);
});

test('4 ZWSP/bidi/tatweel variants still rank exact', () => {
  assert.equal(customerSearchRank({ name: 'Ah\u200bmed' }, '\u202eahmed'), 0);
  assert.equal(customerSearchRank({ name: 'احمـد' }, 'احمد'), 0);
});

test('5 Urdu-digit query matches a digit name', () => {
  assert.equal(customerSearchRank({ name: 'Customer 205' }, '۲۰۵'), 2);
});

test('6 Arabic yeh/kaf keyboard variants rank exact', () => {
  assert.equal(customerSearchRank({ name: 'فیصل' }, 'فيصل'), 0);
  assert.equal(customerSearchRank({ name: 'کریم' }, 'كريم'), 0);
});

test('7 landlord name with double spacing is a nickname match', () => {
  assert.equal(customerSearchRank(
    { name: 'Bilal', landlordOrGuarantorName: 'Ahmed  Khan' }, 'ahmed khan'), 3);
});

test('8 tiebreak falls back to the Urdu name', () => {
  assert.deepEqual(ids(rankCustomerSearchResults([
    { id: 'z', name: '', nameUrdu: 'احمد رضا', customerNumber: 1 },
    { id: 'a', name: '', nameUrdu: 'احمد بلال', customerNumber: 9 },
  ], 'احمد')), ['a', 'z']);
});

test('9 diacritic/harakat spellings rank exact', () => {
  assert.equal(customerSearchRank({ name: 'Ahméd' }, 'ahmed'), 0);
  assert.equal(customerSearchRank({ name: 'اَحْمَد' }, 'احمد'), 0);
});

test('10 Urdu/grouped customer number breaks ties by real value', () => {
  assert.deepEqual(ids(rankCustomerSearchResults([
    { id: 'u', name: 'Ahmed Raza', customerNumber: '۲۰۵' },
    { id: 'n', name: 'Ahmed Raza', customerNumber: 100 },
  ], 'ahmed')), ['n', 'u']);
});

test('11 Urdu-digit month and date read the same', () => {
  const v = buildCostPerCustomer({
    ...base, month: '۲۰۲۶-۱۱',
    expenses: [{ date: '۲۰۲۶-۱۱-۰۳', amount: 8000, category: 'Electricity' }],
  });
  assert.equal(v.recurringTotal, 8000);
});

test('12 Urdu/grouped amount and package price read the same', () => {
  const v = buildCostPerCustomer({
    ...base,
    expenses: [{ date: '2026-11-03', amount: '۸,۰۰۰', category: 'Electricity' }],
    packages: [{ name: '5Mbps', price: '۱,۰۰۰' }],
  });
  assert.equal(v.recurringTotal, 8000);
  assert.equal(v.packages[0].price, 1000);
});

test('13 Urdu-digit active-customer count computes the cost', () => {
  assert.equal(buildCostPerCustomer({ ...base, activeCustomerCount: '۱۰۰' }).costPerCustomer, 80);
});

test('14 category variants are one bucket; capital match folds invisibles', () => {
  const v = buildCostPerCustomer({
    ...base,
    expenses: [
      { date: '2026-11-03', amount: 100, category: 'Electricity' },
      { date: '2026-11-04', amount: 200, category: ' electricity ' },
      { date: '2026-11-05', amount: 5000, category: 'O\u200bLT' },
    ],
  });
  assert.equal(v.recurringByCategory.length, 1);
  assert.equal(v.recurringTotal, 300);
  assert.equal(v.capitalTotal, 5000);
});

test('15 capital categories split on semicolons and newlines too', () => {
  assert.deepEqual(parseCapitalCategories('OLT; Routers\nSwitch'), ['OLT', 'Routers', 'Switch']);
});

test('16 ZWSP package-name duplicate is one package', () => {
  assert.equal(normalizeCostPackages([
    { name: '5Mbps', price: 1000 }, { name: '5\u200bMbps', price: 1200 },
  ]).length, 1);
});

test('17 CSV formula and carriage-return forge are guarded', () => {
  const v = buildCostPerCustomer({
    ...base,
    packages: [{ name: '=cmd', price: 1000 }, { name: 'A\rB', price: 1000 }],
  });
  const csv = costPerCustomerCsv(v);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('A\rB'));
});

test('18 newline/bidi forge never reaches the summary', () => {
  const v = buildCostPerCustomer({
    ...base,
    expenses: [{ date: '2026-11-03', amount: 100, category: 'Elec\nFake: PKR 0 \u202e' }],
    packages: [{ name: '5Mbps\nFake', price: 1000 }],
  });
  const summary = costPerCustomerSummaryText(v);
  assert.ok(!summary.includes('\n'));
  assert.ok(!summary.includes('\u202e'));
});

test('19 deleted/cancelled expense rows are excluded and counted', () => {
  const v = buildCostPerCustomer({
    ...base,
    expenses: [
      { date: '2026-11-03', amount: 100, category: 'Electricity' },
      { date: '2026-11-04', amount: 900, category: 'Electricity', deleted: true },
      { date: '2026-11-05', amount: 900, category: 'Repairs', status: 'cancelled' },
    ],
  });
  assert.equal(v.recurringTotal, 100);
  assert.equal(v.excluded, 2);
});

test('20 datetime keeps its date; bad time and year 0000 are rejected', () => {
  assert.notEqual(isValidCostDate('2026-11-03T10:30:00'), null);
  assert.equal(isValidCostDate('2026-11-03T99:99'), null);
  assert.equal(isValidCostMonth('0000-11'), false);
  assert.equal(buildCostPerCustomer({ ...base, month: ' 2026-11 ' }).valid, true);
});
