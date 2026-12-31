// Batch32 Dashboard (Chief, 2026-12-31): Code Researcher ki 4 asal
// khamiyan — (1) dues bridge/top-defaulters archived/free
// truthiness, (2) health/churn/LTV/CPE serviceStatus raw,
// (3) Jazz Cash closing cash ghalat, (4) month bridge manfi wajah
// ghayab. Sab core canonical qaiday par; pattern-fake sirf, asal
// data/number kabhi nahi. Core isDigitalPaymentMethod fold QC slot
// se aayega — closing canonical naam saaton shaklein us se pehle
// bhi digital rakhta hai, pin kamzor nahi kiya gaya.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDuesBridge, calculateMonthBridge, calculateDashboardKpis,
  calculateCustomerHealthBreakdown, calculateChurnRiskAnalysis,
  calculateCustomerLtvCohorts, calculateCpeAssetMetrics,
  calculatePaymentMethodBreakdown, canonicalPaymentMethodName
} from '../dashboard.js';
import { calculateTopDefaulters, dueManualAddOptions } from '../dashboard-top-defaulters.js';
import {
  calculateDailyClosingSummary, isPhysicalCashMethod, canonicalClosingMethodName
} from '../dashboard-daily-closing.js';
import { formatPKR } from '../core.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-10T07:00:00Z'); // 12:00 PKT, 10 Dec

let seq = 9000;
const cust = (over = {}) => ({
  id: `fake-${++seq}`, name: 'Pattern Fake', customerNumber: seq,
  phone: '03000000000', mohalla: 'CHARYAA', area: 'CHARYAA',
  serviceStatus: 'active', connectionDate: '2026-01-01', packageSpeed: '10 Mbps',
  bills: [{ month: '2026-12', dueDate: '2026-12-05', dueAmount: 1000, payments: [] }],
  ...over
});
const paidBill = (payments) => [{ month: '2026-12', dueDate: '2026-12-05', dueAmount: 1000, payments }];

// ---- Fix 1: bridge + top-defaulters + manual-add ek canonical sach ----

test('B32 fix1: isFreeConnection false/0/no paid — bridge list + Due + manual-add teeno mein', () => {
  for (const flag of ['false', '0', 'no', false, 0]) {
    const c = cust({ isFreeConnection: flag });
    const state = { customers: [c] };
    const bridge = calculateDuesBridge(state, REF);
    assert.equal(bridge.kpiCents, 100000, `flag=${JSON.stringify(flag)} KPI dues`);
    assert.equal(bridge.freeCents, 0, 'free nahi gina');
    assert.equal(bridge.listCents, 100000, 'bridge list mein poora');
    assert.equal(bridge.listCount, 1);
    const top = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
    assert.deepEqual(top.accounts.map((a) => a.id), [c.id], 'Due list mein hai');
    assert.equal(top.metrics.listTotalDues ?? top.metrics.totalReceivablesDues, 1000);
    assert.deepEqual(dueManualAddOptions(state).map((o) => o.id), [c.id], 'manual-add mein hai');
  }
});

test('B32 fix1: isFreeConnection yes/1/true free — bridge list + Due + manual-add teeno se bahar', () => {
  for (const flag of ['yes', 1, true, 'true', '1']) {
    const c = cust({ isFreeConnection: flag });
    const state = { customers: [c] };
    const bridge = calculateDuesBridge(state, REF);
    assert.equal(bridge.freeCents, 100000, `flag=${JSON.stringify(flag)} free hissa`);
    assert.equal(bridge.listCents, 0, 'bridge list se bahar');
    assert.equal(bridge.listCount, 0);
    const top = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
    assert.deepEqual(top.accounts, [], 'Due list se bahar');
    assert.deepEqual(dueManualAddOptions(state), [], 'manual-add se bahar');
  }
});

test('B32 fix1: archived false/0/no zinda, yes/1 archived — Due, blocked count, manual-add ek sach', () => {
  for (const flag of ['false', '0', 'no']) {
    const c = cust({ archived: flag, blockState: 'temporary' });
    const state = { customers: [c] };
    const top = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
    assert.deepEqual(top.accounts.map((a) => a.id), [c.id], `archived=${flag} zinda Due mein`);
    assert.equal(top.metrics.blockedTotalCount, 1, 'blocked count mein hai');
    assert.deepEqual(dueManualAddOptions(state).map((o) => o.id), [c.id]);
  }
  for (const flag of ['yes', 1, true]) {
    const c = cust({ archived: flag, blockState: 'temporary' });
    const state = { customers: [c] };
    const top = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
    assert.deepEqual(top.accounts, [], `archived=${JSON.stringify(flag)} Due se bahar`);
    assert.equal(top.metrics.blockedTotalCount, 0, 'blocked count se bahar');
    assert.deepEqual(dueManualAddOptions(state), []);
  }
});

