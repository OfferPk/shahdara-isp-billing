// Batch26 Dashboard (Chief, 2026-12-30): archived canonical ek
// sach, Today sub-line shared builder, handover-baad reversal
// doosray ki cash nahi khata, Health dedupe/canonical/manual
// labelled, closing future cumulative se bahar, Urdu oldest
// label saaf. Pattern-fake sirf — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDashboard, isArchivedCustomer, monthPendingCents,
  todayCollectionBreakdown, buildMonthlyClosingSnapshot
} from '../core.js';
import {
  calculateCustomerHealthBreakdown, calculateDashboardKpis,
  calculateDuesBridge, calculateMonthBridge
} from '../dashboard.js';
import { duesBreakdown, monthlyClosingReport, installPendingDashboardHtml } from '../dashboard-install-pending.js';
import { calculateCashInHand, renderDashboardCashInHand } from '../dashboard-cash-in-hand.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');
const storageOf = (handovers) => ({ getItem: () => JSON.stringify(handovers) });

test('B26 archived canonical: false zinda, true archived — KPI/bridge/breakdown ek sach', () => {
  for (const value of [false, 'false', ' FALSE ', 0, '0', '', null, undefined]) {
    assert.equal(isArchivedCustomer({ archived: value }), false, String(value));
  }
  for (const value of [true, 1, 'true', '1', 'yes', ' YES ']) {
    assert.equal(isArchivedCustomer({ archived: value }), true, String(value));
  }
  const state = {
    customers: [
      { id: 'fake-1', name: 'Pattern One', archived: 'false', serviceStatus: 'active',
        manualBaqaya: [], monthlyPurchaseCost: 500, monthlySellingAmount: 1500,
        bills: [{ month: '2026-12', dueAmount: 1500, payments: [] }] },
      { id: 'fake-2', name: 'Pattern Two', archived: 'true', serviceStatus: 'active',
        manualBaqaya: [], bills: [{ month: '2026-12', dueAmount: 900, payments: [] }] }
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
  const totals = calculateDashboard(state, REF);
  assert.deepEqual(
    [totals.totalCustomers, totals.archivedCustomers, totals.activeServiceCount, totals.totalDue],
    [1, 1, 1, 1500]);
  assert.equal(monthPendingCents(state, '2026-12').pendingCents, 150000);
  assert.equal(calculateDuesBridge(state, REF).kpiCents, 150000);
  const breakdown = duesBreakdown(state, REF);
  assert.deepEqual([breakdown.thisMonthCents, breakdown.oldTotalCents], [150000, 150000]);
  const kpis = calculateDashboardKpis(state, REF);
  assert.deepEqual([kpis.totalCustomers, kpis.totalCurrentMonthBills, kpis.unpaidBillsCount], [1, 1, 1]);
  const bridge = calculateMonthBridge(state, '2026-12');
  assert.deepEqual([bridge.kpiBilledCents, bridge.archivedBilledCents, bridge.reportsBilledCents],
    [240000, 90000, 150000]);
  const snapshot = buildMonthlyClosingSnapshot(state, '2026-12', REF);
  assert.deepEqual([snapshot.totalCustomers, snapshot.archivedCustomerCount, snapshot.pending],
    [1, 1, 1500]);
  const health = calculateCustomerHealthBreakdown(state, REF);
  assert.deepEqual([health.totalTracked, health.watchlist.count, health.watchlist.totalDue], [1, 1, 1500]);
  // app defaulters gintee bhi canonical par hai (wiring pin).
  assert.match(read('app.js'), /if \(isArchivedCustomer\(c\)\) continue;\s*\n\s*if \(totalOutstandingFigures/);
});

test('B26 Today sub-line: copy dugna nahi, cash+digital=headline, gintee asal', () => {
  const copy = { id: 'p-copy', amount: 500, date: '2026-12-30', method: 'Cash', paidBy: 'Saad' };
  const state = {
    customers: [
      { id: 'fake-1', name: 'Pattern One', archived: false, manualBaqaya: [],
        bills: [
          { month: '2026-12', dueAmount: 2000, payments: [copy,
            { id: 'p-digi', amount: 300, date: '2026-12-30', method: 'JazzCash' },
            { id: 'r1', amount: -200, date: '2026-12-30', method: 'Cash',
              reversalLink: { reversesPaymentId: 'p-copy', date: '2026-12-30' } },
            { id: 'bad', amount: -999, date: '2026-12-30', method: 'Cash' },
            { id: 'void', amount: 777, date: '2026-12-30', method: 'Cash', voided: true }
          ] },
          { month: '2026-12', dueAmount: 2000, payments: [{ ...copy }] },
          { month: '2026/12', dueAmount: 2000, payments: [{ ...copy }] }
        ] }
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
  const breakdown = todayCollectionBreakdown(state, '2026-12-30');
  // Asal: cash 500 - reversal 200 = 300, digital 300, kul 600, 3 receipts.
  assert.deepEqual(breakdown, { count: 3, cashCents: 30000, digitalCents: 30000, totalCents: 60000 });
  assert.equal(breakdown.cashCents + breakdown.digitalCents, breakdown.totalCents);
  assert.equal(calculateDashboard(state, REF).todayCollection, 600);
  assert.match(read('app.js'), /todayCollectionBreakdown\(state, todayKey\)/);
});

function handoverState() {
  return {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false, manualBaqaya: [],
      bills: [{ month: '2026-12', dueAmount: 2000, payments: [
        { id: 'p-saad', amount: 1000, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' },
        { id: 'p-nasir', amount: 1000, date: '2026-12-29', method: 'Cash', paidBy: 'Nasir' },
        { id: 'r-saad', amount: -1000, date: '2026-12-30', method: 'Cash', paidBy: 'Saad',
          reversalLink: { reversesPaymentId: 'p-saad', date: '2026-12-30' } }
      ] }]
    }],
    billing: [], expenses: [], monthlyClosings: []
  };
}

test('B26 cash All-Till: handover baad reversal doosray ki cash nahi khata, wapas-lena alag', () => {
  const summary = calculateCashInHand(handoverState(), REF, storageOf([
    { date: '2026-12-29', collectorName: 'All Physical Cash / General Till', expectedCash: 2000, countedCash: 1000 }
  ]));
  // Handed 1000 Saad wali thi; reversal wapas-lena hai, Nasir ke
  // 1000 haath mein baqi hain — purana hisaab 0 bolta tha.
  assert.deepEqual(
    [summary.amountCents, summary.count, summary.handedReversalRecoverCents, summary.olderUnhandedCents],
    [100000, 1, 100000, 100000]);
});

test('B26 cash Named: handover baad reversal doosray ki cash nahi khata, partial bhi saaf', () => {
  const named = calculateCashInHand(handoverState(), REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: 1000 }
  ]));
  assert.deepEqual([named.amountCents, named.count, named.handedReversalRecoverCents],
    [100000, 1, 100000]);

  // Partial handover 600: ghair-handed 400 reversal se kata,
  // handed 600 wapas-lena, Nasir achhoota.
  const partial = calculateCashInHand(handoverState(), REF, storageOf([
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1000, countedCash: 600 }
  ]));
  assert.deepEqual([partial.amountCents, partial.count, partial.handedReversalRecoverCents],
    [100000, 1, 60000]);

  // Bina handover purana qaida: reversal asal ko kata, Nasir baqi.
  const none = calculateCashInHand(handoverState(), REF, storageOf([]));
  assert.deepEqual([none.amountCents, none.count, none.handedReversalRecoverCents],
    [100000, 1, 0]);
});

