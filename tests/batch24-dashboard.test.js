// Batch24 Dashboard (Chief, 2026-12-30): copy receipt dedupe
// Today/bridge ek sach, settlement count canonical, cash reversal
// + archived closing ek pool, install over satar fee/zyada + aria.
// Pattern-fake sirf — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateDashboard, buildMonthlyClosingSnapshot } from '../core.js';
import { calculateMonthBridge, calculateDuesBridge, calculateDashboardKpis } from '../dashboard.js';
import { calculateDashboardTodayCard } from '../dashboard-today-card.js';
import {
  calculateDailyClosingSummary, calculateCollectorCashExpected, recordCashHandover
} from '../dashboard-daily-closing.js';
import { calculateCashInHand } from '../dashboard-cash-in-hand.js';
import { buildShopSummaries, pendingShopReceipts, canonicalShopKey } from '../shop-settlement.js';
import { installationPendingSummary, installPendingDashboardHtml } from '../dashboard-install-pending.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');
const emptyStorage = { getItem: () => '[]' };

function copyState() {
  const copy = { id: 'p-copy', amount: 500, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' };
  return {
    customers: [
      {
        id: 'fake-1', name: 'Pattern One', archived: false, manualBaqaya: [],
        bills: [
          { id: 'b1', month: '2026-12', dueAmount: 2000, dueDate: '2026-12-29', payments: [copy] },
          { id: 'b2', month: '2026-12', dueAmount: 2000, dueDate: '2026-12-29', payments: [{ ...copy }] },
          { id: 'b3', month: '2026/12', dueAmount: 2000, payments: [{ ...copy }] }
        ]
      },
      {
        id: 'fake-2', name: 'Pattern Two', archived: true, manualBaqaya: [],
        bills: [{ month: '2026-12', dueAmount: 700, payments: [
          { id: 'p-arch', amount: 700, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' }
        ] }]
      }
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
}

test('B24 copy receipt: Today/core/bridge/closing/cash ek sach, dugna nahi', () => {
  const state = copyState();
  // Asal wasooli 500 + archived 700 = 1200 har jagah ek dafa.
  assert.equal(calculateDashboard(state, REF).todayCollection, 1200);
  assert.equal(calculateDashboard(state, REF).totalDue, 1500);
  const snapshot = buildMonthlyClosingSnapshot(state, '2026-12', REF);
  assert.equal(snapshot.collection, 1200);
  assert.equal(snapshot.paymentCount, 2);
  assert.equal(snapshot.billedAmount, 2700);

  // Today card archived nahi gintaa (purana qaida): sirf 500.
  const today = calculateDashboardTodayCard(state, REF);
  assert.deepEqual(
    [today.todayCollectedCents, today.todayPaymentCount, today.duesDueTodayCents, today.duesDueTodayCount],
    [50000, 1, 150000, 1]);

  const bridge = calculateMonthBridge(state, '2026-12');
  assert.deepEqual(
    [bridge.kpiCents, bridge.reportsCents, bridge.otherBillMonthCents,
      bridge.archivedCents, bridge.otherDateCents],
    [120000, 50000, 0, 70000, 0]);
  assert.equal(bridge.reportsCents,
    bridge.kpiCents - bridge.otherBillMonthCents - bridge.archivedCents + bridge.otherDateCents);
  assert.deepEqual(
    [bridge.kpiBilledCents, bridge.reportsBilledCents, bridge.archivedBilledCents, bridge.duplicateBilledCents],
    [270000, 200000, 70000, 400000]);
  assert.equal(bridge.reportsBilledCents, bridge.kpiBilledCents - bridge.archivedBilledCents);

  const dues = calculateDuesBridge(state, REF);
  assert.equal(dues.kpiCents, 150000);
  assert.equal(dues.listCents, 150000);
  assert.equal(dues.differenceCents, 0);

  const closing = calculateDailyClosingSummary(state, REF);
  assert.deepEqual([closing.todayCollected, closing.todayCount, closing.cashCollected], [500, 1, 500]); // archived closing collections mein nahi, cash pool mein hai
  const cash = calculateCashInHand(state, REF, emptyStorage);
  assert.deepEqual([cash.amountCents, cash.count, cash.todayUnhandedCents], [120000, 2, 120000]);

  // Alag id wali asal adaigi aur wahi id alag rakam dono gintii hain.
  const distinct = copyState();
  distinct.customers[0].bills[1].payments = [{ id: 'p-other', amount: 500, date: '2026-12-29', method: 'Cash' }];
  distinct.customers[0].bills[2].payments = [{ id: 'p-copy', amount: 300, date: '2026-12-29', method: 'Cash' }];
  assert.equal(calculateDashboard(distinct, REF).todayCollection, 2000);
  assert.equal(calculateMonthBridge(distinct, '2026-12').kpiCents, 200000);
});

test('B24 settlement count canonical: KPI bill ginti + collector + shop ek', () => {
  const state = copyState();
  const kpis = calculateDashboardKpis(state, REF);
  // Duplicate Dec teen satar, archived bahar: ek bill, partial.
  assert.deepEqual(
    [kpis.totalCurrentMonthBills, kpis.paidBillsCount, kpis.partialBillsCount,
      kpis.unpaidBillsCount, kpis.unpricedBillsCount],
    [1, 0, 1, 0, 0]);

  // Collector naam ki shaklein ek settlement satar.
  const collectorState = {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false,
      bills: [{ month: '2026-12', dueAmount: 3000, payments: [
        { id: 'p1', amount: 1000, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' },
        { id: 'p2', amount: 500, date: '2026-12-29', method: 'cash', paidBy: ' saad ' },
        { id: 'p3', amount: 300, date: '2026-12-29', method: 'CASH', paidBy: 'SAAD' }
      ] }]
    }],
    billing: [], expenses: []
  };
  const closing = calculateDailyClosingSummary(collectorState, REF);
  assert.equal(closing.collectors.length, 1);
  assert.deepEqual([closing.collectors[0].amount, closing.collectors[0].count], [1800, 3]);
  assert.equal(closing.methods.length, 1);
  assert.deepEqual([closing.methods[0].amount, closing.methods[0].count], [1800, 3]);
  const expected = calculateCollectorCashExpected(collectorState, '2026-12-29', ' sAaD ');
  assert.deepEqual([expected.expectedCash, expected.receiptCount], [1800, 3]);
  assert.equal(expected.availableCollectors.filter((n) => n.toLowerCase() === 'saad').length, 1);

  // Handover correction canonical naam par ek hi record.
  const store = { data: null, getItem() { return this.data; }, setItem(k, v) { this.data = v; } };
  assert.equal(recordCashHandover(
    { date: '2026-12-29', collectorName: 'Saad', expectedCash: 1800, countedCash: 1800 }, store).success, true);
  const refused = recordCashHandover(
    { date: '2026-12-29', collectorName: ' SAAD ', expectedCash: 1800, countedCash: 1700 }, store);
  assert.equal(refused.success, false);
  assert.equal(refused.requiresCorrectionReason, true);
  assert.equal(recordCashHandover(
    { date: '2026-12-29', collectorName: 'SAAD', expectedCash: 1800, countedCash: 1700, correctionReason: 'Pattern correction' },
    store).success, true);
  assert.equal(JSON.parse(store.data).length, 1);
  assert.equal(JSON.parse(store.data)[0].countedCash, 1700);

  // Shop settlement: case/space shaklein + record ek shop.
  const shopState = { customers: [{ id: 'fake-1', bills: [{ month: '2026-12', payments: [
    { id: 's1', amount: 1000, date: '2026-12-29', method: 'Cash at Ali shop' },
    { id: 's2', amount: 500, date: '2026-12-29', method: 'Cash at ALI shop' },
    { id: 's3', amount: 300, date: '2026-12-29', method: 'Cash at  ali  shop' }
  ] }] }] };
  const summaries = buildShopSummaries(shopState, [{ shop: 'ali shop', date: '2026-12-28' }], REF);
  assert.equal(summaries.length, 1);
  assert.deepEqual(
    [summaries[0].shop, summaries[0].totalCollected, summaries[0].receiptCount,
      summaries[0].unsettledReceiptCount, summaries[0].lastHandoverDate],
    ['Ali Shop', 1800, 3, 3, '2026-12-28']);
  assert.equal(pendingShopReceipts(shopState, 'ALI SHOP').length, 3);
  assert.equal(canonicalShopKey(' ali  SHOP '), canonicalShopKey('Ali Shop'));
});

test('B24 cash reversal + archived closing ek pool, kharab negative bahar', () => {
  const state = {
    customers: [
      {
        id: 'fake-1', name: 'Pattern One', archived: false, manualBaqaya: [],
        bills: [{ month: '2026-12', dueAmount: 2000, payments: [
          { id: 'p1', amount: 1000, date: '2026-12-28', method: 'Cash', paidBy: 'Saad' },
          { id: 'r1', amount: -400, date: '2026-12-29', method: 'Cash', paidBy: 'SAAD',
            reversalLink: { reversesPaymentId: 'p1', date: '2026-12-29' } },
          { id: 'bad', amount: -999, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' }
        ] }]
      },
      {
        id: 'fake-2', name: 'Pattern Two', archived: true, manualBaqaya: [],
        bills: [{ month: '2026-12', dueAmount: 700, payments: [
          { id: 'p2', amount: 700, date: '2026-12-29', method: 'cash', paidBy: ' saad ' }
        ] }]
      }
    ],
    billing: [], expenses: [], monthlyClosings: []
  };
  // Aaj: sirf reversal -400 net (archived 700 Today mein nahi,
  // purana qaida); archived cash neeche cash pool mein hai.
  const closing = calculateDailyClosingSummary(state, REF);
  assert.deepEqual([closing.todayCollected, closing.todayCount, closing.cashCollected], [-400, 0, -400]);
  assert.equal(closing.collectors.length, 1);
  assert.deepEqual([closing.collectors[0].amount, closing.collectors[0].count], [-400, 0]);
  assert.equal(closing.receipts.find((r) => r.id === 'r1').isReversal, true);
  assert.equal(calculateDashboardTodayCard(state, REF).todayCollectedCents, -40000);
  const expected = calculateCollectorCashExpected(state, '2026-12-29', 'Saad');
  assert.deepEqual([expected.expectedCash, expected.receiptCount], [-400, 0]);

  // Pool: 1000 - 400 reversal + archived 700 = 1300 haath mein.
  const cash = calculateCashInHand(state, REF, emptyStorage);
  assert.deepEqual(
    [cash.amountCents, cash.count, cash.todayUnhandedCents, cash.olderUnhandedCents, cash.oldestDate],
    [130000, 2, 70000, 60000, '2026-12-28']);

  // Digital reversal cash pool nahi chhoota; reversal had asal rakam tak.
  const digital = structuredClone(state);
  digital.customers[0].bills[0].payments[1].method = 'JazzCash';
  assert.equal(calculateCashInHand(digital, REF, emptyStorage).amountCents, 170000);
  const overReversal = structuredClone(state);
  overReversal.customers[0].bills[0].payments[1].amount = -5000;
  assert.equal(calculateCashInHand(overReversal, REF, emptyStorage).amountCents, 70000);
});

test('B24 install over satar fee/zyada + aria naam EN+UR', () => {
  const customers = [{
    id: 'fake-1', name: 'Pattern One', nameUrdu: 'پیٹرن ون', customerNumber: 102,
    mohalla: 'Pattern Mohalla', archived: false,
    connectionFee: 20000, connectionFeeCollected: 25000, bills: [], manualBaqaya: []
  }];
  const summary = installationPendingSummary(customers);
  assert.deepEqual([summary.overCount, summary.overTotal, summary.pendingTotal], [1, 5000, 0]);

  const en = installPendingDashboardHtml({ state: { customers, monthlyClosings: [] }, lang: 'en', referenceDate: REF });
  assert.match(en, /b24-install-over/);
  assert.match(en, /Fee PKR 20,000 · Diye hue PKR 25,000 · Fee se zyada PKR 5,000/);
  for (const label of [
    '#102 Pattern One · پیٹرن ون ki installation edit karein',
    '#102 Pattern One · پیٹرن ون ka installation baqaya',
    '#102 Pattern One · پیٹرن ون ke diye hue installation paisay',
    '#102 Pattern One · پیٹرن ون ki installation save karein',
    '#102 Pattern One · پیٹرن ون ki installation clear karein'
  ]) assert.ok(en.includes(`aria-label="${label}"`), label);

  const ur = installPendingDashboardHtml({ state: { customers, monthlyClosings: [] }, lang: 'ur', referenceDate: REF });
  assert.match(ur, /فیس PKR 20,000 · دیے ہوئے PKR 25,000 · فیس سے زیادہ PKR 5,000/);
  assert.ok(ur.includes('aria-label="#102 Pattern One · پیٹرن ون کی انسٹالیشن محفوظ کریں"'));
});

test('B24 parity: normal ledger par accounting figures achhootay', () => {
  const state = {
    customers: [
      { id: 'fake-1', name: 'Pattern One', archived: false, manualBaqaya: [],
        connectionFee: 20000, connectionFeeCollected: 20000,
        bills: [{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-29', payments: [
          { id: 'p1', amount: 2000, date: '2026-12-29', method: 'Cash', paidBy: 'Saad' }] }] },
      { id: 'fake-2', name: 'Pattern Two', archived: false, manualBaqaya: [],
        bills: [{ month: '2026-12', dueAmount: 1500, dueDate: '2026-12-10', payments: [
          { id: 'p2', amount: 500, date: '2026-12-20', method: 'JazzCash' }] }] }
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
  const totals = calculateDashboard(state, REF);
  assert.deepEqual([totals.todayCollection, totals.totalDue, totals.totalCollection], [2000, 1000, 2500]);
  const bridge = calculateMonthBridge(state, '2026-12');
  assert.deepEqual([bridge.kpiCents, bridge.reportsCents, bridge.differenceCents], [250000, 250000, 0]);
  assert.deepEqual([bridge.kpiBilledCents, bridge.reportsBilledCents, bridge.duplicateBilledCents], [350000, 350000, 0]);
  const dues = calculateDuesBridge(state, REF);
  assert.deepEqual([dues.kpiCents, dues.listCents, dues.differenceCents], [100000, 100000, 0]);
  const kpis = calculateDashboardKpis(state, REF);
  assert.deepEqual([kpis.totalCurrentMonthBills, kpis.paidBillsCount, kpis.partialBillsCount], [2, 1, 1]);
  const closing = calculateDailyClosingSummary(state, REF);
  assert.deepEqual([closing.todayCollected, closing.todayCount, closing.cashCollected, closing.digitalCollected],
    [2000, 1, 2000, 0]);
  const cash = calculateCashInHand(state, REF, emptyStorage);
  assert.deepEqual([cash.amountCents, cash.count], [200000, 1]);
  const install = installationPendingSummary(state.customers);
  assert.deepEqual([install.overCount, install.overTotal, install.clearCount], [0, 0, 1]);
});

test('B24 wiring pins: dashboard.css achhooti, i18n keys source mein', () => {
  assert.ok(!read('dashboard.css').includes('b24-'));
  const install = read('dashboard-install-pending.js');
  for (const key of ['b24_install_over', 'b24_install_edit_aria', 'b24_install_save_aria',
    'b24_install_clear_aria', 'b24_install_pending_aria', 'b24_install_paid_aria']) {
    assert.ok(install.includes(key), key);
  }
});
