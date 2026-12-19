import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../quarterly-snapshot.js';
import * as S from '../seasonal-comparison.js';
import * as O from '../owner-digest.js';

const qf = (id, month, c = 100) => ({ id, month, figures: { collections: c, gained: 1, lost: 0, openFaults: 2, dues: 50 } });
const sf = (id, month, c = 100) => ({ id, month, figures: { collections: c, faults: 1, exits: 0 } });
const base = (o = {}) => ({
  period: 'daily', startDate: '2026-11-03', endDate: '2026-11-03',
  collections: { amount: 45000, count: 12, sourceScreen: 'Analytics' },
  dues: { amount: 180000, customerCount: 34, sourceScreen: 'Analytics' },
  waadaBroken: { count: 1, amount: 9000, sourceScreen: 'Waada queue', items: [{ customerName: 'Pattern A', promiseDate: '2026-10-28', amount: 9000 }] },
  suspenseUnclaimed: { count: 1, amount: 5000, sourceScreen: 'Suspense register', items: [{ suspenseId: 'SUS-1', amount: 5000, ageDays: 9 }] },
  ...o,
});

test('quarterly list dedupes duplicate id and month, first wins', () => {
  assert.equal(Q.normalizeQuarterlyMonthlyFigureList([qf('A', '2026-01', 100), qf('A', '2026-02', 200), qf('B', '2026-01', 300)]).length, 1);
});
test('quarterly figure refuses unsafe integers, folds Urdu/fullwidth digits', () => {
  assert.equal(Q.normalizeQuarterlySnapshotFigure(9007199254740993), null);
  assert.equal(Q.normalizeQuarterlySnapshotFigure('۱۸۰۰'), 1800);
  assert.equal(Q.normalizeQuarterlySnapshotFigure('１８００'), 1800);
});
test('quarterly placeholder or object id is refused', () => {
  assert.equal(Q.normalizeQuarterlyMonthlyFigure(qf('—', '2026-01')), null);
  assert.equal(Q.normalizeQuarterlyMonthlyFigure(qf({}, '2026-01')), null);
  assert.equal(Q.normalizeQuarterlyMonthlyFigure(qf('null', '2026-01')), null);
});
test('quarterly year bounds: 0000 month, 999/10000/boolean year refused', () => {
  assert.equal(Q.validQuarterlySnapshotMonth('0000-01'), '');
  assert.equal(Q.quarterlySnapshotQuarterLabel(999, 'Q1'), '');
  assert.deepEqual(Q.quarterlySnapshotQuarterMonths(10000, 'Q1'), []);
  assert.equal(Q.quarterlySnapshotQuarterLabel(true, 'Q1'), '');
});
test('quarterly malformed snapshot renders, stocks independent', () => {
  const s = { label: 'Q1 2026', collections: 100, gained: 1, lost: 0, netChange: 1, openFaults: null, openFaultsMonth: '', dues: 500, duesMonth: '2026-03', months: ['2026-01'], missingMonths: [], complete: true };
  assert.match(Q.quarterlySnapshotSummaryText(s), /Rs 500/);
  assert.ok(Q.quarterlySnapshotHtml({ label: 'x' }).length > 0);
  assert.ok(Q.quarterlySnapshotCsv([{ label: 'x' }]).length > 0);
});
test('quarterly CSV neutralises formula label, reconcile ignores key order', () => {
  const snap = Q.buildQuarterlySnapshot([qf('A', '2026-01')], 2026, 'Q1');
  assert.ok(Q.quarterlySnapshotCsv([{ ...snap, label: '=2+2' }]).includes("'=2+2"));
  const reordered = Object.fromEntries(Object.entries(snap).reverse());
  assert.equal(Q.quarterlySnapshotReconciles(reordered, [qf('A', '2026-01')]), true);
});
test('seasonal duplicate month/id never double-counts totals', () => {
  const view = S.buildSeasonalComparison([sf('A', '2026-01', 100), sf('B', '2026-01', 100), sf('A', '2026-02', 50)]);
  assert.equal(view.totals.collections, 100);
  assert.equal(view.monthsSupplied, 1);
  assert.equal(S.seasonalComparisonMonths([sf('A', '2026-01'), sf('B', '2026-01')]).length, 1);
});
test('seasonal figure refuses unsafe integers, folds Urdu digits', () => {
  assert.equal(S.normalizeSeasonalMonthlyFigure(9007199254740993), null);
  assert.equal(S.normalizeSeasonalMonthlyFigure('۱۸۰۰'), 1800);
});
test('seasonal placeholder or boolean id is refused', () => {
  assert.equal(S.normalizeSeasonalMonthlyFigureRecord(sf('-', '2026-01')), null);
  assert.equal(S.normalizeSeasonalMonthlyFigureRecord(sf(true, '2026-01')), null);
});
test('seasonal label year bounds, digit-string year accepted', () => {
  assert.equal(S.seasonalComparisonSeasonLabel('Winter', 999), '');
  assert.equal(S.seasonalComparisonSeasonLabel('Winter', '2026'), 'Winter 2025-26');
  assert.equal(S.seasonalComparisonQuarterLabel('Q1', -5), '');
});
test('seasonal change only when both seasons complete', () => {
  const view = S.buildSeasonalComparison([sf('A', '2024-12'), sf('B', '2025-01'), sf('C', '2025-02'), sf('D', '2025-12')]);
  assert.equal(view.groups[1].change, null);
});
test('seasonal malformed view renders, CSV formula neutralised, reconcile strict', () => {
  assert.ok(S.seasonalComparisonSummaryText({ groups: [{ label: 'x', complete: true, missingMonths: [] }], totals: { collections: 1, faults: 0, exits: 0 }, monthsSupplied: 1, grouping: 'season' }).length > 0);
  assert.ok(S.seasonalComparisonCsv({ grouping: 'season', groups: [{ label: '=2+2', totals: { collections: 1, faults: 0, exits: 0 }, complete: true, missingMonths: [], change: null }] }).includes("'=2+2"));
  assert.equal(S.seasonalComparisonReconciles({ groups: [{ months: ['2026-01'] }], totals: { collections: 100, faults: 1, exits: 0 } }, [sf('A', '2026-01')]), false);
});
test('digest money/count type-strict, negative clamped, rounding kept', () => {
  const d = O.buildOwnerDigest(base({
    collections: { amount: true, count: '0x10', sourceScreen: 'Analytics' },
    dues: { amount: -500, customerCount: true, sourceScreen: 'Analytics' },
  }));
  assert.equal(d.collections.amount, 0);
  assert.equal(d.collections.count, 0);
  assert.equal(d.dues.amount, 0);
  assert.equal(d.dues.customerCount, 0);
  assert.equal(O.buildOwnerDigest(base({ collections: { amount: 45000.6, count: 1 } })).collections.amount, 45001);
});
test('digest placeholder/whitespace/object source falls back to default', () => {
  const d = O.buildOwnerDigest(base({
    collections: { amount: 1, count: 1, sourceScreen: '  ' },
    dues: { amount: 1, customerCount: 1, sourceScreen: {} },
    waadaBroken: { count: 0, amount: 0, items: [], sourceScreen: '—' },
  }));
  assert.equal(d.collections.sourceScreen, 'Analytics');
  assert.equal(d.dues.sourceScreen, 'Analytics');
  assert.equal(d.waadaBroken.sourceScreen, 'Waada queue');
});
test('digest period and dates trim and case-normalise', () => {
  assert.equal(O.buildOwnerDigest(base({ period: ' Daily ', startDate: ' 2026-11-03 ', endDate: '2026-11-03' })).valid, true);
});
test('digest weekly range must be exactly Monday to Sunday', () => {
  assert.equal(O.buildOwnerDigest(base({ period: 'weekly', startDate: '2026-11-02', endDate: '2026-11-30' })).valid, false);
  assert.equal(O.buildOwnerDigest(base({ period: 'weekly', startDate: '2026-11-03', endDate: '2026-11-09' })).valid, false);
  assert.equal(O.buildOwnerDigest(base({ period: 'weekly', startDate: '2026-11-02', endDate: '2026-11-08' })).valid, true);
});
test('digest items drop non-objects, dedupe repeats, voided spelling honoured', () => {
  const d = O.buildOwnerDigest(base({
    waadaBroken: {
      count: 2, amount: 18000, sourceScreen: 'Waada queue',
      items: [
        { customerName: 'Pattern A', promiseDate: '2026-10-28', amount: 9000 },
        { customerName: 'Pattern A', promiseDate: '2026-10-28', amount: 9000 },
        { customerName: 'Pattern B', promiseDate: '2026-10-29', amount: 7000, voided: 'true' },
        { customerName: 'Pattern C', promiseDate: '2026-10-30', amount: 9000, voided: 'false' },
        'junk', null,
      ],
    },
  }));
  assert.equal(d.waadaBroken.items.length, 2);
  assert.equal(d.waadaBroken.itemsTotal, 18000);
  assert.equal(d.waadaBroken.consistent, true);
});
test('digest consistent checks count, CSV formula/date guard, malformed safe', () => {
  const d = O.buildOwnerDigest(base({
    waadaBroken: { count: 5, amount: 9000, sourceScreen: 'Waada queue', items: [{ customerName: '=2+2', promiseDate: '2026-02-30', amount: 9000 }] },
  }));
  assert.equal(d.waadaBroken.consistent, false);
  assert.ok(O.digestCsv(d).includes("'=2+2"));
  assert.ok(!O.digestCsv(d).includes('2026-02-30'));
  assert.equal(O.digestSummary({ valid: true }), '');
  assert.equal(O.digestHtml({ valid: true }), '');
  assert.equal(O.digestCsv({ valid: true }), '');
  assert.equal(O.digestFilename({ valid: true, period: '../../x', startDate: '../y' }), 'owner-digest.csv');
});
