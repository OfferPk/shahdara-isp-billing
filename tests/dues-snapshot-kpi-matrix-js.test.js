/**
 * dues-snapshot-kpi-matrix-js.test.js — Dues List JS batch (next29):
 * month-snapshots + monthly-kpi-sheet + multi-month-comparison.
 * 18 counted fixes, probe-first (orig 4/42, patched 42/42):
 * snapshot money type-strict/fold/sub-paisa, placeholder rows,
 * duplicate month, close-date/status, CSV formula + compare guards,
 * year-0000; KPI figure fold/placeholder-missing, unsafe figures,
 * placeholder id/recorder, duplicate-id case + CSV formula;
 * matrix range strict/fold, archived spelling, duplicate customer,
 * duplicate bill-month, impossible archive stamp/end month,
 * malformed render rows. Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validSnapshotMonth, validSnapshotDate, toSnapshotCents, normalizeSnapshot,
  normalizeSnapshotList, takeSnapshot, snapshotCsv, compareSnapshots,
  compareSnapshotsSummaryText,
} from '../month-snapshots.js';
import {
  validMonthlyKpiMonth, normalizeMonthlyKpiFigure, normalizeMonthlyKpiSheet,
  normalizeMonthlyKpiSheetList, monthlyKpiSheetCsv,
} from '../monthly-kpi-sheet.js';
import {
  normalizeMatrixRange, buildMultiMonthMatrix, renderMultiMonthMatrixHtml,
} from '../multi-month-comparison.js';

const snap = (over = {}) => ({
  month: '2026-10', closeDate: '2026-10-31', closedBy: 'Owner',
  customers: [{ customerId: 'c1', customerName: 'Ahmed', mohalla: 'Bani', closing: 1000 }],
  collections: 2500, expenses: 800, ...over,
});
const sheet = (over = {}) => ({
  id: 'KPI-2026-10', month: '2026-10', recordedBy: 'Owner',
  figures: { collections: 100, duesOutstanding: 50 }, ...over,
});
const OCT = new Date(Date.UTC(2026, 9, 20, 12));
const cust = (id, extra = {}) => ({
  id, name: id, addedOn: '2026-08-01',
  bills: [{ month: '2026-10', dueAmount: 1000, payments: [] }], ...extra,
});
const build = (customers, complaints = []) => buildMultiMonthMatrix(
  { customers, expenses: [] }, complaints,
  { endMonth: '2026-10', rangeMonths: 3, referenceDate: OCT });

test('1 snapshot money is type-strict: hex, scientific and array never freeze', () => {
  assert.equal(toSnapshotCents('0x10'), null);
  assert.equal(toSnapshotCents('1e3'), null);
  assert.equal(toSnapshotCents([100]), null);
  assert.equal(toSnapshotCents(true), null);
});

test('2 snapshot money folds Urdu, fullwidth and comma digits', () => {
  assert.equal(toSnapshotCents('۱۰۰۰'), 100000);
  assert.equal(toSnapshotCents('１００'), 10000);
  assert.equal(toSnapshotCents('1,000'), 100000);
});

test('3 snapshot sub-paisa positive and unsafe huge money are refused, never Rs 0', () => {
  assert.equal(toSnapshotCents(0.004), null);
  assert.equal(toSnapshotCents(1e21), null);
  assert.equal(toSnapshotCents(0), 0);
});

test('4 snapshot placeholder customer id/name refused, mohalla/closedBy blanked', () => {
  assert.equal(normalizeSnapshot(snap({ customers: [{ customerId: 'n/a', customerName: 'Ahmed', closing: 5 }] })), null);
  assert.equal(normalizeSnapshot(snap({ customers: [{ customerId: 'c1', customerName: 'Unknown', closing: 5 }] })), null);
  const n = normalizeSnapshot(snap({ closedBy: '-', customers: [{ customerId: 'c1', customerName: 'Ahmed', mohalla: 'N/A', closing: 5 }] }));
  assert.equal(n.closedBy, '');
  assert.equal(n.customers[0].mohalla, '');
});

test('5 snapshot list keeps one frozen record per month, first wins', () => {
  const list = normalizeSnapshotList([snap(), snap({ collections: 9999 })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].collections, 2500);
});

test('6 snapshot close date before its month refused; closed status spelling folds', () => {
  assert.equal(normalizeSnapshot(snap({ closeDate: '2026-09-30' })), null);
  assert.equal(takeSnapshot([], { ...snap(), monthClose: { month: '2026-10', status: ' Closed ' } }).length, 1);
  assert.equal(takeSnapshot([], { ...snap(), monthClose: { month: '2026-10', status: true } }).length, 0);
});

test('7 snapshot CSV formula guarded; reversed/malformed compare refused without throw', () => {
  const n = normalizeSnapshot(snap({ customers: [{ customerId: 'c1', customerName: '=2+2', closing: 5 }] }));
  assert.ok(snapshotCsv(n).includes("'=2+2"));
  const a = normalizeSnapshot(snap());
  const b = normalizeSnapshot(snap({ month: '2026-11', closeDate: '2026-11-30' }));
  assert.equal(compareSnapshots(b, a), null);
  assert.equal(compareSnapshotsSummaryText({ perCustomer: 'x' }), '');
});

test('8 snapshot year 0000 month and date refused', () => {
  assert.equal(validSnapshotMonth('0000-01'), false);
  assert.equal(validSnapshotDate('0000-01-01'), false);
});

test('9 KPI figure folds Urdu/fullwidth digits; placeholder figure reads missing', () => {
  assert.equal(normalizeMonthlyKpiFigure('۱۲'), 12);
  assert.equal(normalizeMonthlyKpiFigure('１２'), 12);
  assert.equal(normalizeMonthlyKpiFigure('n/a'), null);
});

test('10 KPI unsafe huge figures refused, never stored inexact', () => {
  assert.equal(normalizeMonthlyKpiFigure('9'.repeat(40)), undefined);
  assert.equal(normalizeMonthlyKpiFigure(2 ** 60), undefined);
});

test('11 KPI placeholder id/recorder and year-0000 month refused', () => {
  assert.equal(normalizeMonthlyKpiSheet(sheet({ id: 'n/a' })), null);
  assert.equal(normalizeMonthlyKpiSheet(sheet({ recordedBy: 'Unknown' })), null);
  assert.equal(validMonthlyKpiMonth('0000-01'), false);
});

test('12 KPI duplicate id case-variant deduped; CSV formula recorder guarded', () => {
  assert.equal(normalizeMonthlyKpiSheetList([sheet(), sheet({ id: 'kpi-2026-10', month: '2026-11' })]).length, 1);
  assert.ok(monthlyKpiSheetCsv([sheet({ recordedBy: '=2+2' })]).includes("'=2+2"));
});

test('13 matrix range is strict and folds Urdu digits', () => {
  assert.equal(normalizeMatrixRange('۶'), 6);
  assert.equal(normalizeMatrixRange('0x6'), 3);
  assert.equal(normalizeMatrixRange([6]), 3);
  assert.equal(normalizeMatrixRange('6'), 6);
});

test('14 matrix archived spelling: string true churns, string false stays active', () => {
  const churned = build([cust('c1', { archived: 'true', archivedAt: '2026-10-05' })]).months[2];
  assert.equal(churned.churned, 1);
  assert.equal(churned.activeSubscribers, 0);
  const live = build([cust('c1', { archived: 'false', archivedAt: '2026-10-05' })]).months[2];
  assert.equal(live.churned, 0);
  assert.equal(live.activeSubscribers, 1);
});

test('15 matrix duplicate customer record counted once', () => {
  const oct = build([cust('c1'), cust('c1')]).months[2];
  assert.equal(oct.billedCents, 100000);
  assert.equal(oct.activeSubscribers, 1);
});

test('16 matrix duplicate bill-month rows billed once', () => {
  const c = cust('c1');
  c.bills.push({ month: '2026-10', dueAmount: 1000, payments: [] });
  assert.equal(build([c]).months[2].billedCents, 100000);
});

test('17 matrix impossible archive day dates no churn; year-0000 end month falls back', () => {
  assert.equal(build([cust('c1', { archived: true, archivedAt: '2026-10-99' })]).months[2].churned, 0);
  const m = buildMultiMonthMatrix({ customers: [], expenses: [] }, [],
    { endMonth: '0000-01', rangeMonths: 3, referenceDate: OCT });
  assert.equal(m.endMonth, '2026-10');
});

test('18 matrix render of malformed rows shows no NaN and never throws', () => {
  const r = renderMultiMonthMatrixHtml({ months: [{
    month: '2026-10', activeSubscribers: 'x', collectionPercent: NaN,
    billedCents: 'y', downtimeHours: -3,
  }] }, 'en');
  assert.ok(!r.tableHtml.includes('NaN'));
  assert.ok(!r.cardsHtml.includes('NaN'));
  assert.ok(!r.cardsHtml.includes('-3'));
});
