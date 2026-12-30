// Batch27 Dashboard (Chief, 2026-12-30): health drill-down
// id-set, payment ek definition, churn ek definition,
// installation unknown card satar. Pattern-fake sirf — asal
// customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDashboard, buildMonthlyClosingSnapshot, todayCollectionBreakdown,
  canonicalPaymentDate, paymentCopyKey
} from '../core.js';
import {
  calculateCustomerHealthBreakdown, calculateDashboardKpis, calculateMonthBridge,
  calculatePaymentMethodBreakdown, calculateChurnRiskAnalysis,
  healthBucketCustomerIds, filterCustomersByHealthBucket,
  setActiveHealthRosterFilter, activeHealthRosterFilter, clearActiveHealthRosterFilter,
  canonicalPaymentMethodName, readLedgerPayments
} from '../dashboard.js';
import { methodLegendRows, renderPaymentMethodSvg, calculateAreaCollectionHeatmap } from '../dashboard-charts.js';
import { duesBreakdown, installationUnknownCardText } from '../dashboard-install-pending.js';
import { buildRecentPayments } from '../recent-payments.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-30T12:00:00+05:00');

function healthState() {
  const cust = (id, name, bills, extra = {}) => ({
    id, name, archived: false, serviceStatus: 'active', manualBaqaya: [], bills, ...extra
  });
  return {
    customers: [
      // A watch: sirf Dec unpaid.
      cust('fake-a', 'Pattern A', [{ month: '2026-12', dueAmount: 1500, payments: [] }]),
      // B/C delinquent: Nov + Dec unpaid.
      cust('fake-b', 'Pattern B', [
        { month: '2026-11', dueAmount: 1500, payments: [] },
        { month: '2026-12', dueAmount: 1500, payments: [] }
      ]),
      cust('fake-c', 'Pattern C', [
        { month: '2026-11', dueAmount: 1000, payments: [] },
        { month: '2026-12', dueAmount: 1000, payments: [] }
      ]),
      // D good: Dec paid.
      cust('fake-d', 'Pattern D', [{ month: '2026-12', dueAmount: 1500, payments: [
        { id: 'p-d', amount: 1500, date: '2026-12-05', method: 'Cash' }] }]),
      // E offline.
      cust('fake-e', 'Pattern E', [{ month: '2026-12', dueAmount: 800, payments: [] }],
        { serviceStatus: 'offline' })
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
}

test('B27 health drill-down: har list bucket ids ke barabar, chaaron category ek raasta', () => {
  const state = healthState();
  const health = calculateCustomerHealthBreakdown(state, REF);
  assert.deepEqual(healthBucketCustomerIds(health, 'watchlist'), ['fake-a']);
  assert.deepEqual(healthBucketCustomerIds(health, 'delinquent'), ['fake-b', 'fake-c']);
  assert.deepEqual(healthBucketCustomerIds(health, 'goodStanding'), ['fake-d']);
  assert.deepEqual(healthBucketCustomerIds(health, 'offline'), ['fake-e']);
  for (const category of ['goodStanding', 'watchlist', 'delinquent', 'offline']) {
    const list = filterCustomersByHealthBucket(state.customers, health, category);
    assert.deepEqual(list.map((c) => c.id), health[category].customerIds, category);
    assert.equal(list.length, health[category].count, category);
  }
  // Stale filter ki jagah id-set hai: roster ulta tartib mein ho
  // ya darmiyan ghair-bucket customer hon, list phir bhi bucket.
  const shuffled = [...state.customers].reverse();
  assert.deepEqual(
    filterCustomersByHealthBucket(shuffled, health, 'delinquent').map((c) => c.id).sort(),
    ['fake-b', 'fake-c']);
  assert.deepEqual(healthBucketCustomerIds(health, 'unknown-category'), []);
  // Tap wala set mehfooz, naya tap badal deta hai.
  setActiveHealthRosterFilter('watchlist', health);
  assert.deepEqual(activeHealthRosterFilter(), { category: 'watchlist', customerIds: ['fake-a'] });
  setActiveHealthRosterFilter('delinquent', health);
  assert.deepEqual(activeHealthRosterFilter().customerIds, ['fake-b', 'fake-c']);
  clearActiveHealthRosterFilter();
  assert.equal(activeHealthRosterFilter(), null);
});

test('B27 health wiring: app stale reset + id-set, button i18n keys', () => {
  const app = read('app.js');
  const start = app.indexOf('onFilterHealth: (category, healthData)');
  const handler = app.slice(start, app.indexOf('setupChurnRiskModal', start));
  for (const pin of [
    "healthData?.[category]?.customerIds",
    "$('#customerListSearch').value = ''",
    "$('#globalCustomerSearch').value = ''",
    "customerAreaFilter = 'all'",
    "selectedServiceFilter = 'all'",
    "selectedBillingFilter = 'all'",
    'selectedBillingMonth = monthsForHistory()[0]',
    "customerRosterPill = 'all'",
    'idSet.has(String(rowId))'
  ]) {
    assert.ok(handler.includes(pin), pin);
  }
  // Purana andaza raasta gaya: pill click / pehla naam search nahi.
  assert.ok(!handler.includes('data-customer-billing-filter'));
  assert.ok(!handler.includes('openCustomerListSearch(cust.name)'));
  const index = read('index.html');
  for (const key of ['b27_health_good', 'b27_health_watch', 'b27_health_overdue', 'b27_health_offline',
    'b27_health_good_title', 'b27_health_watch_title', 'b27_health_overdue_title', 'b27_health_offline_title']) {
    assert.ok(index.includes(`data-i18n="${key}"`) || index.includes(`data-i18n-title="${key}"`), key);
  }
  assert.ok(read('dashboard.js').includes('setActiveHealthRosterFilter(category, healthData)'));
});

function paymentState() {
  const copy = { id: 'p-2000', amount: 2000, date: '2026-12-30', method: 'Cash' };
  return {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false, serviceStatus: 'active',
      manualBaqaya: [], mohalla: 'Pattern Area',
      bills: [
        { month: '2026-12', dueAmount: 5000, payments: [
          copy,
          { id: 'p-void', amount: 1500, date: '2026-12-30', method: 'Cash', voided: 'yes' },
          { id: 'p-slash', amount: 1000, date: '2026/12/30', method: 'cash' }
        ] },
        // Duplicate bill satar par copy receipt.
        { month: '2026-12', dueAmount: 5000, payments: [{ ...copy, date: '2026/12/30' }] }
      ]
    }],
    expenses: [], monthlyClosings: [], billing: []
  };
}

