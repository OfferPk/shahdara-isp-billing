// Dues wada record/dashboard/stats JS batch — pattern-FAKE fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wadaPromiseBucket, summarizeWadaPromises } from '../wada-stats.js';
import { normalizeWadaRecord, wadaRecordCsv, wadaBannerHtml, wadaHistoryHtml, wadaRecordsForCustomer, wadaHealthText } from '../wada-record.js';
import { wadaDashboardTotals, wadaDashboardPointsForCounts, wadaDashboardChanceForCounts, wadaDashboardSearchRows, wadaDashboardCsv, wadaDashboardHtml, wadaDashboardSummaryText, wadaDashboardCustomerText } from '../wada-dashboard.js';
const T = '2026-12-08';
const base = { id: 'WD-1', customer: 'CUST-1', promisedDate: '2026-12-01', amountPromised: 100, note: 'x', status: 'pending', closedDate: '' };
test('1 stats status trim/case/canceled spelling', () => {
  assert.equal(wadaPromiseBucket({ status: ' Fulfilled ', promisedDate: '2026-12-01', fulfilledAt: '2026-12-05' }, T), 'late');
  assert.equal(wadaPromiseBucket({ status: 'Canceled', promisedDate: '2026-12-01' }, T), 'cancelled');
});
test('2 stats mixed Urdu/ASCII dates fold', () => {
  assert.equal(wadaPromiseBucket({ status: 'pending', promisedDate: '۲۰۲۶-۱۲-۰۱' }, T), 'broken');
  assert.equal(wadaPromiseBucket({ status: 'pending', promisedDate: '2026-12-09' }, '۲۰۲۶-۱۲-۰۸'), 'upcoming');
});
test('3 stats garbage fulfilledAt is not late evidence', () => {
  assert.equal(wadaPromiseBucket({ status: 'fulfilled', promisedDate: '2026-12-01', fulfilledAt: 'garbage!!' }, T), 'onTime');
});
test('4 stats invalid promised/today never broken', () => {
  assert.equal(wadaPromiseBucket({ status: 'pending', promisedDate: '0000-99-99' }, T), 'upcoming');
  assert.equal(wadaPromiseBucket({ status: 'pending', promisedDate: '2026-12-20' }, 'bad'), 'upcoming');
});
test('5 stats duplicate id once, null rows skipped', () => {
  const s = summarizeWadaPromises([{ id: 'p1', status: 'pending', promisedDate: '2026-12-01' }, { id: 'p1', status: 'pending', promisedDate: '2026-12-01' }, null, 'x'], T);
  assert.equal(s.total, 1); assert.equal(s.broken.length, 1);
});
test('6 stats kept/keptLate/broken aliases', () => {
  assert.equal(wadaPromiseBucket({ status: 'kept', promisedDate: '2026-12-01' }, T), 'onTime');
  assert.equal(wadaPromiseBucket({ status: 'keptLate', promisedDate: '2026-12-01' }, T), 'late');
  assert.equal(wadaPromiseBucket({ status: 'broken', promisedDate: '2026-12-20' }, T), 'broken');
});
test('7 record Urdu/comma amount folds', () => {
  assert.equal(normalizeWadaRecord({ ...base, amountPromised: '۱٬۰۰۰' }).amountPromised, 1000);
  assert.equal(normalizeWadaRecord({ ...base, amountPromised: '1,000' }).amountPromised, 1000);
});
test('8 record bool/hex/scientific amount refused', () => {
  for (const a of [true, '0x10', '1e3']) assert.equal(normalizeWadaRecord({ ...base, amountPromised: a }), null);
});
test('9 record placeholder amount empty, placeholder id/customer refused', () => {
  assert.equal(normalizeWadaRecord({ ...base, amountPromised: '—' }).amountPromised, null);
  assert.equal(normalizeWadaRecord({ ...base, id: '-' }), null);
  assert.equal(normalizeWadaRecord({ ...base, customer: 'null' }), null);
});
test('10 record status alias case/spacing', () => {
  assert.equal(normalizeWadaRecord({ ...base, status: 'Kept Late', closedDate: '2026-12-05' }).status, 'keptLate');
});
test('11 record CSV formula guard', () => {
  const csv = wadaRecordCsv([{ ...base, note: '=2+5', customer: '@evil' }]);
  assert.ok(csv.includes("'@evil")); assert.ok(csv.includes("'=2+5"));
});
test('12 record banner/history duplicate id once', () => {
  assert.equal((wadaBannerHtml([base, base], T).match(/data-wada-kept/g) || []).length, 1);
  const kept = { ...base, status: 'kept', closedDate: '2026-12-01' };
  assert.equal((wadaHistoryHtml([kept, kept], T).match(/data-wada-remove/g) || []).length, 1);
});
test('13 record stored outcome reconciles with dates', () => {
  assert.equal(normalizeWadaRecord({ ...base, status: 'kept', closedDate: '2026-12-05' }).status, 'keptLate');
  assert.equal(normalizeWadaRecord({ ...base, status: 'keptLate', closedDate: '2026-11-30' }).status, 'kept');
});
test('14 record Urdu-digit customer lookup', () => {
  assert.equal(wadaRecordsForCustomer([base], 'CUST-۱').length, 1);
});
test('15 record null label falls back', () => {
  assert.equal(wadaHealthText([], 'CUST-1', { noWadas: null }), 'No wadas recorded for this customer.');
});
test('16 dashboard status case, Urdu date, placeholder customer', () => {
  assert.equal(wadaDashboardTotals([{ ...base, status: 'Kept' }]).kept, 1);
  assert.equal(wadaDashboardTotals([{ ...base, promisedDate: '۲۰۲۶-۱۲-۰۱' }]).total, 1);
  assert.equal(wadaDashboardTotals([{ ...base, customer: '-' }]).total, 0);
  assert.equal(wadaDashboardTotals([{ ...base, status: 'kept', closedDate: '2026-12-05' }]).keptLate, 1);
});
test('17 dashboard points/chance tampered counts safe', () => {
  assert.equal(wadaDashboardPointsForCounts(null), 0);
  assert.equal(wadaDashboardPointsForCounts({ kept: -2, broken: '3', keptLate: true }), -15);
  assert.equal(wadaDashboardChanceForCounts({ kept: NaN, broken: 1 }), 0);
});
test('18 dashboard search Urdu digit, null row safe', () => {
  assert.equal(wadaDashboardSearchRows([{ name: 'Customer 1', customer: 'CUST-1' }, null], '۱').length, 1);
});
test('19 dashboard CSV formula guard, null row skipped', () => {
  const csv = wadaDashboardCsv([{ customer: '=x', name: '@y', kept: 1, keptLate: 0, broken: 0, pending: 0 }, null]);
  assert.ok(csv.includes("'=x")); assert.ok(csv.includes("'@y")); assert.equal(csv.split('\n').length, 2);
});
test('20 dashboard tampered shares/text reconcile', () => {
  const html = wadaDashboardHtml({ customers: 1, total: 2, kept: 1, keptLate: 0, broken: 1, pending: 0, keptShare: 90, keptLateShare: 90, brokenShare: -5, pendingShare: 0, keptPercent: 180, brokenPercent: -5 }, []);
  assert.ok(html.includes('Kept: 50%')); assert.ok(!html.includes('180%'));
  assert.equal(wadaDashboardSummaryText({ customers: NaN, total: 2, kept: 'x', broken: -1 }), 'No wadas recorded yet.');
  assert.equal(wadaDashboardCustomerText({ name: 'A', total: 2, kept: NaN, points: 'x', trusted: 'yes', chancePercent: 999 }), 'A — no wadas recorded.');
});
