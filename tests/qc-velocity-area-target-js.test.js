// QC collection-velocity/area-collections JS batch — 20 verified fixes.
// Pattern-fake data only. Lane: dashboard-area-collections.js,
// dashboard-collection-target.js, mohalla-collection-target.js.
// (collection-velocity.js was already batched in #2793; not duplicated.)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAreaWiseCollections, renderAreaCollectionsSvg, generateAreaCollectionsCsv,
  generateAreaCollectionsPrintHtml, generateAreaCollectionsBriefing,
  resolveCustomerLocation, formatDateYmd,
} from '../dashboard-area-collections.js';
import {
  getCollectionTargets, setCollectionTarget, monthName, calculateMonthDaysMetrics,
  formatAmount, calculateCollectionTargetMetrics, calculateCollectionTargetHistory,
  renderCollectionTargetGaugeSvg, generateCollectionTargetsCsv,
  formatCollectionTargetWhatsApp, generateCollectionTargetReportHtml,
} from '../dashboard-collection-target.js';
import {
  validTargetMonth, normalizeMohallaCollectionTargetList, missingTargetMohallas,
  checkActualAgainstLedger, mohallaCollectionTargetCsv, mohallaCollectionTargetSummaryText,
} from '../mohalla-collection-target.js';

const ref = new Date('2026-10-15T12:00:00+05:00');
const cust = (o = {}) => ({
  id: 'fake-c1', area: 'Fake Area', mohalla: 'Fake Area', serviceStatus: 'active',
  bills: [{ month: '2026-10', dueAmount: 2000, payments: [{ id: 'fake-p1', date: '2026-10-05', amount: 1500 }] }],
  ...o,
});
const store = (init = {}) => {
  let v = JSON.stringify(init);
  return { getItem: () => v, setItem: (k, x) => { v = x; }, removeItem: () => { v = null; } };
};
const base = { id: 'FAKE-M1', mohalla: 'Fake Mohalla', month: '2026-10', targetCents: 100000, actualCents: 90000 };

test('1 area: invalid month 2026-13 falls back to PKT month, Urdu month folds', () => {
  assert.equal(calculateAreaWiseCollections({ customers: [cust()] }, { month: '2026-13', referenceDate: ref }).selectedMonth, '2026-10');
  assert.equal(calculateAreaWiseCollections({ customers: [cust()] }, { month: '۲۰۲۶-۱۰', referenceDate: ref }).selectedMonth, '2026-10');
});

test('2 area: null customer/bill/payment rows and non-string search never crash', () => {
  const r = calculateAreaWiseCollections(
    { customers: [null, cust({ bills: [null, { month: '2026-10', dueAmount: 100, payments: [null] }] })] },
    { month: '2026-10', search: 123, referenceDate: ref });
  assert.equal(r.summary.totalBilled, 100);
  assert.deepEqual(resolveCustomerLocation(null), { area: null, separateMohalla: null, zone: null });
  assert.equal(formatDateYmd('2026-10-05'), '');
});

test('3 area: duplicate customer id counted once', () => {
  const r = calculateAreaWiseCollections({ customers: [cust(), cust()] }, { month: '2026-10', referenceDate: ref });
  assert.equal(r.summary.totalBilled, 2000);
  assert.equal(r.summary.totalCollected, 1500);
});

test('4 area: Urdu-digit due/payment parse; boolean/hex amounts refused', () => {
  const urdu = calculateAreaWiseCollections({ customers: [cust({ bills: [{ month: '2026-10', dueAmount: '۲۰۰۰', payments: [{ id: 'p', date: '2026-10-05', amount: '۱۵۰۰' }] }] })] }, { month: '2026-10', referenceDate: ref });
  assert.equal(urdu.summary.totalBilled, 2000);
  assert.equal(urdu.summary.totalCollected, 1500);
  const bad = calculateAreaWiseCollections({ customers: [cust({ bills: [{ month: '2026-10', dueAmount: true, payments: [] }, { month: '2026-10', dueAmount: '0x7d0', payments: [] }] })] }, { month: '2026-10', referenceDate: ref });
  assert.equal(bad.summary.totalBilled, 0);
});