test('B27 payment ek sach: 2000 cash + copy + 1500 voided yes + 1000 slash = sab 3000', () => {
  const state = paymentState();
  assert.equal(canonicalPaymentDate('2026/12/30'), '2026-12-30');
  assert.equal(canonicalPaymentDate('2026.12.30'), '2026-12-30');
  assert.equal(canonicalPaymentDate('2026-02-31'), null);
  assert.equal(paymentCopyKey({ id: 'x', amount: 2000, date: '2026/12/30' }),
    paymentCopyKey({ id: 'x', amount: '2000', date: '2026-12-30' }));
  assert.equal(canonicalPaymentMethodName('cash'), 'Cash');
  assert.equal(canonicalPaymentMethodName(' CASH '), 'Cash');
  assert.equal(readLedgerPayments(state).length, 2);

  // KPI Month + closing ek sach.
  assert.equal(calculateDashboardKpis(state, REF).currentMonthCollection, 3000);
  assert.equal(buildMonthlyClosingSnapshot(state, '2026-12', REF).collection, 3000);
  // Bridge.
  assert.equal(calculateMonthBridge(state, '2026-12').kpiCents, 300000);
  // Today headline + sub-line.
  assert.equal(calculateDashboard(state, REF).todayCollection, 3000);
  assert.deepEqual(todayCollectionBreakdown(state, '2026-12-30'),
    { count: 2, cashCents: 300000, digitalCents: 0, totalCents: 300000 });
  // Method breakdown: Cash/cash ek satar, kul 3000.
  const methods = calculatePaymentMethodBreakdown(state, REF, { period: 'currentMonth' });
  assert.equal(methods.totalAmount, 3000);
  assert.equal(methods.totalCount, 2);
  assert.deepEqual(methods.methods.map((m) => [m.method, m.amount, m.count, m.percent]),
    [['Cash', 3000, 2, 100]]);
  assert.equal(methods.cashTotal, 3000);
  assert.equal(methods.cashPercent + methods.digitalPercent, 100);
  // Recent bhi wahi sach.
  const recent = buildRecentPayments(state, 10);
  assert.equal(recent.reduce((sum, row) => sum + row.amount, 0), 3000);
  assert.equal(recent.length, 2);
  // Heatmap wasooli bhi wahi.
  const heatmap = calculateAreaCollectionHeatmap(state, REF);
  assert.equal(heatmap.summary.totalCollected, 3000);
});

