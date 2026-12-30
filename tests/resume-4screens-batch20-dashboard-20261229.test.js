// Batch20 Dashboard slot (2026-12-29): latest-args refs for the
// once-wired briefing/health/area/churn setups, drill-down landing
// on the real #customerListSearch, Recent Payments whole-ledger
// counts (25-row pool cap kept), home-today 99%-cap display rate +
// one dues definition for the amount/count pair.
// Pattern-fake only — no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, saveBillMonth, addPayment } from '../core.js';
import {
  setupDashboardBriefingModal, setupCustomerHealthActions,
  setupAreaDrilldownModal, setupChurnRiskModal
} from '../dashboard.js';
import { buildRecentPaymentsCard, filterRecentPayments } from '../recent-payments.js';
import {
  calculateHomeTodaySummary, generateOwnerDailySummaryWhatsAppText,
  renderHomeTodaySummary
} from '../home-today.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-15T12:00:00+05:00');

// Fake element: records every listener so wiring-once is countable.
function fakeEl(extra = {}) {
  const el = {
    dataset: {},
    listeners: [],
    addEventListener(event, fn) { el.listeners.push({ event, fn }); },
    click() { for (const l of el.listeners.filter((x) => x.event === 'click')) l.fn({ target: el }); },
    ...extra
  };
  return el;
}
function withDocument(elements, fn) {
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  globalThis.document = {
    getElementById: (id) => elements[id] ?? null,
    querySelectorAll: (sel) => elements.__query?.[sel] ?? []
  };
  return Promise.resolve()
    .then(fn)
    .finally(() => { globalThis.document = origDoc; globalThis.window = origWin; });
}
function delinquentState() {
  let state = createInitialState(['Delinq Pattern']);
  state.customers[0].area = 'Pattern Mohalla';
  state.customers[0].serviceStatus = 'active';
  state = saveBillMonth(state, state.customers[0].id, { month: '2026-11', dueAmount: 1000, status: 'pending' }, REF);
  state = saveBillMonth(state, state.customers[0].id, { month: '2026-12', dueAmount: 1000, status: 'pending' }, REF);
  return state;
}

// ---------- Fix 1: latest-args refs, wiring once ----------

test('Batch20 D1: briefing modal wired once, opens/copies/shares the LATEST render', async () => {
  const els = {
    dashboardBriefingModal: fakeEl({ showModal() {}, close() {} }),
    dashboardBriefingSlipContent: fakeEl(),
    quickActionExecutiveBriefing: fakeEl(),
    dashboardBriefingModalCloseBtn: fakeEl(),
    dashboardBriefingPrintBtn: fakeEl(),
    dashboardBriefingCopyBtn: fakeEl(),
    dashboardBriefingWhatsappBtn: fakeEl()
  };
  let copiedA = null; let copiedB = null; let toastB = null; let waUrl = null;
  await withDocument(els, async () => {
    globalThis.window = { print() {}, open: (url) => { waUrl = url; } };
    const stateA = createInitialState(['Pattern A']);
    const stateB = createInitialState(['Pattern B1', 'Pattern B2']);
    setupDashboardBriefingModal(stateA, new Date('2026-10-15T12:00:00+05:00'), {
      clipboard: { writeText: async (t) => { copiedA = t; } }
    });
    setupDashboardBriefingModal(stateB, new Date('2026-11-15T12:00:00+05:00'), {
      onToast: (m) => { toastB = m; },
      clipboard: { writeText: async (t) => { copiedB = t; } }
    });
    // Wiring exactly once per element despite two renders.
    for (const [id, el] of Object.entries(els)) {
      assert.equal(el.listeners.length, id === 'dashboardBriefingSlipContent' ? 0 : 1, id);
    }
    els.quickActionExecutiveBriefing.click();
    assert.ok(els.dashboardBriefingSlipContent.innerHTML.includes('Billing Month: <strong>2026-11</strong>'));
    assert.ok(els.dashboardBriefingSlipContent.innerHTML.includes('Total Profiles:</span> <strong>2</strong>'));
    await els.dashboardBriefingCopyBtn.listeners[0].fn();
    assert.equal(copiedA, null, 'stale clipboard never used');
    assert.ok(copiedB.includes('Month: 2026-11'));
    assert.ok(copiedB.includes('Total Profiles: 2'));
    assert.equal(toastB, 'Briefing text copied to clipboard!');
    els.dashboardBriefingWhatsappBtn.click();
    assert.ok(decodeURIComponent(waUrl).includes('Month: 2026-11'));
    assert.ok(decodeURIComponent(waUrl).includes('Total Profiles: 2'));
  });
});

