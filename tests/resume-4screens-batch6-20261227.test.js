import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchFieldsMatchQuery, customerMatchesSearchField } from '../customer-search-filter.js';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';
import { quickCollectOneScreenComboboxChoices, quickCollectOneScreenComboboxFilter } from '../quick-collect-one-screen.js';
import { namePrefixLookupHtml } from '../name-prefix-lookup.js';
import { lastFourDigitsHtml } from '../last-four-digits-search.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { filterCustomersByUnifiedIdentifier } from '../unified-identifier-search.js';
import { calculateMonthBridge } from '../dashboard.js';
import { renderCustomerTableRowMarkup } from '../form-validation.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const owner = read('owner-ui.js');
const lang = read('nav-language.js');

// Chief 2026-12-26 batch 6: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

const bill = amount => [{ month: '2026-12', dueAmount: amount, payments: [] }];
const ref = new Date('2026-12-26T10:00:00+05:00');

// 1. Transliteration both directions in the shared matcher.
test('QC: Urdu query finds Roman name, Roman query finds Urdu name', () => {
  assert.equal(searchFieldsMatchQuery(['Ali Raza'], 'علی رضا'), true);
  assert.equal(searchFieldsMatchQuery(['علی رضا'], 'ali raza'), true);
  const state = { customers: [{ id: 'f1', customerNumber: 102, name: 'Ali Raza', mohalla: 'Bani', phone: '0341-111 7081', bills: bill(1000) }] };
  assert.deepEqual(getPendingCollectionCustomers(state, 'علی', 'all-dues', ref).map(c => c.id), ['f1']);
});

// 2. Combobox token match + phone/Urdu fields.
test('Combobox: multi-token, phone last-four, Urdu, #ID exact', () => {
  const choices = quickCollectOneScreenComboboxChoices([
    { id: 'f1', customerNumber: 1, name: 'Ali Raza', mohalla: 'Bani', phone: '03411112222', nameUrdu: 'علی رضا', totalDues: 500 },
    { id: 'f2', customerNumber: 12, name: 'Ali Other', mohalla: 'Charyaa', phone: '03003334444', totalDues: 100 },
  ]);
  const ids = q => quickCollectOneScreenComboboxFilter(choices, q).map(c => c.value);
  assert.deepEqual(ids('raza ali'), ['f1']);
  assert.deepEqual(ids('ali bani'), ['f1']);
  assert.deepEqual(ids('2222'), ['f1']);
  assert.deepEqual(ids('علی'), ['f1']);
  assert.deepEqual(ids('#1 ali'), ['f1']);
  assert.equal(ids('').length, 2);
});

// 3. Lookup strips cap render at 20 with honest +N line.
test('Lookup strips cap render, matcher untouched', () => {
  const matches = Array.from({ length: 25 }, (_, i) => ({ id: `m${i}`, name: `Ali Fake${i}`, mohalla: 'Bani' }));
  const html = namePrefixLookupHtml(matches, undefined, undefined, 20);
  assert.equal((html.match(/npl-row/g) || []).length, 20);
  assert.match(html, /\+5 more/);
  const lfd = lastFourDigitsHtml(matches, '2222', undefined, undefined, 20);
  assert.equal((lfd.match(/lfd-row/g) || []).length, 20);
  assert.match(lfd, /\+5 more/);
  // Default (no limit) renders all — old callers unchanged.
  assert.equal((namePrefixLookupHtml(matches).match(/npl-row/g) || []).length, 25);
});

// 4. Due memo: same state/version/day returns identical object.
test('Due memo: identical result, custom allocations separate', () => {
  const state = { customers: [{ id: 'x', name: 'Fake', mohalla: 'Bani', bills: [{ month: '2026-12', dueAmount: 1000, dueDate: '2026-12-10', payments: [] }] }] };
  const r1 = buildSmartDuesRecovery(state, ref);
  const r2 = buildSmartDuesRecovery(state, new Date('2026-12-26T11:00:00+05:00'));
  assert.equal(r1, r2);
  assert.equal(r1.totalCustomers, 1);
  assert.match(read('owner-insights.js'), /smartDuesRecoveryMemo = new WeakMap\(\)/);
  assert.match(read('owner-insights.js'), /zonedMonthFormat = new Intl\.DateTimeFormat/);
});

