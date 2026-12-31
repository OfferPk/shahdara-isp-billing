// Batch31 Quick Collect + core (Chief, 2026-12-31): canonical
// bill month (slash/dot/Urdu) QC picker/defaults mein, canonical
// priced pehchan (comma/Urdu dueAmount + zero-flag shaklein),
// archived 'false'/'0' zinda, serviceStatus/free canonical
// pehchan filter/counts/payroll/QC entry mein. Pattern-fake
// data only, asal data kabhi nahi. Nayi i18n key koi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addPayment, applyConcessionToBill, buildMonthlyClosingSnapshot,
  buildMonthlyReport, buildPayrollSummary, calculateDashboard,
  calculatePaymentAllocations, canonicalBillMonth,
  canonicalServiceStatus, customerCountSummary, derivedBillStatus,
  filterCustomersByStatus, generateMonthlyBillsThroughCurrentMonth,
  isFreeConnectionCustomer, isPricedBill, isZeroPricedBill,
  listTransactions, missingCurrentMonthBillDue, monthFeeTakenCents,
  saveBillMonth, serviceStatusBucket,
} from '../core.js';
import { canonicalServiceStatus as profileCanonicalServiceStatus } from '../profile-labels.js';
import {
  changeCustomerPackage, countCustomersWithoutFee,
  countNeverBilledCustomers, countSkippedDamagedCustomers,
  executeQuickCollection, getCustomerPaymentDefaults,
  getPendingCollectionCustomers,
} from '../nav-quick-collect.js';

const REF = new Date('2026-12-30T12:00:00+05:00');
const bill = (month, dueAmount = 2000, payments = [], extra = {}) =>
  ({ id: `B-${month}`, month, dueAmount, status: 'pending', payments, ...extra });
const cust = (bills, extra = {}) => ({
  id: 'fake-1', customerNumber: 901, name: 'Pattern One',
  phone: '03001234567', area: 'Fake Area', archived: false,
  monthlySellingAmount: 2000, packageSpeed: '5Mbps / 200GB',
  bills: Array.isArray(bills) ? bills : [bills], ...extra,
});
const stateOf = (...customers) => ({ customers });

// --- Fix 1: slash/dot/Urdu bill month --------------------------------

test('B31 QC1 slash/dot/Urdu mahina: picker har filter + defaults payable 2000', () => {
  for (const month of ['2026/12', '2026.12', '۲۰۲۶-۱۲', '2026-12', '2026-1'.replace('1', '12')]) {
    const state = stateOf(cust(bill(month)));
    for (const filter of ['all', 'all-dues', 'high-dues']) {
      const pool = getPendingCollectionCustomers(state, '', filter, REF);
      assert.equal(pool.length, 1, `${month} ${filter}`);
      assert.equal(pool[0].totalDues, 2000, `${month} ${filter}`);
      assert.equal(pool[0].targetMonth, '2026-12', `${month} ${filter}`);
      assert.equal(pool[0].earliestUnpaidMonth, '2026-12', `${month} ${filter}`);
    }
    assert.equal(getPendingCollectionCustomers(state, '', 'paid', REF).length, 0, month);
    const defaults = getCustomerPaymentDefaults(state, 'fake-1', REF, []);
    assert.equal(defaults.totalDues, 2000, month);
    assert.equal(defaults.payableTotal, 2000, month);
    assert.equal(defaults.suggestedAmount, 2000, month);
    assert.equal(defaults.targetMonth, '2026-12', month);
    assert.equal(defaults.balanceDue, 2000, month);
    assert.equal(countSkippedDamagedCustomers(state), 0, month);
    // Asal record ki shakl rewrite nahi hoti.
    assert.equal(state.customers[0].bills[0].month, month);
  }
});

