// Batch 21 QC (slot C, paisa risk) — pattern-fake data only.
// (1) second-connection nextTickets + host hooks (source pin),
// (2) split+late-fee-waiver Undo restore sequence (logic + pin),
// (3) committed flag: no false "Payment not saved" (source pin),
// (4) confirm extra lines only when present (logic),
// (5) alternate/landlord phone search, match-only (logic),
// (6) backdated waada chip base + past waada ignored with reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  saveBillMonth, deletePayment, createInitialState, updateCustomerProfile,
  generateMonthlyBillsThroughCurrentMonth, applyLateFeeToBill,
  calculatePaymentAllocations,
} from '../core.js';
import {
  executeQuickCollection, getPendingCollectionCustomers,
  remainderWaadaChipBaseDate, quickCollectConfirmExtraLines,
  quickCollectConfirmExtraLinesHtml,
} from '../nav-quick-collect.js';
import { executeSplitTenderCollection } from '../split-tender-collect.js';
import {
  quickCollectOneScreenComboboxChoices, quickCollectOneScreenComboboxFilter,
  quickCollectOneScreenComboboxOptionHtml,
} from '../quick-collect-one-screen.js';
import { lateFeeWaiverOf, restoreWaivedLateFee } from '../late-fee-waiver.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nav = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
const REF = new Date('2026-10-20T05:00:00.000Z'); // 2026-10-20 PKT

function dueState(extra = {}) {
  let state = { customers: [{ id: 'c1', customerNumber: 101, name: 'Fake One',
    phone: '03001111111', area: 'Fake Area', archived: false, bills: [], ...extra }] };
  state = saveBillMonth(state, 'c1', { month: '2026-10', dueAmount: 3000, dueDate: '2026-10-05', status: 'pending' }, REF);
  return state;
}
const custOf = (s) => s.customers.find((c) => c.id === 'c1');
const billOf = (s) => custOf(s).bills.find((b) => b.month === '2026-10');

// (6) chip base + execute ignore
test('QC6: chip base is max(paymentDate, today)', () => {
  assert.equal(remainderWaadaChipBaseDate('2026-10-10', '2026-10-20'), '2026-10-20');
  assert.equal(remainderWaadaChipBaseDate('2026-10-25', '2026-10-20'), '2026-10-25');
  assert.equal(remainderWaadaChipBaseDate('junk', '2026-10-20'), '2026-10-20');
  assert.equal(remainderWaadaChipBaseDate('2026-10-20', '2026-10-20'), '2026-10-20');
});

test('QC6: past waada date ignored with reason, payment still records, no promise written', () => {
  const { nextState, receipt } = executeQuickCollection(dueState(), {
    customerId: 'c1', month: '2026-10', amount: 1000, date: '2026-10-10',
    method: 'Cash', remainderWaadaDate: '2026-10-13', repriceBill: false,
  }, REF);
  assert.equal(billOf(nextState).payments.length, 1);
  assert.equal(billOf(nextState).payments[0].amount, 1000);
  assert.equal(receipt.remainderWaada, null);
  assert.equal(receipt.remainderWaadaIgnored.reason, 'past-date');
  assert.match(receipt.remainderWaadaIgnored.message, /in the past/);
  assert.ok(!custOf(nextState).promiseDate);
});

test('QC6: invalid waada date ignored with reason; future date still sets the waada', () => {
  const bad = executeQuickCollection(dueState(), {
    customerId: 'c1', month: '2026-10', amount: 1000, date: '2026-10-20',
    method: 'Cash', remainderWaadaDate: '2026-13-40', repriceBill: false,
  }, REF);
  assert.equal(bad.receipt.remainderWaadaIgnored.reason, 'invalid-date');
  const good = executeQuickCollection(dueState(), {
    customerId: 'c1', month: '2026-10', amount: 1000, date: '2026-10-20',
    method: 'Cash', remainderWaadaDate: '2026-10-27', repriceBill: false,
  }, REF);
  assert.equal(good.receipt.remainderWaadaIgnored, null);
  assert.equal(good.receipt.remainderWaada.promiseDate, '2026-10-27');
  assert.equal(custOf(good.nextState).promiseDate, '2026-10-27');
});

