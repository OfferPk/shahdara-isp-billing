import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { namePrefixLookupMatches } from '../name-prefix-lookup.js';
import { lastFourDigitsMatches, findCustomersByLastFourDigits } from '../last-four-digits-search.js';
import { quickCollectOneScreenComboboxChoices, quickCollectOneScreenComboboxFilter, quickCollectOneScreenComboboxOptionHtml } from '../quick-collect-one-screen.js';
import { calculateHomeTodaySummary } from '../home-today.js';
import { renderCustomerTableRowMarkup } from '../form-validation.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const ownerUi = read('owner-ui.js');
const lang = read('nav-language.js');
const index = read('index.html');
const core = read('core.js');
const bill = (month, amount, payments = []) => ({ month, dueAmount: amount, dueDate: `${month}-05`, payments });

// Chief 2026-12-26 batch 9: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

test('QC lookup strip matches Urdu name and aliases like the main list', () => {
  const customers = [
    { id: 'c1', customerNumber: 1, name: 'Ali Raza', nameUrdu: 'علی رضا', searchAliases: ['Chacha Fake'], phone: '0341-111 2222', whatsappPhone: '0300-999 8888' },
    { id: 'c2', customerNumber: 2, name: 'Ali Raza', nameUrdu: 'علی رضا', archived: true },
    { id: 'c3', customerNumber: 3, name: 'Bilal Fake', searchAliases: ['N/A'] },
  ];
  assert.deepEqual(namePrefixLookupMatches(customers, 'علی').map(m => m.id), ['c1']);
  assert.deepEqual(namePrefixLookupMatches(customers, 'chacha').map(m => m.id), ['c1']);
  assert.deepEqual(namePrefixLookupMatches(customers, 'ali').map(m => m.id), ['c1']);
});

test('QC last-four strip checks the WhatsApp number too', () => {
  const customer = { id: 'c1', customerNumber: 1, name: 'Ali Raza', phone: '0341-111 2222', whatsappPhone: '0300-999 8888' };
  assert.equal(lastFourDigitsMatches(customer, '8888'), true);
  assert.equal(lastFourDigitsMatches(customer, '2222'), true);
  assert.equal(lastFourDigitsMatches(customer, '7777'), false);
  assert.deepEqual(findCustomersByLastFourDigits([customer], '8888').map(m => m.id), ['c1']);
});

test('QC combobox parity: alias, separate WhatsApp, +92 form', () => {
  const choices = quickCollectOneScreenComboboxChoices([
    { id: 'c1', customerNumber: 1, name: 'Ali Raza', nameUrdu: 'علی رضا', phone: '03411112222', whatsappPhone: '03009998888', fatherOrReferenceName: 'Chacha Fake', mohalla: 'Bani', totalDues: 1000 },
    { id: 'c2', customerNumber: 2, name: 'Bilal Fake', phone: '03223334444', mohalla: 'Bani', totalDues: 0 },
  ]);
  assert.deepEqual(quickCollectOneScreenComboboxFilter(choices, 'chacha').map(c => c.value), ['c1']);
  assert.deepEqual(quickCollectOneScreenComboboxFilter(choices, '8888').map(c => c.value), ['c1']);
  assert.deepEqual(quickCollectOneScreenComboboxFilter(choices, '+923009998888').map(c => c.value), ['c1']);
  assert.deepEqual(quickCollectOneScreenComboboxFilter(choices, '00923009998888').map(c => c.value), ['c1']);
  assert.match(quickCollectOneScreenComboboxOptionHtml(choices[0], false, true), /is-keyboard-active/);
  assert.match(quickCollectOneScreenComboboxOptionHtml(choices[0], false, true), /id="qos-option-c1"/);
});

test('QC combobox arrows, empty state, IME guard, pool once', () => {
  assert.match(qc, /event\.key === 'ArrowDown' \|\| event\.key === 'ArrowUp'/);
  assert.match(qc, /aria-activedescendant/);
  assert.match(qc, /qos-combobox-empty/);
  assert.match(qc, /event\.key !== 'Enter' \|\| event\.isComposing/);
  assert.match(qc, /const oneScreenEntries = getPendingCollectionCustomers/);
  assert.match(qc, /bindOneScreenControls\(oneScreenEntries\)/);
});