test('Batch20 D1: health actions wired once, tap reads LATEST state/date/callback', async () => {
  const btn = fakeEl({ getAttribute: (a) => (a === 'data-filter-health' ? 'delinquent' : null) });
  const els = { __query: { '[data-filter-health]': [btn] } };
  let callsA = 0; let seenB = null;
  await withDocument(els, () => {
    setupCustomerHealthActions(createInitialState(['Pattern Good']), REF, {
      onFilterHealth: () => { callsA++; }
    });
    setupCustomerHealthActions(delinquentState(), REF, {
      onFilterHealth: (category, data) => { seenB = { category, data }; }
    });
    assert.equal(btn.listeners.length, 1, 'wired once across renders');
    btn.click();
    assert.equal(callsA, 0, 'stale callback never fires');
    assert.equal(seenB.category, 'delinquent');
    assert.equal(seenB.data.delinquent.count, 1);
    assert.equal(seenB.data.delinquent.totalDue, 2000);
    assert.deepEqual(seenB.data.delinquent.customerIds, ['seed-001']);
  });
});

test('Batch20 D1: area drilldown wired once (incl. click-outside), opens LATEST breakdown', async () => {
  const innerBtn = fakeEl({ getAttribute: (a) => (a === 'data-filter-area' ? 'Pattern Mohalla' : null) });
  const els = {
    dashboardOpenAreaModalBtn: fakeEl(),
    dashboardAreaModal: fakeEl({ showModal() {}, close() {} }),
    dashboardAreaModalCloseBtn: fakeEl(),
    dashboardAreaModalTableBody: fakeEl({ querySelectorAll: () => [innerBtn] })
  };
  let areaA = null; let areaB = null;
  await withDocument(els, () => {
    let stateA = createInitialState(['Pattern Alpha']);
    stateA.customers[0].area = 'Alpha Mohalla';
    stateA = saveBillMonth(stateA, stateA.customers[0].id, { month: '2026-12', dueAmount: 900, status: 'pending' }, REF);
    setupAreaDrilldownModal(stateA, REF, { onFilterRoster: (a) => { areaA = a; } });
    setupAreaDrilldownModal(delinquentState(), REF, { onFilterRoster: (a) => { areaB = a; } });
    assert.equal(els.dashboardOpenAreaModalBtn.listeners.length, 1);
    assert.equal(els.dashboardAreaModal.listeners.length, 1, 'click-outside wired once, not per render');
    els.dashboardOpenAreaModalBtn.click();
    const html = els.dashboardAreaModalTableBody.innerHTML;
    assert.ok(html.includes('Pattern Mohalla'));
    assert.ok(html.includes('PKR 2,000'));
    assert.ok(!html.includes('Alpha Mohalla'), 'stale breakdown never shown');
    innerBtn.click();
    assert.equal(areaA, null);
    assert.equal(areaB, 'Pattern Mohalla');
  });
});

test('Batch20 D1: churn modal wired once (incl. click-outside), opens LATEST analysis', async () => {
  const innerBtn = fakeEl({ getAttribute: (a) => (a === 'data-filter-customer' ? 'Delinq Pattern' : null) });
  const els = {
    dashboardOpenChurnModalBtn: fakeEl(),
    dashboardChurnRiskModal: fakeEl({ showModal() {}, close() {} }),
    dashboardChurnModalCloseBtn: fakeEl(),
    dashboardChurnModalTableBody: fakeEl({ querySelectorAll: () => [innerBtn] })
  };
  let nameA = null; let nameB = null;
  await withDocument(els, () => {
    setupChurnRiskModal(createInitialState(['Pattern Healthy']), REF, {
      onFilterCustomer: (n) => { nameA = n; }
    });
    setupChurnRiskModal(delinquentState(), REF, {
      onFilterCustomer: (n) => { nameB = n; }
    });
    assert.equal(els.dashboardOpenChurnModalBtn.listeners.length, 1);
    assert.equal(els.dashboardChurnRiskModal.listeners.length, 1, 'click-outside wired once, not per render');
    els.dashboardOpenChurnModalBtn.click();
    const html = els.dashboardChurnModalTableBody.innerHTML;
    assert.ok(html.includes('Delinq Pattern'));
    assert.ok(html.includes('PKR 2,000'));
    assert.ok(!html.includes('Pattern Healthy'));
    innerBtn.click();
    assert.equal(nameA, null);
    assert.equal(nameB, 'Delinq Pattern');
  });
});

