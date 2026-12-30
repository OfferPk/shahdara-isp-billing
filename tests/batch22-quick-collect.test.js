// Batch 22 Quick Collect (paisa risk) — pattern-fake data only.
// (1) save-fail is never a false success: host boolean, committed
//     only after the ledger write, side stores after success,
//     recorder writes rolled back, form/draft kept; audit log
//     carries no screenshot bloat.
// (2) advance money never settles ticket/boost charges; the excess
//     stays whole advance credit, pending charges stay on receipt.
// (3) receipt identity is paymentId (split: both legs joined) —
//     editors reset, shared-marking live, split WhatsApp live number.
// (4) direct-save never skips confirm for waiver/waada/manual-due;
//     programmatic amount changes re-sync the direct-save CTA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { saveBillMonth } from '../core.js';
import {
  executeQuickCollection, quickCollectReceiptKey,
  directSaveBlockedByExtras, QUICK_COLLECT_AUDIT_KEY,
} from '../nav-quick-collect.js';
import { createTicket, resolveTicket } from '../complaint-tickets.js';
import { addSpeedBoost } from '../speed-addon.js';
import { advanceBalanceCents } from '../advance-payment.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nav = readFileSync(join(root, 'nav-quick-collect.js'), 'utf8');
const app = readFileSync(join(root, 'app.js'), 'utf8');
const lang = readFileSync(join(root, 'nav-language.js'), 'utf8');
const REF = new Date('2026-10-20T05:00:00.000Z'); // 2026-10-20 PKT

function dueStateWithCharges() {
  let state = { customers: [{ id: 'c1', customerNumber: 101, name: 'Fake One',
    phone: '03001111111', area: 'Fake Area', archived: false, bills: [] }] };
  state = saveBillMonth(state, 'c1', { month: '2026-10', dueAmount: 3000, dueDate: '2026-10-05', status: 'pending' }, REF);
  state = addSpeedBoost(state, 'c1', { boostMbps: 15, durationDays: 10, addonFeePKR: 500, startDate: '2026-10-05' }, REF).state;
  const created = createTicket({ customerId: 'c1', customerName: 'Fake One',
    faultPreset: 'Fiber Cut / Splice Loss', technician: 'Fake Tech' }, []);
  const tickets = resolveTicket([created], created.id, {
    materialsUsed: [{ key: 'patch-cord', qty: 1, amount: 500 }],
    billingType: 'billed', referenceDate: REF,
  });
  return { state, tickets };
}
const paymentOf = (s) => s.customers[0].bills.find((b) => b.month === '2026-10').payments[0];

// (2) advance never eats ticket/boost; ordinary still settles both.
test('QC2: advance settles no ticket/boost, excess stays whole credit, charges pending on receipt', () => {
  const { state, tickets } = dueStateWithCharges();
  const r = executeQuickCollection(state, {
    customerId: 'c1', month: '2026-10', amount: 4000, date: '2026-10-20',
    method: 'Cash', kind: 'advance', advanceTargetMonth: '2026-11',
    tickets, repriceBill: false,
  }, REF);
  assert.deepEqual(r.receipt.ticketCharges, []);
  assert.deepEqual(r.receipt.addonCharges, []);
  assert.equal(r.nextTickets, undefined);
  assert.equal(r.receipt.ticketChargesPending, 500);
  assert.equal(r.receipt.addonChargesPending, 500);
  assert.equal(paymentOf(r.nextState).ticketCharges, undefined);
  assert.equal(paymentOf(r.nextState).addonCharges, undefined);
  // Dues 3000 covered, the whole 1000 excess is advance credit —
  // before the fix the ticket+boost ate exactly that 1000.
  assert.equal(advanceBalanceCents(r.nextState, 'c1'), 100000);
});

test('QC2: ordinary collection still settles ticket + boost exactly as before', () => {
  const { state, tickets } = dueStateWithCharges();
  const r = executeQuickCollection(state, {
    customerId: 'c1', month: '2026-10', amount: 4000, date: '2026-10-20',
    method: 'Cash', tickets, repriceBill: false,
  }, REF);
  assert.deepEqual(r.receipt.ticketCharges, [{ ticketId: 'TKT-101', amount: 500 }]);
  assert.deepEqual(r.receipt.addonCharges, [{ boostId: 'BST-101', amount: 500 }]);
  assert.equal(r.receipt.ticketChargesPending, 0);
  assert.equal(r.receipt.addonChargesPending, 0);
  assert.ok(r.nextTickets);
});

