// Customers star/ranking/enrichment re-audit JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer records.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rankCustomerSearchResults,
  customerSearchRank,
  SEARCH_RESULT_RANK_OTHER,
} from '../search-result-ranking.js';
import {
  searchResultLastPaymentDate,
  searchResultAccountStatusLabels,
  searchResultEnrichmentHtml,
} from '../search-result-enrichment.js';
import { evaluateStarTimelyPayer, starBillSettlement } from '../star-subscribers.js';

const cust = (extra = {}) => ({ id: 'c1', name: 'Test Name', customerNumber: 7, ...extra });

test('1 ranking: gone flag/status variants never rank', () => {
  const out = rankCustomerSearchResults([
    cust({ id: 'a', deleted: 'yes' }), cust({ id: 'b', optOut: 1 }),
    cust({ id: 'c', status: 'deleted.' }), cust({ id: 'd', status: 'opt_out' }),
    cust({ id: 'e', status: 'opt out' }), cust({ id: 'f' }),
  ], 'test');
  assert.deepEqual(out.map((c) => c.id), ['f']);
});
test('2 ranking: merged customer leaves, placeholder mergedInto stays', () => {
  const out = rankCustomerSearchResults([
    cust({ id: 'a', status: 'merged' }), cust({ id: 'b', mergedInto: 'c9' }),
    cust({ id: 'c', mergedInto: 'N/A' }),
  ], 'test');
  assert.deepEqual(out.map((c) => c.id), ['c']);
});
test('3 ranking: hash-zero id lists once, placeholder id never dedupes', () => {
  const out = rankCustomerSearchResults([
    cust({ id: '#007' }), cust({ id: '007' }), cust({ id: '7' }),
    cust({ id: 'N/A', name: 'Alpha One' }), cust({ id: 'n/a', name: 'Beta Two' }),
  ], '');
  assert.equal(out.length, 3);
});
test('4 ranking: array and getter-throw rows drop without crashing', () => {
  const evil = {};
  Object.defineProperty(evil, 'status', { get() { throw new Error('x'); } });
  const out = rankCustomerSearchResults([['x'], evil, cust({ id: 'ok' })], 'test');
  assert.deepEqual(out.map((c) => c.id), ['ok']);
});
test('5 ranking: placeholder name/father/alias never matches', () => {
  assert.equal(customerSearchRank(cust({ name: 'N/A' }), 'n/a'), SEARCH_RESULT_RANK_OTHER);
  assert.equal(customerSearchRank(
    cust({ name: 'Real Name', fatherOrReferenceName: 'unknown' }), 'unknown'),
  SEARCH_RESULT_RANK_OTHER);
  assert.equal(customerSearchRank(
    cust({ name: 'Real Name', searchAliases: ['-'] }), '-'), SEARCH_RESULT_RANK_OTHER);
});
test('6 ranking: forged array/object name and alias name nobody', () => {
  assert.equal(customerSearchRank(
    cust({ name: { toString: () => 'Object Name' } }), 'object'), SEARCH_RESULT_RANK_OTHER);
  assert.equal(customerSearchRank(
    cust({ name: 'Real Name', searchAliases: [{}, ['x']] }), 'object'),
  SEARCH_RESULT_RANK_OTHER);
});
test('7 ranking: hash-zero customer number tiebreaks as its number', () => {
  const out = rankCustomerSearchResults([
    cust({ id: 'a', customerNumber: '#007' }), cust({ id: 'b', customerNumber: 5 }),
  ], 'test name');
  assert.equal(out[0].id, 'b');
});
test('8 enrichment: sub-paisa payment is never the last payment', () => {
  assert.equal(searchResultLastPaymentDate(
    { bills: [{ payments: [
      { date: '2026-11-05', amount: 0.001 },
      { date: '2026-11-06', amount: '0.001' },
    ] }] }, '2026-12-01'), null);
});
test('9 enrichment: taken-back spelling variants never qualify', () => {
  assert.equal(searchResultLastPaymentDate(
    { bills: [{ payments: [
      { date: '2026-11-05', amount: 100, status: 'voided.' },
      { date: '2026-11-06', amount: 100, voided: 'on' },
      { date: '2026-11-07', amount: 100, status: 'trash' },
      { date: '2026-11-01', amount: 100 },
    ] }] }, '2026-12-01'), '2026-11-01');
});
test('10 enrichment: getter-throw bill/payment rows skip, no crash', () => {
  const evilPay = {};
  Object.defineProperty(evilPay, 'voided', { get() { throw new Error('x'); } });
  const evilBill = {};
  Object.defineProperty(evilBill, 'payments', { get() { throw new Error('x'); } });
  assert.equal(searchResultLastPaymentDate(
    { bills: [evilBill, { payments: [evilPay, { date: '2026-11-02', amount: 50 }] }] },
    '2026-12-01'), '2026-11-02');
});
test('11 enrichment: Arabic decimal separator amount qualifies', () => {
  assert.equal(searchResultLastPaymentDate(
    { bills: [{ payments: [{ date: '2026-11-05', amount: '١٠٠٫٥٠' }] }] },
    '2026-12-01'), '2026-11-05');
});
test('12 enrichment: placeholder label drops, punctuation twin dedupes', () => {
  const html = searchResultEnrichmentHtml(
    { statusLabels: ['N/A', 'Paid up', 'paid-up', '-'], lastPaymentDate: null });
  assert.equal((html.match(/Paid up/g) || []).length, 1);
  assert.ok(!html.includes('N/A') && !html.includes('paid-up'));
});
test('13 enrichment: array/getter-throw customer has no status labels', () => {
  const evil = {};
  Object.defineProperty(evil, 'bills', { get() { throw new Error('x'); } });
  assert.deepEqual(searchResultAccountStatusLabels([]), []);
  assert.deepEqual(searchResultAccountStatusLabels(evil), []);
});

