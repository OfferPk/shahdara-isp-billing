import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dashboard-collection-target.js';
import * as A from '../dashboard-area-collections.js';
import * as I from '../dashboard-collection-insights.js';

// Dues collection trio re-audit pin tests. Pattern-fake dummy data only.
const REF = new Date('2026-12-20T12:00:00Z');
const store = (init = {}) => {
  const m = { ...init };
  return {
    getItem: (k) => m[k] ?? null,
    setItem: (k, v) => { m[k] = v; },
    removeItem: (k) => { delete m[k]; },
    dump: () => m,
  };
};
const cust = (over = {}) => ({
  id: 'c1', area: 'Mohalla Dummy', serviceStatus: 'active', archived: false,
  bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ id: 'p1', date: '2026-12-02', amount: 1000 }] }],
  ...over,
});
const areaSummary = (customers, extra = {}) =>
  A.calculateAreaWiseCollections({ customers }, { month: '2026-12', referenceDate: REF, ...extra });

test('T1 getCollectionTarget folds Urdu-digit month', () => {
  const s = store();
  T.setCollectionTarget('2026-12', 5000, s);
  assert.equal(T.getCollectionTarget('۲۰۲۶-۱۲', s), 5000);
});

test('T2 removeCollectionTarget folds Urdu-digit month', () => {
  const s = store();
  T.setCollectionTarget('2026-12', 5000, s);
  T.removeCollectionTarget('۲۰۲۶-۱۲', s);
  assert.equal(T.getCollectionTarget('2026-12', s), null);
});

test('T3 stored Urdu-digit key folds in, year-0000 key dropped', () => {
  const s = store({ shahdara_collection_targets: JSON.stringify({ '۲۰۲۶-۱۲': 7000, '0000-01': 9000, '2026-11': 1000 }) });
  assert.deepEqual(T.getCollectionTargets(s), { '2026-12': 7000, '2026-11': 1000 });
});

test('T4 null/boolean date never guesses epoch month, year-0000 refused', () => {
  assert.equal(T.monthKey(null), '');
  assert.equal(T.monthKey(true), '');
  assert.equal(T.monthName('0000-01'), '0000-01');
  assert.throws(() => T.setCollectionTarget('0000-01', 1000, store()));
});

test('T5 null options never throw in metrics/history', () => {
  const m = T.calculateCollectionTargetMetrics({ customers: [] }, '2026-12', null);
  assert.equal(m.month, '2026-12');
  const h = T.calculateCollectionTargetHistory({ customers: [] }, null);
  assert.ok(Array.isArray(h.rows));
});

test('T6 gauge Urdu pace stays finite and day figures cannot inject', () => {
  const html = T.renderCollectionTargetGaugeSvg({
    hasTarget: true, progressPercent: 50, expectedPacePercent: '٥٠',
    isCurrentMonth: true, currentDay: '<b>3</b>', daysInMonth: 31, daysRemaining: 9,
    collected: 1, target: 2, statusBadge: 'x', monthLabel: 'Dec',
  });
  assert.equal(html.includes('NaN'), false);
  assert.equal(html.includes('<b>3</b>'), false);
});

test('T7 WhatsApp summary never prints undefined figures', () => {
  const msg = T.formatCollectionTargetWhatsApp({
    hasTarget: true, monthLabel: undefined, target: 100, collected: 50,
    progressPercent: undefined, remaining: 50, isCurrentMonth: false, surplusDeficit: undefined,
  });
  assert.equal(msg.includes('undefined'), false);
});

test('T8 CSV/HTML exports survive bad rows and cannot inject progress', () => {
  assert.ok(T.generateCollectionTargetsCsv({ rows: {} }).includes('Month'));
  assert.ok(T.generateCollectionTargetsCsv({ rows: [null] }).includes('Month'));
  const html = T.generateCollectionTargetReportHtml({
    hasTarget: true, monthLabel: 'Dec', target: 1, collected: 1,
    progressPercent: '<script>x</script>', remaining: 0,
    requiredDailyRunRate: 0, actualDailyRunRate: 0, projectedMonthEnd: 1, statusBadge: 'x',
  }, { rows: [null] });
  assert.equal(html.includes('<script>x'), false);
});

test('A1 getAreaDescriptors(null) reads unassigned, never throws', () => {
  const rows = A.getAreaDescriptors(null);
  assert.equal(rows[0].id, 'unassigned');
});

test('A2 Urdu-digit bill month counts as billed', () => {
  const r = areaSummary([cust({ bills: [{ month: '۲۰۲۶-۱۲', dueAmount: 2000, payments: [] }] })]);
  assert.equal(r.summary.totalBilled, 2000);
});

test('A3 customer id padding/fullwidth dedupes, placeholder ids stay distinct', () => {
  const dup = areaSummary([cust({ id: ' 1 ' }), cust({ id: '１' })]);
  assert.equal(dup.summary.totalBilled, 2000);
  const distinct = areaSummary([cust({ id: 'null' }), cust({ id: 'null', area: 'Mohalla Doosra' })]);
  assert.equal(distinct.summary.totalBilled, 4000);
});

