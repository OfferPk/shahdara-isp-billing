/**
 * batch31-customers.test.js — Batch31 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. Duplicate-mahina area view: normalizeMonth sirf YYYY-MM,
 *     validYmd sakht ISO, archived sirf === true, payment pehchan
 *     sirf id, defaulter due-date pehli duplicate satar se thi.
 *     Slash mahina bill 2,000 adaigi 500 par area dues/billed/
 *     defaulter 0 tha jabke card 1,500 kehta tha; slash tareekh
 *     collections 0; wahi id alag rakam 500+700 area 500 engine
 *     1,200; archived:'yes' area mein zinda. Fix: core canonical
 *     pehchan reuse (canonicalBillMonth / canonicalPaymentDate /
 *     paymentCopyKey / isArchivedCustomer / canonicalMoneyCents),
 *     due-date priced satar se.
 *  2. form-validation isPricedBillRow raw Number tha: comma/Urdu
 *     bill finder mein unpriced, card/table/CSV Not set. Fix:
 *     canonicalMoneyCents par local priced predicate (core slot
 *     ka canonical isPricedBill export is base mein abhi nahi;
 *     wohi qaida hai, merge par seedha badla ja sakta hai).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAreaOperationsView } from '../area-operations.js';
import {
  customerBillForMonth, customerMonthBilling, customerMonthPayments,
  renderCustomerTableRowMarkup, generateCustomerRosterCsv,
} from '../form-validation.js';
import { calculatePaymentAllocations } from '../core.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const cust = (over = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern One', mohalla: 'BANI', bills: [], ...over,
});
// Asal allocation engine ke saath area view — card wali sachai.
const view = (customers, over = {}) => buildAreaOperationsView({
  customers,
  allocations: calculatePaymentAllocations({ customers }),
  currentMonth: '2026-12', area: 'BANI', todayStr: '2026-12-18', ...over,
});

// ---------- Fix 1: area canonical pehchan ----------

test('Batch31 CUST1: slash mahina bill area mein wahi hai jo card par hai', () => {
  const c = cust({ bills: [{ month: '2026/12', dueAmount: 2000, dueDate: '2026-12-05',
    payments: [{ id: 'p1', date: '2026-12-10', amount: 500 }] }] });
  const v = view([c]);
  assert.deepEqual(
    [v.month, v.customerCount, v.duesPKR, v.billedCount, v.paidCount, v.paidPct,
      v.defaulterCount, v.collectionsPKR, v.collectionReceiptCount],
    ['2026-12', 1, 1500, 1, 0, 0, 1, 500, 1]);
  assert.equal(v.defaulters[0].totalOutstandingPKR, 1500);
  assert.equal(v.defaulters[0].unpaidMonths[0].month, '2026-12');
});

test('Batch31 CUST1: mahina shaklein — dot, ek hindsa, Urdu, currentMonth slash', () => {
  for (const month of ['2026.12', '2026-12', '۲۰۲۶-۱۲', '２０２６-１２']) {
    const c = cust({ bills: [{ month, dueAmount: 2000, payments: [] }] });
    const v = view([c], { currentMonth: '2026/12' });
    assert.deepEqual([v.month, v.duesPKR, v.billedCount], ['2026-12', 2000, 1], month);
  }
  const oneDigit = cust({ bills: [{ month: '2026-1', dueAmount: 2000, payments: [] }] });
  const v = view([oneDigit], { currentMonth: '2026/1', todayStr: '2026-01-18' });
  assert.deepEqual([v.month, v.duesPKR, v.billedCount], ['2026-01', 2000, 1]);
  // Namumkin mahina andazay se kisi mahinay mein nahi jata.
  const bad = cust({ bills: [{ month: '2026-13', dueAmount: 2000, payments: [] }] });
  assert.deepEqual([view([bad]).duesPKR, view([bad]).billedCount], [0, 0]);
});

test('Batch31 CUST1: slash/dot/Urdu tareekh adaigi collections mein hai', () => {
  for (const date of ['2026/12/10', '2026.12.10', '۲۰۲۶-۱۲-۱۰', '2026-12-10T09:30']) {
    const c = cust({ bills: [{ month: '2026-12', dueAmount: 2000,
      payments: [{ id: 'p1', date, amount: 500 }] }] });
    const v = view([c]);
    assert.deepEqual([v.collectionsPKR, v.collectionReceiptCount, v.duesPKR],
      [500, 1, 1500], date);
  }
  // Namumkin din collections mein nahi ghusta.
  const bad = cust({ bills: [{ month: '2026-12', dueAmount: 2000,
    payments: [{ id: 'p1', date: '2026/02/30', amount: 500 }] }] });
  assert.deepEqual([view([bad]).collectionsPKR, view([bad]).collectionReceiptCount], [0, 0]);
});

test('Batch31 CUST1: wahi id alag rakam/tareekh dono adaigiyan hain', () => {
  const c = cust({ bills: [{ month: '2026-12', dueAmount: 2000, payments: [
    { id: 'p1', date: '2026-12-10', amount: 500 },
    { id: 'p1', date: '2026-12-11', amount: 700 },
  ] }] });
  const v = view([c]);
  assert.deepEqual([v.collectionsPKR, v.collectionReceiptCount, v.duesPKR], [1200, 2, 800]);
});

test('Batch31 CUST1: exact copy ek dafa — slash tareekh/comma rakam/numeric id bhi', () => {
  const c = cust({ bills: [
    { month: '2026-12', dueAmount: 2000, payments: [
      { id: 'p1', date: '2026-12-10', amount: 500 },
      { id: 7, date: '2026-12-10', amount: '1,000' },
    ] },
    { month: '2026/12', dueAmount: 2000, payments: [
      { id: 'p1', date: '2026/12/10', amount: '۵۰۰' },
      { id: 7, date: '2026.12.10', amount: 1000 },
    ] },
  ] });
  const v = view([c]);
  assert.deepEqual([v.collectionsPKR, v.collectionReceiptCount], [1500, 2]);
});

test('Batch31 CUST1: copy pehchan per customer — do customers ki hum-shakal receipt dono', () => {
  const a = cust({ bills: [{ month: '2026-12', dueAmount: 2000,
    payments: [{ id: 'p1', date: '2026-12-10', amount: 500 }] }] });
  const b = cust({ id: 'c2', customerNumber: 2, name: 'Pattern Two',
    bills: [{ month: '2026-12', dueAmount: 2000,
      payments: [{ id: 'p1', date: '2026-12-10', amount: 500 }] }] });
  const v = view([a, b]);
  assert.deepEqual([v.customerCount, v.collectionsPKR, v.collectionReceiptCount], [2, 1000, 2]);
});

test('Batch31 CUST1: archived canonical — yes/1/true bahar, false/no/0 zinda', () => {
  for (const archived of ['yes', 'YES', 1, '1', ' true ', true]) {
    const c = cust({ archived, bills: [{ month: '2026-12', dueAmount: 2000, payments: [] }] });
    assert.deepEqual([view([c]).customerCount, view([c]).duesPKR], [0, 0], String(archived));
  }
  for (const archived of ['false', 'no', '0', 0, false, undefined]) {
    const c = cust({ archived, bills: [{ month: '2026-12', dueAmount: 2000, payments: [] }] });
    assert.deepEqual([view([c]).customerCount, view([c]).duesPKR], [1, 2000], String(archived));
  }
});

test('Batch31 CUST1: defaulter due-date priced satar se, pehli duplicate se nahi', () => {
  const c = cust({ bills: [
    { month: '2026-12', dueAmount: null, dueDate: '2026-12-01', payments: [] },
    { month: '2026/12', dueAmount: 2000, dueDate: '2026/12/10', payments: [] },
  ] });
  const v = view([c]);
  assert.equal(v.defaulters[0].unpaidMonths[0].dueYmd, '2026-12-10');
  assert.equal(v.defaulters[0].oldestOverdueDays, 8);
  // Comma rakam wali satar bhi priced hai, due-date usi se.
  const comma = cust({ bills: [
    { month: '2026-12', dueAmount: null, dueDate: '2026-12-01', payments: [] },
    { month: '2026/12', dueAmount: '2,000', dueDate: '2026-12-09', payments: [] },
  ] });
  const stub = { forMonth: () => ({ balanceDueCents: 200000, billAmountCents: 200000 }) };
  const vc = buildAreaOperationsView({ customers: [comma], allocations: stub,
    currentMonth: '2026-12', area: 'BANI', todayStr: '2026-12-18' });
  assert.equal(vc.defaulters[0].unpaidMonths[0].dueYmd, '2026-12-09');
  // Priced satar ki due-date kachra ho to mahinay ki 5 — unpriced
  // satar ki tareekh udhaar nahi li jati.
  const garbage = cust({ bills: [
    { month: '2026-12', dueAmount: null, dueDate: '2026-12-01', payments: [] },
    { month: '2026/12', dueAmount: 2000, dueDate: 'garbage', payments: [] },
  ] });
  assert.equal(view([garbage]).defaulters[0].unpaidMonths[0].dueYmd, '2026-12-05');
});

test('Batch31 CUST1 enhancement: collections rakam canonical, kachra bahar', () => {
  const c = cust({ bills: [{ month: '2026-12', dueAmount: 5000, payments: [
    { id: 'p1', date: '2026-12-10', amount: '１,０００' },
    { id: 'p2', date: '2026-12-10', amount: '۵۰۰' },
    { id: 'p3', date: '2026-12-10', amount: true },
    { id: 'p4', date: '2026-12-10', amount: '0x10' },
    { id: 'p5', date: '2026-12-10', amount: 700, voided: 'yes' },
  ] }] });
  const v = view([c]);
  assert.deepEqual([v.collectionsPKR, v.collectionReceiptCount], [1500, 2]);
});

test('Batch31 CUST1 enhancement: waada slash tareekh + canonical rakam', () => {
  const c = cust({ promiseDate: '2026/12/01', promiseAmount: '１,５００' });
  const v = view([c]);
  assert.equal(v.promiseCount, 1);
  assert.equal(v.promises[0].promiseDate, '2026-12-01');
  assert.equal(v.promises[0].promiseAmount, 1500);
  assert.equal(v.promises[0].overdueDays, 17);
  assert.equal(v.promisedPKR, 1500);
  const bad = cust({ promiseDate: '2026-02-30', promiseAmount: 500 });
  assert.equal(view([bad]).promiseCount, 0);
});

test('Batch31 CUST1: aam record byte-identical natija, input kabhi nahi badalta', () => {
  const c = cust({ promiseDate: '2026-12-01', promiseAmount: 1500, bills: [
    { month: '2026-11', dueAmount: 2000, dueDate: '2026-11-05', payments: [] },
    { month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05',
      payments: [{ id: 'p1', date: '2026-12-10', amount: 2000 }] },
  ] });
  const before = JSON.stringify(c);
  const v = view([c]);
  assert.deepEqual(
    [v.customerCount, v.freeCount, v.duesPKR, v.billedCount, v.paidCount, v.paidPct,
      v.collectionsPKR, v.collectionReceiptCount, v.defaulterCount, v.promiseCount],
    [1, 0, 2000, 1, 1, 100, 2000, 1, 1, 1]);
  assert.equal(v.defaulters[0].unpaidMonths[0].dueYmd, '2026-11-05');
  assert.equal(JSON.stringify(c), before);
  // Free connection purana qaida: gintee mein hai, dues nahi.
  const free = cust({ isFreeConnection: true,
    bills: [{ month: '2026/12', dueAmount: 2000, payments: [] }] });
  assert.deepEqual([view([free]).customerCount, view([free]).freeCount, view([free]).duesPKR],
    [1, 1, 0]);
});

// ---------- Fix 2: canonical priced finder ----------

test('Batch31 CUST2: comma/Urdu/Arabic/fullwidth bill finder mein priced hai', () => {
  for (const dueAmount of ['2,000', '۲۰۰۰', '٢٠٠٠', '２０００', '2,000.00']) {
    const c = cust({ bills: [
      { month: '2026-12', dueAmount: null, payments: [] },
      { month: '2026/12', dueAmount, payments: [] },
    ] });
    assert.equal(customerBillForMonth(c, '2026-12')?.dueAmount, dueAmount, dueAmount);
    assert.deepEqual(customerMonthBilling(c, '2026-12'),
      { status: 'pending', balance: 2000 }, dueAmount);
  }
});

test('Batch31 CUST2: flagged canonical zero priced, baghair flag zero unpriced', () => {
  const c = cust({ bills: [
    { month: '2026-12', dueAmount: 0, payments: [] },
    { month: '2026/12', dueAmount: '۰', isZeroPriced: true, payments: [] },
  ] });
  assert.equal(customerBillForMonth(c, '2026-12')?.isZeroPriced, true);
  assert.deepEqual(customerMonthBilling(c, '2026-12'), { status: 'paid', balance: 0 });
  const unflagged = cust({ bills: [{ month: '2026-12', dueAmount: '۰', payments: [] }] });
  assert.deepEqual(customerMonthBilling(unflagged, '2026-12'),
    { status: 'not-set', balance: 0 });
});

test('Batch31 CUST2: boolean/hex/exp kachra priced nahi', () => {
  for (const dueAmount of [true, '0x10', '1e3', [], 'abc']) {
    const c = cust({ bills: [
      { month: '2026-12', dueAmount, payments: [] },
      { month: '2026/12', dueAmount: 2000, payments: [] },
    ] });
    assert.equal(customerBillForMonth(c, '2026-12')?.dueAmount, 2000, String(dueAmount));
    const only = cust({ bills: [{ month: '2026-12', dueAmount, payments: [] }] });
    assert.equal(customerMonthBilling(only, '2026-12').status, 'not-set', String(dueAmount));
  }
});

test('Batch31 CUST2 enhancement: bina-allocation fallback comma bill + comma adaigi', () => {
  const c = cust({ bills: [
    { month: '2026-12', dueAmount: null, payments: [] },
    { month: '2026/12', dueAmount: '2,000', payments: [
      { id: 'p1', date: '2026-12-10', amount: '۵۰۰' },
      { id: 'p2', date: '2026-12-11', amount: 900, voided: 'yes' },
    ] },
  ] });
  assert.deepEqual(customerMonthBilling(c, '2026-12'), { status: 'partial', balance: 1500 });
  // Table satar aur CSV wohi sachai (allocations ke baghair raasta).
  const row = renderCustomerTableRowMarkup(c, { selectedBillingMonth: '2026-12' });
  assert.match(row, /status-partial/);
  assert.match(row, /PKR 1,500/);
  const csv = generateCustomerRosterCsv([c], { billingMonth: '2026-12' });
  assert.match(csv, /"PARTIAL"/);
  assert.match(csv, /"1500"/);
});

test('Batch31 CUST2 enhancement: month payments copy pehchan canonical hai', () => {
  const c = cust({ bills: [
    { month: '2026-12', dueAmount: 2000, payments: [
      { id: 'p1', date: '2026-12-10', amount: 500 },
      { id: 7, date: '2026-12-10', amount: '1,000' },
      { id: 'p1', date: '2026-12-11', amount: 700 },
    ] },
    { month: '2026/12', dueAmount: 2000, payments: [
      { id: 'p1', date: '2026/12/10', amount: '۵۰۰' },
      { id: 7, date: '2026.12.10', amount: 1000 },
    ] },
  ] });
  const payments = customerMonthPayments(c, '2026-12');
  assert.deepEqual(payments.map((p) => [p.id, p.amount]),
    [['p1', 500], [7, '1,000'], ['p1', 700]]);
});

test('Batch31: source pin — area core canonical reuse, finder canonicalMoneyCents', () => {
  const area = read('area-operations.js');
  assert.match(area, /canonicalBillMonth, canonicalPaymentDate, paymentCopyKey,\s*\n\s*isArchivedCustomer, canonicalMoneyCents,\s*\n\} from '\.\/core\.js';/);
  assert.doesNotMatch(area, /customer\.archived === true/);
  assert.doesNotMatch(area, /seenPaymentIds/);
  const form = read('form-validation.js');
  assert.ok(form.includes('isPricedBill }') && form.includes('matches.find(isPricedBill)') && !form.includes('isPricedBillRow'), 'core canonical isPricedBill seedha, local predicate ghayab');
});
