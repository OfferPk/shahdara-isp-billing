// Batch28 Dashboard (Chief, 2026-12-30): Cash/Closing/Today
// purani payment pehchan, moneyCents NaN, Notebook ek sach,
// Health/Churn percent+dues round+chart contrast. Pattern-fake
// sirf — asal customer data/asal number kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDashboard, buildMonthlyClosingSnapshot, calculatePaymentAllocations,
  canonicalMoneyCents, todayCollectionBreakdown
} from '../core.js';
import { calculateCashInHand } from '../dashboard-cash-in-hand.js';
import {
  calculateDailyClosingSummary, calculateCollectorCashExpected, ARCHIVED_CASH_POLICY
} from '../dashboard-daily-closing.js';
import { calculateDashboardTodayCard } from '../dashboard-today-card.js';
import {
  calculateCustomerHealthBreakdown, calculateChurnRiskAnalysis,
  calculateDashboardKpis, calculateMonthBridge, calculatePaymentMethodBreakdown,
  largestRemainderPercents
} from '../dashboard.js';
import { buildNotebookPage, notebookMonths, notebookMonthOf } from '../notebook-library.js';
import {
  renderCustomerHealthSvg, renderChurnRiskGaugeSvg, CHART_TEXT_COLORS
} from '../dashboard-charts.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');

const cust = (id, bills, extra = {}) => ({
  id, name: `Pattern ${id}`, archived: false, serviceStatus: 'active',
  packageSpeed: '5 Mbps', manualBaqaya: [], bills, ...extra
});
const stateOf = (customers) => ({ customers, expenses: [], monthlyClosings: [], billing: [] });

// ---- Fix 1: Cash/Closing/Today purani payment pehchan ----

function reproState() {
  const copy = { id: 'p-2000', amount: 2000, date: '2026-12-30', method: 'Cash' };
  return stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 5000, payments: [
      copy,
      { id: 'p-void', amount: 1500, date: '2026-12-30', method: 'Cash', voided: 'yes' },
      { id: 'p-slash', amount: 1000, date: '2026/12/30', method: 'Cash' }
    ] },
    { month: '2026-12', dueAmount: 5000, payments: [{ ...copy, date: '2026/12/30' }] }
  ])]);
}

test('B28 fix1: 2000 + copy + 1500 voided yes + 1000 slash = KPI/Cash/Closing/Today sab 3000', () => {
  const state = reproState();
  assert.equal(calculateDashboard(state, REF).todayCollection, 3000);
  assert.equal(buildMonthlyClosingSnapshot(state, '2026-12', REF).collection, 3000);
  const cash = calculateCashInHand(state, REF, null);
  assert.equal(cash.amountCents, 300000);
  assert.equal(cash.count, 2);
  const closing = calculateDailyClosingSummary(state, REF);
  assert.equal(closing.todayCollected, 3000);
  assert.equal(closing.todayCount, 2);
  assert.equal(closing.cashCollected, 3000);
  assert.equal(calculateCollectorCashExpected(state, '2026-12-30').expectedCash, 3000);
  const today = calculateDashboardTodayCard(state, REF);
  assert.equal(today.todayCollectedCents, 300000);
  assert.equal(today.todayPaymentCount, 2);
});

test('B28 fix1: wahi id alag rakam 1000+500 = Cash/Closing 1500 (sirf-id dedupe gaya)', () => {
  const state = stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 5000, payments: [
      { id: 'p-x', amount: 1000, date: '2026-12-30', method: 'Cash' },
      { id: 'p-x', amount: 500, date: '2026-12-30', method: 'Cash' }
    ] }
  ])]);
  assert.equal(calculateDashboard(state, REF).todayCollection, 1500);
  assert.equal(calculateCashInHand(state, REF, null).amountCents, 150000);
  assert.equal(calculateDailyClosingSummary(state, REF).todayCollected, 1500);
  assert.equal(calculateDailyClosingSummary(state, REF).todayCount, 2);
});

