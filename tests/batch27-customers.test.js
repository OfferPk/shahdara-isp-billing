/**
 * batch27-customers.test.js — Batch27 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. Billing-status filter (core filterCustomersByStatusCompute)
 *     matched bill.month raw, so a '2026/12' / '2026-1' / Urdu /
 *     fullwidth bill always read Not set while the card showed
 *     Pending/Paid/Partial. Fix: canonicalBillMonth talaash,
 *     duplicate sataron mein pehli priced satar (koi priced na ho
 *     to pehli), engine/table summary jaisa.
 *  2. CSV Total Collections / Receipts Count + received sort used
 *     a local sum: duplicate payment id on two months counted
 *     twice, a reversal row counted as a receipt, dateless / zero
 *     / plain-negative rows counted. Fix: shared receipt summary
 *     (core summarizeCustomerReceipts qaida — payment-id dedupe,
 *     voided bahar, reversal net bina count, valid date +
 *     positive) on the Batch21/22 bill universe (first row per
 *     canonical month, impossible month skipped), card jaisa.
 *  3. Secret guard let passValue / pinValue / passText / pinText /
 *     pass_value / "PIN Value", otp / otpCode / authCode /
 *     verificationCode and wifiKey / pppoeKey / routerKey export.
 *     Fix: blocked; verdict columns (Conditional Pass, Token
 *     Count, GPS Pin, passRatePercent) stay exportable.
 *  4. Urdu card health word: CUST_HEALTH_CATS never matched the
 *     real categories Good/Risk/Critical, so Urdu mode showed the
 *     English word. Fix: map to prof_health_cat_good/risk/
 *     critical (keys already exist); English byte-identical,
 *     insufficient waisa hi, Urdu lafz chhota hai (360px pill).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculatePaymentAllocations, filterCustomersByStatus,
  summarizeCustomerReceipts,
} from '../core.js';
import {
  customerReceiptSummary, generateCsvContent,
  generateCustomerRosterCsv, getCustomerTotalCollections,
  isSecretCsvHeader, sortCustomerRoster,
} from '../form-validation.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ref = new Date('2026-12-30T10:00:00+05:00');
const pay = (id, amount, date = '2026-12-10', extra = {}) =>
  ({ id, amount, date, method: 'Cash', ...extra });
const cust = (id, customerNumber, bills, extra = {}) => ({
  id, customerNumber, name: `Pattern ${id}`, phone: '03000000000',
  cnic: '00000-0000000-0', address: 'Pattern Street',
  serviceStatus: 'active', archived: false, bills, ...extra,
});
const stateOf = (customers) => ({ version: 1, nextCustomerNumber: 99, customers });
const csvRows = (csv) => csv.replace(/^﻿/, '').split('\r\n')
  .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '')));
const filterIds = (customers, billingStatus, month = '2026-12', extra = {}) =>
  filterCustomersByStatus(stateOf(customers),
    { billingStatus, month, ...extra }, ref).map((row) => row.id);

// ---------- 1. Billing-status filter: canonical month ----------

test('Batch27 CUST1: slash/dot/single-digit/Urdu/fullwidth bill months filter like the card', () => {
  const pending = cust('c-pending', 1, [
    { id: 'b1', month: '2026/12', dueAmount: 3000, payments: [] }]);
  const paid = cust('c-paid', 2, [
    { id: 'b2', month: '２０２６-１２', dueAmount: 3000, payments: [pay('p2', 3000)] }]);
  const partial = cust('c-partial', 3, [
    { id: 'b3', month: '2026-1', dueAmount: 3000, payments: [pay('p3', 1000, '2026-01-10')] }]);
  const urdu = cust('c-urdu', 4, [
    { id: 'b4', month: '۲۰۲۶-۱۲', dueAmount: 3000, payments: [] }]);
  const dot = cust('c-dot', 5, [
    { id: 'b5', month: '2026.12', dueAmount: 3000, payments: [pay('p5', 500)] }]);
  const unpriced = cust('c-unpriced', 6, [
    { id: 'b6', month: '2026/12', dueAmount: null, payments: [] }]);
  const arabic = cust('c-arabic', 7, [
    { id: 'b7', month: '٢٠٢٦-١٢', dueAmount: 3000, payments: [pay('p7', 3000)] }]);
  const all = [pending, paid, partial, urdu, dot, unpriced, arabic];

  assert.deepEqual(filterIds(all, 'pending'), ['c-pending', 'c-urdu']);
  assert.deepEqual(filterIds(all, 'paid'), ['c-paid', 'c-arabic']);
  assert.deepEqual(filterIds(all, 'partial'), ['c-dot']);
  // December mein c-partial ka bill hi nahi (uska bill January ka
  // hai) aur c-unpriced ka bill unpriced hai — dono Not set.
  assert.deepEqual(filterIds(all, 'not-set'), ['c-partial', 'c-unpriced']);
  // Single-digit month asked canonically: Partial, not Not set.
  assert.deepEqual(filterIds([partial], 'partial', '2026-01'), ['c-partial']);
  assert.deepEqual(filterIds([partial], 'not-set', '2026-01'), []);
  // Stored shapes are never rewritten by a filter read.
  assert.deepEqual(all.map((c) => c.bills[0].month),
    ['2026/12', '２０２６-１２', '2026-1', '۲۰۲۶-۱۲', '2026.12', '2026/12', '٢٠٢٦-١٢']);
});

test('Batch27 CUST1: duplicate satar — pehli priced jeet-ti hai, aam roster waisa hi', () => {
  // Unpriced first, priced second: engine/table summary is the
  // priced row (Pending) — the filter must not read Not set.
  const unpricedFirst = cust('d1', 1, [
    { id: 'd1a', month: '2026/12', dueAmount: null, payments: [] },
    { id: 'd1b', month: '2026-12', dueAmount: 3000, payments: [] }]);
  assert.deepEqual(filterIds([unpricedFirst], 'pending'), ['d1']);
  assert.deepEqual(filterIds([unpricedFirst], 'not-set'), []);

  // Priced first, unpriced duplicate second: still Pending.
  const pricedFirst = cust('d2', 2, [
    { id: 'd2a', month: '2026-12', dueAmount: 3000, payments: [] },
    { id: 'd2b', month: '2026/12', dueAmount: null, payments: [] }]);
  assert.deepEqual(filterIds([pricedFirst], 'pending'), ['d2']);

  // Two priced duplicates, first settled: Paid (merged summary).
  const twoPriced = cust('d3', 3, [
    { id: 'd3a', month: '2026/12', dueAmount: 3000, payments: [pay('pd3', 3000)] },
    { id: 'd3b', month: '2026-12', dueAmount: 2000, payments: [] }]);
  assert.deepEqual(filterIds([twoPriced], 'paid'), ['d3']);

  // Flagged zero-priced slash bill is Paid, never Not set.
  const zeroPriced = cust('d4', 4, [
    { id: 'd4a', month: '2026/12', dueAmount: 0, isZeroPriced: true, payments: [] }]);
  assert.deepEqual(filterIds([zeroPriced], 'paid'), ['d4']);
  assert.deepEqual(filterIds([zeroPriced], 'not-set'), []);

  // Impossible month is no month: Not set, and it never leaks
  // into December.
  const impossible = cust('d5', 5, [
    { id: 'd5a', month: '2026/13', dueAmount: 3000, payments: [] }]);
  assert.deepEqual(filterIds([impossible], 'not-set'), ['d5']);
  assert.deepEqual(filterIds([impossible], 'pending'), []);

  // Aam roster: normal YYYY-MM rows, service + query gates intact.
  const normalPending = cust('d6', 6, [
    { id: 'd6a', month: '2026-12', dueAmount: 3000, payments: [] }]);
  const normalPaidOffline = cust('d7', 7, [
    { id: 'd7a', month: '2026-12', dueAmount: 3000, payments: [pay('pd7', 3000)] }],
    { serviceStatus: 'offline' });
  const roster = [normalPending, normalPaidOffline];
  assert.deepEqual(filterIds(roster, 'pending'), ['d6']);
  assert.deepEqual(filterIds(roster, 'paid'), ['d7']);
  assert.deepEqual(filterIds(roster, 'all'), ['d6', 'd7']);
  assert.deepEqual(filterIds(roster, 'paid', '2026-12', { serviceStatus: 'active' }), []);
  assert.deepEqual(filterIds(roster, 'paid', '2026-12', { serviceStatus: 'offline' }), ['d7']);
});

// ---------- 2. Shared receipt summary: CSV + received sort ----------

const reversalPair = () => cust('r1', 1, [
  { id: 'rb1', month: '2026-11', dueAmount: 3000, payments: [pay('rp1', 3000, '2026-11-10')] },
  { id: 'rb2', month: '2026-12', dueAmount: 3000, payments: [
    pay('rp2', -3000, '2026-12-05',
      { reversalLink: { reversesPaymentId: 'rp1', reason: 'Fake undo', date: '2026-12-05' } })] },
]);
const duplicateId = () => cust('r2', 2, [
  { id: 'db1', month: '2026-11', dueAmount: 3000, payments: [pay('p1', 3000, '2026-11-10')] },
  { id: 'db2', month: '2026-12', dueAmount: 3000, payments: [pay('p1', 3000, '2026-12-10')] },
]);
const rosterCells = (customer) => csvRows(generateCustomerRosterCsv([customer], {
  billingMonth: '2026-12',
  allocations: calculatePaymentAllocations(stateOf([customer])),
}))[1];

test('Batch27 CUST2: reversal pair card 0 (1) = CSV 0 (1); duplicate id card 3000 (1) = CSV 3000 (1)', () => {
  for (const [customer, total, count] of [
    [reversalPair(), 0, 1],
    [duplicateId(), 3000, 1],
  ]) {
    const card = summarizeCustomerReceipts(customer);
    assert.equal(card.total, total, 'card total');
    assert.equal(card.receiptCount, count, 'card count');
    const cells = rosterCells(customer);
    assert.equal(cells[12], String(total), 'CSV Total Collections = card');
    assert.equal(cells[20], String(count), 'CSV Receipts Count = card');
    assert.equal(getCustomerTotalCollections(customer), total);
    assert.deepEqual(
      { total: customerReceiptSummary(customer).total,
        receiptCount: customerReceiptSummary(customer).receiptCount },
      { total, receiptCount: count });
  }
});

test('Batch27 CUST2: voided, dateless, zero, plain-negative aur junk rows receipt nahi', () => {
  const messy = cust('r5', 5, [
    { id: 'xb1', month: '2026-12', dueAmount: 3000, payments: [
      pay('x1', 3000),
      pay('x2', 700, 'not-a-date'),
      pay('x3', 0),
      pay('x4', -500),
      pay('x5', 'abc'),
      pay('x6', 2000, '2026-12-11', { voided: true }),
    ] }]);
  const card = summarizeCustomerReceipts(messy);
  assert.equal(card.total, 3000);
  assert.equal(card.receiptCount, 1);
  const cells = rosterCells(messy);
  assert.equal(cells[12], '3000');
  assert.equal(cells[20], '1');
  assert.equal(getCustomerTotalCollections(messy), 3000);
  // Khali / junk customer: 0, crash kabhi nahi.
  assert.equal(getCustomerTotalCollections(null), 0);
  assert.equal(getCustomerTotalCollections({ bills: 'junk' }), 0);
  assert.equal(customerReceiptSummary(null).receiptCount, 0);
});

test('Batch27 CUST2: duplicate-month first row + impossible month skip barqarar (Batch22/23)', () => {
  // Bill universe unchanged: first row per canonical month wins,
  // impossible month skipped — only the receipt qaida is shared.
  const shapes = cust('s1', 1, [
    { id: 'sb1', month: '2026-01', dueAmount: 1500, payments: [pay('sp1', 1000, '2026-01-10')] },
    { id: 'sb2', month: '2026-1', dueAmount: 1500, payments: [pay('sp2', 1000, '2026-01-10')] },
    { id: 'sb3', month: '2026-02', dueAmount: 1500, payments: [
      pay('sp3', 500, '2026-02-10'), pay('sp4', 700, '2026-02-11', { voided: true })] },
    { id: 'sb4', month: '2026-13', dueAmount: 1500, payments: [pay('sp5', 9999, '2026-02-10')] },
  ]);
  assert.equal(getCustomerTotalCollections(shapes), 1500);
  assert.equal(customerReceiptSummary(shapes).receiptCount, 2);
});

test('Batch27 CUST2: aam roster CSV byte-identical; received sort shared summary par', () => {
  const normal = cust('n1', 3, [
    { id: 'nb1', month: '2026-11', dueAmount: 3000, payments: [
      pay('n1p', 3000, '2026-11-10'), pay('n2p', 500, '2026-11-20')] },
    { id: 'nb2', month: '2026-12', dueAmount: 3000, payments: [pay('n3p', 1500)] },
  ], { packageSpeed: '20 Mbps', monthlySellingAmount: 3000 });
  const csv = generateCustomerRosterCsv([normal], {
    billingMonth: '2026-12',
    allocations: calculatePaymentAllocations(stateOf([normal])),
  });
  assert.equal(csv,
    '﻿"Customer #","Customer Name","Phone","CNIC","Area / Mohalla","Zone","Address","Package Plan","Monthly Fee (PKR)","Service Status","Billing Status (2026-12)","Balance Due (PKR)","Total Collections (PKR)","Urdu Name","WhatsApp","Alternate Phone","Father / Reference","Connection Date","Outstanding Total (PKR)","Manual Baqaya (PKR)","Receipts Count","Archived","Archived Date","Disconnect Reason"\r\n'
    + '"3","Pattern n1","03000000000","00000-0000000-0","","","Pattern Street","20 Mbps","3000","Active","PARTIAL","1000","5000","","03000000000","","","","1000","0","3","No","",""');

  // Received sort: duplicate-id 3000 (not 6000) and reversal-net 0
  // rank by the shared summary; ties keep number order.
  const genuine = cust('g1', 1, [
    { id: 'gb1', month: '2026-12', dueAmount: 5000, payments: [pay('gp1', 4500)] }]);
  const dup = duplicateId(); // shared total 3000, old sum 6000
  const reversed = reversalPair(); // shared total 0
  const tieA = cust('t1', 8, [
    { id: 'tb1', month: '2026-12', dueAmount: 3000, payments: [pay('tp1', 1000)] }]);
  const tieB = cust('t2', 9, [
    { id: 'tb2', month: '2026-12', dueAmount: 3000, payments: [pay('tp2', 1000)] }]);
  const roster = [reversed, dup, genuine, tieB, tieA];
  assert.deepEqual(
    sortCustomerRoster(roster, { sortBy: 'received-desc' }).map((c) => c.id),
    ['g1', 'r2', 't1', 't2', 'r1']);
  assert.deepEqual(
    sortCustomerRoster(roster, { sortBy: 'received-asc' }).map((c) => c.id),
    ['r1', 't1', 't2', 'r2', 'g1']);
});

// ---------- 3. Secret guard ----------

test('Batch27 CUST3: pass/pin value-text, otp/auth/verification code, wifi/pppoe/router key band', () => {
  for (const h of [
    'passValue', 'pinValue', 'passText', 'pinText', 'pass_value',
    'pin_text', 'PIN Value', 'Pass Text', 'passvalue', 'pinvalue',
    'otp', 'otpCode', 'OTP Code', 'otp_code', 'otpValue',
    'authCode', 'auth_code', 'Auth Code', 'authcode',
    'verificationCode', 'Verification Code', 'verification_code',
    'wifiKey', 'pppoeKey', 'routerKey', 'WiFi Key', 'wifi_key',
    'router_key', 'customerWifiKey', 'myRouterKey',
    // Purani hifazat barqarar:
    'password', 'pppoePassword', 'apiKey', 'authToken', 'wifiPin',
    'accountPass', 'passcode', 'pincode', 'پاس ورڈ',
  ]) {
    assert.equal(isSecretCsvHeader(h), true, h);
  }
  // Verdict / aam column mehfooz — export hotay hain.
  for (const h of [
    'Conditional Pass', 'Token Count', 'GPS Pin', 'passRatePercent',
    'conditionalPass', 'conditional_pass', 'passStatus',
    'conditionalPassCount', 'passenger', 'OTP Count',
    'Name', 'Phone', 'CNIC', 'Address', 'Outstanding Total (PKR)',
    'Receipts Count', 'Total Collections (PKR)',
  ]) {
    assert.equal(isSecretCsvHeader(h), false, h);
  }
});

test('Batch27 CUST3: sentinel secrets generic CSV aur roster CSV dono se bahar', () => {
  const csv = generateCsvContent(
    [
      { key: 'name', label: 'Name' },
      { key: 'passValue', label: 'Pass' },
      { key: 'pinText', label: 'Pin' },
      { key: 'field1', label: 'PIN Value' },
      { key: 'otpCode', label: 'OTP' },
      { key: 'authCode', label: 'Auth' },
      { key: 'verificationCode', label: 'Verify' },
      { key: 'wifiKey', label: 'WiFi' },
      { key: 'pppoeKey', label: 'PPPoE' },
      { key: 'routerKey', label: 'Router' },
      { key: 'verdict', label: 'Conditional Pass' },
      { key: 'tokens', label: 'Token Count' },
      { key: 'gps', label: 'GPS Pin' },
      { key: 'rate', label: 'passRatePercent' },
    ],
    [{
      name: 'Pattern Fake', passValue: 'FAKE-PASS-VALUE',
      pinText: 'FAKE-PIN-TEXT', field1: 'FAKE-PIN-VALUE',
      otpCode: 'FAKE-OTP', authCode: 'FAKE-AUTH',
      verificationCode: 'FAKE-VERIFY', wifiKey: 'FAKE-WIFI-KEY',
      pppoeKey: 'FAKE-PPPOE-KEY', routerKey: 'FAKE-ROUTER-KEY',
      verdict: 'Yes', tokens: 3, gps: 'Pattern Pin', rate: 98,
    }],
  );
  assert.doesNotMatch(csv, /FAKE-/);
  assert.match(csv, /Conditional Pass/);
  assert.match(csv, /Token Count/);
  assert.match(csv, /GPS Pin/);
  assert.match(csv, /passRatePercent/);
  assert.match(csv, /Pattern Fake/);

  // Roster sentinel bahar barqarar: fixed columns, secret fields
  // kabhi nahi — chahe customer record par maujood hon.
  const sentinel = cust('sec1', 1, [
    { id: 'secb1', month: '2026-12', dueAmount: 3000, payments: [pay('secp1', 3000)] },
  ], {
    password: 'FAKE-PASSWORD', passValue: 'FAKE-PASS-VALUE',
    pinValue: 'FAKE-PIN-VALUE', otpCode: 'FAKE-OTP',
    wifiKey: 'FAKE-WIFI-KEY', pppoePassword: 'FAKE-PPPOE',
  });
  const rosterCsv = generateCustomerRosterCsv([sentinel], {
    billingMonth: '2026-12',
    allocations: calculatePaymentAllocations(stateOf([sentinel])),
  });
  assert.doesNotMatch(rosterCsv, /FAKE-/);
  assert.doesNotMatch(rosterCsv.split('\r\n')[0].toLowerCase(), /password|otp|wifi/);
});

// ---------- 4. Urdu card health lafz ----------

test('Batch27 CUST4: Good/Risk/Critical prof_health_cat_* par map; English waisa, Urdu chhota', () => {
  const app = read('app.js');
  const cardStart = app.indexOf('function customerCardMarkup');
  assert.ok(cardStart >= 0, 'customerCardMarkup maujood hai');
  const cardSlice = app.slice(cardStart, cardStart + 12000);
  assert.match(cardSlice,
    /'Good': 'prof_health_cat_good', 'Risk': 'prof_health_cat_risk', 'Critical': 'prof_health_cat_critical'/);
  // Insufficient shaklein waisi hi hain.
  assert.match(cardSlice,
    /'Insufficient history': 'cust_health_cat_insufficient'/);
  assert.match(cardSlice, /t\('cust_health_cat_insufficient'\)/);

  // Keys maujood hain; English lafz raw category ke barabar hai
  // (byte-identical), Urdu lafz us se chhota hai — 360px pill
  // mein katnay ka khatra kam, zyada nahi.
  for (const [category, key, urdu] of [
    ['Good', 'prof_health_cat_good', 'اچھی'],
    ['Risk', 'prof_health_cat_risk', 'خطرہ'],
    ['Critical', 'prof_health_cat_critical', 'نازک'],
  ]) {
    assert.equal(TRANSLATIONS.en[key], category, `${key} English`);
    assert.equal(TRANSLATIONS.ur[key], urdu, `${key} Urdu`);
    assert.ok(TRANSLATIONS.ur[key].length <= category.length,
      `${key} Urdu lafz English se lamba nahi hai`);
  }
  // Sab se lamba English lafz Critical (8) Urdu mein نازک (4) hai.
  assert.ok(TRANSLATIONS.ur.prof_health_cat_critical.length
    < 'Critical'.length);
  // Insufficient English/Urdu bhi waisa hi hai.
  assert.equal(TRANSLATIONS.en.cust_health_cat_insufficient, 'New');
  assert.equal(TRANSLATIONS.ur.cust_health_cat_insufficient, 'نیا');
});