// (1) audit log screenshot bloat.
test('QC1: audit copy carries no screenshot; receipt keeps it', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  try {
    const { state } = dueStateWithCharges();
    const shot = 'data:image/jpeg;base64,' + 'A'.repeat(5000);
    const r = executeQuickCollection(state, {
      customerId: 'c1', month: '2026-10', amount: 1000, date: '2026-10-20',
      method: 'Cash', screenshot: shot, repriceBill: false,
    }, REF);
    assert.equal(r.receipt.screenshot, shot);
    const audits = JSON.parse(store.get(QUICK_COLLECT_AUDIT_KEY));
    assert.equal(audits[0].screenshot, '');
    assert.equal(audits[0].paymentId, r.receipt.paymentId);
  } finally {
    delete globalThis.localStorage;
  }
});

// (1) commit ordering pins: single / split / second-connection.
test('QC1: host returns the save boolean and rolls state back on false', () => {
  const qcWiring = app.slice(app.indexOf('setupQuickCollectModal({'));
  assert.match(qcWiring.slice(0, 900), /const previousState = state;/);
  assert.match(qcWiring.slice(0, 900), /const saved = save\(\);/);
  assert.match(qcWiring.slice(0, 900), /if \(saved === false\) state = previousState;/);
  assert.match(qcWiring.slice(0, 900), /return saved;/);
});

test('QC1: single commits only after ledger success; side stores after commit', () => {
  const single = nav.slice(nav.indexOf('singleRecorderSnapshot = recorderSnapshot;'));
  const commitAt = single.indexOf('if (!commitSaveState(nextState))');
  assert.ok(commitAt > 0);
  assert.ok(single.indexOf('paymentCommitted = true;') > commitAt);
  assert.ok(single.indexOf('rememberLastCollector(collectedByVal);') > commitAt);
  assert.ok(single.indexOf('onWadaRecords(wadaRecords)') > commitAt);
  assert.ok(single.indexOf('saveTickets(nextTickets);') > commitAt);
  const failBranch = single.slice(commitAt, single.indexOf('paymentCommitted = true;'));
  assert.match(failBranch, /restoreRecorderSideStores\(recorderSnapshot\);/);
  assert.match(failBranch, /toastSaveFailedRetry\(\);/);
  assert.match(failBranch, /saveQuickCollectDraft\(\);/);
  assert.match(failBranch, /showStep\('form'\);/);
});

test('QC1: split commits only after ledger success; side stores after commit', () => {
  const split = nav.slice(nav.indexOf('const splitNextState = applyManualNextDueOverride'));
  const commitAt = split.indexOf('if (!commitSaveState(splitNextState))');
  assert.ok(commitAt > 0);
  assert.ok(split.indexOf('splitCommitted = true;') > commitAt);
  assert.ok(split.indexOf('rememberLastCollector(collectedByVal);') > commitAt);
  assert.ok(split.indexOf('onWadaRecords(splitResult.wadaRecords)') > commitAt);
  assert.ok(split.indexOf('saveTickets(splitResult.nextTickets);') > commitAt);
  assert.ok(split.indexOf('activeReceipt = { ...legReceipt2') > commitAt);
});

test('QC1: second connection commits only after ledger success', () => {
  const second = nav.slice(nav.indexOf('function recordSecondConnectionPayment()'));
  const commitAt = second.indexOf('if (!commitSaveState(nextState))');
  assert.ok(commitAt > 0);
  assert.ok(second.indexOf('saveTickets(nextTickets);') > commitAt);
  assert.ok(second.indexOf('secondConnectionRecorded = true;') > commitAt);
  const failBranch = second.slice(commitAt, second.indexOf('saveTickets(nextTickets);'));
  assert.match(failBranch, /restoreRecorderSideStores\(recorderSnapshot\);/);
  assert.match(failBranch, /toastSaveFailedRetry\(\);/);
  assert.match(failBranch, /recordBtn\.disabled = false;/);
});