test('B31 QC1 namumkin mahina damaged barqarar, duplicate ek dafa', () => {
  for (const month of ['2026/13', '2026-00', '2026.13', 'kachra', '12-2026']) {
    const state = stateOf(cust(bill(month)));
    assert.equal(canonicalBillMonth(month), null, month);
    assert.equal(getPendingCollectionCustomers(state, '', 'all', REF).length, 0, month);
    assert.equal(countSkippedDamagedCustomers(state), 1, month);
  }
  const dup = stateOf(cust([bill('2026/12'), bill('2026-12')]));
  const pool = getPendingCollectionCustomers(dup, '', 'all-dues', REF);
  assert.equal(pool.length, 1);
  assert.equal(pool[0].totalDues, 2000);
  assert.equal(pool[0].billsCount, 1);
  const defaults = getCustomerPaymentDefaults(dup, 'fake-1', REF, []);
  assert.equal(defaults.payableTotal, 2000);
  assert.equal(defaults.suggestedAmount, 2000);
  // Paid slash bill Paid pool mein hai, dues pool mein nahi.
  const paid = stateOf(cust(bill('2026/12', 2000,
    [{ id: 'P1', date: '2026-12-05', amount: 2000, method: 'Cash' }])));
  assert.equal(getPendingCollectionCustomers(paid, '', 'paid', REF).length, 1);
  assert.equal(getPendingCollectionCustomers(paid, '', 'all-dues', REF).length, 0);
  // Future slash bill due-now nahi, alag named hisa hai.
  const future = stateOf(cust(bill('2027/01')));
  const futurePool = getPendingCollectionCustomers(future, '', 'all', REF);
  assert.equal(futurePool[0].totalDues, 0);
  assert.equal(futurePool[0].futureBillCents, 200000);
  assert.equal(futurePool[0].futureMonth, '2027-01');
});

// --- Fix 2: canonical priced pehchan ---------------------------------

test('B31 QC2 priced shaklein: comma/Urdu priced, kachra unpriced', () => {
  for (const due of [2000, '2000', '2,000', '۲۰۰۰', '٢٠٠٠', '２０００', '2,000.00']) {
    assert.equal(isPricedBill({ dueAmount: due }), true, String(due));
    const state = stateOf(cust(bill('2026-12', due)));
    assert.equal(
      calculatePaymentAllocations(state).forMonth('fake-1', '2026-12').balanceDueCents,
      200000, String(due));
    assert.equal(derivedBillStatus(state.customers[0], state.customers[0].bills[0]),
      'pending', String(due));
  }
  assert.equal(isPricedBill({ dueAmount: undefined }), false);
  for (const due of ['abc', '12abc', '1e3', true, false, null, '', 0, '0', -500, [], {}]) {
    assert.equal(isPricedBill({ dueAmount: due }), false, String(due));
    const state = stateOf(cust(bill('2026-12', due)));
    assert.equal(
      calculatePaymentAllocations(state).forMonth('fake-1', '2026-12').balanceDueCents,
      null, String(due));
    assert.equal(derivedBillStatus(state.customers[0], state.customers[0].bills[0]),
      'not-set', String(due));
  }
});

test('B31 QC2 zero-flag shaklein: true/1/yes priced-zero, false/0 unpriced', () => {
  for (const flag of [true, 1, 'true', '1', 'yes', ' YES ']) {
    for (const due of [0, '0', '۰', '0.00']) {
      assert.equal(isZeroPricedBill({ dueAmount: due, isZeroPriced: flag }), true,
        `${String(flag)} ${String(due)}`);
      assert.equal(isPricedBill({ dueAmount: due, isZeroPriced: flag }), true);
    }
    const state = stateOf(cust(bill('2026-12', '۰', [], { isZeroPriced: flag })));
    assert.equal(
      calculatePaymentAllocations(state).forMonth('fake-1', '2026-12').balanceDueCents, 0);
    assert.equal(derivedBillStatus(state.customers[0], state.customers[0].bills[0]), 'paid');
  }
  for (const flag of [false, 0, 'false', '0', 'no', undefined]) {
    assert.equal(isZeroPricedBill({ dueAmount: 0, isZeroPriced: flag }), false, String(flag));
    assert.equal(isPricedBill({ dueAmount: 0, isZeroPriced: flag }), false, String(flag));
  }
  // Flag ke saath ghair-zero due aam priced bill hai, zero nahi.
  assert.equal(isZeroPricedBill({ dueAmount: '2,000', isZeroPriced: 'yes' }), false);
  assert.equal(isPricedBill({ dueAmount: '2,000', isZeroPriced: 'yes' }), true);
});