test('QC6: split surfaces the ignored waada with its reason', () => {
  const result = executeSplitTenderCollection(dueState(), {
    customerId: 'c1', month: '2026-10', date: '2026-10-10', paidBy: 'Self',
    remainderWaadaDate: '2026-10-13',
    legs: [{ amount: 600, method: 'Cash' }, { amount: 400, method: 'Easypaisa', transactionId: 'EP11223344' }],
  }, { execute: executeQuickCollection, referenceDate: REF });
  assert.equal(result.remainderWaadaIgnored.reason, 'past-date');
  assert.ok(!custOf(result.nextState).promiseDate);
  assert.equal(billOf(result.nextState).payments.length, 2);
});

// (4) confirm extra lines
test('QC4: extra lines only when present', () => {
  assert.deepEqual(quickCollectConfirmExtraLines({}), []);
  assert.deepEqual(quickCollectConfirmExtraLines({ waadaDate: '2026-10-27', waadaAmount: 0 }), []);
  const lines = quickCollectConfirmExtraLines({
    waadaDate: '2026-10-27', waadaAmount: 2000, waivedAmount: 150, manualDueDate: '2026-11-10',
  });
  assert.equal(lines.length, 3);
  assert.match(lines[0].value, /2,000.*2026-10-27/);
  assert.match(lines[1].value, /150/);
  assert.equal(lines[2].value, '2026-11-10');
  assert.equal(quickCollectConfirmExtraLines({ waivedAmount: 150 }).length, 1);
  assert.equal(quickCollectConfirmExtraLinesHtml([]), '');
  assert.match(quickCollectConfirmExtraLinesHtml(lines), /Waada/);
});

// (5) alternate / landlord phone search
test('QC5: picker matches alternate and landlord phones, display phone unchanged', () => {
  const state = dueState({ alternatePhone: '03012223333', landlordPhone: '03024445555' });
  for (const q of ['3333', '5555', '+92 301 2223333']) {
    const found = getPendingCollectionCustomers(state, q, 'all', REF);
    assert.equal(found.length, 1, `query ${q}`);
    assert.equal(found[0].phone, '03001111111');
    assert.equal(found[0].alternatePhone, '03012223333');
    assert.equal(found[0].landlordPhone, '03024445555');
  }
  assert.equal(getPendingCollectionCustomers(state, '9999', 'all', REF).length, 0);
});

test('QC5: combobox matches alternate/landlord, option html never shows them', () => {
  const entries = getPendingCollectionCustomers(
    dueState({ alternatePhone: '03012223333', landlordPhone: '03024445555' }), '', 'all', REF);
  const choices = quickCollectOneScreenComboboxChoices(entries);
  assert.equal(quickCollectOneScreenComboboxFilter(choices, '3333').length, 1);
  assert.equal(quickCollectOneScreenComboboxFilter(choices, '5555').length, 1);
  const html = quickCollectOneScreenComboboxOptionHtml(choices[0]);
  assert.ok(!html.includes('03012223333') && !html.includes('03024445555'));
});

