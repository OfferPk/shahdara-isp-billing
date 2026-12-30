// Batch 23 Quick Collect — pattern-fake data only.
// (1) Known-price missing-current month is a priced due: a partial
//     never reprices it, never moves the package, remainder + waada
//     stand, and ticket charges settle only beyond the whole
//     payable. Unknown price keeps the old fee-decision behaviour.
// (2) Excess cash: one extra, one disposition, one payable sach —
//     a disabled purpose records nothing and the dues base is the
//     shared payable total (charges + missing included).
// (3) Undo / reversal / receipt editors: every write goes through
//     commitSaveState, side stores persist only after the ledger
//     succeeds, and a failure restores the offer / keeps the editor
//     open instead of a false success.
// (4) Split waada + settlement preview read the COMBINED tender,
//     leg 2 / toggle re-render both, and the advance preview plans
//     no charge settlement the save will not record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { saveBillMonth, addPayment, autoPackageFromPayment } from '../core.js';
import {
  executeQuickCollection, quickCollectCombinedTenderCents, excessCashDisposition,
} from '../nav-quick-collect.js';
import { computeRemainderWaada } from '../waada-queue.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nav = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
const REF = new Date('2026-12-20T05:00:00.000Z'); // 2026-12-20 PKT

// Nov billed + paid, Dec missing, selling amount 1000 (known price).
function missingDecState({ selling = 1000, novPaid = true } = {}) {
  let state = { customers: [{ id: 'c1', customerNumber: 101, name: 'Fake One',
    phone: '03001111111', area: 'Fake Area', archived: false,
    monthlySellingAmount: selling, bills: [] }] };
  state = saveBillMonth(state, 'c1', { month: '2026-11', dueAmount: 1000, status: 'pending' }, REF);
  if (novPaid) {
    state = addPayment(state, 'c1', '2026-11', { date: '2026-11-10', amount: 1000, method: 'Cash' }, REF);
  }
  return state;
}
const decBill = (s) => s.customers[0].bills.find((b) => b.month === '2026-12');
function ticket500() {
  const created = createTicket({ customerId: 'c1', customerName: 'Fake One',
    faultPreset: 'Fiber Cut / Splice Loss', technician: 'Fake Tech' }, []);
  return resolveTicket([created], created.id, {
    materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500 }],
    billingType: 'billed', referenceDate: REF,
  });
}

// ---- (1) missing-current partial -------------------------------------

test('QC1: partial 500 + waada on missing Dec (selling 1000) — fee, remainder, waada all stand', () => {
  const r = executeQuickCollection(missingDecState(), {
    customerId: 'c1', month: '2026-12', amount: 500, date: '2026-12-20',
    method: 'Cash', remainderWaadaDate: '2026-12-27', tickets: [],
  }, REF);
  assert.equal(r.nextState.customers[0].monthlySellingAmount, 1000, 'package must not move to the partial');
  assert.equal(decBill(r.nextState).dueAmount, 1000, 'December stands at its known price');
  assert.equal(r.receipt.payableRemaining, 500);
  assert.equal(r.receipt.newTotalDues, 500);
  assert.equal(r.receipt.isSettled, false);
  assert.deepEqual(r.receipt.remainderWaada, { promiseDate: '2026-12-27', promiseAmount: 500 });
  assert.equal(r.nextState.customers[0].promiseAmount, 500);
  assert.equal(r.receipt.packageAutoSet, null);
});

test('QC1: ticket charge settles only beyond the whole payable (missing month included)', () => {
  const partial = executeQuickCollection(missingDecState(), {
    customerId: 'c1', month: '2026-12', amount: 500, date: '2026-12-20',
    method: 'Cash', tickets: ticket500(),
  }, REF);
  assert.deepEqual(partial.receipt.ticketCharges, [], 'the 500 is December money, not ticket money');
  assert.equal(partial.receipt.ticketChargesPending, 500);
  assert.equal(partial.receipt.payableRemaining, 1000, '500 December remainder + 500 ticket');

  const full = executeQuickCollection(missingDecState(), {
    customerId: 'c1', month: '2026-12', amount: 1500, date: '2026-12-20',
    method: 'Cash', tickets: ticket500(),
  }, REF);
  assert.equal(full.receipt.ticketCharges.length, 1);
  assert.equal(full.receipt.ticketChargesPending, 0);
  assert.equal(full.receipt.payableRemaining, 0);
  assert.equal(full.receipt.isSettled, true);
  assert.equal(full.nextState.customers[0].monthlySellingAmount, 1000);
});