test('Due summary honesty, i18n keys, phone parity, template memory order', () => {
  for (const key of ['due_summary_arrears_all', 'due_summary_current_all', 'due_filtered_prefix',
    'due_formula_total', 'due_group_high', 'due_template_friendly', 'due_why_priority',
    'due_empty_search_filtered', 'due_panel_heading', 'due_search_placeholder']) {
    assert.equal((lang.match(new RegExp(`${key}:`, 'g')) || []).length, 2, key);
  }
  assert.match(ownerUi, /due_summary_arrears_all/);
  assert.match(ownerUi, /due_filtered_prefix/);
  assert.match(ownerUi, /phoneDigitsMatch\(value,digits\)/);
  assert.match(ownerUi, /customer\?\.alternatePhone,customer\?\.landlordPhone/);
  const setAt = ownerUi.indexOf('recoveryTemplateByCustomer.set(row.customerId,select.value)');
  const guardAt = ownerUi.indexOf('if(!anchor)return;', setAt - 400);
  assert.ok(setAt > 0 && guardAt > setAt, 'template remembered before anchor guard');
  assert.match(index, /data-i18n="due_panel_heading"/);
  assert.match(index, /data-i18n-placeholder="due_search_placeholder"/);
});

test('Customers table Urdu parity, zone fallback, Ref line', () => {
  const row = renderCustomerTableRowMarkup(
    { id: 'c1', customerNumber: 1, name: 'Ali Khan', nameUrdu: 'علی خان', fatherOrReferenceName: 'Chacha Fake', zone: 'Zone Fake', phone: '03001112222', bills: [] },
    { selectedBillingMonth: '2026-12' });
  assert.match(row, /dir="auto"/);
  assert.match(row, /cust-ref/);
  assert.match(row, /Chacha Fake/);
  assert.match(row, /Zone Fake/);
});

test('Customers archived header month and retention lazy render', () => {
  assert.match(app, /#archivedCustomerTable span\[data-i18n="cust_th_balance"\]/);
  assert.match(app, /retentionToggleWired/);
  assert.match(app, /if \(!archivedPanel \|\| archivedPanel\.open\) renderRetention\(\);/);
});

test('Dashboard Top-3: FREE out, missing current bill in', () => {
  const state = { customers: [
    { id: 'free1', customerNumber: 1, name: 'Free Fake', isFreeConnection: true, monthlySellingAmount: 5000, bills: [bill('2026-11', 5000), bill('2026-12', 5000)] },
    { id: 'miss1', customerNumber: 2, name: 'Missing Fake', monthlySellingAmount: 3000, bills: [bill('2026-11', 3000, [{ id: 'p1', date: '2026-11-06', amount: 3000, method: 'Cash' }])] },
    { id: 'norm1', customerNumber: 3, name: 'Normal Fake', monthlySellingAmount: 1000, bills: [bill('2026-11', 1000), bill('2026-12', 1000, [{ id: 'p2', date: '2026-12-06', amount: 1000, method: 'Cash' }])] },
  ] };
  const summary = calculateHomeTodaySummary(state, new Date('2026-12-26T10:00:00+05:00'));
  assert.deepEqual(summary.topOverdue.map(c => c.id), ['miss1', 'norm1']);
  assert.equal(summary.topOverdue[0].balanceDue, 3000);
  assert.equal(summary.customersWithDuesCount, 2);
});

test('Dashboard Today voided spelling and KPI aria refresh', () => {
  assert.match(core, /isVoidedPayment\(payment\)/); // Batch26 shared todayCollectionBreakdown
  assert.match(app, /Batch19 DASH1\+DASH2: the aria-label is written by/);
  assert.match(app, /refreshKpiAria\('kpiCardMonth', 'dash_kpi_month_aria'\)/); // Batch19 bar decorative, card aria carries rate
  assert.match(app, /t\('dash_wada_aria'\)/);
});
