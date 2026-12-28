import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';
import { searchFieldsMatchQuery, phoneDigitsMatch } from '../customer-search-filter.js';
import { renderCustomerTableRowMarkup } from '../form-validation.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const owner = read('owner-ui.js');
const css = read('styles.css');

// Chief 2026-12-26 batch 5: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

const bill = amount => [{ month: '2026-12', dueAmount: amount, payments: [] }];
const state = { customers: [
  { id: 'f1', customerNumber: 102, name: 'Waseem Fake', mohalla: 'Bani', phone: '0341-111 7081', bills: bill(1000) },
  { id: 'f2', customerNumber: 103, name: 'Ali Fake', mohalla: 'Charyaa', phone: '0300-222 7081', bills: bill(2000) },
] };
const ref = new Date('2026-12-26T10:00:00+05:00');
const ids = q => getPendingCollectionCustomers(state, q, 'all-dues', ref).map(c => c.id);

// 1. Urdu digits fold in shared matcher and QC phone/id search.
test('QC: Urdu-digit phone and #ID find the customer', () => {
  assert.equal(searchFieldsMatchQuery(['House 12 Bani'], '۱۲'), true);
  assert.deepEqual(ids('۷۰۸۱').sort(), ['f1', 'f2']);
  assert.deepEqual(ids('#۱۰۲'), ['f1']);
});

// 2. +92 / 0092 forms match the stored local number.
test('QC: +92 and 0092 phone forms match local stored number', () => {
  assert.equal(phoneDigitsMatch('0341-111 7081', '923411117081'), true);
  assert.deepEqual(ids('+92 341 1117081'), ['f1']);
  assert.deepEqual(ids('00923411117081'), ['f1']);
});

// 3. Mixed name+digits needs BOTH parts.
test('QC: mixed name+digits query is AND, not OR', () => {
  assert.deepEqual(ids('ali 7081'), ['f2']);
  assert.deepEqual(ids('waseem 7081'), ['f1']);
  assert.deepEqual(ids('zzz 7081'), []);
});

// 4. Phonetic spelling finds the customer (Wasim -> Waseem).
test('QC: phonetic Wasim finds Waseem', () => {
  assert.deepEqual(ids('wasim'), ['f1']);
});

// 5. Picker dues context built once per render, shared by both lists.
test('QC: shared picker context wiring', () => {
  assert.match(qc, /const sharedPickerContext = pickerLookupDuesContext\(getState\(\), chargesMap\);/); // Batch15 charges-aware
  assert.match(qc, /renderNamePrefixList\(sharedPickerContext, poolIds\);/); // Batch8 chip parity
  assert.match(qc, /renderLastFourList\(sharedPickerContext, poolIds\);/); // Batch8 chip parity
  assert.equal((qc.match(/pickerLookupDuesContext\(state\)/g) || []).length, 2); // Batch15: definition now (state, chargesMap)
});

// 6. Due: 150ms debounce, clear cancels, other handlers flush.
test('Due: search debounce 150ms with clear/flush guards', () => {
  assert.match(owner, /recoverySearchTimer=setTimeout\(\(\)=>\{recoverySearchTimer=null;recoveryShownLimit=100;recoveryFilter\.query=search\.value\?\?'';if\(lastRecoveryResult\)renderRecoveryGroups\(lastRecoveryResult\);\},150\)/);
  assert.match(owner, /const flushRecoverySearch=/);
  assert.match(owner, /clear\.addEventListener\('click',\(\)=>\{\s*if\(recoverySearchTimer\)\{clearTimeout\(recoverySearchTimer\);recoverySearchTimer=null;\}/);
});

// 7. Due: phone-like gate — abc123 never phone-matches; Urdu digits fold.
test('Due: phone-like query gate', () => {
  assert.match(owner, /digits\.length>=3&&\/\^\[\+#\(\)\\d\\s-\]\+\$\/\.test\(foldedQuery\)/);
});

// 8. Due: one latest-receipt hisaab, shared allocations reuse.
test('Due: latestReceiptFor shared + allocations reuse', () => {
  assert.match(owner, /const latestReceiptFor=customer=>/);
  assert.match(owner, /const lastPaid=latestReceiptFor\(customer\);/);
  assert.match(owner, /followupFor\(row,chosenTemplate,sharedAllocations,new Date\(\),customer,lastPaid\)/); // Batch8 lazy+remembered template
  assert.match(owner, /if\(!lastRecoveryShared\)lastRecoveryShared=/);
  assert.match(owner, /lastRecoveryShared=null;/);
});

// 9. Customers: Enter selector points at the real table body.
test('Customers: Enter selector fixed to customerRosterTableBody', () => {
  assert.match(app, /#customerList \[data-customer-id\], #customerRosterTableBody \[data-customer-id\]/);
  assert.ok(!app.includes('#customerTableBody'));
});

// 10. Customers table: icon + label actions, aria on Open/Unarchive.
test('Customers table: icon actions with labels and aria', () => {
  const html = renderCustomerTableRowMarkup(
    { id: 'f1', customerNumber: 1, name: 'Ali Fake', phone: '03000000001', whatsappPhone: '03000000001', mohalla: 'Bani' },
    { archived: true },
  );
  assert.match(html, /table-action-label/);
  assert.match(html, /aria-label="[^"]*— Ali Fake"/);
  assert.ok((html.match(/aria-hidden="true">[☎💬👁↩]/g) || []).length >= 4);
  assert.match(css, /\.customer-roster-table td\.col-action \{\s*display: flex;\s*flex-wrap: wrap;/);
  assert.match(css, /\.table-action-label \{\s*display: none;/);
});

// 11. Dashboard: Active denominator visible; taps clear stale searches.
test('Dashboard: Active slash denominator + stale search parity', () => {
  assert.ok(app.includes('activeSubscribersEl.textContent = `${kpis.activeSubscribers} / ${kpis.totalCustomers} (${kpis.activePercent}%)`;'));
  assert.match(app, /if \(\$\('#customerListSearch'\)\) \$\('#customerListSearch'\)\.value = '';/);
  const activeTap = app.slice(app.indexOf("wireKpiCard('kpiCardActive'"));
  assert.match(activeTap.slice(0, 600), /reportSearchQuery = '';/);
});
