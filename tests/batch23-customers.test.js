// Batch23 Customers slot (2026-12-29): canonical/raw bill-month
// summary lookup, secret-column guard widened to the pass/pin/
// token/key families, and the export preview's phone+CNIC private
// warning. Pattern-fake only — no real customer data, and every
// secret below is a sentinel that must never export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePaymentAllocations } from '../core.js';
import {
  customerBillForMonth, customerMonthBilling, getCustomerMonthBalance,
  getCustomerTotalCollections, generateCsvContent, generateCustomerRosterCsv,
  isSecretCsvHeader, renderCustomerTableRowMarkup,
} from '../form-validation.js';
import { retentionYearCsv } from '../roster-scale.js';
import { TRANSLATIONS, t } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const csvRows = (csv) => csv.replace(/^﻿/, '').split('\r\n')
  .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '')));
const pay = (id, amount) => ({ id, amount, date: '2026-01-10', method: 'Cash' });
const rawShapeCustomer = (bills) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern Fake', phone: '03000000000',
  cnic: '00000-0000000-0', address: 'Pattern Street', serviceStatus: 'active',
  bills,
});

// ---------- 1. Raw-shape bill month: status / Outstanding / retention ----------
test('Batch23 CUST1: 2026-1 bill due 1500 paid 500 reads Partial 1000 everywhere', () => {
  const customer = rawShapeCustomer([
    { id: 'b1', month: '2026-1', dueAmount: 1500, status: 'pending', payments: [pay('p1', 500)] },
  ]);
  const allocations = calculatePaymentAllocations({ customers: [customer] });
  // The raw stored shape reaches the engine summary (balance 1000).
  assert.equal(allocations.forMonth('c1', '2026-1').balanceDueCents, 100000);
  // Asked canonically, the same month answers — not Not set / 0.
  assert.deepEqual(customerMonthBilling(customer, '2026-01', allocations),
    { status: 'partial', balance: 1000 });
  assert.equal(getCustomerMonthBalance(customer, '2026-01', allocations), 1000);
  assert.equal(customerBillForMonth(customer, '2026-01').month, '2026-1');
  // Roster CSV: PARTIAL, balance 1000, collections 500,
  // Outstanding Total 1000, one receipt; phone/CNIC columns stay.
  const rows = csvRows(generateCustomerRosterCsv([customer],
    { billingMonth: '2026-01', allocations }));
  assert.equal(rows[0][2], 'Phone');
  assert.equal(rows[0][3], 'CNIC');
  assert.equal(rows[1][2], '03000000000');
  assert.equal(rows[1][3], '00000-0000000-0');
  assert.equal(rows[1][10], 'PARTIAL');
  assert.equal(rows[1][11], '1000');
  assert.equal(rows[1][12], '500');
  assert.equal(rows[1][18], '1000', 'Outstanding Total is the real 1000, not 0');
  assert.equal(rows[1][20], '1');
  // Retention CSV Balance Due is 1000, not empty.
  const retention = csvRows(retentionYearCsv([customer], '2026', allocations));
  assert.deepEqual(retention[1],
    ['1', 'Pattern Fake', '2026-01', '1500', '1', '500', 'No', '', '1000']);
  // Table row reads Partial with the balance, never Not set / —.
  const row = renderCustomerTableRowMarkup(customer,
    { selectedBillingMonth: '2026-01', allocations });
  assert.match(row, /table-billing-badge status-partial">Partial</);
  assert.match(row, /PKR 1,000/);
  // Card uses the same shared finder (app.js Customers area).
  assert.ok(app.includes('const monthBill = customerBillForMonth(customer, selectedBillingMonth);'),
    'card bill lookup is canonical-aware');
});

test('Batch23 CUST1 (Batch28 superseded): status first-duplicate-wins, collections dono shapes dono orders', () => {
  // Reader contract against raw-keyed summaries (one per stored
  // shape): the FIRST bill for a canonical month is the month, so
  // its summary answers status/balance — a later duplicate shape's
  // summary must never replace it. Batch28: Collections/Receipts
  // lifetime ek universe hai, dono shaklon ki receipts gintii hain.
  const rawKeyed = (map) => ({ forMonth: (id, month) => map[month] });
  const rawFirst = rawShapeCustomer([
    { id: 'b1', month: '2026-1', dueAmount: 1500, status: 'pending', payments: [pay('p1', 500)] },
    { id: 'b2', month: '2026-01', dueAmount: 1500, status: 'pending', payments: [pay('p2', 1500)] },
  ]);
  const allocA = rawKeyed({
    '2026-1': { balanceDueCents: 100000, sameMonthAppliedCents: 50000 },
    '2026-01': { balanceDueCents: 0, sameMonthAppliedCents: 150000 },
  });
  // First bill is the month: Partial 1000 — the later canonical
  // duplicate's settled summary must not replace it.
  assert.deepEqual(customerMonthBilling(rawFirst, '2026-01', allocA),
    { status: 'partial', balance: 1000 });
  assert.equal(getCustomerTotalCollections(rawFirst), 2000);
  const rowsA = csvRows(generateCustomerRosterCsv([rawFirst],
    { billingMonth: '2026-01', allocations: allocA }));
  assert.equal(rowsA[1][10], 'PARTIAL');
  assert.equal(rowsA[1][18], '1000');
  assert.equal(rowsA[1][20], '2', 'dono duplicate-shape receipts lifetime mein gintii hain');
  assert.equal(csvRows(retentionYearCsv([rawFirst], '2026', allocA))[1][8], '1000');

  const canonicalFirst = rawShapeCustomer([
    { id: 'b1', month: '2026-01', dueAmount: 1500, status: 'pending', payments: [pay('p1', 1500)] },
    { id: 'b2', month: '2026-1', dueAmount: 1500, status: 'pending', payments: [pay('p2', 500)] },
  ]);
  const allocB = rawKeyed({
    '2026-01': { balanceDueCents: 0, sameMonthAppliedCents: 150000 },
    '2026-1': { balanceDueCents: 100000, sameMonthAppliedCents: 50000 },
  });
  assert.deepEqual(customerMonthBilling(canonicalFirst, '2026-01', allocB),
    { status: 'paid', balance: 0 });
  assert.equal(getCustomerTotalCollections(canonicalFirst), 2000);
  const rowsB = csvRows(generateCustomerRosterCsv([canonicalFirst],
    { billingMonth: '2026-01', allocations: allocB }));
  assert.equal(rowsB[1][10], 'PAID');
  assert.equal(rowsB[1][18], '0');
  assert.equal(csvRows(retentionYearCsv([canonicalFirst], '2026', allocB))[1][8], '0');
});

test('Batch23 CUST1: canonical-keyed summaries and Urdu-digit months still read', () => {
  const customer = rawShapeCustomer([
    { id: 'b1', month: '2026-1', dueAmount: 1500, status: 'pending', payments: [pay('p1', 500)] },
  ]);
  // A summary keyed only canonically is found after the raw shape.
  const calls = [];
  const canonicalOnly = {
    forMonth: (id, month) => {
      calls.push(month);
      return month === '2026-01'
        ? { balanceDueCents: 100000, sameMonthAppliedCents: 50000 } : undefined;
    },
  };
  assert.deepEqual(customerMonthBilling(customer, '2026-01', canonicalOnly),
    { status: 'partial', balance: 1000 });
  assert.deepEqual(calls, ['2026-1', '2026-01'], 'raw shape first, canonical second');
  // The byCustomerMonth map shape reads the same way.
  const mapOnly = {
    byCustomerMonth: new Map([[JSON.stringify(['c1', '2026-01']),
      { balanceDueCents: 100000, sameMonthAppliedCents: 50000 }]]),
  };
  assert.deepEqual(customerMonthBilling(customer, '2026-01', mapOnly),
    { status: 'partial', balance: 1000 });
  // Urdu-digit stored month through the real engine.
  const urdu = rawShapeCustomer([
    { id: 'b1', month: '۲۰۲۶-۰۱', dueAmount: 1500, status: 'pending', payments: [pay('p1', 500)] },
  ]);
  const allocUrdu = calculatePaymentAllocations({ customers: [urdu] });
  assert.deepEqual(customerMonthBilling(urdu, '2026-01', allocUrdu),
    { status: 'partial', balance: 1000 });
  assert.equal(csvRows(generateCustomerRosterCsv([urdu],
    { billingMonth: '2026-01', allocations: allocUrdu }))[1][18], '1000');
  assert.equal(csvRows(retentionYearCsv([urdu], '2026', allocUrdu))[1][8], '1000');
  // No bill for the month stays Not set / 0; legacy no-engine
  // reading of a raw-shape bill is the same Partial 1000.
  assert.deepEqual(customerMonthBilling(customer, '2026-02', allocUrdu),
    { status: 'not-set', balance: 0 });
  assert.deepEqual(customerMonthBilling(customer, '2026-01'),
    { status: 'partial', balance: 1000 });
});

// ---------- 2. Secret columns: pass / pin / token / key families ----------
test('Batch23 CUST2: camel pass, pin, apiKey, authToken families are secret', () => {
  for (const h of [
    'accountPass', 'customerPass', 'devicePass', 'portalPass',
    'wifiPin', 'apiKey', 'authToken', 'authKey', 'accessToken',
    'refreshToken', 'customerPin', 'account_pass', 'wifi_pin',
    'auth_token', 'api_key', 'Account Pass', 'Customer Pin',
    'WiFi Pin', 'Auth Token', 'pin', 'token', 'passkey', 'pinCode',
    'privateKey', 'tokenValue',
  ]) {
    assert.equal(isSecretCsvHeader(h), true, h);
  }
  // Verdict and ordinary columns stay exportable — bare
  // Conditional Pass above all.
  for (const h of [
    'Conditional Pass', 'conditionalPass', 'conditional_pass',
    'passStatus', 'passRatePercent', 'conditionalPassCount',
    'passenger', 'GPS Pin', 'Token Count', 'Name', 'Phone', 'CNIC',
    'Address', 'Outstanding Total (PKR)',
  ]) {
    assert.equal(isSecretCsvHeader(h), false, h);
  }
});

test('Batch23 CUST2: sentinel secrets never leave in the generic CSV', () => {
  const csv = generateCsvContent(
    [
      { key: 'name', label: 'Name' },
      { key: 'accountPass', label: 'Account' },
      { key: 'customerPass', label: 'Customer' },
      { key: 'devicePass', label: 'Device' },
      { key: 'portalPass', label: 'Portal' },
      { key: 'wifiPin', label: 'WiFi' },
      { key: 'apiKey', label: 'API' },
      { key: 'authToken', label: 'Auth' },
      { key: 'field1', label: 'WiFi Pin' },
      { key: 'verdict', label: 'Conditional Pass' },
    ],
    [{
      name: 'Pattern Fake', verdict: 'Pass',
      accountPass: 'FAKE-ACCOUNT-SECRET', customerPass: 'FAKE-CUSTOMER-SECRET',
      devicePass: 'FAKE-DEVICE-SECRET', portalPass: 'FAKE-PORTAL-SECRET',
      wifiPin: 'FAKE-PIN-SECRET', apiKey: 'FAKE-API-SECRET',
      authToken: 'FAKE-TOKEN-SECRET', field1: 'FAKE-LABEL-SECRET',
    }],
  );
  assert.doesNotMatch(csv, /SECRET/);
  assert.deepEqual(csv.replace(/^﻿/, '').split('\r\n'),
    ['Name,Conditional Pass', 'Pattern Fake,Pass']);
  // Array rows drop the same columns by header name.
  const arrayCsv = generateCsvContent(
    ['name', 'accountPass', 'wifiPin', 'apiKey', 'authToken', 'area'],
    [['Pattern Fake', 'FAKE-A-SECRET', 'FAKE-P-SECRET', 'FAKE-K-SECRET', 'FAKE-T-SECRET', 'Mohalla A']],
  );
  assert.doesNotMatch(arrayCsv, /SECRET/);
  assert.match(arrayCsv, /Pattern Fake,Mohalla A/);
  // Roster CSV: sentinel fields on the record never export, and
  // the CNIC column itself stays (warned about, not removed).
  const customer = {
    ...rawShapeCustomer([]),
    accountPass: 'FAKE-ACCOUNT-SECRET', wifiPin: 'FAKE-PIN-SECRET',
    apiKey: 'FAKE-API-SECRET', authToken: 'FAKE-TOKEN-SECRET',
  };
  const roster = generateCustomerRosterCsv([customer], { billingMonth: '2026-01' });
  assert.doesNotMatch(roster, /SECRET/);
  assert.equal(csvRows(roster)[0][3], 'CNIC');
  assert.equal(csvRows(roster)[1][3], '00000-0000000-0');
});

// ---------- 3. Export preview: phone + CNIC private warning ----------
test('Batch23 CUST3: preview warns phone + CNIC private in EN and UR', () => {
  assert.equal(TRANSLATIONS.en.cust_export_preview_private,
    'Contains phone + CNIC — keep private');
  assert.equal(TRANSLATIONS.ur.cust_export_preview_private,
    'فون اور شناختی کارڈ شامل ہے — نجی رکھیں');
  assert.equal(t('cust_export_preview_private', 'en'),
    'Contains phone + CNIC — keep private');
  assert.equal(t('cust_export_preview_private', 'ur'),
    'فون اور شناختی کارڈ شامل ہے — نجی رکھیں');
  // i18n parity: the new key exists on both sides, counts equal.
  assert.equal(Object.keys(TRANSLATIONS.en).length,
    Object.keys(TRANSLATIONS.ur).length);
  // Both previews (active + archived) share the one sync, and the
  // warning rides only when rows will actually export.
  const start = app.indexOf('function syncCustomerExportPreviews');
  const end = app.indexOf('\nfunction ', start);
  const sync = app.slice(start, end);
  assert.ok(sync.includes("if (safeCount > 0) parts.push(t('cust_export_preview_private'));"),
    'warning appended for a non-empty export set');
  assert.ok(sync.includes("syncOne('active', activeCount, 'customerExportPreview'"));
  assert.ok(sync.includes("syncOne('archived', archivedCount, 'archivedCustomerExportPreview'"));
  // The in-file note keeps its own phone/CNIC warning (unchanged),
  // and the CNIC column stays in the roster CSV.
  assert.match(TRANSLATIONS.en.cust_export_csv_note, /phone and CNIC details — keep it private/);
  assert.match(TRANSLATIONS.ur.cust_export_csv_note, /فون اور شناختی کارڈ کی تفصیل ہے — اسے نجی رکھیں/);
  const customer = rawShapeCustomer([]);
  const rows = csvRows(generateCustomerRosterCsv([customer], { billingMonth: '2026-01' }));
  assert.deepEqual(rows[0].slice(2, 4), ['Phone', 'CNIC']);
  assert.deepEqual(rows[1].slice(2, 4), ['03000000000', '00000-0000000-0']);
});