test('5 area: invalid and after-cutoff payment dates are not collected cash', () => {
  const r = calculateAreaWiseCollections({ customers: [cust({ bills: [{ month: '2026-10', dueAmount: 2000, payments: [{ id: 'a', date: '2026-10-99', amount: 700 }, { id: 'b', date: '2026-10-31', amount: 800 }] }] })] }, { month: '2026-10', referenceDate: ref });
  assert.equal(r.summary.totalCollected, 0);
});

test('6 area: duplicate payment id counted once', () => {
  const r = calculateAreaWiseCollections({ customers: [cust({ bills: [{ month: '2026-10', dueAmount: 2000, payments: [{ id: 'dup', date: '2026-10-05', amount: 500 }, { id: 'dup', date: '2026-10-05', amount: 500 }] }] })] }, { month: '2026-10', referenceDate: ref });
  assert.equal(r.summary.totalCollected, 500);
});

test('7 area CSV: formula cells neutralised, CR quoted, malformed row safe', () => {
  const csv = generateAreaCollectionsCsv({ selectedMonth: '2026-10', rows: [{ areaName: '=2+5', level: 'area', parentArea: 'x\ry', totalCustomers: 1, activeCustomers: 1, offlineCustomers: 0, billedAmount: 1, billCount: 1, collectedAmount: 1, receiptCount: 1, outstanding: 0, collectionRate: 100, collectionGap: 0, tierLabel: 'Optimal', arpu: 1 }] });
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes('"x\ry"'));
  assert.ok(generateAreaCollectionsCsv({ rows: [{ areaName: 'Fake' }] }).includes('N/A'));
});

test('8 area SVG/print/briefing: tier colour allowlist, NaN width, malformed amounts', () => {
  const svg = renderAreaCollectionsSvg({ selectedMonth: '2026-10', summary: {}, allRows: [{ level: 'area', areaName: 'Fake', billedAmount: 10, collectedAmount: 5, outstanding: 5, collectionRate: 50, tierColor: 'red"/><script>x</script>', totalCustomers: 1, activeCustomers: 1 }] }, { width: NaN });
  assert.ok(svg.includes('viewBox="0 0 700'));
  assert.ok(!svg.includes('<script>'));
  assert.ok(generateAreaCollectionsBriefing({ summary: {}, rows: [{ areaName: 'Fake' }] }, ref).includes('Billed PKR 0'));
  assert.ok(generateAreaCollectionsPrintHtml({ data: { rows: [{ areaName: 'Fake' }], summary: {}, selectedMonth: '2026-10' }, format: 'thermal', referenceDate: ref }).includes('AREA RECOVERY SLIP'));
});

test('9 target storage: boolean/hex/array targets refused, Urdu target kept', () => {
  assert.deepEqual(
    getCollectionTargets(store({ '2026-10': true, '2026-09': '0x2710', '2026-08': '۱۰۰۰۰', '2026-07': [5000] })),
    { '2026-08': 10000 });
});

test('10 set target: Urdu amount accepted; boolean/hex/sub-rupee refused', () => {
  assert.deepEqual(setCollectionTarget('2026-10', '۱۰۰۰۰', store()), { '2026-10': 10000 });
  assert.throws(() => setCollectionTarget('2026-10', true, store()));
  assert.throws(() => setCollectionTarget('2026-10', '0x2710', store()));
  assert.throws(() => setCollectionTarget('2026-10', 0.4, store()));
});

test('11 monthName/days metrics: invalid month never shifts to another month', () => {
  assert.equal(monthName('2026-13'), '2026-13');
  assert.equal(monthName('2026-00'), '2026-00');
  const m = calculateMonthDaysMetrics('2026-13', ref);
  assert.equal(m.isCurrentMonth, true);
  assert.equal(m.daysInMonth, 31);
});

test('12 days metrics: current day is the PKT day, not the local/UTC day', () => {
  // 2026-10-01T20:00Z is already 2026-10-02 in Asia/Karachi.
  assert.equal(calculateMonthDaysMetrics('2026-10', new Date('2026-10-01T20:00:00Z')).currentDay, 2);
});

test('13 formatAmount: Urdu digits parse; boolean/hex/array read zero', () => {
  assert.equal(formatAmount('۱۰۰۰۰'), '10,000');
  assert.equal(formatAmount(true), '0');
  assert.equal(formatAmount('0x2710'), '0');
  assert.equal(formatAmount([5000]), '0');
});

