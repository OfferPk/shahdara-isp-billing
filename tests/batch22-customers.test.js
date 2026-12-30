// Batch22 Customers slot (2026-12-29): New Customers panel archived
// joins, retention CSV Balance Due from the allocation engine, and
// Total Collections / Receipts Count canonical-month dedupe.
// Pattern-fake only — no real customer data, no export passwords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildNewCustomerReport, calculatePaymentAllocations } from '../core.js';
import { retentionYearCsv } from '../roster-scale.js';
import { getCustomerTotalCollections, generateCustomerRosterCsv, sortCustomerRoster } from '../form-validation.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const fnSlice = (src, marker) => {
  const at = src.indexOf(marker);
  assert.ok(at >= 0, `${marker} exists`);
  const next = src.indexOf('\nfunction ', at + marker.length);
  return src.slice(at, next === -1 ? undefined : next);
};
// Retention/roster fixtures carry no commas or quotes in text cells,
// so a plain split reads the cells exactly.
const csvRows = (csv) => csv.replace(/^\uFEFF/, '').split('\r\n')
  .map((line) => line.split(',').map((cell) => cell.replace(/^"|"$/g, '')));

// ---------- 1. New Customers panel: archived joins included ----------
test('Batch22 CUST1: panel reads the whole ledger, archived row carries the badge', () => {
  const fn = fnSlice(app, 'function renderNewCustomersPanel()');
  // Whole state.customers — the note has always promised archived
  // joins are included; the !archived filter hid them.
  assert.ok(fn.includes('buildNewCustomerReport(state.customers, new Date())'),
    'panel report is over the whole ledger');
  assert.ok(!fn.includes('filter(customer => !customer.archived)'),
    'archived filter is gone from the panel');
  // Archived row badge, existing i18n key (EN + UR already shipped).
  assert.ok(fn.includes("isArchivedCustomer(customer)\n      ? `<span class=\"new-customer-archived-badge\">${escapeHtml(t('cust_card_archived'))}</span>` : ''"),
    'archived badge renders only on archived rows');
  assert.ok(fn.includes("' new-customer-row--archived'"), 'archived row modifier class');
  assert.ok(styles.includes('.new-customer-archived-badge{'), 'badge style exists');
  assert.equal(TRANSLATIONS.en.cust_card_archived, 'Archived');
  assert.equal(TRANSLATIONS.ur.cust_card_archived, 'آرکائیو شدہ');
  assert.equal(TRANSLATIONS.en.cust_newcust_note, 'Join counts include customers archived later.');
  assert.equal(TRANSLATIONS.ur.cust_newcust_note, 'شمولیتی گنتی میں بعد میں آرکائیو شدہ گاہک بھی شامل ہیں۔');
});

test('Batch22 CUST1: archived join counts in its join month; installation dashboard filter untouched', () => {
  const customers = [
    { id: 'n1', customerNumber: 1, name: 'Pattern Live', addedOn: '2026-11-05', bills: [] },
    { id: 'n2', customerNumber: 2, name: 'Pattern Gone', addedOn: '2026-11-20', archived: true, archivedAt: '2026-12-01', bills: [] },
    { id: 'n3', customerNumber: 3, name: 'Pattern Undated', archived: true, bills: [] },
  ];
  const report = buildNewCustomerReport(customers, new Date('2026-12-29T12:00:00+05:00'));
  assert.equal(report.months.length, 1);
  assert.equal(report.months[0].month, '2026-11');
  assert.equal(report.months[0].totals.count, 2, 'archived join counts beside the live one');
  assert.deepEqual(report.months[0].customers.map((c) => c.id), ['n1', 'n2']);
  assert.equal(report.undatedCount, 1, 'undated archived join is noted, never forced into a month');
  // The installation dashboard keeps its own active-only join report.
  const ida = fnSlice(app, 'function renderInstallationDashboard()');
  assert.ok(ida.includes('buildNewCustomerReport((state.customers || []).filter(customer => !customer.archived), new Date())'),
    'installation dashboard filter unchanged');
});

