// Batch15 (2026-12-28): Quick Collect charges-aware pool +
// Due List charges-aware score. Pattern-fake only — no real
// customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getPendingCollectionCustomers, quickCollectChargesByCustomer,
  renderQuickCollectPickerHtml, renderQuickCollectCustomerListHtml,
} from '../nav-quick-collect.js';
import { pickerDuesTextForMatches, pickerRowStatusForMatches } from '../picker-dues.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { recoveryChargesByCustomer, recoveryRowDays } from '../owner-ui.js';
import { calculatePaymentAllocations } from '../core.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';
import { addSpeedBoost } from '../speed-addon.js';
import { TRANSLATIONS } from '../nav-language.js';
const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const ref = new Date('2026-12-28T12:00:00+05:00');
const rowsOf = (r) => r.groups.flatMap(g => g.customers);
const paidBill = { month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', payments: [{ id: 'p1', date: '2026-12-04', amount: 2000 }] };

function qcState() {
  return { customers: [
    { id: 'fake-charges', customerNumber: 101, name: 'Fake Charges', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-bill', customerNumber: 102, name: 'Fake Bill', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 2000, dueDate: '2026-12-25', payments: [] }] },
    { id: 'fake-free', customerNumber: 103, name: 'Fake Free', isFreeConnection: true, packageSpeed: '5 Mbps', mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-arch', customerNumber: 104, name: 'Fake Arch', archived: true, packageSpeed: '5 Mbps', mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-paid', customerNumber: 105, name: 'Fake Paid', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla B', bills: [paidBill] },
  ] };
}
const qcCharges = () => new Map([
  ['fake-charges', { ticketCents: 200000, boostCents: 50000, arrearsCents: 250000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
  ['fake-free', { ticketCents: 90000, boostCents: 0, arrearsCents: 90000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
  ['fake-arch', { ticketCents: 90000, boostCents: 0, arrearsCents: 90000, currentCents: 0, oldestChargeDate: '2026-10-15' }],
  ['fake-bill', { ticketCents: 'junk', boostCents: -5, arrearsCents: NaN, currentCents: null, oldestChargeDate: 'junk' }],
]);

test('Batch15 QC pool: charges-only lists in all-dues/high/search, leaves Paid, sort+counts', () => {
  const state = qcState(), map = qcCharges();
  const allDues = getPendingCollectionCustomers(state, '', 'all-dues', ref, map);
  assert.deepEqual(allDues.map(e => e.id), ['fake-charges', 'fake-bill']); // 2500 charges above 2000 bill
  const entry = allDues[0];
  assert.equal(entry.totalDues, 2500);
  assert.equal(entry.billDues, 0);
  assert.equal(entry.ticketChargesDue, 2000);
  assert.equal(entry.boostChargesDue, 500);
  assert.equal(entry.chargesDue, 2500);
  assert.equal(entry.totalBilled, 0); // DUE badge emoji falls back to ⏰
  const high = getPendingCollectionCustomers(state, '', 'high-dues', ref, map);
  assert.deepEqual(high.map(e => e.id), ['fake-charges', 'fake-bill']);
  const paid = getPendingCollectionCustomers(state, '', 'paid', ref, map);
  assert.deepEqual(paid.map(e => e.id), ['fake-paid']);
  const search = getPendingCollectionCustomers(state, '#101', 'all-dues', ref, map);
  assert.deepEqual(search.map(e => e.id), ['fake-charges']);
  const all = getPendingCollectionCustomers(state, '', 'all', ref, map);
  assert.equal(all.length, 4); // archived out
  // Damaged map entry reads as zero: bill customer unchanged.
  assert.equal(all.find(e => e.id === 'fake-bill').totalDues, 2000);
  assert.equal(all.find(e => e.id === 'fake-bill').chargesDue, 0);
  // FREE never returns through charges.
  const free = all.find(e => e.id === 'fake-free');
  assert.equal(free.totalDues, 0);
  assert.equal(free.chargesDue, 0);
  assert.ok(!allDues.some(e => e.id === 'fake-free' || e.id === 'fake-arch'));
});

test('Batch15 QC pool: no map keeps old behaviour (Field/Bulk/badge callers)', () => {
  const state = qcState();
  const allDues = getPendingCollectionCustomers(state, '', 'all-dues', ref);
  assert.deepEqual(allDues.map(e => e.id), ['fake-bill']);
  assert.ok(!('chargesDue' in allDues[0]));
  const paid = getPendingCollectionCustomers(state, '', 'paid', ref);
  assert.ok(paid.some(e => e.id === 'fake-charges')); // old: charges-only read as paid up
  assert.equal(getPendingCollectionCustomers(state, '', 'high-dues', ref).length, 1);
});

test('Batch15 QC snapshot helper parity with owner-ui recoveryChargesByCustomer', () => {
  let state = { customers: [
    { id: 'Fake-01', customerNumber: 1, name: 'Fake One', packageSpeed: '5 Mbps', bills: [] },
  ] };
  state = addSpeedBoost(state, 'Fake-01', { boostMbps: 15, durationDays: 10, addonFeePKR: 300, startDate: '2026-11-20' }).state;
  const created = createTicket({ customerId: 'fake-1', customerName: 'Fake One', faultPreset: 'Fiber Cut / Splice Loss', technician: 'Fake Tech' }, []);
  const tickets = resolveTicket([created], created.id, { materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500 }], billingType: 'billed', referenceDate: new Date('2026-12-10T12:00:00+05:00') });
  const qc = quickCollectChargesByCustomer(state, tickets, ref);
  const due = recoveryChargesByCustomer(state, tickets, ref);
  assert.deepEqual([...qc.entries()], [...due.entries()]);
  assert.equal(qc.get('Fake-01').ticketCents, 50000);
  assert.equal(qc.get('Fake-01').boostCents, 30000);
  assert.equal(qc.get('Fake-01').oldestChargeDate, '2026-11-20');
  assert.equal(qc.get('Fake-01').arrearsCents, 30000);
  assert.equal(qc.get('Fake-01').currentCents, 50000);
});

test('Batch15 QC picker render: charges-only not all-collected, mohalla counts, card line', () => {
  const state = { customers: [qcState().customers[0]] };
  const picked = renderQuickCollectPickerHtml(state, '', 'all-dues', null, '', { chargesByCustomerId: qcCharges(), referenceDate: ref });
  assert.equal(picked.allCollected, false);
  assert.equal(picked.customers.length, 1);
  assert.equal(picked.mohallaCounts.totalCount, 1);
  assert.equal(picked.mohallaCounts.totalPendingPkr, 2500);
  assert.match(picked.html, /Ticket\/boost charges PKR 2,500/);
  assert.match(picked.html, /PKR 2,500/);
  assert.doesNotMatch(picked.html, /SETTLED|Paid up/);
  // Card renderer alone: charges chip only when chargesDue > 0.
  const plain = renderQuickCollectCustomerListHtml([{ id: 'x', customerNumber: 9, name: 'Fake Nine', area: 'Mohalla A', totalDues: 100, totalBilled: 100 }]);
  assert.doesNotMatch(plain, /Ticket\/boost charges/);
});

test('Batch15 QC lookup: charges-only reads charges figure + Due, never PKR 0/Paid up', () => {
  const state = qcState();
  const context = {
    allocations: calculatePaymentAllocations(state),
    suspendedCustomerIds: [], currentMonth: '2026-12', referenceDate: ref,
    chargesByCustomerId: qcCharges(),
  };
  const labels = { billDues: '{amount} bill dues', chargesDues: '{amount} ticket/boost charges', status: { Due: 'Due', 'Paid up': 'Paid up', Overdue: 'Overdue' } };
  const lines = pickerDuesTextForMatches(state.customers, [{ id: 'fake-charges' }, { id: 'fake-paid' }], context, labels);
  assert.match(lines.get('fake-charges'), /PKR 2,500 ticket\/boost charges/);
  assert.match(lines.get('fake-charges'), /Due/);
  assert.doesNotMatch(lines.get('fake-charges'), /PKR 0|Paid up/);
  const status = pickerRowStatusForMatches(state.customers, [{ id: 'fake-charges' }], context);
  assert.ok(status.get('fake-charges').includes('Due'));
  assert.ok(!status.get('fake-charges').includes('Paid up'));
  // No map: old line untouched.
  const plain = pickerDuesTextForMatches(state.customers, [{ id: 'fake-charges' }], { ...context, chargesByCustomerId: undefined }, labels);
  assert.match(plain.get('fake-charges'), /PKR 0 bill dues/);
});

function dueState() {
  return { customers: [
    { id: 'fake-big-charges', customerNumber: 201, name: 'Fake Big Charges', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-small-bill', customerNumber: 202, name: 'Fake Small Bill', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 1000, dueDate: '2026-12-25', payments: [] }] },
    { id: 'fake-fresh-charge', customerNumber: 203, name: 'Fake Fresh Charge', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-undated', customerNumber: 204, name: 'Fake Undated', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [paidBill] },
    { id: 'fake-bill-charges', customerNumber: 205, name: 'Fake Bill Charges', packageSpeed: '5 Mbps', monthlySellingAmount: 2000, mohalla: 'Mohalla A', bills: [{ month: '2026-12', dueAmount: 1000, dueDate: '2026-12-25', payments: [] }] },
  ] };
}
const dueCharges = () => new Map([
  ['fake-big-charges', { ticketCents: 5000000, boostCents: 0, arrearsCents: 5000000, currentCents: 0, oldestChargeDate: '2026-09-01' }],
  ['fake-fresh-charge', { ticketCents: 30000, boostCents: 0, arrearsCents: 0, currentCents: 30000, oldestChargeDate: '2026-12-27' }],
  ['fake-undated', { ticketCents: 30000, boostCents: 0, arrearsCents: 30000, currentCents: 0, oldestChargeDate: null }],
  ['fake-bill-charges', { ticketCents: 400000, boostCents: 0, arrearsCents: 400000, currentCents: 0, oldestChargeDate: '2026-10-01' }],
]);

test('Batch15 Due score: big old charges-only outranks small bill, fresh small charge Low', () => {
  const result = buildSmartDuesRecovery(dueState(), ref, null, dueCharges());
  const rows = rowsOf(result);
  const big = rows.find(r => r.customerId === 'fake-big-charges');
  const small = rows.find(r => r.customerId === 'fake-small-bill');
  assert.equal(big.group, 'High Priority');
  assert.ok(big.priorityScore >= 75);
  assert.equal(big.components.amount, 30); // PKR 50,000 charges on the same tiers
  assert.equal(big.components.overdue, 25); // charge age > 60 days
  assert.ok(big.highPrioritySignalItems.some(i => i.key === 'due_signal_charges_arrears_from'));
  assert.equal(big.reasonItems[1].key, 'due_reason_charge_age');
  assert.ok(rows.indexOf(big) < rows.indexOf(small));
  assert.ok(big.priorityScore > small.priorityScore);
  const fresh = rows.find(r => r.customerId === 'fake-fresh-charge');
  assert.equal(fresh.group, 'Low Priority');
  assert.equal(fresh.highPriorityFloor, false);
  const undated = rows.find(r => r.customerId === 'fake-undated');
  assert.equal(undated.highPriorityFloor, false); // undated never floors
  assert.ok(!undated.highPrioritySignalItems.some(i => i.key === 'due_signal_charges_arrears_from'));
  assert.equal(undated.reasonItems[1].key, 'due_reason_no_due_date');
  assert.match(result.formula, /incl\. ticket\/boost charges/);
});

test('Batch15 Due score: bill+charges amount/overdue/reasons read charges', () => {
  const result = buildSmartDuesRecovery(dueState(), ref, null, dueCharges());
  const row = rowsOf(result).find(r => r.customerId === 'fake-bill-charges');
  // Amount basis 1,000 bill + 4,000 charges = 5,000 -> 20 points (bill alone 12).
  assert.equal(row.components.amount, 20);
  // Charge age (2026-10-01) beats bill overdue (3 days) -> 25 points.
  assert.equal(row.components.overdue, 25);
  assert.equal(row.reasonItems[0].key, 'due_reason_outstanding_charges');
  assert.equal(row.reasonItems[1].key, 'due_reason_charge_age');
  assert.equal(row.group, 'High Priority'); // dated charge arrears floor
  // Figures untouched by scoring: outstanding/arrears/current exact.
  assert.equal(row.outstandingCents, 500000);
  assert.equal(row.arrearsCents, 400000);
  assert.equal(row.currentMonthCents, 100000);
  assert.equal(row.billDuesCents, 100000);
  assert.equal(row.chargesCents, 400000);
});

test('Batch15 Due: no map score/group/formula byte-identical, figures differential', () => {
  const plain = buildSmartDuesRecovery(dueState(), ref);
  const rows = rowsOf(plain);
  assert.deepEqual(rows.map(r => r.customerId).sort(), ['fake-bill-charges', 'fake-small-bill']);
  const small = rows.find(r => r.customerId === 'fake-small-bill');
  assert.equal(small.components.amount, 12);
  assert.equal(small.components.overdue, 5);
  assert.equal(small.reasonItems[0].key, 'due_reason_outstanding');
  assert.equal(small.reasonItems[1].key, 'due_reason_days_overdue');
  assert.doesNotMatch(plain.formula, /ticket\/boost/);
  // With the map, figures are bill+charges exactly; summary adds up.
  const withMap = buildSmartDuesRecovery(dueState(), ref, null, dueCharges());
  assert.equal(withMap.totalCustomers, 5);
  assert.equal(withMap.totalArrearsCents + withMap.totalCurrentMonthCents,
    rowsOf(withMap).reduce((sum, r) => sum + r.outstandingCents, 0));
  // Empty supplied map: same rows/figures as no map, formula names charges.
  const emptyMap = buildSmartDuesRecovery(dueState(), ref, null, new Map());
  assert.equal(emptyMap.totalCustomers, plain.totalCustomers);
  assert.equal(emptyMap.totalRecoverable, plain.totalRecoverable);
  assert.match(emptyMap.formula, /incl\. ticket\/boost charges/);
  assert.notEqual(emptyMap, plain); // memo never collides map vs no-map
});

test('Batch15 Due days sort value: max(billDays, chargeAge)', () => {
  assert.equal(recoveryRowDays({ longestOverdueDays: 3, chargeAgeDays: 88 }), 88);
  assert.equal(recoveryRowDays({ longestOverdueDays: 40, chargeAgeDays: 5 }), 40);
  assert.equal(recoveryRowDays({ longestOverdueDays: null, chargeAgeDays: 9 }), 9);
  assert.equal(recoveryRowDays({ longestOverdueDays: null, chargeAgeDays: null }), -1);
  assert.equal(recoveryRowDays(null), -1);
});

test('Batch15 wiring pins + i18n parity', () => {
  const qc = read('nav-quick-collect.js'), due = read('owner-ui.js'), insights = read('owner-insights.js');
  assert.ok(qc.includes('export function quickCollectChargesByCustomer'));
  assert.ok(qc.includes('chargesByCustomerId: chargesMap'));
  assert.ok(qc.includes('buildSmartDuesRecovery(healthyState, new Date(), null, chargesMap)'));
  assert.ok((qc.match(/quickCollectChargesByCustomer\(state, loadTickets\(\), new Date\(\)\)/g) || []).length >= 4);
  assert.ok(due.includes('recoveryRowDays(b)-recoveryRowDays(a)'));
  assert.ok(due.includes("t('due_formula_charges')"));
  assert.ok(insights.includes("'due_signal_charges_arrears_from'"));
  for (const k of ['qc_charges_dues_line', 'qc_card_charges_line', 'due_reason_outstanding_charges',
    'due_reason_charge_age', 'due_signal_charges_arrears_from', 'due_formula_charges']) {
    assert.ok(TRANSLATIONS.en[k] && TRANSLATIONS.ur[k], k);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
