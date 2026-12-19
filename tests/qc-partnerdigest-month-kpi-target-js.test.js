// QC partner-digest / month-target / monthly-KPI-target JS batch:
// digit-fold, placeholder and damaged-value guards (20 fixes).
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { partnerDigestDateKey, formatDigestDate, summarizePartnerDigest } from '../daily-partner-digest.js';
import { calculateMonthTargetProgress, monthTargetRemainingText, renderMonthTarget } from '../dashboard-month-target.js';
import * as K from '../monthly-kpi-target.js';

const DAY = '2026-10-29';
const A = { id: 'MKT-1', kpiName: 'Collections', targetFigure: 180000, month: '2026-11', setBy: 'Owner', dateSet: '2026-11-01' };

test('1 digest: strict calendar date only', () => {
  assert.notEqual(partnerDigestDateKey('2026-02-30'), '2026-02-30');
  assert.equal(formatDigestDate('2026-02-30'), '');
  assert.equal(formatDigestDate('2026-10-00'), '');
  assert.equal(formatDigestDate('2026-13-01'), '');
  assert.equal(formatDigestDate('2028-02-29'), '29 Feb 2028');
});
test('2 digest: Urdu-digit date folds', () => {
  assert.equal(partnerDigestDateKey('۲۰۲۶-۱۰-۲۹'), DAY);
  assert.equal(formatDigestDate('۲۰۲۶-۱۰-۲۹'), '29 Oct 2026');
});
test('3 digest: placeholder/space/bidi shop lines clean to one shop', () => {
  const s = summarizePartnerDigest({ customers: [] }, DAY, { settlements: [{ shop: '—' }, { shop: '  Balla Shop ' }, { shop: '⁦Balla Shop⁩' }] });
  assert.deepEqual(s.shops, [{ shop: 'Balla Shop', unsettled: 0, unsettledReceiptCount: 0 }]);
});
test('4 digest: shop names merge case-insensitively', () => {
  const state = { customers: [{ id: 'c1', name: 'Payer One', bills: [{ month: '2026-10', dueAmount: 3000, payments: [{ id: 'p1', date: DAY, amount: 3000, method: 'Cash at Waseem Abbasi shop' }] }] }] };
  const s = summarizePartnerDigest(state, DAY, { settlements: [{ shop: 'waseem abbasi shop' }] });
  assert.equal(s.shops.length, 1);
  assert.equal(s.shops[0].unsettled, 3000);
});
test('5 digest: complaint status folds case and space', () => {
  const s = summarizePartnerDigest({ customers: [] }, DAY, { complaints: [{ id: 'CMP-1', reportedAt: `${DAY}T09:00`, resolvedAt: `${DAY}T12:00`, status: ' resolved ' }] });
  assert.equal(s.complaintsLogged, 1);
  assert.equal(s.complaintsResolved, 1);
});
test('6 digest: complaint Urdu-digit dates count', () => {
  const s = summarizePartnerDigest({ customers: [] }, DAY, { complaints: [{ id: 'CMP-1', reportedAt: '۲۰۲۶-۱۰-۲۹T09:00', resolvedAt: '۲۰۲۶-۱۰-۲۹T12:00', status: 'Resolved' }] });
  assert.equal(s.complaintsLogged, 1);
  assert.equal(s.complaintsResolved, 1);
});
test('7 digest: duplicate complaint id counts once', () => {
  const c = { id: 'CMP-1', reportedAt: `${DAY}T09:00`, resolvedAt: `${DAY}T12:00`, status: 'Resolved' };
  const s = summarizePartnerDigest({ customers: [] }, DAY, { complaints: [c, { ...c }] });
  assert.equal(s.complaintsLogged, 1);
  assert.equal(s.complaintsResolved, 1);
});
test('8 digest: archived/free string variants read correctly', () => {
  const mk = (id, extra) => ({ id, name: id, bills: [{ month: '2026-10', dueAmount: 2000, payments: [] }], ...extra });
  const s = summarizePartnerDigest({ customers: [mk('c1', { archived: 'false' }), mk('c2', { isFreeConnection: 'false' }), mk('c3', { archived: 'true' }), mk('c4', { isFreeConnection: 1 })] }, DAY, {});
  assert.equal(s.defaultersCount, 2);
  assert.equal(s.defaultersTotal, 4000);
});
test('9 digest: duplicate customer and bill-month count once', () => {
  const c = { id: 'c1', name: 'Payer One', bills: [{ month: '2026-10', dueAmount: 2000, payments: [] }, { month: '2026-10', dueAmount: 2000, payments: [] }] };
  const s = summarizePartnerDigest({ customers: [c, { ...c }] }, DAY, {});
  assert.equal(s.defaultersCount, 1);
  assert.equal(s.defaultersTotal, 2000);
});
test('10 month target: missing/damaged reference day is no month, no crash', () => {
  for (const d of [null, undefined, new Date('junk'), '2026-11-08']) {
    const s = calculateMonthTargetProgress({ customers: [] }, d, null);
    assert.equal(s.month, '');
    assert.equal(s.hasTarget, false);
    assert.equal(s.collectedCents, 0);
  }
});
test('11 month target: remaining derives and clamps to reached', () => {
  assert.equal(monthTargetRemainingText({ hasTarget: true, isHit: false, remainingCents: -500, targetCents: 100000, collectedCents: 150000 }), 'Target reached');
  assert.equal(monthTargetRemainingText({ hasTarget: true, isHit: false, remainingCents: 0, targetCents: 100000, collectedCents: 100000 }), 'Target reached');
});
test('12 month target: cents fold Urdu digits, boolean cents are missing', () => {
  assert.equal(monthTargetRemainingText({ hasTarget: true, isHit: false, remainingCents: true, targetCents: '۱۰۰۰۰۰', collectedCents: 40000 }), 'PKR 600 still to collect');
  const els = {};
  renderMonthTarget({ getElementById: (id) => (els[id] ??= { textContent: '' }) }, { hasTarget: true, isHit: false, targetCents: '۱۰۰۰۰۰', collectedCents: true, remainingCents: 60000 });
  assert.equal(els.mtpTargetTotal.textContent, 'PKR 1,000');
  assert.equal(els.mtpTargetLine.textContent, 'Collected PKR 0 of PKR 1,000');
});
test('13 KPI figure: Urdu/fullwidth/comma digits fold', () => {
  assert.equal(K.normalizeMonthlyKpiTargetFigure('۱۸۰,۰۰۰'), 180000);
  assert.equal(K.normalizeMonthlyKpiTargetFigure('５'), 5);
});
test('14 KPI figure: unsafe huge figure is refused', () => {
  assert.equal(K.normalizeMonthlyKpiTargetFigure('9'.repeat(40)), null);
  assert.equal(K.normalizeMonthlyKpiTargetFigure(2 ** 60), null);
});
test('15 KPI: placeholder id/name/setter is refused', () => {
  for (const f of ['id', 'kpiName', 'setBy']) assert.equal(K.normalizeMonthlyKpiTarget({ ...A, [f]: '—' }), null, f);
  assert.equal(K.normalizeMonthlyKpiTarget({ ...A, kpiName: 'N/A' }), null);
});
test('16 KPI: bidi-wrapped and extra-spaced names stay in their group', () => {
  assert.equal(K.recordMonthlyKpiTarget([A], { ...A, id: 'MKT-9', kpiName: '⁦Collections⁩' }).length, 1);
  assert.equal(K.monthlyKpiTargetFor([{ ...A, kpiName: 'New  customers' }], ' new customers ', '2026-11').id, 'MKT-1');
});
test('17 KPI list: duplicate id and KPI-and-month count once', () => {
  assert.equal(K.normalizeMonthlyKpiTargetList([A, A, { ...A, id: 'MKT-2' }]).length, 1);
  assert.equal(K.monthlyKpiTargetCounts([A, A]).total, 1);
});
test('18 KPI difference text: damaged difference is no actual figure', () => {
  for (const v of [NaN, '5000', true, Infinity]) assert.equal(K.monthlyKpiTargetDifferenceText(v), 'No actual figure yet', String(v));
});
test('19 KPI text/HTML: damaged record is empty, figure cannot inject', () => {
  assert.equal(K.monthlyKpiTargetText(null), '');
  assert.equal(K.monthlyKpiTargetHtml(null), '');
  assert.equal(K.monthlyKpiTargetComparisonText(null), '');
  assert.ok(!K.monthlyKpiTargetHtml({ ...A, targetFigure: '<script>alert(1)</script>' }).includes('<script>'));
});
test('20 KPI CSV: formula-leading text cells are neutralised', () => {
  const csv = K.monthlyKpiTargetCsv([{ ...A, kpiName: '=2+5', setBy: '@Owner' }]);
  assert.ok(csv.includes("'=2+5"), csv);
  assert.ok(csv.includes("'@Owner"), csv);
  const csv2 = K.monthlyKpiTargetCsv([{ ...A, kpiName: '+SUM(A1)', setBy: '-Owner' }]);
  assert.ok(csv2.includes("'+SUM(A1)"), csv2);
  assert.ok(csv2.includes("'-Owner"), csv2);
});