// ---------- 2. Retention CSV Balance Due: engine figure ----------
test('Batch22 CUST2: retention Balance Due matches the engine (discount + charges, advance credit)', () => {
  const discountCharges = {
    id: 'd1', customerNumber: 1, name: 'Pattern Discount',
    pppoePassword: 'FAKE-PPPOE-SECRET', password: 'FAKE-PLAIN-SECRET',
    // Bill 1000 + late fee 100, paid 800 with a 200 discount:
    // engine balance 100. Old bill-minus-payments said 200.
    bills: [{ id: 'b1', month: '2026-01', dueAmount: 1000, lateFee: 100, status: 'pending',
      payments: [{ id: 'p1', amount: 800, discount: 200, date: '2026-01-10', method: 'Cash' }] }],
  };
  const advance = {
    id: 'a1', customerNumber: 2, name: 'Pattern Advance',
    // November overpaid by 1000; December is settled by advance
    // credit. Engine December balance 0. Old arithmetic said 1000.
    bills: [
      { id: 'b2', month: '2025-11', dueAmount: 1000, status: 'pending',
        payments: [{ id: 'p2', amount: 2000, date: '2025-11-10', method: 'Cash' }] },
      { id: 'b3', month: '2025-12', dueAmount: 1000, status: 'pending', payments: [] },
    ],
  };
  const allocations = calculatePaymentAllocations({ customers: [discountCharges, advance] });
  assert.equal(allocations.forMonth('d1', '2026-01').balanceDueCents, 10000);
  assert.equal(allocations.forMonth('a1', '2025-12').balanceDueCents, 0);

  const rows2026 = csvRows(retentionYearCsv([discountCharges, advance], '2026', allocations));
  assert.deepEqual(rows2026[0], ['Customer number', 'Customer name', 'Month', 'Bill amount',
    'Payments', 'Payments total', 'Archived', 'Archived Date', 'Balance Due']);
  assert.deepEqual(rows2026[1], ['1', 'Pattern Discount', '2026-01', '1000', '1', '800', 'No', '', '100'],
    'discount + late fee read through the engine, not 200');
  const rows2025 = csvRows(retentionYearCsv([discountCharges, advance], '2025', allocations));
  assert.deepEqual(rows2025[1].slice(2), ['2025-11', '1000', '1', '2000', 'No', '', '0']);
  assert.deepEqual(rows2025[2].slice(2), ['2025-12', '1000', '0', '0', 'No', '', '0'],
    'advance-settled month exports 0, not the full bill');
  assert.doesNotMatch(retentionYearCsv([discountCharges], '2026', allocations), /SECRET/);
  // The app caller passes the engine result in.
  assert.ok(app.includes('retentionYearCsv(state.customers, year, calculatePaymentAllocations(state))'),
    'retention export wiring passes allocations');
});

test('Batch22 CUST2: no engine figure means an empty Balance Due cell, never a wrong figure', () => {
  const customer = {
    id: 'e1', customerNumber: 3, name: 'Pattern Empty',
    bills: [{ id: 'b1', month: '2026-01', dueAmount: 1000, status: 'pending',
      payments: [{ id: 'p1', amount: 400, date: '2026-01-10', method: 'Cash' }] }],
  };
  const balanceOf = (allocations) => csvRows(retentionYearCsv([customer], '2026', allocations))[1][8];
  // Old arithmetic would print 600 in every one of these.
  assert.equal(balanceOf(null), '', 'allocations not supplied');
  assert.equal(balanceOf(undefined), '', 'allocations omitted');
  assert.equal(balanceOf({ forMonth: () => null }), '', 'no summary for the month');
  assert.equal(balanceOf({ forMonth: () => ({ balanceDueCents: null }) }), '', 'unpriced bill');
  assert.equal(balanceOf({ forMonth: () => ({ balanceDueCents: NaN }) }), '', 'non-finite cents');
  assert.equal(balanceOf({ forMonth: () => ({ balanceDueCents: '60000' }) }), '', 'string cents');
  assert.equal(balanceOf({ forMonth: () => { throw new Error('damaged'); } }), '', 'throwing lookup');
  // A real engine figure prints exactly, paisa included; the lookup
  // is by customer id + canonical month.
  const calls = [];
  const csv = retentionYearCsv([customer], '2026', {
    forMonth: (id, month) => { calls.push([id, month]); return { balanceDueCents: 12345 }; },
  });
  assert.equal(csvRows(csv)[1][8], '123.45');
  assert.deepEqual(calls, [['e1', '2026-01']]);
  // Unpriced bill through the real engine: empty, not the bill amount.
  const unpriced = { id: 'u1', customerNumber: 4, name: 'Pattern Unpriced',
    bills: [{ id: 'b9', month: '2026-02', dueAmount: null, status: 'pending', payments: [] }] };
  const engine = calculatePaymentAllocations({ customers: [unpriced] });
  assert.equal(csvRows(retentionYearCsv([unpriced], '2026', engine))[1][8], '');
});

