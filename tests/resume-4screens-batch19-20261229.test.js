// Batch19 slot A (2026-12-29): QC missing-current defaults parity,
// manual next-due actually saved (single + split), split Undo
// remainder-waada + wada mirror, guard parity (cap + large-cash on
// leg 2 / second connection), Due missing-current in scorer, draft
// breakdown truth, phone duplicate two-tap confirm, status badges
// + mohalla unassigned filter.
// Pattern-fake only — no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveBillMonth, findPhoneConflicts } from '../core.js';
import {
  getCustomerPaymentDefaults, executeQuickCollection,
  manualNextDueDateError, applyManualNextDueOverride,
  quickCollectGuardError, QUICK_COLLECT_AMOUNT_CAP
} from '../nav-quick-collect.js';
import { executeSplitTenderCollection, validateSplitTender } from '../split-tender-collect.js';
import { buildSmartDuesRecovery } from '../owner-insights.js';
import { recoveryDraftDetails, recoveryStatusBadges, recoveryMohallaMatches } from '../owner-ui.js';
import { createWhatsAppFollowupDraft } from '../profile-ui.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-29T12:00:00+05:00');

let n = 0;
const bill = (month, dueAmount, payments = [], extra = {}) => ({ id: `b${++n}`, month, dueAmount, status: 'pending', payments, ...extra });
const pay = (amount, date, extra = {}) => ({ id: `p${++n}`, amount, date, method: 'Cash', ...extra });
const cust = (bills, extra = {}) => ({
  id: 'c1', customerNumber: 1, name: 'Pattern Customer', phone: '03001234567',
  serviceStatus: 'active', monthlySellingAmount: 1000,
  monthlyPriceSchedule: [{ amount: 1000, effectiveMonth: '2026-01' }],
  bills, ...extra
});