test('B27 method percent jama 100, legend 5 se zyada Other satar', () => {
  const mk = (id, method, amount) => ({
    id, name: `Pattern ${id}`, archived: false, manualBaqaya: [],
    bills: [{ month: '2026-12', dueAmount: amount, payments: [
      { id: `p-${id}`, amount, date: '2026-12-10', method }] }]
  });
  const thirds = {
    customers: [mk('a', 'Cash', 1000), mk('b', 'JazzCash', 1000), mk('c', 'Easypaisa', 1000)],
    expenses: [], monthlyClosings: [], billing: []
  };
  const breakdown = calculatePaymentMethodBreakdown(thirds, REF, { period: 'currentMonth' });
  assert.equal(breakdown.methods.reduce((sum, m) => sum + m.percent, 0), 100);

  const many = {
    customers: [
      mk('a', 'Cash', 5000), mk('b', 'JazzCash', 4000), mk('c', 'Easypaisa', 3000),
      mk('d', 'Raast', 2000), mk('e', 'NayaPay', 1000), mk('f', 'Bank Transfer', 500),
      mk('g', 'Cash at Hassan shop', 500)
    ],
    expenses: [], monthlyClosings: [], billing: []
  };
  const manyBreakdown = calculatePaymentMethodBreakdown(many, REF, { period: 'currentMonth' });
  assert.equal(manyBreakdown.methods.length, 7);
  const legend = methodLegendRows(manyBreakdown.methods);
  assert.equal(legend.length, 5);
  assert.equal(legend[4].method, 'Other');
  assert.equal(legend.reduce((sum, m) => sum + m.amount, 0), manyBreakdown.totalAmount);
  assert.equal(legend.reduce((sum, m) => sum + m.percent, 0), 100);
  assert.equal(legend[4].amount, 2000);
  assert.equal(legend[4].count, 3);
  const svg = renderPaymentMethodSvg(manyBreakdown);
  assert.match(svg, />Other<\/text>/);
  assert.equal((svg.match(/method-legend-row/g) || []).length, 5);
});