test('B31 QC2 partial 500: comma/Urdu/slash bill 2000 barqarar, package nahi girta', () => {
  for (const [month, due] of [['2026-12', '2,000'], ['2026-12', '۲۰۰۰'], ['2026/12', '2,000']]) {
    const state = stateOf(cust(bill(month, due)));
    const result = executeQuickCollection(state,
      { customerId: 'fake-1', month: '2026-12', amount: 500, date: '2026-12-30', method: 'Cash' }, REF);
    const customer = result.nextState.customers[0];
    assert.equal(customer.bills.length, 1, `${month} ${due}`);
    assert.equal(customer.bills[0].month, month);
    assert.equal(customer.bills[0].dueAmount, due);
    assert.equal(customer.monthlySellingAmount, 2000);
    assert.equal(
      calculatePaymentAllocations(result.nextState).forMonth('fake-1', '2026-12').balanceDueCents,
      150000, `${month} ${due}`);
    // Asal state achhoota hai.
    assert.equal(state.customers[0].bills[0].payments.length, 0);
  }
});

test('B31 QC2 priced jaghein: missing-current, generator, concession, report rows', () => {
  // Comma-priced current bill missing-current due dugna nahi karta.
  const pricedCurrent = cust([bill('2026-11', 2000,
    [{ id: 'P1', date: '2026-11-05', amount: 2000, method: 'Cash' }]),
    bill('2026-12', '2,000')]);
  assert.equal(missingCurrentMonthBillDue(pricedCurrent, '2026-12'), null);
  // Generator slash bill ke saath doosra December bill nahi banata.
  const slashState = stateOf(cust(bill('2026/12', '2,000'),
    { monthlyPriceSchedule: [{ effectiveMonth: '2026/01', amount: 2000 }] }));
  const generated = generateMonthlyBillsThroughCurrentMonth(slashState, REF);
  assert.equal(generated.customers[0].bills
    .filter((b) => canonicalBillMonth(b.month) === '2026-12').length, 1);
  // Concession comma gross par lagta hai, unpriced par nahi.
  const concession = applyConcessionToBill(stateOf(cust(bill('2026-12', '2,000'))),
    'fake-1', '2026-12', { amount: 5000, reason: 'pattern' }, REF);
  assert.equal(concession.customers[0].bills[0].concessionAmount, 2000);
  assert.throws(() => applyConcessionToBill(stateOf(cust(bill('2026-12', 'abc'))),
    'fake-1', '2026-12', { amount: 100 }, REF), /unpriced/);
  // Derived rows: archived/status canonical, billAmount comma se 2000.
  const rowState = stateOf(cust(bill('2026/12', '2,000',
    [{ id: 'P1', date: '2026-12-05', amount: 500, method: 'Cash' }]),
    { archived: 'yes', serviceStatus: 'Active' }));
  const tx = listTransactions(rowState, {}, REF);
  assert.equal(tx.length, 1);
  assert.equal(tx[0].archived, true);
  assert.equal(tx[0].customerServiceStatus, 'active');
  assert.equal(tx[0].balanceDueCents, 150000);
  const report = buildMonthlyReport(rowState,
    { month: '2026-12', includeArchived: true }, REF);
  assert.equal(report[0].archived, true);
  assert.equal(report[0].serviceStatus, 'active');
  assert.equal(report[0].billAmount, 2000);
  assert.equal(report[0].balanceDue, 1500);
});

// --- Fix 3: archived canonical ----------------------------------------

