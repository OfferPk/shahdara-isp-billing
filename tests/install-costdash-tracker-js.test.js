// Installation cost/dashboard/tracker JS batch pins (20 fixes).
// Pattern-fake data only; no real customer record is touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cost from '../installation-cost.js';
import * as dash from '../installation-dashboard.js';
import * as trk from '../install-tracker.js';
const throws = (f) => { try { f(); return false; } catch { return true; } };
const ck = (n, name, fn) => test(`${n} ${name}`, () => assert.ok(fn()));
ck(1, 'cost urdu/comma money+meters, bool/hex refuse', () => {
  const r = cost.calculateInstallationCost({ connectionFee: '۵,۰۰۰', routerPrice: '1,000', fiberMeters: '۱۲۰', fiberPerMeterRate: '۱۰' });
  return r.connectionFee === 5000 && r.routerPrice === 1000 && r.fiberMeters === 120 && r.fiberCost === 1200
    && cost.calculateInstallationCost({ connectionFee: true }).connectionFee === null
    && cost.calculateInstallationCost({ connectionFee: '0x10' }).connectionFee === null;
});
ck(2, 'cost archived true-string excluded, false-string included', () => {
  const s = cost.buildTotalInstallationSummary([
    { id: 'a', connectionFee: 100, archived: 'true' },
    { id: 'b', connectionFee: 200, archived: 'false' },
    { id: 'c', connectionFee: 400, archived: ' yes ' }]);
  return s.totalCustomers === 1 && s.connectionFees === 200;
});
ck(3, 'cost dedupe id case-variant, placeholder id not merged', () => {
  const s = cost.buildTotalInstallationSummary([
    { id: 'C1', connectionFee: 100 }, { id: 'c1', connectionFee: 300 },
    { id: 'N/A', connectionFee: 10 }, { id: 'n/a', connectionFee: 20 }]);
  return s.totalCustomers === 3 && s.connectionFees === 330;
});
ck(4, 'cost junk override falls back to stored rate/monthly', () => {
  const r = cost.calculateInstallationCost(
    { connectionFee: 0, routerPrice: 1000, fiberMeters: 10, fiberPerMeterRate: 10, monthlySellingAmount: 100 },
    { perMeterRate: 'junk', monthlyAmount: true });
  return r.fiberPerMeterRate === 10 && r.fiberCost === 100 && r.breakEvenMonths === 11;
});
ck(5, 'cost join month whitespace/urdu bill+billing month', () =>
  cost.installationJoinMonth({ billingStartMonth: ' 2026-11 ' }) === '2026-11'
  && cost.installationJoinMonth({ bills: [{ month: '۲۰۲۶-۱۰' }, { month: '2026-12' }] }) === '2026-10'
  && cost.installationJoinMonth({ addedOn: ' 2026-09-05 ' }) === '2026-09');
ck(6, 'cost getter-throw field isolated', () => {
  const bad = { routerPrice: 500 };
  Object.defineProperty(bad, 'connectionFee', { get() { throw new Error('boom'); } });
  const r = cost.calculateInstallationCost(bad);
  return r.connectionFee === null && r.routerPrice === 500 && r.status === 'unknown';
});
ck(7, 'dash fee urdu/comma, bool/hex refuse', () => {
  const rows = dash.normalizeInstallationFeeList([
    { id: 'a', name: 'Fake One', connectionFee: '۵,۰۰۰' },
    { id: 'b', name: 'Fake Two', connectionFee: true },
    { id: 'c', name: 'Fake Three', connectionFee: '0x10' }]);
  return rows[0].fee === 5000 && rows[1].fee === null && rows[2].fee === null;
});
ck(8, 'dash name placeholder/bidi/object dropped, id case dedupe placeholder not merged', () => {
  const rows = dash.normalizeInstallationFeeList([
    { id: 'C1', name: 'Fake One', connectionFee: 100 },
    { id: 'c1', name: 'Fake One B', connectionFee: 300 },
    { id: 'N/A', name: 'Fake Two', connectionFee: 10 },
    { id: 'n/a', name: 'Fake Three', connectionFee: 20 },
    { id: 'x', name: 'N/A', connectionFee: 999 },
    { id: 'y', name: { toString: () => 'Fake Obj' }, connectionFee: 999 },
    { id: 'z', name: '\u202eFake Four', connectionFee: 40 }]);
  return rows.length === 4 && rows[0].fee === 300 && rows[3].name === 'Fake Four';
});
ck(9, 'dash duplicate id rows totals/groups/csv dedupe last wins', () => {
  const rows = [{ id: 'c1', name: 'Fake One', fee: 100 }, { id: 'C1', name: 'Fake One', fee: 300 }, { id: 'c2', name: 'Fake Two', fee: 300 }];
  const t = dash.installationFeeTotals(rows);
  const g = dash.installationFeeGroups(rows);
  return t.totalCustomers === 2 && t.totalFees === 600 && g.length === 1 && g[0].count === 2
    && dash.installationFeeCsv(rows).trim().split('\n').length === 3;
});
ck(10, 'dash summary forged totals sanitized', () => {
  const s = dash.installationFeeSummaryText({ totalCustomers: '3', withFee: 99, withoutFee: -5, totalFees: true });
  return s === '3 customers, Rs 0 collected in installation fees. 3 customers with a fee recorded.';
});
ck(11, 'dash monthly strict count, false-string undated, duplicate month merged', () => {
  const h = dash.installationFeeMonthlyHtml({ heading: 'H', undatedCount: 'false', undatedNote: 'UNDATED',
    rows: [{ label: 'Nov', count: '۲', totalFees: '1,000' }, { label: 'Nov', count: true, totalFees: 500 }, { label: 'Oct', count: '0x10', totalFees: 0 }] });
  return h.includes('2 customers') && h.includes('Rs 1,500') && h.includes('0 customers') && !h.includes('UNDATED');
});
ck(12, 'dash csv bidi formula escaped + bidi stripped', () => {
  const csv = dash.installationFeeCsv([{ id: 'c1', name: '\u202e=SUM(A1)', fee: 100 }]);
  return csv.includes("'=SUM(A1)") && !csv.includes('\u202e');
});
ck(13, 'dash html/rowtext placeholder+bidi name safe', () => {
  const h = dash.installationFeeHtml(null, [{ id: 'a', name: 'N/A', fee: 100 }, { id: 'b', name: '\u202eFake Two', fee: 200 }]);
  return !h.includes('N/A') && h.includes('Fake Two') && !h.includes('\u202e')
    && dash.installationFeeRowText({ name: 'N/A', fee: 100 }).startsWith('Customer');
});
ck(14, 'tracker amount strict bool/hex/array refuse, urdu/comma accept', () => {
  const base = { requesterName: 'Fake One', requestDate: '2026-11-01', payMethod: 'cash' };
  return throws(() => trk.buildRequestFields({ ...base, amountPaid: true }))
    && throws(() => trk.buildRequestFields({ ...base, amountPaid: '0x10' }))
    && throws(() => trk.buildRequestFields({ ...base, amountPaid: [500] }))
    && trk.buildRequestFields({ ...base, amountPaid: '۵,۰۰۰' }).amountPaid === 5000
    && trk.sanitizeInstallRequests([{ ...base, id: 'IR-1', amountPaid: true }]).length === 0;
});
ck(15, 'tracker impossible dates refused everywhere', () =>
  trk.monthOf('2026-02-30') === '' && trk.wholeDaysBetween('2026-02-30', '2026-03-01') === null
  && trk.requestStatus({ installDate: '2026-02-30' }) === 'Pending'
  && trk.sanitizeInstallRequests([{ id: 'IR-1', requesterName: 'Fake', requestDate: '2026-02-30', amountPaid: 0 }]).length === 0
  && throws(() => trk.buildRequestFields({ requesterName: 'Fake', requestDate: '2026-02-30', amountPaid: 0, payMethod: 'cash' })));