test('B26 Health: duplicate dugna nahi, 2026/11 shamil, manual labelled', () => {
  const state = {
    customers: [
      { id: 'fake-1', name: 'Pattern One', archived: 'false', serviceStatus: 'active',
        manualBaqaya: [{ id: 'MBQ-1', amount: 700, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }],
        bills: [
          { month: '2026/11', dueAmount: 1500, payments: [] },
          { month: '2026-11', dueAmount: 1500, payments: [] },
          { month: '2026-12', dueAmount: 1500, payments: [] }
        ] },
      { id: 'fake-2', name: 'Pattern Two', archived: false, serviceStatus: 'active',
        manualBaqaya: [{ id: 'MBQ-2', amount: 400, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }],
        bills: [{ month: '2026-12', dueAmount: 1000, payments: [
          { id: 'p1', amount: 1000, date: '2026-12-05', method: 'Cash' }] }] },
      { id: 'fake-3', name: 'Pattern Three', archived: false, serviceStatus: 'offline',
        manualBaqaya: [], bills: [
          { month: '2026/11', dueAmount: 800, payments: [] },
          { month: '2026-11', dueAmount: 800, payments: [] }
        ] }
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
  const health = calculateCustomerHealthBreakdown(state, REF);
  assert.equal(health.totalTracked, 3);
  // fake-1: Nov ek dafa 1500 + Dec 1500 = bill 3000, manual 700.
  assert.deepEqual(
    [health.delinquent.count, health.delinquent.billDue, health.delinquent.manualDue, health.delinquent.totalDue],
    [1, 3000, 700, 3700]);
  // fake-2: bill saaf, sirf manual 400 — good nahi, watchlist.
  assert.deepEqual(
    [health.watchlist.count, health.watchlist.billDue, health.watchlist.manualDue, health.watchlist.totalDue],
    [1, 0, 400, 400]);
  assert.equal(health.goodStanding.count, 0);
  // fake-3 offline: 2026/11 ek dafa 800.
  assert.deepEqual([health.offline.count, health.offline.totalDue], [1, 800]);
  assert.equal(health.manualDueTotal, 1100);
  for (const b of [health.goodStanding, health.watchlist, health.delinquent, health.offline]) {
    assert.equal(b.totalDue, b.billDue + b.manualDue, b.category);
  }
});

test('B26 closing future snapshot cumulative nahi barhata, alag labelled', () => {
  const state = {
    customers: [], monthlyClosings: [
      { month: '2026-11', pending: 1000 },
      { month: '2026-12', pending: 500 },
      { month: '2027-02', pending: 9999 }
    ]
  };
  const report = monthlyClosingReport(state, null, REF);
  const future = report.rows.find((row) => row.month === '2027-02');
  assert.equal(future.future, true);
  assert.equal(future.cumulative, 1500);
  assert.equal(report.cumulativeTotal, 1500);
  const html = installPendingDashboardHtml({ state, lang: 'en', referenceDate: REF });
  assert.match(html, /Future month — not in cumulative/);
  const ur = installPendingDashboardHtml({ state, lang: 'ur', referenceDate: REF });
  assert.match(ur, /آنے والا مہینہ — مجموعے میں شامل نہیں/);
});

test('B26 cash oldest Urdu label saaf + recover satar, i18n keys source mein', () => {
  const els = {};
  const doc = { getElementById: (id) => (els[id] ??= { textContent: '', hidden: false }) };
  renderDashboardCashInHand(doc, {
    amountCents: 100000, count: 1, oldestDate: '2026-12-27', oldestAgeDays: 3,
    handedReversalRecoverCents: 100000
  });
  assert.match(els.cihCashLine.textContent, /Oldest 2026-12-27 · 3d in hand/);
  assert.match(els.cihCashLine.textContent, /Reversed after handover — recover PKR 1,000/);
  const cash = read('dashboard-cash-in-hand.js');
  for (const key of ['b26_cash_oldest', 'b26_cash_reversal_recover']) {
    assert.ok(cash.includes(key), key);
  }
  assert.ok(cash.includes('دن سے ہاتھ میں باقی'));
  assert.ok(read('dashboard-install-pending.js').includes('b26_closing_future'));
  // dashboard.css census achhooti.
  assert.ok(!read('dashboard.css').includes('b26-'));
});