// (2) split + waiver undo sequence with the real modules
test('QC2: split waiver undo sequence restores the fee and deletes both legs', () => {
  const oct1 = new Date(2026, 9, 1, 12);
  let state = createInitialState(['Fake One']);
  const id = state.customers[0].id;
  state = updateCustomerProfile(state, id, { packageSpeed: '15Mbps Unlimited', monthlySellingAmount: 3000 }, oct1);
  state = generateMonthlyBillsThroughCurrentMonth(state, oct1);
  state = applyLateFeeToBill(state, id, '2026-10', { amount: 150, reason: 'Late payment surcharge' }, oct1);
  const now = new Date('2026-10-29T12:00:00+05:00');
  const { nextState } = executeSplitTenderCollection(state, {
    customerId: id, month: '2026-10', date: '2026-10-29', paidBy: 'Self', waiveLateFee: true,
    legs: [{ amount: 2000, method: 'Cash' }, { amount: 1000, method: 'Easypaisa', transactionId: 'EP99887766' }],
  }, { execute: executeQuickCollection, referenceDate: now });
  const bill = nextState.customers[0].bills.find((b) => b.month === '2026-10');
  assert.equal(bill.lateFee, 0);
  const waiverPayment = bill.payments.find((p) => lateFeeWaiverOf(p));
  assert.ok(waiverPayment, 'one leg carries the waiver');
  // Without the restore+flag, core refuses — the old split undo bug.
  assert.throws(() => deletePayment(nextState, id, '2026-10', waiverPayment.id, now), /waiv/i);
  // The Batch21 sequence: restore first, flag on that leg only.
  let working = nextState;
  for (const leg of [...bill.payments].reverse()) {
    const legHasWaiver = leg.id === waiverPayment.id;
    if (legHasWaiver) {
      working = restoreWaivedLateFee(working, id, waiverPayment, { note: 'Late fee restored (payment undone)' }).state;
    }
    working = deletePayment(working, id, '2026-10', leg.id, now,
      legHasWaiver ? { lateFeeWaiverReverted: true } : undefined);
  }
  const after = working.customers[0].bills.find((b) => b.month === '2026-10');
  assert.equal(after.payments.length, 0);
  assert.equal(after.lateFee, 150);
  assert.equal(calculatePaymentAllocations(working).forMonth(id, '2026-10').balanceDueCents, 315000);
});

// (1)(2)(3) source pins — DOM closure paths
test('QC1 pin: second connection saves nextTickets after ledger commit + host hooks', () => {
  const fn = nav.slice(nav.indexOf('function recordSecondConnectionPayment'));
  const body = fn.slice(0, fn.indexOf('\n  // Plan 434'));
  assert.match(body, /const \{ nextState, receipt, nextTickets \} = executeQuickCollection/);
  // Batch22 QC1: side stores persist only after the ledger write
  // succeeds (commitSaveState), never before it.
  assert.ok(body.indexOf('commitSaveState(nextState)') < body.indexOf('saveTickets(nextTickets)'));
  assert.match(body, /onPaymentRecorded\(\{ customerId: activeCustomerId, month: firstReceipt\.month, paymentId: receipt\.paymentId/);
  assert.match(body, /announcePaymentSuccess\(receipt\)/);
});

test('QC2 pin: split undo restores waiver with flag + package rollback', () => {
  const undo = nav.slice(nav.indexOf('function executeUndo()'), nav.indexOf('function executeReversalUndo()'));
  assert.match(undo, /splitWaiverPayment/);
  assert.match(undo, /restoreWaivedLateFee\(workingState, customerId, splitWaiverPayment/);
  assert.match(undo, /lateFeeWaiverReverted: true/);
  assert.match(undo, /splitPackageRollback/);
  assert.match(undo, /rollbackAutoPackage\(custAfterSplit, splitPackageRollback\)/);
});

test('QC3 pin: committed flag gates the not-saved message, draft cleared (single+split)', () => {
  assert.match(nav, /let paymentCommitted = false;/);
  assert.match(nav, /paymentCommitted = true;/);
  assert.match(nav, /let splitCommitted = false;/);
  assert.match(nav, /splitCommitted = true;/);
  const catchAt = nav.indexOf('if (paymentCommitted) {');
  // Batch26 QC: the not-saved title is i18n now (qcText key).
  assert.ok(catchAt > 0 && catchAt < nav.indexOf("qc_toast_payment_not_saved_title", catchAt));
  assert.match(nav.slice(catchAt, catchAt + 700), /clearQuickCollectDraft\(activeCustomerId\)/);
  assert.match(nav.slice(catchAt, catchAt + 700), /qc_toast_payment_saved/);
  const splitCatchAt = nav.indexOf('if (splitCommitted) {');
  assert.ok(splitCatchAt > 0);
  assert.match(nav.slice(splitCatchAt, splitCatchAt + 700), /clearQuickCollectDraft\(activeCustomerId\)/);
});