test('B28 fix1 neighbours: doosray customer ki wahi id/rakam/tareekh asal adaigi hai', () => {
  const bill = () => [{ month: '2026-12', dueAmount: 5000, payments: [
    { id: 'p-same', amount: 1000, date: '2026-12-30', method: 'Cash' }] }];
  const state = stateOf([cust('fake-a', bill()), cust('fake-b', bill())]);
  assert.equal(calculateCashInHand(state, REF, null).amountCents, 200000);
  assert.equal(calculateDailyClosingSummary(state, REF).todayCollected, 2000);
});

test('B28 fix1: archived policy ek jagah labelled — Cash shamil, Closing/Today bahar', () => {
  assert.deepEqual({ ...ARCHIVED_CASH_POLICY }, {
    cashInHand: 'included', dailyClosing: 'excluded', todayCard: 'excluded'
  });
  for (const archived of [true, 1, 'true', '1', 'yes']) {
    const state = stateOf([cust('fake-1', [
      { month: '2026-12', dueAmount: 5000, payments: [
        { id: 'p-1', amount: 1000, date: '2026-12-30', method: 'Cash' }] }
    ], { archived })]);
    assert.equal(calculateCashInHand(state, REF, null).amountCents, 100000, String(archived));
    assert.equal(calculateDailyClosingSummary(state, REF).todayCollected, 0, String(archived));
    assert.equal(calculateDashboardTodayCard(state, REF).todayCollectedCents, 0, String(archived));
  }
  // 'false' likha customer zinda hai — teeno gintay hain.
  const live = stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 5000, payments: [
      { id: 'p-1', amount: 1000, date: '2026-12-30', method: 'Cash' }] }
  ], { archived: 'false' })]);
  assert.equal(calculateCashInHand(live, REF, null).amountCents, 100000);
  assert.equal(calculateDailyClosingSummary(live, REF).todayCollected, 1000);
  assert.equal(calculateDashboardTodayCard(live, REF).todayCollectedCents, 100000);
});

test('B28 fix1 neighbours: voided tamam shaklein bahar, namumkin tareekh bahar', () => {
  for (const voided of [true, 1, 'true', 'yes', 'y', '1', 'void', 'voided']) {
    const state = stateOf([cust('fake-1', [
      { month: '2026-12', dueAmount: 5000, payments: [
        { id: 'p-1', amount: 1000, date: '2026-12-30', method: 'Cash', voided }] }
    ])]);
    assert.equal(calculateCashInHand(state, REF, null).amountCents, 0, String(voided));
    assert.equal(calculateDailyClosingSummary(state, REF).todayCollected, 0, String(voided));
  }
  const impossible = stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 5000, payments: [
      { id: 'p-1', amount: 1000, date: '2026-02-31', method: 'Cash' },
      { id: 'p-2', amount: 500, date: '2026.12.30', method: 'Cash' }] }
  ])]);
  assert.equal(calculateCashInHand(impossible, REF, null).amountCents, 50000);
  assert.equal(calculateDailyClosingSummary(impossible, REF).todayCollected, 500);
});

// ---- Fix 2: moneyCents NaN ----

test('B28 fix2: canonicalMoneyCents fold/strict, na parhi jaye to null', () => {
  assert.equal(canonicalMoneyCents('1,000'), 100000);
  assert.equal(canonicalMoneyCents('۱۰۰۰'), 100000);
  assert.equal(canonicalMoneyCents('١٠٠٠'), 100000);
  assert.equal(canonicalMoneyCents('１０００'), 100000);
  assert.equal(canonicalMoneyCents('-1,000.50'), -100050);
  assert.equal(canonicalMoneyCents(1000), 100000);
  assert.equal(canonicalMoneyCents(' 2,500 '), 250000);
  for (const bad of ['abc', '12abc', '1e3', '0x10', '', true, [5], {}, null, undefined, NaN, Infinity]) {
    assert.equal(canonicalMoneyCents(bad), null, String(bad));
  }
});