// 5. Due cap footer honest counts.
test('Due cap footer shows rendered of filtered', () => {
  assert.match(owner, /shown:recoveryRenderedCount,total:recoveryShownCount/);
});

// 6. Customers unified mixed AND + name/area + WhatsApp number.
test('Customers: ali bani, ali digits AND, WhatsApp search', () => {
  const cust = [
    { id: '1', name: 'Ali Fake', mohalla: 'BANI', phone: '03415277', whatsappPhone: '03009999', bills: [] },
    { id: '2', name: 'Ali Other', mohalla: 'CHARYAA', phone: '03415277', bills: [] },
    { id: '3', name: 'Raza Fake', mohalla: 'BANI', phone: '03415277', bills: [] },
  ];
  const ids = q => filterCustomersByUnifiedIdentifier(cust, q).map(c => c.id);
  assert.deepEqual(ids('ali bani'), ['1']);
  assert.deepEqual(ids('ali 5277').sort(), ['1', '2']);
  assert.deepEqual(ids('9999'), ['1']);
  assert.equal(customerMatchesSearchField(cust[0], 'mobile', '9999'), true);
});

// 7. Customers archived reset + reset re-renders + table escape.
test('Customers: archived page reset, table number escaped', () => {
  assert.match(app, /archivedCurrentPage = 1;/);
  assert.match(app, /getElementById\('clearCustomerListSearch'\); if \(listClearBtn\) listClearBtn\.hidden = true/);
  const html = renderCustomerTableRowMarkup(
    { id: 'e1', customerNumber: '<img src=x>', name: 'Fake', mohalla: 'Bani', bills: [] },
    { selectedBillingMonth: '2026-12' });
  assert.ok(!html.includes('#<img'));
  assert.match(html, /#&lt;img/);
  assert.match(app, /customerAreaDisplayText\(customer\)/); // Batch29 shared area helper
  assert.match(app, /statusPresentation\(customer, monthBill, allocations\)/);
  assert.match(app, /cardSameNameIndex = buildSameNameIndex\(state\.customers\)/);
});

// 8. Dashboard Month bridge exact partition.
test('Dashboard: Month bridge partition exact, voided out', () => {
  const state = { customers: [
    { id: 'a', bills: [
      { month: '2026-12', payments: [{ amount: 82000, date: '2026-12-05' }, { amount: 999, date: '2026-12-05', voided: true }] },
      { month: '2026-11', payments: [{ amount: 18000, date: '2026-12-06' }] }] },
    { id: 'b', archived: true, bills: [{ month: '2026-12', payments: [{ amount: 2000, date: '2026-12-07' }] }] },
    { id: 'c', bills: [{ month: '2026-12', payments: [{ amount: 5000, date: '2026-11-20' }] }] },
  ] };
  const bridge = calculateMonthBridge(state, '2026-12');
  assert.equal(bridge.kpiCents, 10200000);
  assert.equal(bridge.reportsCents, 8700000);
  assert.equal(bridge.otherBillMonthCents, 1800000);
  assert.equal(bridge.archivedCents, 200000);
  assert.equal(bridge.otherDateCents, 500000);
  assert.equal(bridge.reportsCents,
    bridge.kpiCents - bridge.otherBillMonthCents - bridge.archivedCents + bridge.otherDateCents);
  // Equal figures -> no difference -> line stays hidden.
  const even = { customers: [{ id: 'd', bills: [{ month: '2026-12', payments: [{ amount: 1000, date: '2026-12-03' }] }] }] };
  assert.equal(calculateMonthBridge(even, '2026-12').differenceCents, 0);
  assert.match(app, /reportAreaFilter = null;/);
  assert.match(read('index.html'), /kpiMonthBridgeSub/);
  assert.match(lang, /dash_kpi_month_bridge_head: 'Reports \{reports\}'/);
  assert.match(lang, /dash_kpi_month_bridge_head: 'رپورٹس \{reports\}'/);
});
