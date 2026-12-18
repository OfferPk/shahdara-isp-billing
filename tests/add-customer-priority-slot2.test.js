import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const index = read('index.html');
const plan = read('customer-plan.js');

// Priority Add Customer (babar 2026-12-18) F1/F5/F6 cluster.
// Pattern-fake data only; no customer data in this file.

test('F1: home tile uses the one shared opener (referrer + draft on every path)', () => {
  const start = app.indexOf('onAddCustomer: () => {');
  assert.ok(start > 0, 'dashboard onAddCustomer exists');
  const body = app.slice(start, app.indexOf('onDuesList', start));
  assert.ok(body.includes('openAddCustomerDialog()'), 'tile calls shared opener');
  assert.ok(!body.includes("$('#addCustomerDialog').showModal()"), 'no inline second opener');
  assert.ok(!body.includes("$('#addCustomerForm').reset()"), 'tile does not wipe a saved draft');
});

test('F1: shared opener refreshes referrer, mohalla list and package plan', () => {
  const start = app.indexOf('function openAddCustomerDialog()');
  const body = app.slice(start, app.indexOf('\n}\n', start));
  assert.ok(body.includes('populateReferrerOptions()'));
  assert.ok(body.includes('refreshMohallaOptions()'));
  assert.ok(body.includes("new CustomEvent('add-customer:opened')"));
  assert.ok(body.includes('clearAddCustomerError()'));
  assert.ok(plan.includes("doc.addEventListener('add-customer:opened'"), 'package date/hint refresh on every entry');
  assert.ok(!plan.includes("getElementById('addCustomerButton')?.addEventListener('click'"), 'plan no longer list-button only');
});

test('F5: error box sits at the top of the form, form is novalidate', () => {
  assert.ok(index.includes('<form id="addCustomerForm" method="dialog" novalidate>'));
  assert.equal(index.split('id="addCustomerError"').length - 1, 1, 'exactly one error box');
  const dialog = index.slice(index.indexOf('id="addCustomerDialog"'));
  assert.ok(dialog.indexOf('id="addCustomerError"') < dialog.indexOf('id="newCustomerName"'),
    'error is seen before the first field, not after 24 fields');
});

test('F5: one error path marks the field aria-invalid + describedby', () => {
  assert.ok(app.includes('function showAddCustomerError(message, fieldSelector)'));
  assert.ok(app.includes("field.setAttribute('aria-invalid', 'true')"));
  assert.ok(app.includes("field.setAttribute('aria-describedby', 'addCustomerError')"));
  for (const sel of ['#newCustomerName', '#newCustomerPhone', '#newCustomerCnic', '#newCustomerSplitterPort']) {
    assert.ok(app.includes(`showAddCustomerError(`) && app.includes(`'${sel}'`), `error path for ${sel}`);
  }
  assert.ok(plan.includes("feeInput.setAttribute('aria-invalid', 'true')"), 'monthly fee error marked too');
});

test('F5: novalidate companion checks cover port range and negative amounts', () => {
  assert.ok(app.includes('portNumber < 1 || portNumber > 16'));
  assert.ok(app.includes("t('addcust_err_negative'"), 'negative message rides t() (F2)');
  for (const field of ['connectionFee', 'routerPrice', 'fiberMeters', 'mediaConverterCost', 'linemanInstallFee', 'fiberPerMeterRate']) {
    assert.ok(app.includes(`'${field}'`), `negative check covers ${field}`);
  }
});

test('F6: phone placeholder fits 360px and saved mohallas join the list', () => {
  assert.ok(index.includes('placeholder="e.g. 0300 1234567"'));
  assert.ok(!index.includes('Enter the saved number, including country code if recorded'));
  assert.ok(app.includes('function refreshMohallaOptions()'));
  assert.ok(app.includes("option.value = name"), 'saved mohalla becomes an option');
  assert.ok(app.includes('seen.has(name.toLowerCase())'), 'case-insensitive dedupe');
});