// ---------- Fix 2: drill-down landing on #customerListSearch ----------

test('Batch20 D2: no callback writes the non-existent #customerSearch; one shared landing', () => {
  const app = read('app.js');
  const index = read('index.html');
  assert.ok(!app.includes("$('#customerSearch')"), 'dead id gone from app.js');
  assert.ok(!index.includes('id="customerSearch"'), 'dead id never existed in index.html');
  assert.ok(index.includes('id="customerListSearch"'), 'real list search exists');
  // 1 definition + 5 drill-down call sites (area, delinquent, churn,
  // heatmap, charts). Batch27 health drill id-set landing hai, naam
  // search nahi — ek call site gaya.
  assert.equal(app.split('openCustomerListSearch(').length - 1, 6);
  assert.ok(app.includes("onFilterRoster: (areaName) => openCustomerListSearch(areaName, 'area')"));
  assert.ok(app.includes("onFilterArea: (areaName) => openCustomerListSearch(areaName, 'area')"));
  // Batch27: health drill naam search nahi, id-set landing.
  assert.ok(!app.includes('openCustomerListSearch(cust.name)'));
  assert.ok(app.includes('idSet.has(String(rowId))'));
  assert.equal(app.split('onFilterCustomer: (customerName) => openCustomerListSearch(customerName)').length - 1, 3,
    'churn + charts + telecom name landings');
  const helper = app.slice(app.indexOf('function openCustomerListSearch('),
    app.indexOf('function openCustomerListSearch(') + 1200);
  assert.ok(helper.includes("$('#customerListSearch')"), 'writes the real box');
  assert.ok(helper.includes('customerSearchField = field === UNIFIED_IDENTIFIER_FIELD_ID'), 'field reset');
  assert.ok(helper.includes("$('#customerSearchField').value = customerSearchField"), 'field select synced');
  assert.ok(helper.includes('customerCurrentPage = 1;'), 'page 1');
  assert.ok(helper.includes('archivedCurrentPage = 1;'), 'archived page 1');
  assert.ok(helper.includes("switchView('customers');"), 'lands on Customers');
  assert.ok(helper.includes("searchInput.dispatchEvent(new Event('input'))"), 'input dispatched');
  assert.ok(helper.includes('renderCustomers();'), 'roster rendered immediately');
});

// ---------- Fix 3: Recent Payments whole-ledger counts ----------

test('Batch20 D3: pill/All/showing counts are whole-ledger, rows capped at 25 pool', () => {
  const payments = [];
  for (let i = 0; i < 30; i++) {
    payments.push({ id: `cash-${i}`, date: `2026-12-${String(1 + (i % 28)).padStart(2, '0')}`, amount: 1000, method: 'Cash' });
  }
  for (let i = 0; i < 10; i++) {
    payments.push({ id: `jazz-${i}`, date: `2026-11-${String(1 + i).padStart(2, '0')}`, amount: 1000, method: 'JazzCash' });
  }
  payments.push({ id: 'void-1', date: '2026-12-20', amount: 1000, method: 'Cash', voided: true });
  const state = { customers: [{ id: 'c1', customerNumber: 1, name: 'Pattern', bills: [{ month: '2026-12', payments }] }] };
  const card = buildRecentPaymentsCard(state);
  assert.equal(card.total, 40, 'All counts the ledger (voided excluded), not 25');
  assert.equal(card.pool.length, 25, 'row pool cap unchanged');
  assert.deepEqual(card.pills, [
    { key: 'method:Cash', label: 'Cash', count: 30 },
    { key: 'method:JazzCash', label: 'JazzCash', count: 10 }
  ]);
  // Showing denominators: All 3-of-40, Cash 3-of-30, JazzCash 0-of-10
  // (its newest match sits outside the 25 pool — stated plainly).
  assert.equal(filterRecentPayments(card.pool, 'all', 3).length, 3);
  assert.equal(filterRecentPayments(card.pool, 'method:Cash', 3).length, 3);
  assert.equal(filterRecentPayments(card.pool, 'method:JazzCash', 3).length, 0);
  const app = read('app.js');
  assert.ok(app.includes('recentCard.total'), 'All pill + denominator read the ledger total');
  assert.ok(app.includes('filterRecentPayments(recentPool, recentPaymentsFilter, 3)'), 'visible rows still 3 from the pool');
});