test('B32 fix1: paid false + free yes ek saath — bridge list rakam Due list rakam barabar, tazad nahi', () => {
  const paid = cust({ isFreeConnection: 'false' });
  const free = cust({ isFreeConnection: 'yes' });
  const state = { customers: [paid, free] };
  const bridge = calculateDuesBridge(state, REF);
  assert.equal(bridge.kpiCents, 200000);
  assert.equal(bridge.freeCents, 100000);
  assert.equal(bridge.listCents, 100000);
  const top = calculateTopDefaulters(state, { referenceDate: REF, limit: null });
  assert.deepEqual(top.accounts.map((a) => a.id), [paid.id]);
  assert.equal(top.accounts[0].totalOutstanding * 100, bridge.listCents, 'ek hi rakam dono jagah');
});

test('B32 fix1 source: bridge/top-defaulters truthiness ghayab, core reader har jagah', () => {
  const dash = read('dashboard.js');
  assert.ok(!dash.includes('customer.isFreeConnection'), 'bridge truthiness nahi');
  assert.ok(dash.includes('if (isFreeConnectionCustomer(customer))'), 'bridge canonical');
  const top = read('dashboard-top-defaulters.js');
  assert.ok(!top.includes('c.archived') && !top.includes('c.isFreeConnection'),
    'top-defaulters raw archived/free kahin nahi');
  assert.ok(top.includes('isArchivedCustomer(c)') && top.includes('isFreeConnectionCustomer(c)'));
});

// ---- Fix 2: health/churn/LTV/CPE serviceStatusBucket ----

test('B32 fix2: Offline/OFFLINE health offline = KPI offline, drill-down ids miltay hain', () => {
  const a = cust({ serviceStatus: ' Offline ' });
  const b = cust({ serviceStatus: 'OFFLINE' });
  const c = cust({ serviceStatus: ' Active ' });
  const state = { customers: [a, b, c] };
  const health = calculateCustomerHealthBreakdown(state, REF);
  assert.equal(health.offline.count, 2, 'health offline 2');
  assert.deepEqual([...health.offline.customerIds].sort(), [a.id, b.id].sort(), 'drill-down wahi do');
  const kpis = calculateDashboardKpis(state, REF);
  assert.equal(kpis.offlineSubscribers, 2, 'KPI offline bhi 2 — barabar');
  assert.equal(health.offline.count, kpis.offlineSubscribers);
});

test('B32 fix2: churn OFFLINE high risk + canonical summary status, ajnabi not-set moderate', () => {
  const off = cust({ serviceStatus: 'OFFLINE' });
  const odd = cust({ serviceStatus: 'online', bills: paidBill([{ id: 'p-odd', amount: 1000, date: '2026-12-05', method: 'Cash' }]) });
  const churn = calculateChurnRiskAnalysis({ customers: [off, odd] }, REF);
  assert.equal(churn.highRisk.count, 1, 'offline + due high risk');
  assert.equal(churn.highRisk.customers[0].id, off.id);
  assert.equal(churn.highRisk.customers[0].serviceStatus, 'offline', 'summary canonical naam');
  assert.ok(churn.highRisk.customers[0].riskFactors.includes('Offline service'));
  assert.equal(churn.moderateRisk.count, 1, 'ajnabi status not-set moderate');
  assert.equal(churn.moderateRisk.customers[0].serviceStatus, 'not-set');
});

test('B32 fix2: LTV cohort Offline/OFFLINE offline count, Active active count', () => {
  const state = { customers: [
    cust({ serviceStatus: ' Offline ' }),
    cust({ serviceStatus: 'OFFLINE' }),
    cust({ serviceStatus: ' Active ' })
  ] };
  const ltv = calculateCustomerLtvCohorts(state, REF);
  assert.equal(ltv.cohorts.reduce((s, x) => s + x.offlineCount, 0), 2, 'LTV offline 2');
  assert.equal(ltv.cohorts.reduce((s, x) => s + x.activeCount, 0), 1, 'LTV active 1');
  assert.deepEqual(ltv.topLtvCustomers.map((x) => x.serviceStatus).sort(),
    ['active', 'offline', 'offline'], 'customer satar canonical status');
});

test('B32 fix2: CPE OFFLINE dormant + retrieval, Active active fleet', () => {
  const off = cust({ serviceStatus: 'OFFLINE' });
  const act = cust({ serviceStatus: ' Active ' });
  const cpe = calculateCpeAssetMetrics({ customers: [off, act] }, { referenceDate: REF, warehouseStockOverride: 0 });
  assert.equal(cpe.dormantFieldCount, 1, 'dormant 1');
  assert.equal(cpe.activeDeployedCount, 1, 'active fleet 1');
  assert.equal(cpe.unconfiguredCount, 0);
  assert.deepEqual(cpe.retrievalCandidates.map((x) => x.id), [off.id], 'retrieval mein wahi');
});

