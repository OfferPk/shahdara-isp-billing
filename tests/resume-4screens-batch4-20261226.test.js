import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPendingCollectionCustomers, renderQuickCollectCustomerListHtml } from '../nav-quick-collect.js';
import { searchFieldsMatchQuery } from '../customer-search-filter.js';
import { renderCustomerTableRowMarkup } from '../form-validation.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const owner = read('owner-ui.js');
const formVal = read('form-validation.js');

// Chief 2026-12-26 batch 4: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

// 1. Shared matcher: multi-word order-free + Urdu variants.
test('searchFieldsMatchQuery: multi-word, Urdu fold, no false match', () => {
  assert.equal(searchFieldsMatchQuery(['Ali Fake', 'Bani'], 'bani ali'), true);
  assert.equal(searchFieldsMatchQuery(['Ali Fake', 'Bani'], 'ali bani extra'), false);
  // Arabic yeh/kaf typed query folds to Urdu forms in stored name.
  assert.equal(searchFieldsMatchQuery(['علی فیک'], 'علي'), true);
  assert.equal(searchFieldsMatchQuery(['Ali Fake'], ''), true);
  assert.equal(searchFieldsMatchQuery([null, undefined, 42], 'ali'), false);
});

// 2. QC pool: Urdu name + name+mohalla multi-word find the customer.
test('QC search: Urdu name and multi-word name+mohalla match', () => {
  const bill = amount => [{ month: '2026-12', dueAmount: amount, payments: [] }];
  const state = { customers: [
    { id: 'f1', customerNumber: 1, name: 'Ali Fake', nameUrdu: 'علی فیک', mohalla: 'Bani', phone: '03000000001', bills: bill(1000) },
    { id: 'f2', customerNumber: 2, name: 'Other Fake', mohalla: 'Charyaa', phone: '03000000002', bills: bill(2000) },
  ] };
  const ref = new Date('2026-12-26T10:00:00+05:00');
  assert.deepEqual(getPendingCollectionCustomers(state, 'علی', 'all-dues', ref).map(c => c.id), ['f1']);
  assert.deepEqual(getPendingCollectionCustomers(state, 'bani ali', 'all-dues', ref).map(c => c.id), ['f1']);
  assert.deepEqual(getPendingCollectionCustomers(state, 'ali charyaa', 'all-dues', ref).map(c => c.id), []);
});

// 3. QC list cap: 100 default, footer, larger limit shows all.
test('QC list cap 100 + showing footer + show-more button', () => {
  const customers = Array.from({ length: 105 }, (_, i) => ({
    id: `f${i}`, customerNumber: i + 1, name: `Fake ${i}`, area: 'Bani', totalDues: 100,
  }));
  const capped = renderQuickCollectCustomerListHtml(customers);
  assert.equal((capped.match(/qc-customer-card/g) || []).length >= 100, true);
  assert.ok(capped.includes('data-qc-show-more'));
  assert.ok(!capped.includes('data-customer-id="f104"'));
  const all = renderQuickCollectCustomerListHtml(customers, null, null, '', null, 200);
  assert.ok(all.includes('data-customer-id="f104"'));
  assert.ok(!all.includes('data-qc-show-more'));
  // wiring: resets + handler
  assert.match(qc, /let qcShownLimit = 100;/);
  assert.match(qc, /data-qc-show-more/);
  assert.match(qc, /qcShownLimit \+= 100;/);
});

// 4. Due search parity + cap wiring (source pins, owner-ui is DOM-bound).
test('Due: shared matcher with nameUrdu, cap across groups, resets', () => {
  // Batch20 Due: fields expanded (customer area/mohalla/zone/address)
  // into textFields; the shared matcher still runs over them.
  assert.match(owner, /searchFieldsMatchQuery\(textFields, text\)/);
  assert.match(owner, /customer\?\.area, customer\?\.mohalla, customer\?\.zone, customer\?\.address/);
  assert.match(owner, /let recoveryShownLimit=100;/);
  // Batch24 Due: budget ab selectRecoveryGroupRows ko limit ban
  // kar jata hai aur exact-ID row ki jagah pehle reserve hoti hai
  // — pin usi asal sach par hai, kamzor nahi.
  assert.match(owner, /selectRecoveryGroupRows\(groupData\.map/);
  assert.match(owner, /\{limit:recoveryShownLimit,query:recoveryFilter\.query/);
  assert.match(owner, /recoverySelection\.renderedCount/);
  assert.match(owner, /data-recovery-show-more/);
  assert.match(owner, /recoveryShownLimit\+=100/);
  // totals over full filtered set, not the capped slice
  assert.match(owner, /recoveryShownCount\+=filtered\.length/); // Batch8 single-pass
});

// 5. Customers table Call/WhatsApp parity.
test('Customers table: call primary, WhatsApp dedicated, invalid disabled', () => {
  const base = { id: 'f1', customerNumber: 1, name: 'Ali Fake', mohalla: 'Bani', bills: [] };
  const row = renderCustomerTableRowMarkup(
    { ...base, phone: '0300-0000001', whatsappPhone: '03000000002' },
    { selectedBillingMonth: '2026-12' });
  assert.ok(row.includes('href="tel:03000000001"'), row);
  assert.ok(row.includes('https://wa.me/923000000002'), row);
  assert.ok(row.includes('data-table-call="f1"'));
  assert.ok(row.includes('data-table-whatsapp="f1"'));
  const bad = renderCustomerTableRowMarkup(
    { ...base, phone: '051-1234567', whatsappPhone: '' },
    { selectedBillingMonth: '2026-12' });
  assert.ok(!bad.includes('wa.me'), bad);
  assert.match(bad, /data-table-whatsapp="f1" disabled/);
  const none = renderCustomerTableRowMarkup({ ...base }, { selectedBillingMonth: '2026-12' });
  assert.match(none, /data-table-call="f1" disabled/);
  assert.match(formVal, /whatsappPhoneFor\(customer\)/);
});

// 6. Dashboard Month/Active tap landing resets.
test('Dashboard Month tap resets report state; Active tap resets roster', () => {
  const month = app.slice(app.indexOf("wireKpiCard('kpiCardMonth'"));
  const monthBody = month.slice(0, month.indexOf("wireKpiCard('kpiCardDues'"));
  for (const needle of ["selectedReportFilter = 'all'", 'includeArchivedInReport = false',
    "reportSearchQuery = ''", 'reportCurrentPage = 1', "setReportsTab('status')",
    'setBillingMonth(monthsForHistory()[0])']) {
    assert.ok(monthBody.includes(needle), needle);
  }
  const active = app.slice(app.indexOf("wireKpiCard('kpiCardActive'"));
  const activeBody = active.slice(0, active.indexOf('const kpiMonthEl'));
  for (const needle of ['resetCustomerRosterFilters()', "selectedServiceFilter = 'active'",
    'archivedCurrentPage = 1', 'setBillingMonth(monthsForHistory()[0])']) {
    assert.ok(activeBody.includes(needle), needle);
  }
  // reset happens before the active filter is applied
  assert.ok(activeBody.indexOf('resetCustomerRosterFilters()') < activeBody.indexOf("selectedServiceFilter = 'active'"));
});
