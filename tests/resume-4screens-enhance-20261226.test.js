import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderCustomerTableRowMarkup } from '../form-validation.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const owner = read('owner-ui.js');
const index = read('index.html');

// Chief 2026-12-26 resume: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

test('QC: method/date/other chips carry aria-pressed with is-active', () => {
  assert.match(qc, /chip\.setAttribute\('aria-pressed', String\(isMatch\)\)/);
  assert.match(qc, /bigWalletOtherBtn\?\.setAttribute\('aria-pressed'/);
  assert.match(qc, /chip\.setAttribute\('aria-pressed', String\(chip\.getAttribute\('data-qc-date-chip'\)/);
});

test('QC: search matches father/alias and digit-only phone', () => {
  assert.match(qc, /fatherOrReferenceName/);
  assert.match(qc, /searchAliases/);
  assert.match(qc, /qcPhoneMatch = \(digits\) => digits\.length >= 3/); // batch5: shared phone matcher
});

test('Due: one shared allocation hisaab, area/package search, tel link', () => {
  assert.equal((owner.match(/calculatePaymentAllocations\(state\)/g) || []).length, 1);
  // Batch4: area/package search rides the shared matcher now.
  assert.match(owner, /const textFields = \[row\?\.name, customer\?\.name, customer\?\.nameUrdu, row\?\.area, row\?\.package,/); // batch20 search parity fields
  assert.match(owner, /customer\?\.area, customer\?\.mohalla, customer\?\.zone, customer\?\.address, \.\.\.aliasFields\]/);
  assert.match(owner, /tel:\+\$\{intl\}/); // Batch26 Due3 canonical tel href builder
});

test('Customers: list search resets to page 1', () => {
  const block = app.slice(app.indexOf("$('#customerListSearch').addEventListener"));
  assert.match(block.slice(0, 1400), /customerCurrentPage = 1;/); // batch14 stale-mark line sits before the reset
});

test('Customers table: canonical area, not-set balance is dash not PKR 0', () => {
  const row = renderCustomerTableRowMarkup(
    { id: 'fake1', customerNumber: 1, name: 'Fake One', mohalla: 'CHARYAA', bills: [] },
    { selectedBillingMonth: '2026-12' }
  );
  assert.ok(!row.includes('PKR 0'), row);
  assert.ok(row.includes('—'), row);
});

test('Dashboard: Wada sub-line shows today/upcoming, not none', () => {
  assert.match(app, /const todayCount = followup\.today\.length;/); // Batch29 stats=bucket
  assert.match(app, /wada_upcoming/);
});

test('Dashboard: month progress is a progressbar with remaining amount', () => {
  assert.match(index, /home-kpi-progress" aria-hidden="true"/); // Batch19: bar decorative, card aria-label carries rate+remaining
  assert.match(app, /aria-valuenow/);
  assert.match(app, /dash_monthtarget_remaining/);
});

test('Dashboard: recent payment shows bill month; share menu closes on action', () => {
  assert.match(app, /displayMonthName\(row\.month\)/);
  assert.match(app, /wireHomeShareMenuClose/);
  assert.match(app, /menu\.open = false/);
});