// ---------- QC1 ----------
test('Batch19 QC1: missing current month joins defaults (total/payable/suggested/earliest)', () => {
  const state = { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')])])] };
  const d = getCustomerPaymentDefaults(state, 'c1', REF, []);
  assert.equal(d.missingCurrentMonthCents, 100000);
  assert.equal(d.totalDues, 1000);
  assert.equal(d.payableTotal, 1000);
  assert.equal(d.suggestedAmount, 1000);
  assert.equal(d.currentMonthBalance, 1000);
  assert.equal(d.balanceDue, 1000);
  assert.equal(d.earliestUnpaidMonth, '2026-12');
  assert.equal(d.targetMonth, '2026-12');
  // Advance detection reads the due, never January advance.
  assert.equal(d.detectedBillingMonth.kind, 'due');
  assert.equal(d.detectedBillingMonth.month, '2026-12');
});

test('Batch19 QC1: advance-covered / priced / paused / free never double-count', () => {
  // Genuine advance covering December: helper nets to 0, stays settled.
  const advance = getCustomerPaymentDefaults(
    { customers: [cust([bill('2026-11', 1000, [pay(2000, '2026-11-10')])])] }, 'c1', REF, []);
  assert.equal(advance.missingCurrentMonthCents, 0);
  assert.equal(advance.totalDues, 0);
  assert.equal(advance.suggestedAmount, 0);
  assert.equal(advance.detectedBillingMonth.kind, 'advance');
  // Priced December bill: allocation engine owns it, counted once.
  const priced = getCustomerPaymentDefaults(
    { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')]), bill('2026-12', 1000)])] }, 'c1', REF, []);
  assert.equal(priced.missingCurrentMonthCents, 0);
  assert.equal(priced.totalDues, 1000);
  assert.equal(priced.suggestedAmount, 1000);
  // Partial advance: only the uncovered remainder joins.
  const partial = getCustomerPaymentDefaults(
    { customers: [cust([bill('2026-11', 1000, [pay(1400, '2026-11-10')])])] }, 'c1', REF, []);
  assert.equal(partial.missingCurrentMonthCents, 60000);
  assert.equal(partial.totalDues, 600);
  assert.equal(partial.suggestedAmount, 600);
  // Paused / free: helper null, no invented due.
  const paused = getCustomerPaymentDefaults(
    { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')])], { paused: true, pauseStartDate: '2026-12-01', autoResumeDate: null })] }, 'c1', REF, []);
  assert.equal(paused.missingCurrentMonthCents, 0);
  assert.equal(paused.totalDues, 0);
  const free = getCustomerPaymentDefaults(
    { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')])], { isFreeConnection: true })] }, 'c1', REF, []);
  assert.equal(free.missingCurrentMonthCents, 0);
  assert.equal(free.totalDues, 0);
});

// ---------- QC2 ----------
test('Batch19 QC2: manual next-due validation + apply on result state', () => {
  assert.equal(manualNextDueDateError({ manual: false, value: '2020-01-01', today: '2026-12-29' }), null);
  assert.equal(manualNextDueDateError({ manual: true, value: '2026-12-29', today: '2026-12-29' }), 'future');
  assert.equal(manualNextDueDateError({ manual: true, value: '2026-12-01', today: '2026-12-29' }), 'future');
  assert.equal(manualNextDueDateError({ manual: true, value: '', today: '2026-12-29' }), 'future');
  assert.equal(manualNextDueDateError({ manual: true, value: '2027-02-30', today: '2026-12-29' }), 'future');
  assert.equal(manualNextDueDateError({ manual: true, value: '2027-01-10', today: '2026-12-29' }), null);

  const state = { customers: [cust([bill('2026-12', 1000)])] };
  const applied = applyManualNextDueOverride(state, 'c1', { manual: true, value: '2027-01-10', today: '2026-12-29' });
  assert.equal(applied.customers[0].nextDueDateOverride, '2027-01-10');
  assert.equal(state.customers[0].nextDueDateOverride, undefined, 'input state untouched');
  assert.equal(applyManualNextDueOverride(state, 'c1', { manual: false, value: '2027-01-10', today: '2026-12-29' }), state);
});

test('Batch19 QC2: both save paths apply override to the saved state, inline error first', () => {
  const qc = read('nav-quick-collect.js');
  assert.ok(qc.includes("showQuickCollectFieldError(autoDueDateInput, 'quickCollectAutoDueError', dueMsg)"));
  assert.ok(qc.includes('nextState = applyManualNextDueOverride(nextState, activeCustomerId, manualNextDue);'), 'single path');
  assert.ok(qc.includes('const splitNextState = applyManualNextDueOverride(splitResult.nextState, activeCustomerId, manualNextDue);'), 'split path');
  assert.ok(qc.includes('commitSaveState(splitNextState)'), 'split saves the override state (Batch22: commit-checked)');
  assert.ok(!qc.includes('try { nextState = updateCustomerProfile(nextState, activeCustomerId, { nextDueDateOverride:'), 'TDZ swallow gone');
});

// ---------- QC3 + QC4 (split execution) ----------
function splitFixture() {
  let s = { version: 1, nextCustomerNumber: 2, customers: [{ id: 'a', customerNumber: 1, name: 'Pattern A', phone: '03001234567', archived: false, bills: [] }] };
  s = saveBillMonth(s, 'a', { month: '2026-12', dueAmount: 3000, status: 'pending' }, REF);
  return s;
}

test('Batch19 QC3: split remainder waada mirrors into wada records', () => {
  const result = executeSplitTenderCollection(splitFixture(), {
    customerId: 'a', month: '2026-12', date: '2026-12-29',
    remainderWaadaDate: '2027-01-05', wadaRecords: [],
    legs: [
      { amount: 1000, method: 'Cash' },
      { amount: 500, method: 'Easypaisa', transactionId: 'EP11122233' }
    ]
  }, { execute: executeQuickCollection, referenceDate: REF });
  const customer = result.nextState.customers[0];
  assert.equal(customer.promiseDate, '2027-01-05');
  assert.equal(Number(customer.promiseAmount), 1500);
  assert.equal(result.wadaMirrorStatus, 'written');
  assert.equal(result.wadaRecords.length, 1);
  assert.equal(result.wadaRecords[0].promisedDate ?? result.wadaRecords[0].promiseDate, '2027-01-05');
});

test('Batch19 QC3: split Undo restores remainder waada, newer promise never clobbered (wiring)', () => {
  const qc = read('nav-quick-collect.js');
  const undo = qc.slice(qc.indexOf('function executeUndo()'));
  const splitBranch = undo.slice(0, undo.indexOf('// SISP-43: an undone collection'));
  assert.ok(splitBranch.includes('splitRemainderWaada'), 'split branch captures remainder waada');
  assert.ok(splitBranch.includes('isRemainderWaadaCurrent(custAfterSplit, splitRemainderWaada.stamp)'), 'only while live promise is that waada');
  assert.ok(splitBranch.includes('setCustomerWaada(custAfterSplit, splitRemainderWaada.previous)'), 'previous restored');
  assert.ok(splitBranch.includes('clearCustomerWaada(custAfterSplit)'), 'or cleared');
  assert.ok(qc.includes('wadaRecords: typeof getWadaRecords'), 'split submit threads mirror list');
  assert.ok(qc.includes("splitResult.wadaMirrorStatus === 'written'"), 'host saves mirrored list');
});

test('Batch19 QC4: cap + large-cash gate on every leg/connection', () => {
  assert.equal(QUICK_COLLECT_AMOUNT_CAP, 999999);
  assert.equal(quickCollectGuardError({ amount: 1000000, method: 'Easypaisa' }), 'cap');
  assert.equal(quickCollectGuardError({ amount: 999999, method: 'Cash', approver: 'Owner' }), null);
  assert.equal(quickCollectGuardError({ amount: 15000, method: 'Cash' }), 'large-cash');
  assert.equal(quickCollectGuardError({ amount: 15000, method: 'Cash', approver: 'Owner' }), null);
  assert.equal(quickCollectGuardError({ amount: 15000, method: 'Easypaisa' }), null);
  assert.equal(quickCollectGuardError({ amount: 10000, method: 'Cash' }), null, 'at threshold, no approval');

  const state = splitFixture();
  // Leg-2 cap.
  assert.throws(() => validateSplitTender(state, {
    customerId: 'a', month: '2026-12', date: '2026-12-29',
    legs: [{ amount: 1000, method: 'Cash' }, { amount: 1000000, method: 'Easypaisa', transactionId: 'EP1' }]
  }, REF), /Leg 2: amount is too large/);
  // Leg-2 large cash without approver (threshold threaded, as submit does).
  assert.throws(() => validateSplitTender(state, {
    customerId: 'a', month: '2026-12', date: '2026-12-29', largeCashThresholdCents: 1000000,
    legs: [{ amount: 1000, method: 'Easypaisa', transactionId: 'EP1' }, { amount: 15000, method: 'Cash' }]
  }, REF), /Leg 2: large cash/);
  // With approver it validates and the approval rides the cash leg record.
  const result = executeSplitTenderCollection(state, {
    customerId: 'a', month: '2026-12', date: '2026-12-29',
    largeCashApproval: 'Owner', largeCashThresholdCents: 1000000,
    legs: [{ amount: 1000, method: 'Easypaisa', transactionId: 'EP11122233' }, { amount: 15000, method: 'Cash' }]
  }, { execute: executeQuickCollection, referenceDate: REF });
  const payments = result.nextState.customers[0].bills[0].payments;
  const cashLeg = payments.find((p) => p.method === 'Cash');
  assert.equal(cashLeg.largeCashApproval?.by ?? cashLeg.largeCashApproval, 'Owner');
  const digitalLeg = payments.find((p) => p.method === 'Easypaisa');
  assert.ok(!digitalLeg.largeCashApproval, 'digital leg stores no approval');

  const qc = read('nav-quick-collect.js');
  assert.ok(qc.includes("showQuickCollectFieldError(splitAmountInput, 'quickCollectSplitAmountError', capMsg)"), 'leg-2 cap inline');
  assert.ok(qc.includes('largeCashApproval: largeCashApprover || undefined'), 'approver threaded into split spec');
  const second = qc.slice(qc.indexOf('function recordSecondConnectionPayment()'));
  assert.ok(second.includes('quickCollectGuardError({'), 'second connection guard');
  assert.ok(second.includes('largeCashApproval: secondApprover || undefined'), 'second connection approver threaded');
});

// ---------- DUE1 ----------
test('Batch19 DUE1: missing current month lists in Due scorer, advance/priced do not double', () => {
  const missing = buildSmartDuesRecovery(
    { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')])])] }, REF);
  assert.equal(missing.totalCustomers, 1);
  const row = missing.groups.flatMap((g) => g.customers)[0];
  assert.equal(row.billDuesCents, 100000);
  assert.equal(row.outstandingCents, 100000);
  assert.equal(row.currentMonthCents, 100000);
  assert.equal(row.arrearsCents, 0);
  assert.equal(row.openBillCount, 1);
  assert.equal(row.oldestBillMonth, '2026-12');
  assert.equal(row.oldestDueDate, '2026-12-05');
  assert.equal(row.missingCurrentMonthCents, 100000);
  assert.equal(row.currentBillCents, 100000);
  assert.equal(row.billArrearsCents, 0);

  const advance = buildSmartDuesRecovery(
    { customers: [cust([bill('2026-11', 1000, [pay(2000, '2026-11-10')])])] }, REF);
  assert.equal(advance.totalCustomers, 0, 'genuine advance stays unlisted');

  const priced = buildSmartDuesRecovery(
    { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')]), bill('2026-12', 1000, [], { dueDate: '2026-12-05' })])] }, REF);
  const pricedRow = priced.groups.flatMap((g) => g.customers)[0];
  assert.equal(pricedRow.billDuesCents, 100000, 'priced bill counted once');
  assert.equal(pricedRow.missingCurrentMonthCents, 0);

  const paused = buildSmartDuesRecovery(
    { customers: [cust([bill('2026-11', 1000, [pay(1000, '2026-11-10')])], { paused: true, pauseStartDate: '2026-12-01', autoResumeDate: null })] }, REF);
  assert.equal(paused.totalCustomers, 0, 'paused month invents no due');
});

// ---------- DUE2 ----------
test('Batch19 DUE2: draft breakdown names baqaya/charges, previous = old bill arrears only', () => {
  const row = {
    outstanding: 2800, outstandingCents: 280000, billDues: 1000, billDuesCents: 100000,
    manualBaqaya: 1000, manualBaqayaCents: 100000, ticketCharges: 500, boostCharges: 300,
    billArrearsCents: 0, arrearsCents: 180000, currentMonthCents: 100000,
    oldestDueDate: '2026-12-05', oldestChargeDate: '2026-12-10',
    oldestManualBaqayaDate: '2026-10-15', package: '5 Mbps'
  };
  const details = recoveryDraftDetails(row, null);
  assert.equal(details.previousBalance, 0);
  assert.equal(details.breakdown.manualBaqaya, 1000);
  assert.equal(details.breakdown.arrearsCents, 180000);
  const draft = createWhatsAppFollowupDraft('03001234567', { name: 'Pattern One' }, details, 'friendly');
  assert.match(draft.message, /Bill dues: PKR 1,000/);
  assert.match(draft.message, /Manual baqaya: PKR 1,000/);
  assert.match(draft.message, /Ticket charges pending: PKR 500/);
  assert.match(draft.message, /Boost charges pending: PKR 300/);
  assert.match(draft.message, /Total payable: PKR 2,800/);
  assert.doesNotMatch(draft.message, /Previous balance:/, 'no old bill arrears, no previous line');
  assert.match(draft.message, /Manual baqaya recorded:/);
  assert.match(draft.message, /Oldest charge date:/);
});

test('Batch19 DUE2: baqaya-only draft has named date, never Due date Not recorded', () => {
  const row = {
    outstanding: 1500, billDues: 0, billDuesCents: 0, manualBaqaya: 1500, manualBaqayaCents: 150000,
    ticketCharges: 0, boostCharges: 0, billArrearsCents: 0, arrearsCents: 150000,
    currentMonthCents: 0, oldestDueDate: null, oldestChargeDate: null,
    oldestManualBaqayaDate: '2026-10-15', package: '5 Mbps'
  };
  const draft = createWhatsAppFollowupDraft('03001234567', { name: 'Pattern One' }, recoveryDraftDetails(row, null), 'friendly');
  assert.match(draft.message, /Manual baqaya: PKR 1,500/);
  assert.match(draft.message, /Total payable: PKR 1,500/);
  assert.doesNotMatch(draft.message, /Due date: Not recorded/);
  assert.doesNotMatch(draft.message, /Previous balance:/);
  // Old callers without breakdown keep the exact old shape.
  const plain = createWhatsAppFollowupDraft('03001234567', { name: 'Pattern One' },
    { outstanding: 2500, previousBalance: 1000, dueDate: '2026-12-05', packageName: '5 Mbps' }, 'friendly');
  assert.match(plain.message, /Previous balance: PKR 1,000/);
  assert.match(plain.message, /Due date:/);
  // Genuine old arrears still show as Previous balance.
  const arrears = createWhatsAppFollowupDraft('03001234567', { name: 'Pattern One' },
    recoveryDraftDetails({ ...row, billDues: 2000, billArrearsCents: 100000, outstanding: 3500 }, null), 'overdue');
  assert.match(arrears.message, /Previous balance: PKR 1,000/);
});

// ---------- DUE3 ----------
test('Batch19 DUE3: phone duplicate two-tap confirm, previous suppresses unchanged warning', () => {
  const customers = [
    { id: 'c1', customerNumber: 1, name: 'Pattern One', phone: '03001234567' },
    { id: 'c2', customerNumber: 2, name: 'Pattern Two', phone: '03217654321' }
  ];
  // Unchanged shared number: previous pass means no conflict.
  assert.deepEqual(findPhoneConflicts(customers, '03001234567', { excludeCustomerId: 'c1', previous: '03001234567' }), []);
  // New number held by another customer: conflict names them.
  const conflicts = findPhoneConflicts(customers, '03217654321', { excludeCustomerId: 'c1', previous: '03001234567' });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].customerName, 'Pattern Two');

  const ui = read('owner-ui.js');
  assert.ok(ui.includes('previous:customer?.[field]??null'), 'previous passed');
  assert.ok(ui.includes('duplicateArmedFor'), 'two-tap arm state');
  assert.ok(ui.includes("t('due_phone_duplicate_confirm'"), 'editor error names holder');
  const saveBlock = ui.slice(ui.indexOf("const conflicts=findPhoneConflicts"));
  assert.ok(saveBlock.indexOf('duplicateArmedFor!==armKey') < saveBlock.indexOf('updateCustomerProfile(getState(),customerId'), 'confirm before save');
  assert.ok(!ui.includes("t('qa_duplicate'"), 'save-first duplicate toast gone');
});

// ---------- DUE4 ----------
test('Batch19 DUE4: status badges + mohalla unassigned match', () => {
  const today = '2026-12-29';
  assert.deepEqual(recoveryStatusBadges(cust([]), today), []);
  const blocked = recoveryStatusBadges(cust([], { blockState: 'temporary', blockedAt: '2026-12-20' }), today);
  assert.deepEqual(blocked.map((b) => b.key), ['due_block_temporary']);
  const unpaid = recoveryStatusBadges(cust([], { blockState: 'unpaid', blockedAt: '2026-12-20' }), today);
  assert.deepEqual(unpaid.map((b) => b.key), ['due_block_unpaid']);
  const hold = recoveryStatusBadges(cust([], { paused: true, pauseStartDate: '2026-12-01', autoResumeDate: '2027-01-15' }), today);
  assert.deepEqual(hold.map((b) => b.key), ['zsheet_on_hold']);
  const shield = recoveryStatusBadges(cust([], { doNotSuspendUntil: '2027-01-31', doNotSuspendReason: 'student_exams' }), today);
  assert.equal(shield[0].key, 'shield_badge');
  assert.equal(shield[0].params.reasonKey, 'shield_reason_student_exams');
  assert.equal(shield[0].params.date, '2027-01-31');
  const all = recoveryStatusBadges(cust([], {
    blockState: 'temporary', blockedAt: '2026-12-20',
    paused: true, pauseStartDate: '2026-12-01', autoResumeDate: null,
    doNotSuspendUntil: '2027-01-31', doNotSuspendReason: 'student_exams'
  }), today);
  assert.equal(all.length, 3);

  assert.equal(recoveryMohallaMatches('-', 'k:unassigned'), true, 'placeholder area built the option');
  assert.equal(recoveryMohallaMatches('', 'k:unassigned'), true);
  assert.equal(recoveryMohallaMatches('Unassigned', 'k:unassigned'), true, 'literal Unassigned shares the option');
  assert.equal(recoveryMohallaMatches('Area not recorded', 'k:area not recorded'), true);
  assert.equal(recoveryMohallaMatches('CHARYAA', 'k:unassigned'), false);
  assert.equal(recoveryMohallaMatches('CHARYAA', 'all'), true);
  const ui = read('owner-ui.js');
  assert.ok(ui.includes('recoveryStatusBadges(customer,waadaToday)'), 'card renders badges');
  assert.ok(ui.includes('data-recovery-status-badge'), 'badge hook');
  assert.ok(ui.includes('recoveryMohallaMatches(row.area,recoveryFilter.mohalla)'), 'filter uses helper');
});

test('Batch19 i18n: new keys EN+UR, parity holds', () => {
  for (const key of ['qc_auto_due_future_error', 'due_phone_duplicate_confirm']) {
    assert.ok(TRANSLATIONS.en[key], `${key} en`);
    assert.ok(TRANSLATIONS.ur[key], `${key} ur`);
  }
  assert.ok(TRANSLATIONS.en.due_phone_duplicate_confirm.includes('{name}'));
  assert.ok(TRANSLATIONS.ur.due_phone_duplicate_confirm.includes('{name}'));
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});

// ---------- Slot B: Customers + Dashboard (Batch19) ----------
// Pattern-fake only. Dynamic imports keep Slot A's header untouched.

// ---------- CUST1 ----------
test('Batch19 CUST1: advance/discount/FIFO/zero/unpriced read allocation truth (table+sort+CSV)', async () => {
  const { calculatePaymentAllocations, derivedBillStatus } = await import('../core.js');
  const { customerMonthBilling, getCustomerMonthBalance, renderCustomerTableRowMarkup, generateCustomerRosterCsv, sortCustomerRoster } = await import('../form-validation.js');
  const mk = (id, num, bills) => ({ id, customerNumber: num, name: `Pattern ${num}`, phone: '03001234567', serviceStatus: 'active', bills });
  const advance = mk('a', 1, [bill('2026-11', 1000, [pay(2000, '2026-11-10')]), bill('2026-12', 1000)]);
  const discount = mk('d', 2, [bill('2026-12', 1000, [pay(800, '2026-12-10', { discount: 200 })])]);
  const fifo = mk('f', 3, [bill('2026-11', 1000), bill('2026-12', 1000, [pay(2000, '2026-12-10')])]);
  const zero = mk('z', 4, [bill('2026-12', 0, [], { isZeroPriced: true })]);
  const unpriced = mk('u', 5, [bill('2026-12', null)]);
  const partialCredit = mk('p', 6, [bill('2026-11', 1000, [pay(1500, '2026-11-10')]), bill('2026-12', 1000)]);
  const pending = mk('n', 7, [bill('2026-12', 1000)]);
  const all = [advance, discount, fifo, zero, unpriced, partialCredit, pending];
  const allocations = calculatePaymentAllocations({ customers: all });
  // Helper agrees with derivedBillStatus on every bill.
  for (const c of all) for (const b of c.bills) {
    assert.equal(customerMonthBilling(c, b.month, allocations).status, derivedBillStatus(c, b, allocations), `${c.id} ${b.month}`);
  }
  assert.deepEqual(customerMonthBilling(advance, '2026-12', allocations), { status: 'paid', balance: 0 });
  assert.deepEqual(customerMonthBilling(discount, '2026-12', allocations), { status: 'paid', balance: 0 });
  assert.deepEqual(customerMonthBilling(fifo, '2026-11', allocations), { status: 'paid', balance: 0 }, 'FIFO excess covers arrears');
  assert.deepEqual(customerMonthBilling(zero, '2026-12', allocations), { status: 'paid', balance: 0 });
  assert.deepEqual(customerMonthBilling(unpriced, '2026-12', allocations), { status: 'not-set', balance: 0 });
  assert.deepEqual(customerMonthBilling(partialCredit, '2026-12', allocations), { status: 'partial', balance: 500 });
  assert.equal(getCustomerMonthBalance(advance, '2026-12', allocations), 0);
  // Table row: Paid badge + PKR 0, not Pending + full balance.
  const row = renderCustomerTableRowMarkup(advance, { selectedBillingMonth: '2026-12', allocations });
  assert.match(row, /table-billing-badge status-received">Paid</);
  assert.match(row, /PKR 0/);
  const unpricedRow = renderCustomerTableRowMarkup(unpriced, { selectedBillingMonth: '2026-12', allocations });
  assert.match(unpricedRow, /status-empty/);
  assert.match(unpricedRow, /col-balance[^>]*>—</);
  // Balance sort: pending (1000) above partial (500) above paid/unpriced (0, number order).
  const sorted = sortCustomerRoster(all, { sortBy: 'balance-desc', billingMonth: '2026-12', allocations });
  assert.deepEqual(sorted.map((c) => c.id), ['n', 'p', 'a', 'd', 'f', 'z', 'u']);
  // CSV: PAID for advance/discount/zero, PARTIAL, PENDING, Not set + empty balance.
  const csv = generateCustomerRosterCsv(all, { billingMonth: '2026-12', allocations });
  const lines = csv.replace(/^\uFEFF/, '').split('\r\n').slice(1);
  const statusOf = (i) => lines[i].split('","')[10];
  const balanceOf = (i) => lines[i].split('","')[11];
  assert.equal(statusOf(0), 'PAID'); assert.equal(balanceOf(0), '0');
  assert.equal(statusOf(1), 'PAID');
  assert.equal(statusOf(3), 'PAID');
  assert.equal(statusOf(4), 'Not set'); assert.equal(balanceOf(4), '', 'unpriced balance cell empty');
  assert.equal(statusOf(5), 'PARTIAL'); assert.equal(balanceOf(5), '500');
  assert.equal(statusOf(6), 'PENDING'); assert.equal(balanceOf(6), '1000');
  // No allocations: legacy same-month reading still works.
  assert.deepEqual(customerMonthBilling(pending, '2026-12'), { status: 'pending', balance: 1000 });
  assert.deepEqual(customerMonthBilling(zero, '2026-12'), { status: 'paid', balance: 0 });
  // Dead byMonth shape is gone from the three readers.
  const fv = read('form-validation.js');
  assert.ok(!/if \(allocations\?\.byMonth\)/.test(fv), 'no dead byMonth reads');
  assert.ok(!fv.includes('billingStatus = alloc.status'), 'summary has no status field');
});

// ---------- CUST2 + CUST3 ----------
test('Batch19 CUST2: reminder/fix clicks excluded from card profile handler, rows tap still opens', () => {
  const app = read('app.js');
  assert.ok(app.includes("if (event.target.closest?.('[data-package-reminder], [data-package-reminder-count-fix]')) return; selectCustomer(button.dataset.customerId);"),
    'reminder/fix excluded, profile otherwise');
  // Reminder flow itself untouched: document handler still shares/counts.
  const reminder = read('package-reminder.js');
  assert.ok(reminder.includes("event.target.closest?.('[data-package-reminder-count-fix]')"));
  assert.ok(reminder.includes('packageReminderActiveSend?.(btn.dataset.packageReminder, btn)'));
  // Other card actions keep their stopPropagation contract.
  for (const attr of ['data-card-call', 'data-card-whatsapp', 'data-card-collect', 'data-card-open-profile']) {
    assert.ok(app.includes(`[${attr}]`), attr);
  }
});

test('Batch19 CUST3: table Open has exactly one handler (delegated); archived Unarchive kept', () => {
  const app = read('app.js');
  assert.ok(!app.includes("tableBody.querySelectorAll('[data-customer-id]')"), 'direct active-table handler gone');
  const delegated = app.slice(app.indexOf("$('#customerRosterTableBody')?.addEventListener('click'"));
  assert.ok(delegated.slice(0, 300).includes("event.target.closest('[data-customer-id]')"), 'delegated Open kept');
  assert.ok(delegated.slice(0, 300).includes('selectCustomer(btn.dataset.customerId)'));
  // Archived table: direct Open + Unarchive wiring unchanged.
  assert.ok(app.includes("archivedTableBody.querySelectorAll('[data-customer-id]')"), 'archived Open kept');
  assert.ok(app.includes("archivedTableBody.querySelectorAll('[data-unarchive-customer]')"), 'archived Unarchive kept');
  // Call/WhatsApp stay plain links in the row markup (no handler needed).
  const fv = read('form-validation.js');
  assert.ok(fv.includes('data-table-call=') && fv.includes('data-table-whatsapp='));
});

// ---------- CUST4 ----------
test('Batch19 CUST4: archived shell suppressed by app note; active empty cards-only, before archived panel', async () => {
  const { shouldShowShellEmptyState } = await import('../ui-feedback.js');
  assert.equal(shouldShowShellEmptyState({ itemCount: 0, listVisible: true, appEmptyNoteVisible: true }), false);
  const ui = read('ui-feedback.js');
  assert.ok(ui.includes("const archivedNote = doc.getElementById('archivedCustomerEmpty');"));
  assert.ok(ui.includes('appEmptyNoteVisible: Boolean(archivedNote && !archivedNote.hidden)'), 'archived suppression wired');
  assert.ok(!ui.includes('appEmptyNoteVisible: false'), 'hardcoded false gone');
  const app = read('app.js');
  assert.ok(app.includes("emptySearch.hidden = active.length > 0 || customerViewMode !== 'cards';"), 'table mode: only table empty row');
  const index = read('index.html');
  const emptyAt = index.indexOf('id="noSearchResults"');
  const resetAt = index.indexOf('id="customerCardsEmptyActions"');
  const tableAt = index.indexOf('id="customerTableWrap"');
  const archivedAt = index.indexOf('id="archivedCustomersPanel"');
  assert.ok(tableAt < emptyAt && emptyAt < resetAt && resetAt < archivedAt, 'empty+Reset after list/table, before archived panel');
  // Batch17 archived note itself unchanged (filtered vs none).
  assert.ok(app.includes("t(archivedTotal > 0 ? 'cust_archived_empty_filtered' : 'cust_archived_empty_none')"));
});

// ---------- DASH1 + DASH2 ----------
test('Batch19 DASH1/DASH2: aria refreshed after figures, headline + visible sub-lines, Wada percent+counts', () => {
  const app = read('app.js');
  const wireAt = app.indexOf('const wireKpiCard =');
  const refreshDefAt = app.indexOf('const refreshKpiAria =');
  const monthFigureAt = app.indexOf("kpiCountUp(kpiMonthEl,");
  const duesFigureAt = app.indexOf('kpiCountUp(kpiDuesEl,');
  const refreshCallAt = app.indexOf("refreshKpiAria('kpiCardMonth'");
  assert.ok(refreshDefAt > -1 && refreshDefAt < wireAt, 'refresh helper defined with wiring');
  assert.ok(monthFigureAt < refreshCallAt && duesFigureAt < refreshCallAt, 'labels written after Month/Dues figures');
  for (const id of ['kpiCardToday', 'kpiCardMonth', 'kpiCardDues', 'kpiCardCash', 'kpiCardActive']) {
    assert.ok(app.includes(`refreshKpiAria('${id}'`), id);
  }
  // Count-up target text is what the label speaks; Not set overwrites it.
  assert.ok(app.includes('el._kpiTargetText = format(goal);'));
  assert.ok(app.includes("kpiDuesEl._kpiTargetText = kpiDuesEl.textContent;"));
  // Sub-lines: visible only (bridge only while visible).
  assert.ok(app.includes(".filter((el) => !el.hidden && el.textContent.trim())"));
  assert.ok(app.includes("card.querySelectorAll('.home-kpi-sub')"));
  // Wada label carries percent target + counts sub-line.
  assert.ok(app.includes("`${t('dash_wada_aria')}: ${percentEl._kpiTargetText || percentEl.textContent.trim()} · ${subEl.textContent}`"));
  // Month progressbar decorative inside the button-role card.
  const index = read('index.html');
  assert.ok(index.includes('<span class="home-kpi-progress" aria-hidden="true"'), 'progressbar aria-hidden');
  const monthCard = index.slice(index.indexOf('id="kpiCardMonth"'), index.indexOf('id="kpiCardDues"'));
  assert.ok(!monthCard.includes('role="progressbar"'), 'no nested progressbar role in Month card');
  const fillBlock = app.slice(app.indexOf("querySelector('#kpiCardMonth .home-kpi-progress-fill')"));
  assert.ok(!fillBlock.slice(0, 600).includes('aria-valuenow'), 'no stale progressbar aria writes');
});

// ---------- DASH3 ----------
test('Batch19 DASH3: placeholder … + aria-busy until real render; chunk fail says load failed, never zero', async () => {
  const index = read('index.html');
  assert.ok(index.includes('id="morningBriefingSection" aria-labelledby="morningBriefingHeading" aria-busy="true"'));
  assert.ok(index.includes('id="homeTodaySection" aria-labelledby="homeTodayHeading" aria-busy="true"'));
  for (const id of ['briefWaadaValue', 'briefWorkValue', 'briefShopValue', 'briefBackupValue']) {
    assert.ok(index.includes(`id="${id}">…<`), `${id} placeholder`);
  }
  assert.ok(!index.includes('id="briefShopValue">PKR 0<'), 'no fake PKR 0');
  assert.ok(index.includes('id="homeTodayDateText">…<'), 'date placeholder');
  assert.ok(index.includes('<li class="overdue-empty-item" aria-hidden="true">…</li>'), 'Top-3 placeholder');
  // Real renders clear busy (function-level, fake doc).
  const { renderMorningBriefing } = await import('../morning-briefing.js');
  const els = {};
  const mkEl = () => ({ textContent: '…', classList: { remove() {}, add() {} }, removeAttribute(name) { this.removed = name; } });
  const doc = { getElementById: (id) => (els[id] ??= mkEl()) };
  assert.equal(renderMorningBriefing(doc, {}), true);
  assert.equal(els.morningBriefingSection.removed, 'aria-busy');
  const { renderHomeTodaySummary } = await import('../home-today.js');
  const els2 = {};
  const doc2 = { getElementById: (id) => (els2[id] ??= { textContent: '…', innerHTML: '', removeAttribute(name) { this.removed = name; } }) };
  renderHomeTodaySummary(doc2, { todayStr: '2026-12-29', todayCollected: 0, cashCollected: 0, digitalCollected: 0, targetPct: 0, monthCollected: 0, monthBilled: 0, totalDue: 0, customersWithDuesCount: 0, newCustomersThisMonth: 0, topOverdue: [] });
  assert.equal(els2.homeTodaySection.removed, 'aria-busy');
  assert.ok(els2.homeTodayDateText.textContent.includes('2026-12-29'));
  // Chunk-fail state wiring + i18n.
  const app = read('app.js');
  assert.ok(app.includes("t('dash_brief_load_failed')"), 'fail wording used');
  assert.ok(app.includes("section.getAttribute('aria-busy') !== 'true'"), 'only placeholder sections marked failed');
  assert.ok(TRANSLATIONS.en.dash_brief_load_failed && TRANSLATIONS.ur.dash_brief_load_failed, 'EN+UR');
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length, 'parity holds');
});

// ---------- DASH4 ----------
test('Batch19 DASH4: remaining left never reads 100%; over-collection reads over 100, bar clamped', async () => {
  const { monthCollectionDisplayRate } = await import('../dashboard.js');
  assert.equal(monthCollectionDisplayRate(99600, 100000), 99, '400 remaining: 99 not 100');
  assert.equal(monthCollectionDisplayRate(100000, 100000), 100);
  assert.equal(monthCollectionDisplayRate(104000, 100000), 104, 'over-collection stays over 100');
  assert.equal(monthCollectionDisplayRate(62000, 100000), 62);
  assert.equal(monthCollectionDisplayRate(0, 100000), 0);
  assert.equal(monthCollectionDisplayRate(500, 0), null);
  const app = read('app.js');
  assert.ok(app.includes('monthCollectionDisplayRate(kpis.currentMonthCollection || 0, kpis.currentMonthBilled || 0)'), 'Month sub uses display rate');
  assert.ok(app.includes('const pct = Math.min(100, Math.max(0, kpis.collectionRate ?? 0));'), 'bar fill clamped');
  assert.ok(app.includes("t('dash_monthtarget_remaining'"), 'remaining line kept');
});