const REF = '2026-10-15';
const payment = (id, date, amount = 3000) => ({ id, date, amount, method: 'Cash' });
const bill = (month, payments, extra = {}) => ({
  id: `bill-${month}`, month, dueAmount: 3000, status: 'pending', payments, ...extra,
});
const timely = (extra = {}) => ({
  id: 'cust-test', customerNumber: 1201, name: 'Synthetic Customer',
  monthlySellingAmount: 3000, archived: false, isFreeConnection: false,
  bills: [
    bill('2026-07', [payment('p1', '2026-07-10')]),
    bill('2026-08', [payment('p2', '2026-08-09')]),
    bill('2026-09', [payment('p3', '2026-09-10')]),
  ], ...extra,
});

test('14 star: inactive spelling variants and real mergedInto block', () => {
  for (const s of ['archived.', 'Archive', 'deleted!']) {
    assert.equal(evaluateStarTimelyPayer(
      { customers: [timely({ status: s })] }, 'cust-test', REF).reason, 'archived');
  }
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ mergedInto: 'c9' })] }, 'cust-test', REF).reason, 'archived');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ optOut: 'yes' })] }, 'cust-test', REF).reason, 'archived');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ mergedInto: 'N/A' })] }, 'cust-test', REF).starred, true);
});
test('15 star: placeholder id resolves nobody, hash-zero id resolves', () => {
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ id: 'N/A' })] }, 'N/A', REF).reason, 'customer-not-found');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ id: '7' })] }, '#007', REF).starred, true);
});
test('16 star: deleted duplicate record never shadows the live customer', () => {
  const dead = timely({ deleted: true, bills: [] });
  assert.equal(evaluateStarTimelyPayer(
    { customers: [dead, timely()] }, 'cust-test', REF).starred, true);
});
test('17 star: padded and slash bill months canonicalise', () => {
  const alloc = { forMonth: () => null, byPaymentId: new Map() };
  assert.equal(starBillSettlement(timely(), { month: '2026-9', payments: [] }, alloc).month, '2026-09');
  assert.equal(starBillSettlement(timely(), { month: '2026/09', payments: [] }, alloc).month, '2026-09');
});
test('18 star: impossible clock time is no recorded date', () => {
  assert.notEqual(evaluateStarTimelyPayer(
    { customers: [timely()] }, 'cust-test', '2026-11-15T25:99').today, '2026-11-15');
});
test('19 star: voided-variant payment settles nothing', () => {
  const alloc = {
    forMonth: () => ({ billAmountCents: 100, balanceDueCents: 0, creditSources: [] }),
    byPaymentId: new Map([['p1', {
      customerId: 'cust-test',
      allocations: [{ month: '2026-07', kind: 'same-month', amountCents: 100 }],
    }]]),
  };
  const s = starBillSettlement(timely(), {
    month: '2026-07', dueAmount: 1,
    payments: [{ id: 'p1', date: '2026-07-05', amount: 1, voided: 'yes' }],
  }, alloc);
  assert.equal(s.completionDate, null);
  assert.equal(s.timely, false);
});
test('20 star: placeholder credit-source id never dedupes real sources', () => {
  const alloc = {
    forMonth: () => ({
      billAmountCents: 100, balanceDueCents: 0,
      creditSources: [
        { paymentId: 'N/A', amountCents: 60, paymentDate: '2026-07-05' },
        { paymentId: 'n/a', amountCents: 40, paymentDate: '2026-07-06' },
      ],
    }),
    byPaymentId: new Map(),
  };
  const s = starBillSettlement(timely(), { month: '2026-07', dueAmount: 1, payments: [] }, alloc);
  assert.equal(s.completionDate, '2026-07-06');
});
