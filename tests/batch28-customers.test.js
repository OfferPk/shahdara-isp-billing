/**
 * batch28-customers.test.js — Batch28 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. Card/profile status alag: card pehli canonical satar,
 *     customerBillForMonth pehli matching priced ko tarjeeh nahi
 *     deta tha, profile raw month parhta tha. Bill 2026/12 3,000
 *     adaigi 1,000: profile Not set/received 0, table/CSV/filter
 *     Partial 2,000. Duplicate unpriced pehle: card Not set, table
 *     Pending 3,000. Fix: EK shared canonical finder pehli priced
 *     satar, card+profile wohi, received duplicate merged
 *     adaigiyon se, voided/reversal qaida barqarar.
 *  2. Paid pill maafi ko paid rakam gintaa tha (billAmountCents>0
 *     aur poora bill jama). Waiver 3,000 cash 0 + concession 500
 *     cash 2,500: pill count 2 total 6,000, asal cash 2,500;
 *     zero-priced paid pill se bahar, filter mein andar. Fix:
 *     membership balance-zero zero-priced samet; total asal
 *     applied (cash+carried credit, waiver/concession/deposit/
 *     discount stamp bahar) aur label wazeh ("applied").
 *  3. Lifetime receipts alag: card/profile raw
 *     summarizeCustomerReceipts, CSV/sort sirf pehli satar per
 *     canonical mahina. Duplicate 2026-12 1,000 + 2026/12 alag
 *     2,000 + namumkin 2026-13 4,000: card 7,000/3, CSV 1,000/1
 *     halanke bill band. Fix: EK receipt universe — canonical
 *     duplicate sataron ki alag adaigiyan shamil, payment-id
 *     dedupe barqarar, namumkin mahina har jagah bahar.
 *  4. "Any identifier" CNIC/identity nahi dhoondta tha (sirf
 *     naam/area/address/phone). CNIC fragment/full, PPPoE, MAC,
 *     static IP sab 0 result. Fix: CNIC digit-match + maujooda
 *     identitySearchMatches, exact-ID/phone tarjeeh barqarar,
 *     typed query preview/filename/toast mein kabhi nahi.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculatePaymentAllocations, derivedBillStatus,
  filterCustomersByStatus,
} from '../core.js';
import {
  customerBillForMonth, customerMonthBilling, customerMonthPayments,
  customerReceiptSummary, generateCustomerRosterCsv,
  getCustomerTotalCollections, sortCustomerRoster,
} from '../form-validation.js';
import { currentBillPresentation } from '../profile-ui.js';
import {
  applyRosterPillFilter, buildRosterPillSummary,
} from '../roster-quick-filters.js';
import {
  filterCustomersByUnifiedIdentifier, unifiedIdentifierEmptyText,
  unifiedIdentifierMatches,
} from '../unified-identifier-search.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ref = new Date('2026-12-30T10:00:00+05:00');
const pay = (id, amount, date = '2026-12-10', extra = {}) =>
  ({ id, amount, date, method: 'Cash', ...extra });
const cust = (id, customerNumber, bills, extra = {}) => ({
  id, customerNumber, name: `Pattern ${id}`, phone: '03000000000',
  cnic: '11111-2222222-3', address: 'Pattern Street',
  serviceStatus: 'active', archived: false, bills, ...extra,
});
const stateOf = (customers) => ({ version: 1, nextCustomerNumber: 99, customers });
const allocOf = (customers) => calculatePaymentAllocations(stateOf(customers));
const csvCells = (customer, month = '2026-12') =>
  generateCustomerRosterCsv([customer], {
    billingMonth: month, allocations: allocOf([customer]),
  }).replace(/^﻿/, '').split('\r\n')[1]
    .split(',').map((cell) => cell.replace(/^"|"$/g, ''));
const filterIds = (customers, billingStatus, month = '2026-12') =>
  filterCustomersByStatus(stateOf(customers),
    { billingStatus, month }, ref).map((row) => row.id);

// ---------- 1. Shared canonical finder: card + profile + table ----------

test('Batch28 CUST1: slash bill 3,000 adaigi 1,000 — profile/table/CSV/filter sab Partial 2,000', () => {
  const customer = cust('c1', 1, [
    { id: 'b1', month: '2026/12', dueAmount: 3000, payments: [pay('p1', 1000)] }]);
  const allocations = allocOf([customer]);

  const profile = currentBillPresentation(customer, '2026-12', allocations);
  assert.equal(profile.status, 'partial');
  assert.equal(profile.statusLabel, 'Partial');
  assert.equal(profile.billAmount, 3000);
  assert.equal(profile.receivedAmount, 1000);
  assert.equal(profile.receiptCount, 1);
  assert.equal(profile.balanceDueCents, 200000);

  assert.deepEqual(customerMonthBilling(customer, '2026-12', allocations),
    { status: 'partial', balance: 2000 });
  assert.equal(customerBillForMonth(customer, '2026-12').id, 'b1');
  assert.deepEqual(filterIds([customer], 'partial'), ['c1']);
  const cells = csvCells(customer);
  assert.equal(cells[10], 'PARTIAL');
  assert.equal(cells[11], '2000');
  // Stored shape kabhi rewrite nahi hoti.
  assert.equal(customer.bills[0].month, '2026/12');
});

test('Batch28 CUST1: duplicate unpriced pehle, priced baad mein — card/profile/table Pending 3,000', () => {
  const customer = cust('c2', 2, [
    { id: 'b2a', month: '2026-12', dueAmount: null, payments: [] },
    { id: 'b2b', month: '2026/12', dueAmount: 3000, payments: [] }]);
  const allocations = allocOf([customer]);

  // Finder pehli PRICED satar deta hai — card ka derived status
  // ab Not set nahi, table wala Pending hai.
  const found = customerBillForMonth(customer, '2026-12');
  assert.equal(found.id, 'b2b');
  assert.equal(derivedBillStatus(customer, found, allocations), 'pending');

  const profile = currentBillPresentation(customer, '2026-12', allocations);
  assert.equal(profile.status, 'pending');
  assert.equal(profile.billAmount, 3000);
  assert.equal(profile.receivedAmount, 0);
  assert.equal(profile.receivedAmountLabel, 'No receipts');
  assert.equal(profile.balanceDueCents, 300000);

  assert.deepEqual(customerMonthBilling(customer, '2026-12', allocations),
    { status: 'pending', balance: 3000 });
  assert.deepEqual(filterIds([customer], 'pending'), ['c2']);
  const cells = csvCells(customer);
  assert.equal(cells[10], 'PENDING');
  assert.equal(cells[11], '3000');

  // Neighbour: priced pehle, unpriced duplicate baad mein — waisa hi.
  const pricedFirst = cust('c2b', 22, [
    { id: 'b2c', month: '2026-12', dueAmount: 3000, payments: [] },
    { id: 'b2d', month: '2026/12', dueAmount: null, payments: [] }]);
  assert.equal(customerBillForMonth(pricedFirst, '2026-12').id, 'b2c');
  assert.equal(
    currentBillPresentation(pricedFirst, '2026-12', allocOf([pricedFirst])).status,
    'pending');
});

test('Batch28 CUST1: received duplicate merged adaigiyon se, voided/reversal qaida barqarar', () => {
  // Adaigi unpriced duplicate par hai, priced satar khaali hai —
  // received phir bhi 1,000 hai, status Partial.
  const merged = cust('c3', 3, [
    { id: 'b3a', month: '2026-12', dueAmount: null, payments: [pay('p3a', 1000)] },
    { id: 'b3b', month: '2026/12', dueAmount: 3000, payments: [pay('p3b', 2000, '2026-12-11')] }]);
  const allocations = allocOf([merged]);
  const profile = currentBillPresentation(merged, '2026-12', allocations);
  assert.equal(profile.status, 'paid');
  assert.equal(profile.receivedAmount, 3000);
  assert.equal(profile.receiptCount, 2);
  assert.equal(profile.balanceDueCents, 0);
  // Bina allocation summary ke fallback bhi merged hai.
  assert.deepEqual(customerMonthBilling(merged, '2026-12', null),
    { status: 'paid', balance: 0 });
  assert.deepEqual(
    customerMonthPayments(merged, '2026-12').map((p) => p.id), ['p3a', 'p3b']);

  // Exact-copy receipt do sataron par ek dafa hai.
  const copy = cust('c3b', 33, [
    { id: 'b3c', month: '2026-12', dueAmount: 3000, payments: [pay('pc1', 1000)] },
    { id: 'b3d', month: '2026/12', dueAmount: 3000, payments: [pay('pc1', 1000)] }]);
  assert.equal(customerMonthPayments(copy, '2026-12').length, 1);
  assert.equal(
    currentBillPresentation(copy, '2026-12', allocOf([copy])).receivedAmount, 1000);

  // Voided bahar, reversal net: 2,000 − 500 reversal = 1,500,
  // voided 1,000 kabhi received nahi, receipt count 1.
  const voided = cust('c4', 4, [
    { id: 'b4', month: '2026-12', dueAmount: 3000, payments: [
      pay('p4a', 2000),
      pay('p4b', 1000, '2026-12-11', { voided: true }),
      pay('p4c', -500, '2026-12-12', {
        reversalLink: { reversesPaymentId: 'p4a', reason: 'Fake undo', date: '2026-12-12' },
      }),
    ] }]);
  const voidedProfile = currentBillPresentation(voided, '2026-12', allocOf([voided]));
  assert.equal(voidedProfile.status, 'partial');
  assert.equal(voidedProfile.receivedAmount, 1500);
  assert.equal(voidedProfile.receiptCount, 1);
  assert.equal(voidedProfile.balanceDueCents, 150000);
  // Summary ke baghair bhi wohi received hai.
  assert.equal(currentBillPresentation(voided, '2026-12', null).receivedAmount, 1500);
});

test('Batch28 CUST1 neighbours: zero-priced duplicate, unpriced-only, no bill', () => {
  const zeroDup = cust('c5', 5, [
    { id: 'b5a', month: '2026-12', dueAmount: null, payments: [] },
    { id: 'b5b', month: '2026/12', dueAmount: 0, isZeroPriced: true, payments: [] }]);
  assert.equal(customerBillForMonth(zeroDup, '2026-12').id, 'b5b');
  assert.equal(
    currentBillPresentation(zeroDup, '2026-12', allocOf([zeroDup])).status, 'paid');

  const unpricedOnly = cust('c6', 6, [
    { id: 'b6', month: '2026/12', dueAmount: null, payments: [] }]);
  const unpricedProfile =
    currentBillPresentation(unpricedOnly, '2026-12', allocOf([unpricedOnly]));
  assert.equal(unpricedProfile.status, 'not-set');
  assert.equal(unpricedProfile.billAmount, null);
  assert.equal(unpricedProfile.receivedAmount, 0);

  const noBill = cust('c7', 7, []);
  const noBillProfile = currentBillPresentation(noBill, '2026-12', allocOf([noBill]));
  assert.equal(noBillProfile.status, 'not-set');
  assert.equal(noBillProfile.receiptCount, 0);
  assert.equal(customerBillForMonth(noBill, '2026-12'), null);
});

// ---------- 2. Paid pill: asal applied, zero-priced andar ----------

test('Batch28 CUST2: waiver 3,000 cash 0 + concession 500 cash 2,500 + zero-priced — count 3, total 2,500', () => {
  const waiver = cust('w1', 1, [
    { id: 'bw', month: '2026-12', dueAmount: 3000, firstMonthWaivedAmount: 3000, payments: [] }]);
  const concession = cust('w2', 2, [
    { id: 'bc', month: '2026-12', dueAmount: 3000, concessionAmount: 500,
      payments: [pay('pw2', 2500)] }]);
  const zero = cust('w3', 3, [
    { id: 'bz', month: '2026-12', dueAmount: 0, isZeroPriced: true, payments: [] }]);
  const all = [waiver, concession, zero];
  const summary = buildRosterPillSummary(all, allocOf(all), { month: '2026-12' });

  assert.equal(summary.pills.paid.count, 3);
  assert.equal(summary.pills.paid.totalCents, 250000);
  assert.deepEqual([...summary.pills.paid.memberIds].sort(), ['w1', 'w2', 'w3']);
  // Filter bhi wohi teen deta hai — zero-priced ab pill/filter ek hain.
  assert.deepEqual(
    applyRosterPillFilter(all, summary, 'paid').map((c) => c.id),
    ['w1', 'w2', 'w3']);
  assert.deepEqual(filterIds(all, 'paid'), ['w1', 'w2', 'w3']);
});

test('Batch28 CUST2 neighbours: deposit/discount stamp bahar, carried credit andar, overpay capped', () => {
  const deposit = cust('d1', 1, [
    { id: 'bd', month: '2026-12', dueAmount: 3000, depositOffsetAmount: 3000, payments: [] }]);
  const discount = cust('d2', 2, [
    { id: 'bdis', month: '2026-12', dueAmount: 3000,
      payments: [pay('pd2', 2500, '2026-12-10', { discount: 500 })] }]);
  const carried = cust('d3', 3, [
    { id: 'bn', month: '2026-11', dueAmount: 3000, payments: [pay('pd3', 6000, '2026-11-10')] },
    { id: 'bdec', month: '2026-12', dueAmount: 3000, payments: [] }]);
  const overpaid = cust('d4', 4, [
    { id: 'bo', month: '2026-12', dueAmount: 3000, payments: [pay('pd4', 4500)] }]);
  const partial = cust('d5', 5, [
    { id: 'bp', month: '2026-12', dueAmount: 3000, payments: [pay('pd5', 1000)] }]);
  const unpriced = cust('d6', 6, [
    { id: 'bu', month: '2026-12', dueAmount: null, payments: [pay('pd6', 3000)] }]);
  const all = [deposit, discount, carried, overpaid, partial, unpriced];
  const summary = buildRosterPillSummary(all, allocOf(all), { month: '2026-12' });

  // Paid: deposit (0) + discount cash (2,500) + carried credit
  // (3,000) + overpaid applied capped (3,000) = 8,500. Partial aur
  // unpriced bahar hain.
  assert.equal(summary.pills.paid.count, 4);
  assert.equal(summary.pills.paid.totalCents, 850000);
  assert.deepEqual([...summary.pills.paid.memberIds].sort(),
    ['d1', 'd2', 'd3', 'd4']);
  // Overpaid ka baqi credit pill mein hai, paid total mein nahi.
  assert.equal(summary.pills.credit.totalCents, 150000 + 300000);
});

test('Batch28 CUST2: Paid pill label wazeh hai (applied), nayi i18n key app mein', () => {
  const app = read('app.js');
  assert.ok(app.includes("t('cust_pill_paid_applied')"),
    'paid pill total carries the applied word key');
  assert.ok(app.includes("def.id === 'paid'"),
    'applied word only on the paid pill total');
});

// ---------- 3. Ek receipt universe ----------

test('Batch28 CUST3: duplicate 1,000 + 2,000 + namumkin 4,000 — har jagah 3,000 (2)', () => {
  const customer = cust('r1', 1, [
    { id: 'br1', month: '2026-12', dueAmount: 3000, payments: [pay('pr1', 1000)] },
    { id: 'br2', month: '2026/12', dueAmount: 3000, payments: [pay('pr2', 2000, '2026-12-11')] },
    { id: 'br3', month: '2026-13', dueAmount: 3000, payments: [pay('pr3', 4000, '2026-12-12')] },
  ]);
  const summary = customerReceiptSummary(customer);
  assert.equal(summary.total, 3000);
  assert.equal(summary.receiptCount, 2);
  assert.equal(getCustomerTotalCollections(customer), 3000);

  const cells = csvCells(customer);
  assert.equal(cells[10], 'PAID');
  assert.equal(cells[12], '3000', 'CSV Total Collections = card/profile');
  assert.equal(cells[20], '2', 'CSV Receipts Count = card/profile');

  // Received sort bhi wohi 3,000 par rank karta hai.
  const smaller = cust('r2', 2, [
    { id: 'br4', month: '2026-12', dueAmount: 3000, payments: [pay('pr4', 2000)] }]);
  assert.deepEqual(
    sortCustomerRoster([smaller, customer], { sortBy: 'received-desc' })
      .map((c) => c.id),
    ['r1', 'r2']);

  // Card/profile app mein bhi wohi shared summary parhtay hain —
  // raw summarizeCustomerReceipts(customer) kahin baqi nahi.
  const app = read('app.js');
  assert.ok(!app.includes('summarizeCustomerReceipts(customer)'),
    'card/profile no longer read the raw receipt universe');
  assert.equal(
    app.split('customerReceiptSummary(customer)').length - 1, 2,
    'card + profile both read customerReceiptSummary');
});

test('Batch28 CUST3 neighbours: copy dedupe, voided/reversal, namumkin-only, aam roster', () => {
  // Copy receipt duplicate sataron par ek dafa (payment-id dedupe).
  const copy = cust('r3', 3, [
    { id: 'br5', month: '2026-12', dueAmount: 3000, payments: [pay('pr5', 1000)] },
    { id: 'br6', month: '2026/12', dueAmount: 3000, payments: [pay('pr5', 1000)] }]);
  assert.deepEqual(
    [customerReceiptSummary(copy).total, customerReceiptSummary(copy).receiptCount],
    [1000, 1]);

  // Duplicate satar par voided bahar, reversal net bina count.
  const messy = cust('r4', 4, [
    { id: 'br7', month: '2026-12', dueAmount: 3000, payments: [pay('pr7', 3000)] },
    { id: 'br8', month: '2026/12', dueAmount: 3000, payments: [
      pay('pr8', 700, '2026-12-11', { voided: true }),
      pay('pr9', -1000, '2026-12-12', {
        reversalLink: { reversesPaymentId: 'pr7', reason: 'Fake undo', date: '2026-12-12' },
      }),
    ] }]);
  assert.deepEqual(
    [customerReceiptSummary(messy).total, customerReceiptSummary(messy).receiptCount],
    [2000, 1]);

  // Sirf namumkin mahina: receipt universe khaali, har jagah.
  const impossible = cust('r5', 5, [
    { id: 'br9', month: '2026-13', dueAmount: 3000, payments: [pay('pr10', 4000)] }]);
  assert.deepEqual(
    [customerReceiptSummary(impossible).total,
      customerReceiptSummary(impossible).receiptCount],
    [0, 0]);
  assert.equal(csvCells(impossible)[12], '0');

  // Aam roster waisa hi.
  const normal = cust('r6', 6, [
    { id: 'br10', month: '2026-11', dueAmount: 3000, payments: [pay('pr11', 3000, '2026-11-10')] },
    { id: 'br11', month: '2026-12', dueAmount: 3000, payments: [pay('pr12', 1500)] }]);
  assert.deepEqual(
    [customerReceiptSummary(normal).total, customerReceiptSummary(normal).receiptCount],
    [4500, 2]);
});

// ---------- 4. Any identifier: CNIC + identity ----------

const identityCustomer = () => cust('i1', 7, [], {
  cnic: '35202-1234567-1',
  pppoeUsername: 'pattern-user-7',
  macAddress: 'AA:BB:CC:DD:EE:FF',
  staticIp: '192.168.9.7',
  serialNumber: 'SN-7788',
});
const unifiedIds = (customers, query) =>
  filterCustomersByUnifiedIdentifier(customers, query).map((c) => c.id);

test('Batch28 CUST4: CNIC full/fragment, PPPoE, MAC, static IP, serial — sab miltay hain', () => {
  const customer = identityCustomer();
  const other = cust('i2', 8, [], { phone: '03011111111' });
  const all = [customer, other];
  for (const query of [
    '35202-1234567-1', // CNIC full
    '3520212345671', // CNIC baghair dash
    '1234567', // CNIC fragment
    '35202 1234567 1', // CNIC spaces ke saath
    '۱۲۳۴۵۶۷', // CNIC fragment Urdu digits mein
    'pattern-user-7', // PPPoE (dashed shakl)
    'pattern-user', // PPPoE fragment
    'AA:BB:CC:DD:EE:FF', // MAC full
    'aabbcc', // MAC separator-free fragment
    'AA-BB-CC', // MAC dash fragment
    '192.168.9.7', // static IP full
    '192.168.9', // static IP fragment
    'SN-7788', // router serial
  ]) {
    assert.deepEqual(unifiedIds(all, query), ['i1'], `query: ${query}`);
    assert.equal(unifiedIdentifierMatches(customer, query), true, `predicate: ${query}`);
  }
});

test('Batch28 CUST4 neighbours: exact-ID tarjeeh, phone barqarar, andaza kabhi nahi', () => {
  const exact = cust('1234', 9, [], { phone: '03022222222' });
  const cnicHolder = identityCustomer(); // CNIC mein 1234 hai? nahi — neechay wala
  const cnic1234 = cust('i3', 10, [], {
    cnic: '11111-1234444-5', phone: '03012340000',
  });
  // Exact ID akela jawab hai, CNIC/phone look-alike saath nahi aata.
  assert.deepEqual(unifiedIds([exact, cnic1234], '1234'), ['1234']);
  // Phone fragment barqarar hai.
  assert.deepEqual(unifiedIds([cnicHolder], '0000000'), ['i1']);
  // Explicit ID baghair hit ke phone ka andaza nahi lagata.
  assert.deepEqual(unifiedIds([cnicHolder], '#999'), []);
  assert.deepEqual(unifiedIds([cnicHolder], 'seed-999'), []);
  assert.deepEqual(unifiedIds([cnicHolder], 'user-999'), []);
  // Mixed name+digits: dono hisay lazmi — CNIC fragment akela
  // naam ke saath bypass nahi hota.
  assert.deepEqual(unifiedIds([cnicHolder], 'pattern 1234567'), []);
  // Placeholder CNIC kabhi nahi milta.
  const placeholder = cust('i4', 11, [], {
    cnic: '00000-0000000-0', phone: '03099999999',
  });
  assert.deepEqual(unifiedIds([placeholder], '0000'), []);
  assert.deepEqual(unifiedIds([placeholder], '00000-0000000-0'), []);
  // Deleted identity nahi milta; archived caller ke filter par hai.
  const deleted = { ...identityCustomer(), id: 'i5', deleted: true };
  assert.deepEqual(unifiedIds([deleted], 'pattern-user-7'), []);
  const archived = { ...identityCustomer(), id: 'i6', archived: true };
  assert.deepEqual(unifiedIds([archived], 'pattern-user-7'), ['i6']);
  // Khaali search par CNIC typed text wapas nahi aata.
  assert.equal(unifiedIdentifierEmptyText('35202-1234567-1'), '');
  assert.equal(unifiedIdentifierEmptyText('1234567'), '');
});

test('Batch28 CUST4: typed query preview/filename/toast mein kabhi nahi', () => {
  const app = read('app.js');
  const scopeStart = app.indexOf('function customerExportScopeParts');
  const scopeEnd = app.indexOf('function markCustomerExportPreviewsStale');
  assert.ok(scopeStart > 0 && scopeEnd > scopeStart);
  const scope = app.slice(scopeStart, scopeEnd);
  assert.ok(!scope.includes('customerQuery'),
    'export preview scope never carries the typed query');
  assert.ok(scope.includes("t('cust_export_preview_search_on')"),
    'preview says search-on only');
  assert.ok(app.includes("customerQuery.trim() !== ''"),
    'only a search-on boolean crosses into the preview sync');
});