ck(16, 'tracker pay method fold + label safe', () => {
  const r = trk.buildRequestFields({ requesterName: 'Fake', requestDate: '2026-11-01', amountPaid: 0, payMethod: ' Easy_Paisa ' });
  return r.payMethod === 'easypaisa' && trk.payMethodLabel(' CASH ') === 'Cash'
    && trk.payMethodLabel({}) === '—' && trk.payMethodLabel('N/A') === '—';
});
ck(17, 'tracker placeholder/bidi name+reason', () =>
  trk.sanitizeInstallRequests([{ id: 'IR-1', requesterName: 'N/A', requestDate: '2026-11-01', amountPaid: 0 }]).length === 0
  && trk.delayReasonLabel({ delayReason: 'N/A' }) === trk.REASON_NOT_RECORDED
  && trk.requestNameLabel({ requesterName: '\u202eFake One' }) === 'Fake One'
  && trk.requestNameLabel({ requesterName: 'undefined' }) === '—');
ck(18, 'tracker gate review stamp strict + key dedupe fold', () => {
  const g = trk.sanitizeGateReview({ at: '2026-11-05T10:00:00.000Z', failedChecks: ['signal', 'SIGNAL', ' signal '], warnedChecks: ['feeKist', 'fee_kist'] });
  return g.failedChecks.length === 1 && g.warnedChecks.length === 1
    && trk.sanitizeGateReview({ at: 'junk', failedChecks: ['signal'] }) === null
    && trk.sanitizeGateReview({ at: '2026-02-30T10:00:00Z', failedChecks: ['signal'] }) === null;
});
ck(19, 'tracker completion stamp strict, duplicate lines merged, qty strict', () => {
  const c = trk.sanitizeInstallCompletion({ stockDeductedAt: '2026-11-05T10:00:00.000Z', connectionFee: '۵,۰۰۰', fiberMeters: true,
    stockDeductions: [{ itemId: 'router', qty: 1 }, { itemId: ' Router ', qty: '۱' }, { itemId: 'fiber-2core', qty: '0x10' }] });
  return c.connectionFee === 5000 && c.fiberMeters === null
    && c.stockDeductions.length === 1 && c.stockDeductions[0].qty === 2
    && trk.sanitizeInstallCompletion({ stockDeductedAt: 'junk', stockDeductions: [] }) === null;
});
ck(20, 'tracker duplicate id dedupe, customerNumber strict, createdAt junk', () => {
  const rows = trk.sanitizeInstallRequests([
    { id: 'IR-1', requesterName: 'Fake One', requestDate: '2026-11-01', amountPaid: 100, customerNumber: true, createdAt: 'junk' },
    { id: 'ir-1', requesterName: 'Fake One B', requestDate: '2026-11-02', amountPaid: 300, customerNumber: '۴۲', createdAt: '2026-11-02T10:00:00.000Z' }]);
  return rows.length === 1 && rows[0].amountPaid === 300 && rows[0].customerNumber === 42;
});