test('B28 fix2: payment 1,000 / Urdu digits — KPI Today/Month/rate, dues, allocation sab 1000 par', () => {
  for (const amount of ['1,000', '۱۰۰۰', '١٠٠٠', '１０００']) {
    const state = stateOf([cust('fake-1', [
      { month: '2026-12', dueAmount: 2000, payments: [
        { id: 'p-1', amount, date: '2026-12-30', method: 'Cash' }] }
    ])]);
    const dash = calculateDashboard(state, REF);
    assert.equal(dash.todayCollection, 1000, String(amount));
    assert.equal(dash.totalDue, 1000, String(amount));
    assert.equal(buildMonthlyClosingSnapshot(state, '2026-12', REF).collection, 1000, String(amount));
    assert.equal(calculateDashboardKpis(state, REF).collectionRate, 50, String(amount));
    assert.equal(
      calculatePaymentAllocations(state).forMonth('fake-1', '2026-12').balanceDueCents,
      100000, String(amount));
    assert.equal(calculateDailyClosingSummary(state, REF).todayCollected, 1000, String(amount));
    assert.equal(calculateCashInHand(state, REF, null).amountCents, 100000, String(amount));
    assert.equal(calculateMonthBridge(state, '2026-12').kpiCents, 100000, String(amount));
    assert.equal(calculatePaymentMethodBreakdown(state, REF).totalAmount, 1000, String(amount));
    assert.deepEqual(todayCollectionBreakdown(state, '2026-12-30'),
      { count: 1, cashCents: 100000, digitalCents: 0, totalCents: 100000 }, String(amount));
  }
});

test('B28 fix2 neighbours: kharab rakam NaN kabhi nahi, baghair-link negative comma bahar', () => {
  const garbage = stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 2000, payments: [
      { id: 'p-1', amount: 'abc', date: '2026-12-30', method: 'Cash' },
      { id: 'p-2', amount: 500, date: '2026-12-30', method: 'Cash' }] }
  ])]);
  const dash = calculateDashboard(garbage, REF);
  assert.equal(dash.todayCollection, 500);
  assert.equal(dash.totalDue, 1500);
  assert.ok(Number.isFinite(buildMonthlyClosingSnapshot(garbage, '2026-12', REF).collection));

  const unlinkedNegative = stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 2000, payments: [
      { id: 'p-1', amount: 1000, date: '2026-12-30', method: 'Cash' },
      { id: 'p-2', amount: '-1,000', date: '2026-12-30', method: 'Cash' }] }
  ])]);
  assert.equal(calculateDashboard(unlinkedNegative, REF).todayCollection, 1000);
  assert.equal(buildMonthlyClosingSnapshot(unlinkedNegative, '2026-12', REF).collection, 1000);
  assert.equal(calculateMonthBridge(unlinkedNegative, '2026-12').kpiCents, 100000);
});

// ---- Fix 3: Notebook ek sach ----

test('B28 fix3: slash mahina/tareekh, namumkin din bahar, voided kati, archived tag, copy ek dafa', () => {
  const state = stateOf([cust('fake-1', [
    { month: '2026/12', dueAmount: 2000, payments: [
      { id: 'p-a', amount: 1000, date: '2026/12/30', method: 'Cash' },
      { id: 'p-a', amount: 1000, date: '2026-12-30', method: 'Cash' },
      { id: 'p-b', amount: 500, date: '2026-02-30', method: 'Cash' },
      { id: 'p-c', amount: 300, date: '2026-12-29', method: 'Cash', voided: 'yes' },
      { id: 'p-d', amount: -200, date: '2026-12-29', method: 'Cash' }
    ] }
  ], { archived: 'yes' })]);
  const page = buildNotebookPage(state, { month: '2026-12' });
  assert.equal(page.totalCents, 100000);
  assert.equal(page.entryCount, 1);
  assert.equal(page.voidedCount, 1);
  const entries = page.days.flatMap((day) => day.entries);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].date, '2026-12-30');
  assert.equal(entries[0].billMonth, '2026-12');
  assert.equal(entries[0].isAdvance, false);
  assert.equal(entries[0].archived, true);
  assert.equal(entries[1].voided, true);
  assert.deepEqual(notebookMonths(state), ['2026-12']);
  // Slash mahina maangna bhi wahi safha hai.
  assert.equal(buildNotebookPage(state, { month: '2026/12' }).totalCents, 100000);
});