test('B31 QC3 archived false/0 zinda: pool, defaults, execute, counts', () => {
  for (const archived of [false, 0, 'false', '0', 'no', undefined]) {
    const state = stateOf(cust(bill('2026-12'), { archived }));
    assert.equal(getPendingCollectionCustomers(state, '', 'all-dues', REF).length, 1,
      String(archived));
    assert.equal(getCustomerPaymentDefaults(state, 'fake-1', REF, []).payableTotal, 2000,
      String(archived));
    const result = executeQuickCollection(state,
      { customerId: 'fake-1', month: '2026-12', amount: 500, date: '2026-12-30', method: 'Cash' }, REF);
    assert.equal(
      calculatePaymentAllocations(result.nextState).forMonth('fake-1', '2026-12').balanceDueCents,
      150000, String(archived));
  }
  for (const archived of [true, 1, 'true', '1', 'yes']) {
    const state = stateOf(cust(bill('2026-12'), { archived }));
    assert.equal(getPendingCollectionCustomers(state, '', 'all', REF).length, 0, String(archived));
    assert.throws(() => getCustomerPaymentDefaults(state, 'fake-1', REF, []),
      /Archived/, String(archived));
    assert.throws(() => executeQuickCollection(state,
      { customerId: 'fake-1', month: '2026-12', amount: 500, date: '2026-12-30', method: 'Cash' }, REF),
      /Archived/, String(archived));
    assert.throws(() => changeCustomerPackage(state, 'fake-1', '3mbps-100gb', REF),
      /Archived/, String(archived));
  }
  // Counts bhi canonical: 'false' wala never-billed / without-fee gintaa hai.
  const counts = stateOf(
    cust([], { id: 'fake-1', archived: 'false', monthlySellingAmount: null }),
    cust([], { id: 'fake-2', customerNumber: 902, archived: 'true', monthlySellingAmount: null }),
    cust(bill('2026/13'), { id: 'fake-3', customerNumber: 903, archived: 'false' }),
    cust(bill('2026/13'), { id: 'fake-4', customerNumber: 904, archived: 'yes' }),
  );
  assert.equal(countNeverBilledCustomers(counts), 1);
  assert.equal(countCustomersWithoutFee(counts), 1);
  assert.equal(countSkippedDamagedCustomers(counts), 1);
});

// --- Fix 4: serviceStatus + free canonical ----------------------------

test('B31 QC4 canonicalServiceStatus: profile re-export wohi reader, unknown null', () => {
  assert.equal(profileCanonicalServiceStatus, canonicalServiceStatus);
  const cases = [
    ['active', 'active'], ['Active', 'active'], [' active ', 'active'],
    ['OFFLINE', 'offline'], ['Offline', 'offline'], ['not-set', 'not-set'],
    ['not_set', 'not-set'], ['Not chosen', 'not-set'], ['unknown', 'not-set'],
    ['N/A', 'not-set'], ['online', null], ['', null], [undefined, null], [42, null],
  ];
  for (const [input, expected] of cases) {
    assert.equal(canonicalServiceStatus(input), expected, String(input));
    assert.equal(serviceStatusBucket({ serviceStatus: input }), expected ?? 'not-set',
      String(input));
  }
});

test('B31 QC4 filter/counts/payroll/QC entry: har customer ek bucket mein', () => {
  const statuses = ['Active', ' active ', 'Offline', 'online', undefined];
  const state = stateOf(...statuses.map((serviceStatus, i) => cust(bill('2026-12'), {
    id: `fake-${i + 1}`, customerNumber: 901 + i, serviceStatus,
  })));
  const counts = ['active', 'offline', 'not-set'].map((serviceStatus) =>
    filterCustomersByStatus(state,
      { serviceStatus, billingStatus: 'all', month: '2026-12' }, REF).length);
  assert.deepEqual(counts, [2, 1, 2]);
  const closing = buildMonthlyClosingSnapshot(state, '2026-12', REF);
  assert.equal(closing.activeCustomerCount, 2);
  assert.equal(closing.offlineCustomerCount, 1);
  assert.equal(closing.notSetCustomerCount, 2);
  const dashboard = calculateDashboard(state, REF);
  assert.equal(dashboard.activeServiceCount, 2);
  assert.equal(dashboard.offlineServiceCount, 1);
  assert.equal(dashboard.unsetServiceCount, 2);
  const summary = customerCountSummary(state);
  assert.equal(summary.serviceActive, 2);
  assert.equal(summary.serviceOffline, 1);
  assert.equal(summary.serviceNotSet, 2);
  const pool = getPendingCollectionCustomers(state, '', 'all', REF);
  assert.deepEqual(pool.map((entry) => entry.serviceStatus).sort(),
    ['active', 'active', 'not-set', 'not-set', 'offline']);
  // Payroll: 'Active' + slash/comma paid bill eligible hai.
  const payrollState = stateOf(cust(bill('2026/12', '2,000',
    [{ id: 'P1', date: '2026-12-05', amount: 2000, method: 'Cash' }]),
    { serviceStatus: 'Active', addedOn: '2026-10-15' }));
  const payroll = buildPayrollSummary(payrollState, '2026-12', REF);
  assert.equal(payroll.eligibleActivePaidCustomerCount, 1);
  assert.equal(payroll.saadMonthlyIncrement, 200);
});