test('QC1: full 1000 on missing Dec settles at the known price, package unchanged', () => {
  const r = executeQuickCollection(missingDecState(), {
    customerId: 'c1', month: '2026-12', amount: 1000, date: '2026-12-20',
    method: 'Cash', tickets: [],
  }, REF);
  assert.equal(decBill(r.nextState).dueAmount, 1000);
  assert.equal(r.nextState.customers[0].monthlySellingAmount, 1000);
  assert.equal(r.receipt.payableRemaining, 0);
  assert.equal(r.receipt.isSettled, true);
});

test('QC1: collecting November arrears still leaves missing December owed (waada names it)', () => {
  const r = executeQuickCollection(missingDecState({ novPaid: false }), {
    customerId: 'c1', month: '2026-11', amount: 1000, date: '2026-12-20',
    method: 'Cash', remainderWaadaDate: '2026-12-27', tickets: [],
  }, REF);
  assert.equal(r.receipt.payableRemaining, 1000, 'December is still owed after November clears');
  assert.equal(r.receipt.isSettled, false);
  assert.deepEqual(r.receipt.remainderWaada, { promiseDate: '2026-12-27', promiseAmount: 1000 });
});

test('QC1: advance partly covering missing Dec never reads settled', () => {
  const r = executeQuickCollection(missingDecState(), {
    customerId: 'c1', month: '2026-12', amount: 500, date: '2026-12-20',
    method: 'Cash', kind: 'advance', advanceTargetMonth: '2026-12', tickets: [],
  }, REF);
  assert.equal(r.receipt.payableRemaining, 500);
  assert.equal(r.receipt.isSettled, false);
});

test('QC1: unknown price keeps the old fee-decision behaviour exactly', () => {
  const r = executeQuickCollection(missingDecState({ selling: 0 }), {
    customerId: 'c1', month: '2026-12', amount: 500, date: '2026-12-20',
    method: 'Cash', tickets: [],
  }, REF);
  assert.equal(r.nextState.customers[0].monthlySellingAmount, 500, 'no known price: taken fee is the decision');
  assert.equal(decBill(r.nextState).dueAmount, 500);
  assert.equal(r.receipt.payableRemaining, 0);
});

test('QC1: core guard alone (non-QC path) prices the known month, package unmoved', () => {
  const before = missingDecState();
  const after = addPayment(before, 'c1', '2026-12', { date: '2026-12-20', amount: 500, method: 'Cash' }, REF);
  const payment = decBill(after).payments[0];
  const followed = autoPackageFromPayment(before, after, 'c1', '2026-12', payment.id, REF);
  assert.equal(followed.autoPackage, null);
  assert.equal(followed.nextState.customers[0].monthlySellingAmount, 1000);
  assert.equal(decBill(followed.nextState).dueAmount, 1000);
});

// ---- (2) excess cash --------------------------------------------------

test('QC2: disposition records only as sole owner of a real extra, dues = payable total', () => {
  // Payable 3500 = bill 3000 + ticket 500: extra over the sach is 500.
  assert.deepEqual(
    excessCashDisposition({ purpose: 'change', purposeDisabled: false, overpaymentChoice: '', tenderCents: 400000, payableCents: 350000 }),
    { purpose: 'change', duesCents: 350000 });
  // Disabled select (radios own the extra): stale value records nothing.
  assert.deepEqual(
    excessCashDisposition({ purpose: 'change', purposeDisabled: true, overpaymentChoice: '', tenderCents: 400000, payableCents: 350000 }),
    { purpose: '', duesCents: 0 });
  // Radio picked: one disposition only.
  assert.deepEqual(
    excessCashDisposition({ purpose: 'change', purposeDisabled: false, overpaymentChoice: 'credit', tenderCents: 400000, payableCents: 350000 }),
    { purpose: '', duesCents: 0 });
  // Tender no longer above the payable: no extra, no purpose.
  assert.deepEqual(
    excessCashDisposition({ purpose: 'change', purposeDisabled: false, overpaymentChoice: '', tenderCents: 350000, payableCents: 350000 }),
    { purpose: '', duesCents: 0 });
  assert.deepEqual(excessCashDisposition({}), { purpose: '', duesCents: 0 });
});

test('QC2: submit reads the shared payable total; render clears the disabled purpose', () => {
  const start = nav.indexOf('let selectedExcessCashPurpose');
  const block = nav.slice(start, nav.indexOf('if (splitToggle?.checked) {', start));
  assert.ok(block.includes('excessCashDisposition({'), 'submit goes through the one-disposition helper');
  // Batch27 QC2: dues base effectivePayableCents() hai — shared payable
  // total (charges + missing samet) minus waiver forgiven.
  assert.ok(block.includes('payableCents: effectivePayableCents(),'),
    'dues base is the shared payable total, charges + missing included, waiver forgiven out');
  assert.ok(!block.includes('submitAllocations.forMonth'), 'bill-only re-sum is gone');
  assert.ok(nav.includes("if (excessCashPurposeSelect && !overpaymentChoiceBox.hidden) excessCashPurposeSelect.value = '';"),
    'disabling the select clears its stale value');
});