test('B28 fix3: asal reversal labelled net, advance target canonical, rakam canonical', () => {
  const state = stateOf([cust('fake-1', [
    { month: '2026-12', dueAmount: 2000, payments: [
      { id: 'p-orig', amount: '1,000', date: '2026-12-28', method: 'Cash' },
      { id: 'p-rev', amount: -400, date: '2026-12-29', method: 'Cash',
        reversalLink: { reversesPaymentId: 'p-orig', date: '2026-12-29' } },
      { id: 'p-adv', amount: '۵۰۰', date: '2026-12-30', method: 'Cash',
        kind: 'advance', targetMonth: '2027/1' }
    ] }
  ])]);
  const dec = buildNotebookPage(state, { month: '2026-12' });
  assert.equal(dec.totalCents, 60000);
  assert.equal(dec.entryCount, 1);
  assert.equal(dec.reversalCount, 1);
  assert.equal(dec.reversalCents, -40000);
  const reversal = dec.days.flatMap((day) => day.entries).find((entry) => entry.isReversal);
  assert.equal(reversal.reversesPaymentId, 'p-orig');
  const jan = buildNotebookPage(state, { month: '2027-01' });
  assert.equal(jan.totalCents, 50000);
  assert.equal(jan.days[0].entries[0].isAdvance, true);
  assert.equal(notebookMonthOf({ month: '2026/12' },
    { kind: 'advance', targetMonth: '2027/1', date: '2026-12-30' }), '2027-01');
  assert.deepEqual(notebookMonths(state), ['2027-01', '2026-12']);
});

// ---- Fix 4: Health/Churn percent + dues round + chart contrast ----