test('B31 QC4 free yes: Paid pool aur charges se bahar, false/0 paid hai', () => {
  for (const free of [true, 1, 'true', '1', 'yes']) {
    assert.equal(isFreeConnectionCustomer({ isFreeConnection: free }), true, String(free));
    const settled = stateOf(cust(bill('2026-12', 2000,
      [{ id: 'P1', date: '2026-12-05', amount: 2000, method: 'Cash' }]),
      { isFreeConnection: free }));
    assert.equal(getPendingCollectionCustomers(settled, '', 'paid', REF).length, 0, String(free));
    const charges = new Map([['fake-1', { ticketCents: 50000, boostCents: 0 }]]);
    assert.equal(getPendingCollectionCustomers(settled, '', 'all-dues', REF, charges).length, 0,
      String(free));
  }
  for (const free of [false, 0, 'false', '0', 'no', undefined]) {
    assert.equal(isFreeConnectionCustomer({ isFreeConnection: free }), false, String(free));
    const settled = stateOf(cust(bill('2026-12', 2000,
      [{ id: 'P1', date: '2026-12-05', amount: 2000, method: 'Cash' }]),
      { isFreeConnection: free }));
    assert.equal(getPendingCollectionCustomers(settled, '', 'paid', REF).length, 1, String(free));
    const charges = new Map([['fake-1', { ticketCents: 50000, boostCents: 0 }]]);
    const pool = getPendingCollectionCustomers(settled, '', 'all-dues', REF, charges);
    assert.equal(pool.length, 1, String(free));
    assert.equal(pool[0].totalDues, 500, String(free));
  }
});

// --- Enhancements: write paths canonical mahina -----------------------

test('B31 QC5 write paths: addPayment/saveBillMonth slash satar par, duplicate nahi', () => {
  const state = stateOf(cust(bill('2026/12', '2,000')));
  const paid = addPayment(state, 'fake-1', '2026-12',
    { date: '2026-12-30', amount: 500, method: 'Cash' }, REF);
  assert.equal(paid.customers[0].bills.length, 1);
  assert.equal(paid.customers[0].bills[0].month, '2026/12');
  assert.equal(paid.customers[0].bills[0].payments.length, 1);
  const repriced = saveBillMonth(state, 'fake-1',
    { month: '2026-12', dueAmount: 2500, status: 'pending' }, REF);
  assert.equal(repriced.customers[0].bills.length, 1);
  assert.equal(repriced.customers[0].bills[0].month, '2026/12');
  assert.equal(repriced.customers[0].bills[0].dueAmount, 2500);
  // Taken fee duplicate sataron par copy receipt ek dafa gintii hai.
  const dupCustomer = cust([
    bill('2026/12', 2000, [{ id: 'P1', date: '2026-12-05', amount: 500, method: 'Cash' }]),
    bill('2026-12', 2000, [{ id: 'P1', date: '2026-12-05', amount: 500, method: 'Cash' },
      { id: 'P2', date: '2026-12-06', amount: 300, method: 'Cash' }]),
  ]);
  assert.equal(monthFeeTakenCents(dupCustomer, '2026-12'), 80000);
});

test('B31 QC6 source pin: QC file mein archived/free truthiness baqi nahi', () => {
  const src = readFileSync(new URL('../nav-quick-collect.js', import.meta.url), 'utf8');
  assert.equal(/\.archived\b/.test(src), false);
  assert.equal(/isFreeConnection === true/.test(src), false);
  assert.equal(/customer\.serviceStatus \|\|/.test(src), false);
});
