// Smart Alerts 5 polishes (32nd): duplicate heading + double frame gone on
// the alerts screen, straight left accent bars, PKR amounts kept together,
// short month labels, whole-rupee baselines, single-line CTA with chevron,
// FAB hidden on the alerts screen. No parity total is asserted anywhere
// in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSmartAlerts } from '../owner-insights.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('styles.css');
const index = read('index.html');
const ui = read('owner-ui.js');

const referenceDate = new Date('2026-10-07T12:00:00+05:00');
const bill = (month, { amount = 1000, dueDate = null, packageName = null, payments = [] } = {}) => ({ id: `${month}-${dueDate ?? 'none'}-${packageName ?? 'none'}`, month, dueAmount: amount, dueDate, payments, ...(packageName ? { packageSnapshot: { label: packageName } } : {}) });
const payment = (date, amount) => ({ id: `payment-${date}-${amount}`, date, amount, method: 'Cash' });
const customer = (id, name, bills = [], extra = {}) => ({ id, customerNumber: Number(id.replace(/\D/g, '')) || 1, name, serviceStatus: 'not-set', packageSpeed: 'Current manual package', packageHistory: [], bills, ...extra });
const stateOf = (customers = [], expenses = []) => ({ version: 1, customers, expenses, inventoryItems: [], inventoryMovements: [], monthlyClosings: [] });
const alert = (result, id) => result.alerts.find(row => row.id === id);

test('D1: alerts screen hides the duplicate panel heading and flattens the panel (Reports keeps its label)', () => {
  // The router header is the alerts screen title; the panel h3 is a
  // duplicate there only. The Reports screen has no router header, so the
  // h3 stays in the markup as that screen's label.
  assert.ok(css.includes('#billingReportsView[data-report-screen="alerts"] #smartAlertsHeading'), 'alerts-screen heading rule exists');
  assert.ok(css.includes('#billingReportsView[data-report-screen="alerts"] #smartAlertsHeading {\n  display: none;'), 'heading hidden on the alerts screen');
  assert.ok(css.includes('#billingReportsView[data-report-screen="alerts"] #reportsTabStatus > #smartAlertsPanel'), 'alerts-screen panel rule exists');
  assert.ok(index.includes('<h3 id="smartAlertsHeading" data-i18n="drawer_alerts">Smart Alerts</h3>'), 'heading stays in markup for the Reports screen');
});

test('D2: alert cards carry a straight ::before accent strip, not a curved border', () => {
  assert.ok(css.includes('.smart-alert-card{position:relative;overflow:hidden;border-inline-start:0}'), 'card clips the strip and drops the border');
  assert.ok(css.includes(".smart-alert-card::before{content:'';position:absolute;inset-inline-start:0;top:0;bottom:0;width:4px;background:#4f8a70}"), 'trend strip is the spec green');
  assert.ok(css.includes('.smart-alert-warning::before{background:#b87916}'), 'warning strip is the spec amber');
  assert.equal(css.includes('.smart-alert-card{border-inline-start:4px'), false, 'no curved border-left remains on the card');
  assert.equal(css.includes('.smart-alert-insufficient::before'), false, 'insufficient rows get no strip');
});

test('D3a: PKR amounts wrap in a nowrap/bold span at render time', () => {
  assert.ok(ui.includes('wrapAlertAmounts'), 'amount wrapper exists in the renderer');
  assert.ok(ui.includes("replace(/PKR [\\d,]+(?:\\.\\d+)?/g"), 'wrapper matches PKR amounts');
  assert.ok(ui.includes('<span class="smart-alert-amount">'), 'wrapper emits the amount span');
  assert.ok(css.includes('.smart-alert-amount{font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}'), 'amount span is bold, nowrap, tabular-nums');
});