test('QC1: save-failed message exists in EN and UR', () => {
  assert.equal(lang.split('qc_toast_save_failed_retry:').length - 1, 2);
});

// (3) receipt identity.
test('QC3: receipt key is paymentId; split joins both legs; none is null', () => {
  assert.equal(quickCollectReceiptKey({ paymentId: 'p1' }), 'p1');
  assert.equal(quickCollectReceiptKey({ paymentId: 'p2', splitTender: { legs: [{ paymentId: 'p1' }, { paymentId: 'p2' }] } }), 'p1+p2');
  assert.equal(quickCollectReceiptKey({}), null);
  assert.equal(quickCollectReceiptKey(null), null);
});

test('QC3: no dead activeReceipt.id reads; shared marking uses the key', () => {
  assert.ok(!nav.includes('activeReceipt.id !=='));
  assert.ok(!nav.includes('isReceiptShared(activeReceipt.id'));
  assert.ok(!nav.includes('markReceiptShared(activeReceipt.id'));
  assert.equal(nav.split('markReceiptShared(quickCollectReceiptKey(activeReceipt),').length - 1, 3);
  assert.ok(nav.includes('isReceiptShared(quickCollectReceiptKey(activeReceipt))'));
});

test('QC3: editors reset on collect-another, close and second connection', () => {
  assert.ok(nav.split('resetReceiptEditors(null);').length - 1 >= 2);
  assert.ok(nav.includes('resetReceiptEditors(quickCollectReceiptKey(receipt));'));
  assert.ok(nav.includes('quickCollectReceiptKey(activeReceipt) !== lastPhoneEditReceiptId'));
});

test('QC3: split WhatsApp sends to the live whatsappPhoneFor number', () => {
  assert.ok(nav.includes('formatWhatsAppUrl(liveWhatsappPhone, splitText)'));
  assert.ok(nav.includes('const liveWhatsappPhone = receiptCustomer ? whatsappPhoneFor(receiptCustomer)'));
});

// (4) direct-save gate + sync.
test('QC4: waiver, waada or manual-due each block direct save', () => {
  assert.equal(directSaveBlockedByExtras({}), false);
  assert.equal(directSaveBlockedByExtras({ waiverTicked: true }), true);
  assert.equal(directSaveBlockedByExtras({ waadaDate: '2026-10-27' }), true);
  assert.equal(directSaveBlockedByExtras({ manualDue: true }), true);
  assert.match(nav, /directSaveBlockedByExtras\(\{\s+waiverTicked,\s+waadaDate: selectedRemainderWaadaDate,\s+manualDue: autoDueManual\s+\}\)/);
});

test('QC4: waiver tick, waada chip and manual-due all re-sync direct save', () => {
  const waiver = nav.slice(nav.indexOf("checkbox?.addEventListener('change'"));
  // Batch27 QC2: waiver tick refreshAmountDerivedLines() chalata hai,
  // jis ke andar syncDirectSaveButton() hai — dono pin.
  assert.ok(waiver.slice(0, 2600).includes('refreshAmountDerivedLines();'));
  const refresh = nav.slice(nav.indexOf('function refreshAmountDerivedLines()'));
  assert.ok(refresh.slice(0, 600).includes('syncDirectSaveButton();'));
  const chip = nav.slice(nav.indexOf("remainderWaadaRow?.addEventListener('click'"));
  assert.equal(chip.slice(0, 1400).split('syncDirectSaveButton();').length - 1, 2);
  const due = nav.slice(nav.indexOf("autoDueDateInput?.addEventListener('change'"));
  assert.ok(due.slice(0, 500).includes('syncDirectSaveButton();'));
});

test('QC4: programmatic amount paths re-sync direct save', () => {
  // keypad, loose-change, concession, back-draft restore, one-screen
  assert.ok(nav.split('syncDirectSaveButton();').length - 1 >= 17);
  const keypad = nav.slice(nav.indexOf("amountKeypadBox?.addEventListener('click'"));
  assert.ok(keypad.slice(0, 1600).includes('syncDirectSaveButton();'));
  const loose = nav.slice(nav.indexOf("looseChangeBox?.addEventListener('click'"));
  assert.ok(loose.slice(0, 2200).includes('syncDirectSaveButton();'));
});