test('B28 fix4: largest-remainder percent jama 100, 101 kabhi nahi', () => {
  assert.deepEqual(largestRemainderPercents([3, 1, 1, 1]), [50, 17, 17, 16]);
  assert.deepEqual(largestRemainderPercents([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(largestRemainderPercents([0, 0, 0]), [0, 0, 0]);
  assert.deepEqual(largestRemainderPercents([6]), [100]);
});

function healthState() {
  const paid = (id) => cust(id, [{ month: '2026-12', dueAmount: 100, payments: [
    { id: `p-${id}`, amount: 100, date: '2026-12-01', method: 'Cash' }] }]);
  return stateOf([
    paid('fake-g1'), paid('fake-g2'), paid('fake-g3'),
    cust('fake-w1', [{ month: '2026-12', dueAmount: 0.5, payments: [] }]),
    cust('fake-d1', [
      { month: '2026-11', dueAmount: 0.5, payments: [] },
      { month: '2026-12', dueAmount: 0.5, payments: [] }]),
    cust('fake-o1', [{ month: '2026-12', dueAmount: 0.5, payments: [] }],
      { serviceStatus: 'offline' })
  ]);
}

test('B28 fix4: health 3/1/1/1 percent 50/17/17/16, dues paisa-exact', () => {
  const health = calculateCustomerHealthBreakdown(healthState(), REF);
  const buckets = [health.goodStanding, health.watchlist, health.delinquent, health.offline];
  assert.deepEqual(buckets.map((b) => b.count), [3, 1, 1, 1]);
  assert.deepEqual(buckets.map((b) => b.percent), [50, 17, 17, 16]);
  assert.equal(buckets.reduce((sum, b) => sum + b.percent, 0), 100);
  assert.equal(health.watchlist.totalDue, 0.5);
  assert.equal(health.delinquent.totalDue, 1);
  assert.equal(health.offline.totalDue, 0.5);
  assert.equal(buckets.reduce((sum, b) => sum + b.totalDueCents, 0), 200);
});

test('B28 fix4: 0.50x3 dues KPI 1.50 = health 1.50 = churn 1.50, percent jama 100', () => {
  const state = stateOf([1, 2, 3].map((n) => cust(`fake-w${n}`, [
    { month: '2026-12', dueAmount: 0.5, payments: [] }])));
  assert.equal(calculateDashboard(state, REF).totalDue, 1.5);
  const health = calculateCustomerHealthBreakdown(state, REF);
  assert.equal(health.watchlist.totalDue, 1.5);
  assert.equal(health.watchlist.totalDueCents, 150);
  const churn = calculateChurnRiskAnalysis(state, REF);
  assert.equal(churn.moderateRisk.totalDue, 1.5);
  assert.equal(churn.moderateRisk.totalDueCents, 150);
  assert.equal(churn.atRiskRevenue, 1.5);
  assert.equal(
    churn.highRisk.percent + churn.moderateRisk.percent + churn.lowRisk.percent, 100);
  assert.deepEqual(churn.moderateRisk.customers.map((row) => row.totalDue), [0.5, 0.5, 0.5]);
});

function contrastRatio(hexA, hexB) {
  const lum = (hex) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

test('B28 fix4: chart text rang dono theme >= 4.5, style module se inject, dashboard.css achhoota', () => {
  for (const [key, color] of Object.entries(CHART_TEXT_COLORS)) {
    for (const bg of ['#f0f5f2', '#ffffff']) {
      assert.ok(contrastRatio(color.light, bg) >= 4.5, `${key} light on ${bg}`);
    }
    for (const bg of ['#14241f', '#182d27']) {
      assert.ok(contrastRatio(color.dark, bg) >= 4.5, `${key} dark on ${bg}`);
    }
  }
  const health = calculateCustomerHealthBreakdown(healthState(), REF);
  const svg = renderCustomerHealthSvg(health);
  assert.ok(svg.includes('<style>'));
  assert.ok(svg.includes('[data-theme="dark"] .b28-chart-text-good'));
  assert.equal((svg.match(/health-count-text/g) || []).length, 4);
  // Count text par puranay chamkeelay bar rang nahi hain.
  for (const bright of ['#10b981', '#f59e0b', '#ef4444', '#64748b']) {
    assert.ok(!svg.includes(`font-weight="800" fill="${bright}"`), bright);
  }
  const churnSvg = renderChurnRiskGaugeSvg(calculateChurnRiskAnalysis(healthState(), REF));
  assert.ok(churnSvg.includes('<style>'));
  assert.equal((churnSvg.match(/churn-count-text/g) || []).length, 3);
  assert.ok(!read('dashboard.css').includes('b28-chart-text'));
});

test('B28 fix4: health bar min width kul 400 se bahar nahi (97/1/1/1)', () => {
  const svg = renderCustomerHealthSvg({
    totalTracked: 100,
    goodStanding: { count: 97, percent: 97, totalDue: 0 },
    watchlist: { count: 1, percent: 1, totalDue: 100 },
    delinquent: { count: 1, percent: 1, totalDue: 100 },
    offline: { count: 1, percent: 1, totalDue: 100 }
  });
  const segments = [...svg.matchAll(/<rect x="([\d.]+)" y="24" width="([\d.]+)" height="22" fill="(?!var\()/g)]
    .map((match) => ({ x: Number(match[1]), width: Number(match[2]) }));
  assert.equal(segments.length, 4);
  const totalWidth = segments.reduce((sum, seg) => sum + seg.width, 0);
  assert.ok(totalWidth <= 400, `total ${totalWidth}`);
  assert.ok(segments.every((seg) => seg.width >= 6));
  assert.ok(segments[3].x + segments[3].width <= 430);
});