test('D3b: alert copy uses short month labels, not raw YYYY-MM', () => {
  const multi = buildSmartAlerts(stateOf([customer('c1', 'Ali', [bill('2026-08', { amount: 1000 }), bill('2026-09', { amount: 1200 }), bill('2026-10', { amount: 500, dueDate: '2026-10-07' })])]), referenceDate);
  assert.match(alert(multi, 'unpaid-months-c1').detail, /Aug '26, Sep '26, Oct '26/);
  const expense = buildSmartAlerts(stateOf([], [
    { date: '2026-07-07', amount: 1000, category: 'Cable' },
    { date: '2026-08-07', amount: 1000, category: 'Cable' },
    { date: '2026-09-07', amount: 1000, category: 'Cable' },
    { date: '2026-09-08', amount: 50000, category: 'Cable' },
    { date: '2026-10-07', amount: 2200, category: 'Cable' }
  ]), referenceDate);
  assert.match(alert(expense, 'expense-Cable').detail, /Jul '26, Aug '26, Sep '26/);
  const decline = buildSmartAlerts(stateOf([
    customer('c1', 'Ali', [bill('2026-08', { packageName: '5 Mbps' }), bill('2026-09', { packageName: '5 Mbps' })]),
    customer('c2', 'Bilal', [bill('2026-08', { packageName: '5 Mbps' })])
  ]), referenceDate);
  assert.match(alert(decline, 'package-decline-5 Mbps').detail, /2 customer\(s\) in Aug '26 → 1 in Sep '26/);
});

test('D3c: baseline averages round to whole rupees', () => {
  const collectionBill = bill('2026-10', { amount: 100000, payments: [payment('2026-09-30', 10000), payment('2026-09-23', 12000), payment('2026-09-16', 9000), payment('2026-10-07', 1000)] });
  const result = buildSmartAlerts(stateOf([customer('c1', 'Ali', [collectionBill])]), referenceDate);
  const row = alert(result, 'collection-below-weekday-baseline');
  assert.ok(row);
  assert.match(row.detailLead, /PKR 10,333 average/);
  assert.doesNotMatch(row.detailLead, /\.33/);
});

test('D4: CTA is one line — "Open billing history" plus a chevron, no customer name', () => {
  assert.ok(ui.includes('<span>Open billing history</span>'), 'short CTA label');
  assert.ok(ui.includes("dsIcon('ChevronRight', 16)"), 'SVG chevron, not a bare glyph');
  assert.equal(ui.includes('Open billing history for ${'), false, 'name no longer in the button');
  assert.ok(css.includes('.smart-alert-card .secondary-button{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:40px;white-space:nowrap}'), 'button is a one-line flex row');
});

test('D5: the floating action button is suppressed on the alerts screen', async () => {
  // Same fake-document harness as the Transactions suppression test in
  // tests/mobile-nav.test.js — this runs the real syncMobileBottomNav.
  const { syncMobileBottomNav } = await import('../nav.js');
  const suppressed = new Set();
  const speedDial = {
    classList: {
      toggle(name, force) {
        if (force) suppressed.add(name);
        else suppressed.delete(name);
      },
      contains(name) { return suppressed.has(name); },
    },
  };
  const prevDoc = globalThis.document;
  globalThis.document = {
    querySelector: (sel) => (sel === '.mobile-bottom-nav' ? { querySelectorAll: () => [] } : null),
    getElementById: (id) => {
      if (id === 'mobileMoreMenu') return { hidden: true, querySelectorAll: () => [] };
      if (id === 'mobileSpeedDial') return speedDial;
      return null;
    },
  };
  try {
    syncMobileBottomNav('alerts');
    assert.equal(speedDial.classList.contains('is-suppressed'), true);
    syncMobileBottomNav('transactions');
    assert.equal(speedDial.classList.contains('is-suppressed'), true);
    syncMobileBottomNav('home');
    assert.equal(speedDial.classList.contains('is-suppressed'), false);
    syncMobileBottomNav('customers');
    assert.equal(speedDial.classList.contains('is-suppressed'), false);
  } finally {
    globalThis.document = prevDoc;
  }
});