// ---------- Fix 4: home-today rate cap + one dues definition ----------

test('Batch20 D4: targetPct caps at 99 while money remains; over-collection stays over 100', () => {
  let state = createInitialState(['Pattern One']);
  state = saveBillMonth(state, state.customers[0].id, { month: '2026-12', dueAmount: 100000, status: 'pending' }, REF);
  state = addPayment(state, state.customers[0].id, '2026-12', { amount: 99600, method: 'Cash', date: '2026-12-10' }, REF);
  const summary = calculateHomeTodaySummary(state, REF);
  assert.equal(summary.monthBilled, 100000);
  assert.equal(summary.monthCollected, 99600);
  assert.equal(summary.targetPct, 99, 'PKR 400 remaining: 99%, never 100%');
  assert.equal(summary.totalDue, 400);
  assert.equal(summary.customersWithDuesCount, 1);
  const els = {};
  renderHomeTodaySummary({ getElementById: (id) => (els[id] ??= { textContent: '', innerHTML: '', removeAttribute() {} }) }, summary);
  assert.equal(els.homeTodayTargetPct.textContent, '99%');

  let over = createInitialState(['Pattern Over']);
  over = saveBillMonth(over, over.customers[0].id, { month: '2026-12', dueAmount: 1000, status: 'pending' }, REF);
  over = addPayment(over, over.customers[0].id, '2026-12', { amount: 1040, method: 'Cash', date: '2026-12-10' }, REF);
  const overSummary = calculateHomeTodaySummary(over, REF);
  assert.equal(overSummary.targetPct, 104, 'over-collection reads over 100');
  assert.equal(overSummary.customersWithDuesCount, 0);

  const empty = calculateHomeTodaySummary(createInitialState(['Pattern Empty']), REF);
  assert.equal(empty.monthBilled, 0);
  assert.equal(empty.targetPct, 0, 'nothing billed reads 0');
});

test('Batch20 D4: dues amount and count share ONE definition (KPI); Top 3 keeps Due-List', () => {
  let state = createInitialState(['Free Pattern', 'Missing Pattern', 'Owing Pattern', 'Paid Pattern']);
  state.customers.forEach((c) => {
    c.monthlySellingAmount = 1000;
    c.connectionDate = '2026-11-01';
    c.addedOn = '2026-11-01';
  });
  state.customers[0].isFreeConnection = true;
  state = saveBillMonth(state, state.customers[0].id, { month: '2026-12', dueAmount: 1000, status: 'pending' }, REF);
  // Missing-bill only: November paid, no December bill at the known price.
  state = saveBillMonth(state, state.customers[1].id, { month: '2026-11', dueAmount: 1000, status: 'pending' }, REF);
  state = addPayment(state, state.customers[1].id, '2026-11', { amount: 1000, method: 'Cash', date: '2026-11-10' }, REF);
  state = saveBillMonth(state, state.customers[2].id, { month: '2026-12', dueAmount: 500, status: 'pending' }, REF);
  state = saveBillMonth(state, state.customers[3].id, { month: '2026-12', dueAmount: 700, status: 'pending' }, REF);
  state = addPayment(state, state.customers[3].id, '2026-12', { amount: 700, method: 'Cash', date: '2026-12-05' }, REF);

  const summary = calculateHomeTodaySummary(state, REF);
  // Amount = KPI figure: FREE 1000 + Owing 500 (missing bill excluded).
  assert.equal(summary.totalDue, 1500);
  // Count = exactly the customers inside that figure: FREE + Owing.
  // (Old Top-3-pool count also read 2, but for the wrong pair:
  // Missing + Owing beside an amount that excluded Missing.)
  assert.equal(summary.customersWithDuesCount, 2);
  // Top 3 unchanged (Due-List definition): Missing 1000, Owing 500.
  assert.deepEqual(summary.topOverdue.map((c) => [c.name, c.balanceDue]),
    [['Missing Pattern', 1000], ['Owing Pattern', 500]]);
  // Owner WhatsApp pins: amount/count line and month line exact.
  const text = generateOwnerDailySummaryWhatsAppText(summary);
  assert.ok(text.includes('• ماہانہ وصولی / Month Progress: *32%* (PKR 700 / PKR 2,200 billed)'));
  assert.ok(text.includes('• کل واجب الادا رقم / Total Dues: *PKR 1,500* (2 صارفین کے ذمہ)'));
});