test('14 target metrics: Urdu override target parses, boolean refused, bad month falls back', () => {
  assert.equal(calculateCollectionTargetMetrics({ customers: [] }, '2026-10', { target: '۱۰۰۰۰', referenceDate: ref }).target, 10000);
  assert.equal(calculateCollectionTargetMetrics({ customers: [] }, '2026-10', { target: true, referenceDate: ref }).hasTarget, false);
  assert.equal(calculateCollectionTargetMetrics({ customers: [] }, '2026-13', { referenceDate: ref }).month, '2026-10');
});

test('15 history: monthsCount clamped (negative/NaN default, fraction floored)', () => {
  assert.equal(calculateCollectionTargetHistory({ customers: [] }, { monthsCount: -1, referenceDate: ref, storage: store() }).rows.length, 12);
  assert.equal(calculateCollectionTargetHistory({ customers: [] }, { monthsCount: NaN, referenceDate: ref, storage: store() }).rows.length, 12);
  assert.equal(calculateCollectionTargetHistory({ customers: [] }, { monthsCount: 2.7, referenceDate: ref, storage: store() }).rows.length, 2);
});

test('16 gauge: NaN progress and injected badge/label never reach the SVG', () => {
  const svg = renderCollectionTargetGaugeSvg({ hasTarget: true, progressPercent: NaN, collected: 5, target: 10, expectedPacePercent: 50, isCurrentMonth: false, currentDay: 1, daysInMonth: 31, daysRemaining: 30, monthLabel: '<b>Oct</b>', statusBadge: '<script>x</script>', requiredDailyRunRate: 1, actualDailyRunRate: 1, projectedMonthEnd: 10, remaining: 5 });
  assert.ok(!svg.includes('NaN'));
  assert.ok(!svg.includes('<script>'));
  assert.ok(!svg.includes('<b>Oct</b>'));
});

test('17 target CSV formula-safe; WhatsApp/report tolerate null metrics', () => {
  const csv = generateCollectionTargetsCsv({ rows: [{ month: '2026-10', monthLabel: '=2+5', hasTarget: true, target: 1, collected: 1, billedAmount: 1, progressPercent: 100, remaining: 0, isHit: true, surplusDeficit: 0, requiredDailyRunRate: 0, actualDailyRunRate: 1, projectedMonthEnd: 1 }] });
  assert.ok(csv.includes("\"'=2+5\""));
  assert.ok(formatCollectionTargetWhatsApp(null).includes('No target set'));
  assert.ok(generateCollectionTargetReportHtml(null, null, 'a4').includes('Monthly Collection Target'));
});

test('18 mohalla target: Urdu amounts parse; boolean/hex refused; year 0000 invalid', () => {
  assert.equal(normalizeMohallaCollectionTargetList([{ ...base, targetCents: undefined, target: '۱۰۰۰' }])[0].targetCents, 100000);
  assert.equal(normalizeMohallaCollectionTargetList([{ ...base, targetCents: true }]).length, 0);
  assert.equal(normalizeMohallaCollectionTargetList([{ ...base, targetCents: '0x186a0' }]).length, 0);
  assert.equal(validTargetMonth('0000-01'), false);
  assert.equal(validTargetMonth(' ۲۰۲۶-۱۰ '), true);
});

test('19 mohalla duplicate: whitespace variants collide; missing list deduped', () => {
  assert.equal(normalizeMohallaCollectionTargetList([base, { ...base, id: 'FAKE-M2', mohalla: 'Fake  Mohalla' }]).length, 1);
  assert.deepEqual(missingTargetMohallas(['Other Fake', 'other  fake', 'Fake Mohalla'], [base], '2026-10'), ['Other Fake']);
});

test('20 ledger-only mohalla reported; mohalla CSV/summary guards', () => {
  const check = checkActualAgainstLedger([base], [
    { mohalla: 'Fake Mohalla', month: '2026-10', amountCents: '۹۰۰۰۰' },
    { mohalla: 'Ghost Fake', month: '2026-10', amountCents: 5000 },
  ], '2026-10');
  assert.equal(check.matched.length, 1);
  assert.equal(check.mismatched.length, 1);
  assert.equal(check.mismatched[0].mohalla, 'Ghost Fake');
  assert.ok(mohallaCollectionTargetCsv([{ ...base, mohalla: '=2+5\rX' }]).includes("\"'=2+5\rX\""));
  assert.equal(mohallaCollectionTargetSummaryText([base], '2026-13'), 'Invalid month for mohalla collection targets.');
});