test('B32 fix2 source: chaaron jagah serviceStatusBucket, raw offline muqabla un jagahon par nahi', () => {
  const dash = read('dashboard.js');
  assert.ok(dash.includes("if (serviceStatusBucket(customer) === 'offline') target = offline;"), 'health bucket');
  assert.ok(dash.includes('const statusBucket = serviceStatusBucket(customer);'), 'churn bucket');
  assert.ok(dash.includes("const serviceStatus = isArchived ? 'archived' : serviceStatusBucket(customer);"), 'LTV bucket');
  assert.ok(dash.includes('const cpeStatusBucket = serviceStatusBucket(c);'), 'CPE bucket');
  assert.ok(!dash.includes("customer.serviceStatus === 'offline'"), 'raw customer offline ghayab');
  assert.ok(dash.includes("if (cpeStatusBucket === 'active') {") &&
    dash.includes("} else if (cpeStatusBucket === 'offline') {"), 'CPE dono shaakhein bucket par');
  assert.ok(!dash.includes("c.serviceStatus === 'offline'"), 'raw offline muqabla kahin nahi');
});

// ---- Fix 3: closing/Today/breakdown digital saaton shaklein ----

const DIGITAL_SHAPES = [
  ['Jazz Cash', 'JazzCash'], ['jazz-cash', 'JazzCash'],
  ['Easy Paisa', 'Easypaisa'], ['Naya Pay', 'NayaPay'],
  ['جاز کیش', 'JazzCash'], ['ایزی پیسہ', 'Easypaisa'], ['نیا پے', 'NayaPay']
];

test('B32 fix3: saaton shaklein Closing/Today digital, cash 0, canonical row naam', () => {
  for (const [shape, canonical] of DIGITAL_SHAPES) {
    const c = cust({ bills: paidBill([{ id: `p-${shape}`, amount: 1000, date: '2026-12-10', method: shape }]) });
    const closing = calculateDailyClosingSummary({ customers: [c] }, REF);
    assert.equal(closing.digitalCollected, 1000, `${shape} closing digital`);
    assert.equal(closing.cashCollected, 0, `${shape} till cash nahi barhta`);
    assert.equal(closing.netCashInHand, 0, 'net cash in hand 0');
    assert.deepEqual(closing.methods.map((m) => [m.method, m.amount, m.isCash]),
      [[canonical, 1000, false]], 'canonical method row');
    assert.equal(closing.receipts[0].method, canonical, 'receipt canonical naam');
    assert.equal(closing.receipts[0].isCash, false);
    assert.equal(isPhysicalCashMethod(shape), false, `${shape} physical cash nahi`);
  }
});

test('B32 fix3: saaton shaklein breakdown digital, cash 0, canonical row naam', () => {
  for (const [shape, canonical] of DIGITAL_SHAPES) {
    const c = cust({ bills: paidBill([{ id: `p-${shape}`, amount: 1000, date: '2026-12-10', method: shape }]) });
    const bd = calculatePaymentMethodBreakdown({ customers: [c] }, REF, { period: 'currentMonth' });
    assert.equal(bd.digitalTotal, 1000, `${shape} breakdown digital`);
    assert.equal(bd.cashTotal, 0, `${shape} breakdown cash nahi`);
    assert.deepEqual(bd.methods.map((m) => [m.method, m.amount, m.isDigital]),
      [[canonical, 1000, true]], 'breakdown canonical row');
  }
});

test('B32 fix3: saaton ek saath — Closing aur breakdown dono 3 canonical satrein, 7000 digital', () => {
  const customers = DIGITAL_SHAPES.map(([shape], i) => cust({
    bills: paidBill([{ id: `p-all-${i}`, amount: 1000, date: '2026-12-10', method: shape }])
  }));
  const closing = calculateDailyClosingSummary({ customers }, REF);
  assert.equal(closing.digitalCollected, 7000);
  assert.equal(closing.cashCollected, 0);
  assert.deepEqual(closing.methods.map((m) => [m.method, m.amount]).sort(),
    [['Easypaisa', 2000], ['JazzCash', 3000], ['NayaPay', 2000]]);
  const bd = calculatePaymentMethodBreakdown({ customers }, REF, { period: 'currentMonth' });
  assert.equal(bd.digitalTotal, 7000);
  assert.equal(bd.cashTotal, 0);
  assert.deepEqual(bd.methods.map((m) => [m.method, m.amount]).sort(),
    [['Easypaisa', 2000], ['JazzCash', 3000], ['NayaPay', 2000]], 'dono jagah ek satrein');
});