// ---------- 3. Collections / Receipts Count: canonical dedupe ----------
test('Batch22 CUST3 (Batch28 superseded): duplicate month shapes har receipt ginti hai, impossible months skipped', () => {
  const pay = (amount, extra = {}) => ({ amount, date: '2026-01-10', method: 'Cash', ...extra });
  const customer = {
    id: 'c1', customerNumber: 7, name: 'Pattern Shapes', serviceStatus: 'active',
    pppoePassword: 'FAKE-PPPOE-SECRET', password: 'FAKE-PLAIN-SECRET',
    bills: [
      { month: '2026-01', dueAmount: 1500, payments: [pay(1000)] },
      { month: '2026-1', dueAmount: 1500, payments: [pay(1000)] },
      { month: '۲۰۲۶-۰۱', dueAmount: 1500, payments: [pay(1000)] }, // Urdu digits
      { month: '２０２６-０１', dueAmount: 1500, payments: [pay(1000)] }, // fullwidth
      { month: '٢٠٢٦-٠١', dueAmount: 1500, payments: [pay(1000)] }, // Arabic-Indic
      { month: '2026-02', dueAmount: 1500, payments: [pay(500), pay(700, { voided: true })] },
      { month: '2026-13', dueAmount: 1500, payments: [pay(9999)] },
      { month: '0000-01', dueAmount: 1500, payments: [pay(9999)] },
      { month: 'junk', dueAmount: 1500, payments: [pay(9999)] },
      { dueAmount: 1500, payments: [pay(9999)] },
      null,
    ],
  };
  // Batch28 lifetime ek universe: January ki paanch shaklein
  // paanch asal receipts hain (5 x 1000) + February 500
  // (voided bahar) = 5500; impossible mahina phir bhi bahar.
  assert.equal(getCustomerTotalCollections(customer), 5500);
  const calls = [];
  const allocations = {
    forMonth: (id, month) => {
      calls.push(month);
      return { balanceDueCents: { '2026-01': 50000, '2026-02': 100000 }[month] ?? 0 };
    },
  };
  const csv = generateCustomerRosterCsv([customer], { billingMonth: '2026-02', allocations });
  const cells = csvRows(csv)[1];
  assert.equal(cells[12], '5500', 'Total Collections har canonical-month receipt ginta hai');
  assert.equal(cells[20], '6', 'Receipts Count: paanch January + ek February, voided excluded');
  assert.equal(cells[18], '1500', 'Outstanding agrees on the same bill universe (500 + 1000)');
  // Engine lookups are canonical only — never a shape, never 2026-13.
  assert.deepEqual([...new Set(calls)].sort(), ['2026-01', '2026-02']);
  assert.doesNotMatch(csv, /SECRET/);
  assert.doesNotMatch(csv.split('\r\n')[0].toLowerCase(), /password/);
});

test('Batch22 CUST3 (Batch28 superseded): duplicate shapes dono receipts, normal roster unchanged, received sort inherits the rule', () => {
  const pay = (amount) => ({ amount, date: '2026-01-10', method: 'Cash' });
  // Batch28: status/balance first-wins barqarar, magar lifetime
  // receipts ek universe hai — dono shaklon ki receipts gintii hain.
  const firstWins = { id: 'f1', customerNumber: 1, bills: [
    { month: '2026-1', payments: [pay(300)] },
    { month: '2026-01', payments: [pay(1000)] },
  ] };
  assert.equal(getCustomerTotalCollections(firstWins), 1300);
  // A normal unique-YYYY-MM customer reads exactly as before.
  const normal = { id: 'n1', customerNumber: 2, name: 'Pattern Normal', serviceStatus: 'active', bills: [
    { month: '2026-01', dueAmount: 1500, payments: [pay(1500)] },
    { month: '2026-02', dueAmount: 1500, payments: [pay(500), pay(250)] },
  ] };
  assert.equal(getCustomerTotalCollections(normal), 2250);
  const cells = csvRows(generateCustomerRosterCsv([normal], { billingMonth: '2026-02' }))[1];
  assert.equal(cells[12], '2250');
  assert.equal(cells[20], '3');
  // Received sort uses the same helper: shape-duplicates cannot
  // inflate a customer past a genuinely higher collector.
  const inflated = { id: 'i1', customerNumber: 3, bills: [
    { month: '2026-01', payments: [pay(1000)] },
    { month: '۲۰۲۶-۰۱', payments: [pay(1000)] },
    { month: '2026-13', payments: [pay(9000)] },
  ] };
  const sorted = sortCustomerRoster([inflated, normal], { sortBy: 'received-desc' });
  assert.deepEqual(sorted.map((c) => c.id), ['n1', 'i1']);
  assert.equal(getCustomerTotalCollections(null), 0);
  assert.equal(getCustomerTotalCollections({ bills: 'junk' }), 0);
});
