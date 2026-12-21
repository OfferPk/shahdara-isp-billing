// Customers star/ranking/enrichment re-audit 2 JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer records.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rankCustomerSearchResults,
  customerSearchRank,
  SEARCH_RESULT_RANK_EXACT,
  SEARCH_RESULT_RANK_OTHER,
} from '../search-result-ranking.js';
import {
  searchResultLastPaymentDate,
  searchResultEnrichmentHtml,
} from '../search-result-enrichment.js';
import { evaluateStarTimelyPayer, starBillSettlement } from '../star-subscribers.js';

const cust = (extra = {}) => ({ id: 'c1', name: 'Test Name', customerNumber: 7, ...extra });

test('1 ranking: compound/tatweel placeholder names nobody', () => {
  assert.equal(customerSearchRank(cust({ name: 'Unknown Father' }), 'father'),
    SEARCH_RESULT_RANK_OTHER);
  assert.equal(customerSearchRank(cust({ name: 'unk\u0640nown' }), 'unk'),
    SEARCH_RESULT_RANK_OTHER);
  assert.equal(rankCustomerSearchResults(
    [cust({ id: 'a', mergedInto: 'Unknown Father' })], 'test').length, 1);
});
test('2 ranking: invisible, hyphen, punctuated name folds exact', () => {
  assert.equal(customerSearchRank(
    cust({ name: 'Te\u00adst\u061c Na\u2060me' }), 'test name'), SEARCH_RESULT_RANK_EXACT);
  assert.equal(customerSearchRank(cust({ name: 'Test-Name' }), 'test name'),
    SEARCH_RESULT_RANK_EXACT);
  assert.equal(customerSearchRank(cust({ name: 'Test Name.' }), 'test name'),
    SEARCH_RESULT_RANK_EXACT);
  assert.ok(customerSearchRank(cust(), 'test,') <= 1);
});
test('3 ranking: canonical ids dedupe, zero id never dedupes', () => {
  assert.equal(rankCustomerSearchResults(
    [cust({ id: '+1007' }), cust({ id: '1007.' }), cust({ id: '1 007' })], '').length, 1);
  assert.equal(rankCustomerSearchResults(
    [cust({ id: 'C-007' }), cust({ id: 'c007' }), cust({ id: 'c.007' })], '').length, 1);
  assert.equal(rankCustomerSearchResults(
    [cust({ id: '0', name: 'Alpha One' }), cust({ id: '00', name: 'Beta Two' })],
    '').length, 2);
});
test('4 ranking: flag/status gone variants never rank', () => {
  const out = rankCustomerSearchResults([
    cust({ id: 'a', deleted: 'y' }), cust({ id: 'b', optOut: 'yes.' }),
    cust({ id: 'c', status: '(deleted)' }), cust({ id: 'd', status: 'opt/out' }),
    cust({ id: 'e', status: 'merged-into' }), cust({ id: 'f' }),
  ], 'test');
  assert.deepEqual(out.map((c) => c.id), ['f']);
});
test('5 ranking: isDeleted/deletedAt leave, archivedAt stays', () => {
  const out = rankCustomerSearchResults([
    cust({ id: 'a', isDeleted: true }),
    cust({ id: 'b', deletedAt: '2026-01-01' }),
    cust({ id: 'c', archivedAt: '2026-01-01' }),
  ], 'test');
  assert.deepEqual(out.map((c) => c.id), ['c']);
});
test('6 ranking: forged customer number tiebreaks last', () => {
  const out = rankCustomerSearchResults([
    cust({ id: 'a', customerNumber: '0x2' }), cust({ id: 'b', customerNumber: true }),
    cust({ id: 'c', customerNumber: [1] }), cust({ id: 'd', customerNumber: 5 }),
  ], 'test name');
  assert.equal(out[0].id, 'd');
});
test('7 ranking: customerNumber getter never crashes the list', () => {
  const evil = cust({ id: 'a' });
  Object.defineProperty(evil, 'customerNumber', { get() { throw new Error('x'); } });
  assert.equal(rankCustomerSearchResults(
    [evil, cust({ id: 'b', customerNumber: 5 })], 'test name').length, 2);
});