test('B32 fix3: asal cash shaklein cash rehti hain, khaali default cash barqarar', () => {
  for (const shape of ['Cash', 'cash', ' CASH ', 'Cash at Hassan shop', 'Cash at Waseem Abbasi shop', 'نقد', 'کیش', '']) {
    assert.equal(isPhysicalCashMethod(shape), true, `${JSON.stringify(shape)} cash hai`);
  }
  const c = cust({ bills: paidBill([{ id: 'p-cash', amount: 1000, date: '2026-12-10', method: 'نقد' }]) });
  const closing = calculateDailyClosingSummary({ customers: [c] }, REF);
  assert.equal(closing.cashCollected, 1000);
  assert.equal(closing.digitalCollected, 0);
  assert.deepEqual(closing.methods.map((m) => m.method), ['Cash'], 'Urdu cash canonical Cash row');
});

test('B32 fix3: closing canonical naam dashboard canonical naam se har shakal par barabar', () => {
  const shapes = [...DIGITAL_SHAPES.map(([s]) => s),
    'Cash', 'cash', ' CASH ', 'JazzCash', 'Easypaisa', 'NayaPay', 'Bank Transfer',
    'bank', 'Raast', 'راست', 'بینک ٹرانسفر', 'Cash at Hassan shop', 'Ghair Maaroof', ''];
  for (const shape of shapes) {
    assert.equal(canonicalClosingMethodName(shape), canonicalPaymentMethodName(shape),
      `${JSON.stringify(shape)} dono canonical ek`);
  }
  const closing = read('dashboard-daily-closing.js');
  assert.ok(closing.includes('return isCashPaymentMethod(canonicalClosingMethodName(method));'),
    'cash faisla core par, canonical naam par');
  assert.ok(!closing.includes("m.includes('jazzcash')"), 'purani local digital list ghayab');
});

// ---- Fix 4: month bridge manfi wajah ----

const reversal = (id, amount, date) => ({
  id, amount, date, method: 'Cash',
  reversalLink: { reversesPaymentId: `${id}-orig`, date }
});

test('B32 fix4: archived reversal -500 month bridge mein manfi hissa, satar guard !== 0', () => {
  const c = cust({ archived: true, bills: paidBill([reversal('p-rev', -500, '2026-12-05')]) });
  const bridge = calculateMonthBridge({ customers: [c] }, '2026-12');
  assert.equal(bridge.archivedCents, -50000, 'archived hissa manfi 500');
  assert.notEqual(bridge.differenceCents, 0, 'bridge satar dikhti hai');
  assert.equal(formatPKR(bridge.archivedCents / 100), 'PKR -500', 'rakam nishaan ke saath');
});

test('B32 fix4: other-month aur earlier reversal bhi manfi hisay mein aatay hain', () => {
  const dup = cust({ bills: [
    { month: '2026-12', dueDate: '2026-12-05', dueAmount: 1000, payments: [] },
    { month: '2026-12', dueDate: '2026-12-05', dueAmount: 1000, payments: [reversal('p-dup', -500, '2026-12-06')] }
  ] });
  assert.equal(calculateMonthBridge({ customers: [dup] }, '2026-12').otherBillMonthCents, -50000,
    'other-month hissa manfi');
  const early = cust({ bills: paidBill([reversal('p-early', -500, '2026-11-20')]) });
  assert.equal(calculateMonthBridge({ customers: [early] }, '2026-12').otherDateCents, -50000,
    'earlier hissa manfi');
});

test('B32 fix4 source: app.js month bridge har hissa !== 0, koi > 0 guard nahi, i18n EN+UR mojood', () => {
  const app = read('app.js');
  for (const field of ['otherBillMonthCents', 'archivedCents', 'otherDateCents',
    'archivedBilledCents', 'duplicateBilledCents']) {
    assert.ok(app.includes(`if (bridge.${field} !== 0)`), `${field} guard !== 0`);
    assert.ok(!app.includes(`if (bridge.${field} > 0)`), `${field} purana > 0 guard ghayab`);
  }
  // i18n jumlay simt-neutral label hain — nayi key nahi, EN+UR
  // dono mojood, parity integrator ki jaanch ke liye ginay gaye.
  const lang = read('nav-language.js');
  for (const key of ['dash_kpi_month_bridge_other', 'dash_kpi_month_bridge_archived',
    'dash_kpi_month_bridge_earlier', 'dash_kpi_month_bridge_archived_billed',
    'dash_kpi_month_bridge_duplicate_billed']) {
    const hits = (lang.match(new RegExp(`${key}:`, 'g')) || []).length;
    assert.ok(hits >= 2, `${key} EN+UR dono (${hits})`);
  }
  assert.ok(lang.includes("dash_kpi_month_bridge_archived: 'archived {amount}'"));
  assert.ok(lang.includes("dash_kpi_month_bridge_archived: 'محفوظ شدہ {amount}'"));
});
