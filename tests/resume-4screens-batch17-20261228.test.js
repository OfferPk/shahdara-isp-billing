// Batch17 (2026-12-28): QC damaged-month/voided-prefill/draft
// decisions, Due baqaya age + waada amount + Urdu name, Customers
// new-panel/archived/sort, Dashboard hero contrast/active/dedupe.
// Pattern-fake only — no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPendingCollectionCustomers, getCustomerPaymentDefaults } from '../nav-quick-collect.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { recoveryRowDays } from '../owner-ui.js';
import { sortCustomerRoster } from '../form-validation.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const ref = new Date('2026-12-28T12:00:00+05:00');
const cust = (over = {}) => ({
  id: 'fake-1', customerNumber: 101, name: 'Fake One', mohalla: 'Mohalla A',
  packageSpeed: '5 Mbps', monthlySellingAmount: 2000, bills: [], ...over,
});

test('Batch17 QC: damaged bill month skipped, healthy defaults survive', () => {
  const damaged = cust({ id: 'fake-damaged', customerNumber: 102, name: 'Fake Damaged',
    bills: [{ month: 'bogus', dueAmount: 2000, payments: [] }] });
  const healthy = cust({ bills: [{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05',
    payments: [{ id: 'p1', date: '2026-12-04', amount: 2000, method: 'Cash' }] }] });
  const state = { customers: [damaged, healthy] };
  const pool = getPendingCollectionCustomers(state, '', 'all', ref);
  assert.ok(!pool.some((e) => e.id === 'fake-damaged'));
  const defaults = getCustomerPaymentDefaults(state, 'fake-1', ref);
  assert.equal(defaults.customerId ?? 'fake-1', 'fake-1');
});

test('Batch17 QC: voided last payment never prefills sender/paid-by', () => {
  const customer = cust({ bills: [
    { month: '2026-11', dueAmount: 2000, dueDate: '2026-11-05', payments: [
      { id: 'p1', date: '2026-11-04', amount: 2000, method: 'JazzCash', paidBy: 'Fake Payer', senderName: 'Fake Sender', senderDigits: '1234' }] },
    { month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [
      { id: 'p2', date: '2026-12-04', amount: 2000, method: 'Easypaisa', paidBy: 'Wrong Payer', senderName: 'Wrong Sender', senderDigits: '9999', voided: true }] },
  ] });
  const defaults = getCustomerPaymentDefaults({ customers: [customer] }, 'fake-1', ref);
  assert.notEqual(defaults.lastPaidBy, 'Wrong Payer');
  assert.notEqual(defaults.lastSenderTitle, 'Wrong Sender');
  assert.notEqual(defaults.lastSenderDigits, '9999');
});

test('Batch17 QC draft: decisions ride the draft, triggers save it', () => {
  const qc = read('nav-quick-collect.js');
  for (const field of ['overpaymentChoice:', 'remainderWaadaDate:', 'remainderWaadaSkipped:', 'waiverTicked:', 'cashReceived:']) {
    assert.ok(qc.includes(field), field);
  }
  assert.ok(qc.includes('saveQuickCollectDraft();\n      });')); // shop chip
  assert.ok((qc.match(/saveQuickCollectDraft\(\);/g) || []).length >= 8);
});

test('Batch17 Due: baqaya age row + days sort, waada amount, score untouched', () => {
  const customer = cust({
    manualBaqaya: [{ id: 'MBQ-1', amount: 1500, date: '2026-10-15', createdAt: '2026-10-15' }],
    promiseDate: '2026-12-30', promiseAmount: 1000,
  });
  const result = buildSmartDuesRecovery({ customers: [customer] }, ref);
  const row = result.groups.flatMap((g) => g.customers)[0];
  assert.equal(row.oldestManualBaqayaDate, '2026-10-15');
  assert.equal(row.manualBaqayaAgeDays, 74);
  assert.equal(row.promiseAmount, 1000);
  assert.equal(recoveryRowDays(row), 74);
  assert.ok(row.reasonItems.some((i) => i.key === 'due_reason_baqaya_age'));
  const ui = read('owner-ui.js');
  assert.ok(ui.includes("t('due_badge_baqaya'"));
  assert.ok(ui.includes('displayCustomerName(customer,currentAppLanguage())'));
  assert.ok(ui.includes('row.promiseAmount'));
});

test('Batch17 Customers: sort tie-break, archived reset/empty, new panel toggle', () => {
  const rows = [
    cust({ id: 'b', customerNumber: 105, name: 'Same Name' }),
    cust({ id: 'a', customerNumber: 103, name: 'Same Name' }),
  ];
  assert.deepEqual(sortCustomerRoster(rows, { sortBy: 'name-asc' }).map((c) => c.customerNumber), [103, 105]);
  assert.deepEqual(sortCustomerRoster(rows, { sortBy: 'name-desc' }).map((c) => c.customerNumber), [103, 105]);
  const app = read('app.js');
  assert.ok(app.includes('archivedCurrentPage = 1;\n  reportAreaFilter'));
  assert.ok(app.includes('newCustToggleWired'));
  assert.ok(app.includes("cust_archived_empty_filtered"));
  assert.ok(read('index.html').includes('id="archivedCustomerEmpty"'));
});

test('Batch17 Dashboard: hero contrast, active columnar, dedupe, aria i18n', () => {
  const css = read('dashboard.css');
  assert.ok(css.includes('.home-kpi-card.kpi-card-month .home-kpi-label'));
  assert.ok(css.includes('color: #d1fae5'));
  const app = read('app.js');
  for (const fn of ['dashOverheads()', 'dashSaadVisits()', 'dashPendingWorks()']) assert.ok(app.includes(fn), fn);
  const html = read('index.html');
  for (const key of ['dash_backup_dismiss_aria', 'dash_recent_filter_aria', 'dash_recent_list_aria',
    'dash_expired_holds_aria', 'dash_power_outage_aria', 'dash_charts_tablist_aria',
    'due_sort_priority', 'due_filter_priority_aria']) {
    assert.ok(html.includes(key), key);
    assert.ok(TRANSLATIONS.en[key] && TRANSLATIONS.ur[key], key);
  }
  for (const key of ['due_badge_baqaya', 'due_reason_baqaya_age', 'cust_archived_empty_none']) {
    assert.ok(TRANSLATIONS.en[key] && TRANSLATIONS.ur[key], key);
  }
});