test('B27 churn ek definition: Nov duplicate 2000 + 2026/10 3000 + manual 5000 = 10000', () => {
  const state = {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false, serviceStatus: 'active',
      packageSpeed: '15Mbps',
      manualBaqaya: [{ id: 'MBQ-1', amount: 5000, date: '2026-09-01', createdAt: '2026-09-01T00:00:00.000Z' }],
      bills: [
        { month: '2026-11', dueAmount: 2000, payments: [] },
        { month: '2026-11', dueAmount: 2000, payments: [] },
        { month: '2026/10', dueAmount: 3000, payments: [] }
      ]
    }, {
      // Latest payment: voided/future receipt latest nahi banti,
      // slash tareekh asal din hai.
      id: 'fake-2', name: 'Pattern Two', archived: false, serviceStatus: 'active',
      packageSpeed: '15Mbps', manualBaqaya: [],
      bills: [
        { month: '2026-11', dueAmount: 1000, payments: [] },
        { month: '2026-12', dueAmount: 1000, payments: [
          { id: 'p-real', amount: 1000, date: '2026/12/20', method: 'Cash' },
          { id: 'p-void', amount: 100, date: '2026-12-25', method: 'Cash', voided: 'yes' },
          { id: 'p-future', amount: 100, date: '2027-01-15', method: 'Cash' }
        ] }
      ]
    }],
    expenses: [], monthlyClosings: [], billing: []
  };
  const churn = calculateChurnRiskAnalysis(state, REF);
  const row = churn.topAtRiskCustomers.find((c) => c.id === 'fake-1');
  assert.ok(row);
  assert.equal(row.totalDue, 10000);
  assert.equal(row.billDue, 5000);
  assert.equal(row.manualDue, 5000);
  assert.equal(row.unpaidBillsCount, 2);
  assert.equal(row.latestPaymentDate, null);
  const latestRow = churn.topAtRiskCustomers.find((c) => c.id === 'fake-2');
  assert.equal(latestRow.latestPaymentDate, '2026-12-20');
  // Health aur Total Dues barabar.
  const health = calculateCustomerHealthBreakdown(state, REF);
  assert.equal(health.delinquent.totalDue, 10000);
  // Total Dues churn ke jama ke barabar hai (fake-1 10000 +
  // fake-2 ka churn totalDue, allocation ek sach).
  assert.equal(calculateDashboard(state, REF).totalDue, 10000 + latestRow.totalDue);
  // Modal drill-down id par, naam par nahi.
  const dashboard = read('dashboard.js');
  const modal = dashboard.slice(dashboard.indexOf('export function setupChurnRiskModal'));
  assert.ok(modal.includes('data-filter-customer="${escapeXml(cust.id)}"'));
  assert.ok(modal.includes('churnRiskLatest.onFilterCustomer(customerId)'));
});

test('B27 installation unknown card satar: wazahat, kul na badlay, 0 par pehle jaisi', () => {
  const base = {
    customers: [{
      id: 'fake-1', name: 'Pattern One', archived: false, manualBaqaya: [],
      connectionFee: 8000, connectionFeeCollected: null,
      bills: [{ month: '2026-12', dueAmount: 1500, payments: [] }]
    }],
    expenses: [], monthlyClosings: [], billing: []
  };
  const bd = duesBreakdown(base, REF);
  assert.equal(bd.installationUnknownCount, 1);
  assert.equal(bd.installationPendingCents, 0);
  assert.equal(bd.grandTotalCents, bd.oldTotalCents);
  assert.equal(installationUnknownCardText(1, 'en'),
    '1 installation record missing — not in total');
  assert.equal(installationUnknownCardText(2, 'ur'),
    '2 انسٹالیشن کا ریکارڈ نہیں — کل میں شامل نہیں');
  assert.equal(installationUnknownCardText(0, 'en'), '');
  assert.equal(installationUnknownCardText(0, 'ur'), '');
  // Card satar app mein hai, kul wahi, 360px wrap module-inject.
  const app = read('app.js');
  assert.ok(app.includes("t('b27_install_unknown_card'"));
  assert.ok(app.includes('bd.grandTotalCents <= 0 && !(bd.installationUnknownCount > 0)'));
  const install = read('dashboard-install-pending.js');
  assert.ok(install.includes('#kpiDuesBreakdownSub{white-space:normal'));
  assert.ok(install.includes('overflow-wrap:anywhere'));
  // dashboard.css census achhooti.
  assert.ok(!read('dashboard.css').includes('b27-'));
});