const last = (payments, ref = '2026-12-01') => searchResultLastPaymentDate(
  { bills: [{ payments }] }, ref);

test('8 enrichment: dot/single-digit date and dot reference', () => {
  assert.equal(last([{ date: '2026.11.5', amount: 100 }]), '2026-11-05');
  assert.equal(last([
    { date: '2027-01-05', amount: 100 }, { date: '2026-11-01', amount: 100 },
  ], '2026.12.01'), '2026-11-01');
});
test('9 enrichment: currency, plus and trailing-dot amounts qualify', () => {
  assert.equal(last([
    { date: '2026-11-05', amount: 'Rs 100' },
    { date: '2026-11-06', amount: '+100' },
    { date: '2026-11-07', amount: '100.' },
  ]), '2026-11-07');
});
test('10 enrichment: impossible offset and absurd year are no date', () => {
  assert.equal(last([
    { date: '2026-11-05T10:00+99:99', amount: 100 },
    { date: '1026-11-06', amount: 100 },
    { date: '2026-11-01', amount: 100 },
  ]), '2026-11-01');
});
test('11 enrichment: invisible marks in date and amount fold', () => {
  assert.equal(last([{ date: '2026-11-\u200c05', amount: '1\u064000' }]), '2026-11-05');
});
test('12 enrichment: taken-back variants never qualify', () => {
  assert.equal(last([
    { date: '2026-11-05', amount: 100, status: 'refunded' },
    { date: '2026-11-06', amount: 100, status: '(chargeback)' },
    { date: '2026-11-07', amount: 100, voidedAt: '2026-11-08' },
    { date: '2026-11-08', amount: 100, voided: 'yes.' },
    { date: '2026-11-01', amount: 100 },
  ]), '2026-11-01');
});
test('13 enrichment: getter rows and compound placeholder label', () => {
  const evil = {};
  Object.defineProperty(evil, 'bills', { get() { throw new Error('x'); } });
  assert.equal(searchResultLastPaymentDate(evil, '2026-12-01'), null);
  const evilLabels = {};
  Object.defineProperty(evilLabels, 'statusLabels', { get() { throw new Error('x'); } });
  assert.equal(searchResultEnrichmentHtml(evilLabels), '');
  const html = searchResultEnrichmentHtml(
    { statusLabels: ['Unknown Status', 'Paid up'], lastPaymentDate: null });
  assert.ok(!html.includes('Unknown') && html.includes('Paid up'));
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

test('14 star: dot/invisible month, dot reference, impossible offset', () => {
  const alloc = { forMonth: () => null, byPaymentId: new Map() };
  assert.equal(starBillSettlement(timely(), { month: '2026.09', payments: [] }, alloc).month,
    '2026-09');
  assert.equal(starBillSettlement(
    timely(), { month: '2026-\u200c09', payments: [] }, alloc).month, '2026-09');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely()] }, 'cust-test', '2026.10.15').starred, true);
  const c = timely();
  c.bills[2].payments[0].date = '2026-09-10T10:00+99:99';
  assert.equal(evaluateStarTimelyPayer(
    { customers: [c] }, 'cust-test', REF).starred, false);
});
test('15 star: inactive and free spelling variants block', () => {
  for (const v of ['on', 'y', 'yes.']) {
    assert.equal(evaluateStarTimelyPayer(
      { customers: [timely({ optOut: v })] }, 'cust-test', REF).reason, 'archived');
  }
  for (const s of ['(archived)', 'opt/out', 'merged-into']) {
    assert.equal(evaluateStarTimelyPayer(
      { customers: [timely({ status: s })] }, 'cust-test', REF).reason, 'archived');
  }
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ isDeleted: true })] }, 'cust-test', REF).reason, 'archived');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ archivedAt: '2026-01-01' })] }, 'cust-test', REF).reason,
    'archived');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ isFreeConnection: 'on' })] }, 'cust-test', REF).reason,
    'free-connection');
});
test('16 star: compound placeholder mergedInto still stars', () => {
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ mergedInto: 'Unknown Father' })] }, 'cust-test', REF).starred,
    true);
});
test('17 star: canonical id and number resolve, duplicates count once', () => {
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ id: '1007' })] }, '+1 007', REF).starred, true);
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely({ id: '0' })] }, '0', REF).reason, 'customer-not-found');
  assert.equal(evaluateStarTimelyPayer(
    { customers: [timely()] }, { customerNumber: '#1201' }, REF).starred, true);
  const alloc = {
    forMonth: () => ({ billAmountCents: 100, balanceDueCents: 0, creditSources: [] }),
    byPaymentId: new Map([
      ['+7', { customerId: 'cust-test', allocations: [{ month: '2026-07', kind: 'same-month', amountCents: 60 }] }],
      ['7.', { customerId: 'cust-test', allocations: [{ month: '2026-07', kind: 'same-month', amountCents: 60 }] }],
    ]),
  };
  const s = starBillSettlement(timely(), {
    month: '2026-07', dueAmount: 1,
    payments: [{ id: '+7', date: '2026-07-05', amount: 1 },
      { id: '7.', date: '2026-07-06', amount: 1 }],
  }, alloc);
  assert.equal(s.completionDate, null);
});
test('18 star: taken-back payment and dead duplicate bill settle nothing', () => {
  const alloc = {
    forMonth: () => ({ billAmountCents: 100, balanceDueCents: 0, creditSources: [] }),
    byPaymentId: new Map([['p1', {
      customerId: 'cust-test',
      allocations: [{ month: '2026-07', kind: 'same-month', amountCents: 100 }],
    }]]),
  };
  for (const extra of [{ status: 'refunded' }, { voidedAt: '2026-07-06' }]) {
    const s = starBillSettlement(timely(), {
      month: '2026-07', dueAmount: 1,
      payments: [{ id: 'p1', date: '2026-07-05', amount: 1, ...extra }],
    }, alloc);
    assert.equal(s.completionDate, null);
  }
  const c = timely();
  c.bills = [bill('2026-07', [], { status: 'cancelled.' }),
    bill('2026-07', [payment('p1', '2026-07-10')]),
    bill('2026-08', [payment('p2', '2026-08-09')]),
    bill('2026-09', [payment('p3', '2026-09-10')])];
  assert.equal(evaluateStarTimelyPayer(
    { customers: [c] }, 'cust-test', REF).starred, true);
});
test('19 star: currency and Arabic-decimal waiver stamps settle', () => {
  const alloc = (cents) => ({
    forMonth: () => ({ billAmountCents: cents, balanceDueCents: 0, creditSources: [] }),
    byPaymentId: new Map(),
  });
  const s1 = starBillSettlement(timely(), {
    month: '2026-07', dueAmount: 100, payments: [],
    concessionAmount: 'Rs 100', concessionAppliedAt: '2026.07.05',
  }, alloc(10000));
  assert.equal(s1.completionDate, '2026-07-05');
  const s2 = starBillSettlement(timely(), {
    month: '2026-07', dueAmount: 100.5, payments: [],
    concessionAmount: '١٠٠٫٥٠', concessionAppliedAt: '2026-07-05',
  }, alloc(10050));
  assert.equal(s2.completionDate, '2026-07-05');
});
test('20 star: getter-throwing record earns no star, never crashes', () => {
  const evilBills = timely();
  Object.defineProperty(evilBills, 'bills', { get() { throw new Error('x'); } });
  assert.equal(evaluateStarTimelyPayer(
    { customers: [evilBills] }, 'cust-test', REF).starred, false);
  const evilStatus = timely();
  Object.defineProperty(evilStatus, 'status', { get() { throw new Error('x'); } });
  assert.equal(evaluateStarTimelyPayer(
    { customers: [evilStatus] }, 'cust-test', REF).starred, false);
});