// ---- (3) save-fail is never a false success ---------------------------

test('QC3: every ledger write goes through commitSaveState', () => {
  const writes = nav.match(/onSaveState\(/g) ?? [];
  // Only the commitSaveState definition and the no-modal fallback
  // (which returns the boolean) may call the host directly.
  assert.equal(writes.length, 2, `direct onSaveState calls: ${writes.length}`);
  assert.ok((nav.match(/commitSaveState\(/g) ?? []).length >= 18, 'all write sites commit-checked');
});

test('QC3: undo saves tickets only after the ledger commits, failure restores the offer', () => {
  const start = nav.indexOf('function executeUndo()');
  const block = nav.slice(start, nav.indexOf('undoBtn?.addEventListener', start));
  assert.ok(block.includes('restoreUndoOffer(undoContextSnapshot)'), 'failure hands the undo offer back');
  assert.ok(block.indexOf('commitSaveState(workingState)') < block.indexOf('saveTickets(workingTickets)'),
    'split undo: ledger first, tickets after');
  assert.ok(block.indexOf('commitSaveState(nextState)') < block.indexOf('saveTickets(revertedTicketsHeld)'),
    'single undo: ledger first, tickets after');
  assert.ok(!block.includes('saveTickets(revertedTickets);'), 'no pre-commit ticket save remains');
});

test('QC3: reversal and receipt editors check the commit before any success', () => {
  const revStart = nav.indexOf('function executeReversalUndo()');
  const rev = nav.slice(revStart, nav.indexOf('reversalUndoBtn?.addEventListener', revStart));
  assert.ok(rev.includes('if (!commitSaveState(nextState))'), 'reversal commit-checked');
  assert.ok(rev.indexOf('commitSaveState(nextState)') < rev.indexOf('onPaymentRemoved'),
    'side effects wait for the ledger');
  for (const editor of ['phoneEditError = t(\'qc_toast_save_failed_retry\')',
    'customerNameEditError = t(\'qc_toast_save_failed_retry\')',
    'dateMethodError = t(\'qc_toast_save_failed_retry\')',
    'nextDueError = t(\'qc_toast_save_failed_retry\')',
    'splitDateError = t(\'qc_toast_save_failed_retry\')']) {
    assert.ok(nav.includes(editor), `editor keeps its typed value with the save-fail line: ${editor}`);
  }
});

// ---- (4) split waada / preview ----------------------------------------

test('QC4: combined tender is leg1+leg2 on a split, leg1 alone otherwise', () => {
  assert.equal(quickCollectCombinedTenderCents('600', '400', true), 100000);
  assert.equal(quickCollectCombinedTenderCents('600', '400', false), 60000);
  assert.equal(quickCollectCombinedTenderCents('', '400', true), 40000);
  assert.equal(quickCollectCombinedTenderCents('600', '-50', true), 60000);
  // A split covering the payable in full offers no remainder waada;
  // a true combined partial names the combined remainder.
  assert.equal(computeRemainderWaada(1000, quickCollectCombinedTenderCents('600', '400', true) / 100), null);
  assert.equal(computeRemainderWaada(1000, quickCollectCombinedTenderCents('600', '200', true) / 100).remainder, 200);
});

test('QC4: waada + preview read combined tender; leg2/toggle re-render; advance plans no charges', () => {
  assert.ok(nav.includes('computeRemainderWaada(payable, quickCollectCombinedTenderCents(amountInput?.value, splitAmountInput?.value, splitToggle?.checked) / 100)'),
    'waada remainder over the combined tender');
  const prevStart = nav.indexOf('function renderSettlementPreview()');
  const preview = nav.slice(prevStart, nav.indexOf('function renderOverpaymentChoice()', prevStart));
  assert.ok(preview.includes('const amountCents = quickCollectCombinedTenderCents('), 'preview walks both legs');
  assert.ok(preview.includes('if (!isAdvance && Array.isArray(tickets))'),
    'advance preview plans no ticket/boost settlement');
  assert.ok(preview.includes('missingCurrentMonthBillDue(customer,'), 'preview stands the missing month like the save');
  for (const wiring of [
    "splitAmountInput?.addEventListener('input', () => renderRemainderWaadaRow());",
    "splitAmountInput?.addEventListener('input', () => renderSettlementPreview());",
    // Toggle renders ride updateSplitVisibility (five-listener pin).
    "renderRemainderWaadaRow();\n    renderSettlementPreview();",
  ]) {
    assert.ok(nav.includes(wiring), `re-render wiring: ${wiring}`);
  }
});