test('A4 payment id padding/fullwidth cannot double-count cash', () => {
  const r = areaSummary([cust({
    bills: [{
      month: '2026-12', dueAmount: 2000,
      payments: [
        { id: ' p1 ', date: '2026-12-02', amount: 1000 },
        { id: 'p１', date: '2026-12-02', amount: 1000 },
      ],
    }],
  })]);
  assert.equal(r.summary.totalCollected, 1000);
});

test('A5 service status spelling and archived flag spelling read plainly', () => {
  const r = areaSummary([cust({ serviceStatus: ' Active ', archived: 'false' })]);
  assert.equal(r.summary.totalBilled, 2000);
  assert.equal(r.rows[0].activeCustomers, 1);
});

test('A6 string/number voided flag excludes the receipt', () => {
  for (const voided of ['true', 1]) {
    const r = areaSummary([cust({
      bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ id: 'p1', date: '2026-12-02', amount: 1000, voided }] }],
    })]);
    assert.equal(r.summary.totalCollected, 0);
  }
});

test('A7 area SVG survives bad rows, Urdu amounts stay finite, no injection', () => {
  assert.ok(A.renderAreaCollectionsSvg({ allRows: {}, summary: {}, selectedMonth: '2026-12' }).includes('<svg'));
  const html = A.renderAreaCollectionsSvg({
    allRows: [null, {
      level: 'area', areaName: 'Dummy', billedAmount: '٥٠٠٠', collectedAmount: 0,
      outstanding: 0, collectionRate: '<b>5</b>', totalCustomers: '<i>2</i>',
      activeCustomers: 1, tierColor: '#10b981',
    }],
    summary: { totalBilled: '<u>9</u>', totalCollected: 0, overallCollectionRate: '<s>1</s>' },
    selectedMonth: '2026-12',
  });
  for (const bad of ['NaN', '<b>5', '<i>2', '<u>9', '<s>1']) assert.equal(html.includes(bad), false, bad);
});

test('A8 CSV/print/briefing survive bad rows, no injection or undefined', () => {
  assert.ok(A.generateAreaCollectionsCsv({ rows: [null], selectedMonth: '2026-12' }).includes('Month'));
  assert.ok(A.generateAreaCollectionsPrintHtml(null).includes('<html'));
  const html = A.generateAreaCollectionsPrintHtml({
    data: {
      rows: [{
        areaName: 'Dummy', collectionRate: '<b>5</b>', totalCustomers: '<i>2</i>',
        activeCustomers: 1, billedAmount: 1, collectedAmount: 1, outstanding: 0,
        collectionGap: 0, tier: 'optimal', parentArea: '',
      }],
      summary: { totalBilled: '<u>9</u>' }, selectedMonth: '2026-12',
    },
    referenceDate: REF,
  });
  for (const bad of ['<b>5', '<i>2', '<u>9']) assert.equal(html.includes(bad), false, bad);
  const brief = A.generateAreaCollectionsBriefing({ rows: [null], summary: {}, selectedMonth: '2026-12' }, REF);
  assert.equal(brief.includes('undefined'), false);
});

const visitCust = (id, payId) => ({
  id, area: 'Dummy', serviceStatus: 'active',
  bills: [{ month: '2026-12', dueAmount: 2000, payments: [{ id: payId, date: '2026-12-20', amount: 1000 }] }],
});

test('I1 placeholder/zero-width customer ids never count as visits', () => {
  const r = I.calculateCollectionInsights(
    { customers: [visitCust('null', 'p1'), visitCust('​', 'p2'), visitCust('undefined', 'p3')] }, REF);
  assert.equal(r.customersVisitedCount, 0);
  assert.equal(r.avgPerVisitCents, null);
});

test('I2 fullwidth customer id is the same visit as its ASCII spelling', () => {
  const r = I.calculateCollectionInsights(
    { customers: [visitCust('1', 'p1'), visitCust('１', 'p2')] }, REF);
  assert.equal(r.customersVisitedCount, 1);
});

test('I3 getter-throwing state reads as empty, never throws', () => {
  const state = {};
  Object.defineProperty(state, 'customers', { get() { throw new Error('boom'); } });
  const r = I.calculateCollectionInsights(state, REF);
  assert.equal(r.todayCollectedCents, 0);
  assert.equal(r.successRatePct, null);
});

test('I4 negative rate/average render as no figure, never negative PKR', () => {
  const els = {};
  const card = { querySelector: (s) => els[s] ?? (els[s] = { textContent: '' }) };
  const doc = { querySelector: () => card };
  I.renderCollectionInsightsCard(doc, {
    successRatePct: -5, monthCollectedCents: -100, monthBilledCents: 0,
    avgPerVisitCents: -50, customersVisitedCount: 1, hasYesterdayData: false,
  });
  assert.equal(els['.qc6-rate'].textContent, '—');
  assert.equal(els['.qc6-avg'].textContent, '—');
});
