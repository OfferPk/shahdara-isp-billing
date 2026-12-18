import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLinemanPayout, computeLinemanPayoutLines, formatLinemanPayoutPKR, sanitizeLinemanPayouts, settleLinemanPayout, saveLinemanPayouts, syncLinemanPayoutLedgers, syncedLinemanPayoutOutflowId } from '../lineman-payout-slip.js';
import { normalizeScorecardMonth, formatScorecardPKR, linemanNameKey, buildCollectorScorecards, countNewConnections, splitNewConnectionsByInstaller } from '../lineman-scorecard.js';
import { buildZoneDefaulterSheet, generateZoneSheetPrintHtml } from '../lineman-sheet-print.js';
import { createInitialState, addCustomer, saveBillMonth } from '../core.js';

const FIX = { linemanName: 'Test Lineman', month: '2026-10', paidDate: '2026-10-31', baseSalary: 30000, installCount: 5, installRate: 1000, visitCount: 12, visitRate: 250, bonuses: 2000, advances: 8000 };
const REF = new Date('2026-10-20T12:00:00Z');

test('1 payout Urdu/grouped money in, bool/hex/sub-cent out', () => {
  assert.equal(buildLinemanPayout({ ...FIX, baseSalary: '۳۰٬۰۰۰' }).baseSalary, 30000);
  assert.throws(() => buildLinemanPayout({ ...FIX, baseSalary: true }));
  assert.throws(() => buildLinemanPayout({ ...FIX, baseSalary: '0x7530' }));
  assert.equal(formatLinemanPayoutPKR('۵۰۰۰'), 'PKR 5,000');
  assert.equal(formatLinemanPayoutPKR(true), 'Not set');
});
test('2 payout cap: no Infinity payable', () => {
  assert.throws(() => computeLinemanPayoutLines({ installCount: 10, installRate: 1e308, baseSalary: 1e308 }));
  assert.ok(Number.isFinite(computeLinemanPayoutLines(FIX).netPayable));
});
test('3 payout Urdu month/date in, year0000 and out-of-month paidDate out', () => {
  assert.equal(buildLinemanPayout({ ...FIX, month: '۲۰۲۶-۱۰', paidDate: '۲۰۲۶-۱۰-۳۱' }).month, '2026-10');
  assert.throws(() => buildLinemanPayout({ ...FIX, month: '0000-02', paidDate: '0000-02-28' }));
  assert.throws(() => buildLinemanPayout({ ...FIX, paidDate: '1999-01-01' }));
});
test('4 payout placeholder/invisible name refused', () => {
  assert.throws(() => buildLinemanPayout({ ...FIX, linemanName: 'undefined' }));
  assert.throws(() => buildLinemanPayout({ ...FIX, linemanName: '!!!' }));
  assert.equal(sanitizeLinemanPayouts([{ ...FIX, linemanName: 'N/A' }]).length, 0);
});
test('5 payout deleted/archived settlement dropped in sanitize', () => {
  const s = buildLinemanPayout(FIX);
  assert.equal(sanitizeLinemanPayouts([{ ...s, deleted: true }]).length, 0);
  assert.equal(sanitizeLinemanPayouts([{ ...s, status: 'archived' }]).length, 0);
  assert.equal(sanitizeLinemanPayouts([s]).length, 1);
});
test('6 payout duplicate drawer outflows deduped', () => {
  const s = buildLinemanPayout({ ...FIX, paidFromDrawer: true });
  const oid = syncedLinemanPayoutOutflowId(s.id);
  const out = { id: oid, category: 'Lineman Allowance', amount: s.netPayable, lineman: s.linemanName, note: '' };
  const days = [{ date: '2026-10-31', closed: false, outflows: [{ ...out }, { ...out }] }];
  const res = syncLinemanPayoutLedgers([], days, [s], new Date('2026-10-31T12:00:00Z'));
  const kept = res.days.flatMap(d => d.outflows || []).filter(o => o.id === oid);
  assert.equal(kept.length, 1);
});
test('7 payout non-array settle/save never wipes; null inputs validation error', () => {
  assert.throws(() => settleLinemanPayout('corrupt', FIX), /array/);
  let writes = 0;
  assert.equal(saveLinemanPayouts(null, { setItem: () => { writes += 1; } }), false);
  assert.equal(writes, 0);
  assert.throws(() => buildLinemanPayout(null), /required/);
});
test('8 scorecard month guard Urdu in, impossible/forge out', () => {
  const ref = new Date('2027-01-15T12:00:00Z');
  assert.equal(normalizeScorecardMonth('۲۰۲۶-۱۲', ref), '2026-12');
  assert.equal(normalizeScorecardMonth('2026-13', ref), '2027-01');
  assert.equal(normalizeScorecardMonth(['2026-12'], ref), '2027-01');
});
test('9 scorecard strict money Urdu in, bool/hex/sub-cent out', () => {
  assert.equal(formatScorecardPKR('۵۰۰'), 'PKR 500');
  assert.equal(formatScorecardPKR(true), 'Not set');
  assert.equal(formatScorecardPKR('0x1F4'), 'Not set');
  assert.equal(formatScorecardPKR('-0'), 'PKR 0');
});
test('10 collector invalid/zero/negative payment not counted', () => {
  const state = { customers: [{ id: 1, bills: [{ payments: [
    { id: 'p1', date: '2026-10-05', amount: -500, method: 'Cash at Testpoint shop' },
    { id: 'p2', date: '2026-10-05', amount: 0, method: 'Cash at Testpoint shop' },
    { id: 'p3', date: '2026-10-05', amount: '۵۰۰', method: 'Cash at Testpoint shop' }
  ] }] }] };
  const cards = buildCollectorScorecards(state, '2026-10');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].cashCollected, 500);
  assert.equal(cards[0].paymentCount, 1);
});
test('11 scorecard real calendar + Urdu dates, invalid connectionDate falls to addedOn', () => {
  assert.equal(countNewConnections([{ id: 1, connectionDate: '2026-12-32' }], '2026-12'), 0);
  assert.equal(countNewConnections([{ id: 1, connectionDate: '۲۰۲۶-۱۲-۰۵' }], '2026-12'), 1);
  assert.equal(countNewConnections([{ id: 1, connectionDate: '2026-12-99', addedOn: '2027-01-05' }], '2027-01'), 1);
});
test('12 scorecard name key invisible/fullwidth fold, placeholder empty', () => {
  assert.equal(linemanNameKey('Ali\u200b Fake'), linemanNameKey('Ａｌｉ Fake'));
  assert.equal(linemanNameKey('N/A'), '');
  assert.equal(linemanNameKey('Team / not recorded'), '');
});
test('13 scorecard duplicate customer/payment counted once', () => {
  const cust = { id: 7, connectionDate: '2026-12-05', installedByLineman: 'Ali Fake' };
  assert.equal(countNewConnections([cust, { ...cust }], '2026-12'), 1);
  const pay = { id: 'p1', date: '2026-10-05', amount: 500, method: 'Cash at Testpoint shop' };
  const cards = buildCollectorScorecards({ customers: [{ id: 1, bills: [{ payments: [pay, { ...pay }] }] }] }, '2026-10');
  assert.equal(cards[0].cashCollected, 500);
  assert.equal(cards[0].paymentCount, 1);
});
test('14 scorecard deleted/archived skipped', () => {
  assert.equal(countNewConnections([{ id: 1, connectionDate: '2026-12-05', deleted: true }, { id: 2, connectionDate: '2026-12-05', status: 'Archived' }], '2026-12'), 0);
  const split = splitNewConnectionsByInstaller([{ id: 1, connectionDate: '2026-12-05', installedByLineman: 'Ali Fake', deleted: true }], '2026-12');
  assert.equal(split.total, 0);
});
test('15 collector canonical case fold, non-string method refused', () => {
  const mk = (id, method) => ({ id, date: '2026-10-05', amount: 500, method });
  const cards = buildCollectorScorecards({ customers: [{ id: 1, bills: [{ payments: [mk('p1', 'Cash at Testpoint shop'), mk('p2', 'cash at TESTPOINT shop'), mk('p3', ['Cash at Testpoint shop'])] }] }] }, '2026-10');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].cashCollected, 1000);
});
function sheetState(stampFields = {}, mohalla = 'BARRIAN') {
  let state = createInitialState([]);
  state = addCustomer(state, 'Fake Customer', new Date('2026-10-01T12:00:00Z'), { mohalla });
  const cust = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, cust.id, { month: '2026-09', dueAmount: 2000, status: 'pending' }, new Date('2026-10-01T12:00:00Z'));
  state = saveBillMonth(state, cust.id, { month: '2026-10', dueAmount: 1500, status: 'pending' }, new Date('2026-10-01T12:00:00Z'));
  Object.assign(state.customers.find(x => x.id === cust.id), stampFields);
  return state;
}
test('16 sheet print injection escaped, no undefined/NaN', () => {
  const html = generateZoneSheetPrintHtml({ sheet: { month: '2026-10', zones: [{ label: 'Barrian', totals: { count: '<script>alert(2)</script>', arrears: 0, currentMonthDue: 0, totalDue: 0 }, rows: [{ customerNumber: '<img src=x onerror=alert(1)>', name: 'Fake', totalDue: '<script>alert(3)</script>', arrears: NaN, currentMonthDue: Infinity }] }], totals: { count: 1, totalDue: 0 } } });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('undefined'));
  assert.ok(!html.includes('NaN'));
});
test('17 sheet month Urdu in impossible out; cancellation strict date', () => {
  assert.equal(buildZoneDefaulterSheet(sheetState(), { month: '۲۰۲۶-۱۰', referenceDate: REF }).month, '2026-10');
  const kept = buildZoneDefaulterSheet(sheetState({ cancellationDate: '2026-02-30' }), { referenceDate: REF });
  assert.equal(kept.zones.flatMap(z => z.rows).length, 1);
  const gone = buildZoneDefaulterSheet(sheetState({ cancellationDate: '۲۰۲۶-۱۰-۱۰' }), { referenceDate: REF });
  assert.equal(gone.zones.flatMap(z => z.rows).length, 0);
});
test('18 sheet waada boolean only; zone placeholder/fullwidth canonical', () => {
  const state = sheetState({ promiseDate: '2026-10-28' });
  assert.equal(buildZoneDefaulterSheet(state, { referenceDate: REF, includeWaadaSnoozed: 'false' }).zones.flatMap(z => z.rows).length, 0);
  assert.equal(buildZoneDefaulterSheet(state, { referenceDate: REF, includeWaadaSnoozed: true }).zones.flatMap(z => z.rows).length, 1);
  assert.equal(buildZoneDefaulterSheet(sheetState(), { referenceDate: REF, zone: '—' }).zones.flatMap(z => z.rows).length, 1);
});
test('19 sheet null customer safe, duplicate customer first wins', () => {
  const state = sheetState();
  state.customers.push(null, { ...state.customers[0], mohalla: 'PALALIYAA', cancellationDate: '2026-10-10' });
  const sheet = buildZoneDefaulterSheet(state, { referenceDate: REF });
  assert.equal(sheet.zones.flatMap(z => z.rows).length, 1);
});
test('20 sheet exclusion counts respect zone filter', () => {
  const state = sheetState({ cancellationDate: '2026-10-10' }, 'PALALIYAA');
  const sheet = buildZoneDefaulterSheet(state, { referenceDate: REF, zone: 'Barrian' });
  assert.equal(sheet.excludedCancelledCount, 0);
});
