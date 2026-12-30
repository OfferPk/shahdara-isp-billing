// Batch28 Quick Collect (2026-12-30): keypad decimal 10x, split
// cross-payer/contributor ghayab, proof re-pick fail par purana
// proof mitna, aur receipt editor bari Cash bina approver.
// Pattern-fake data only — asal customer data kabhi nahi.
// Naye i18n keys (integrator nav-language.js mein lagayega):
//   qc_proof_pick_failed_kept_old
//   qc_receipt_large_cash_approver_required
//   qc_receipt_large_cash_approver_label
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  amountKeypadApplyKey, amountKeypadAppendDigit, amountKeypadBackspace,
  amountKeypadHasDecimalTail,
} from '../quick-collect-amount-keypad.js';
import {
  executeQuickCollection, qcText, quickCollectProofPickFailureKey,
  receiptEditorSaveGuard, renderQuickCollectReceiptCardHtml,
} from '../nav-quick-collect.js';
import {
  executeSplitTenderCollection, formatSplitTenderWhatsAppText,
  generateSplitTenderReceiptHtml, validateSplitTender,
} from '../split-tender-collect.js';
import { correctPayment } from '../core.js';
import { contributorSplitStatus } from '../shared-router-contributors.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const navSrc = read('nav-quick-collect.js');
const REF = new Date('2026-12-30T12:00:00+05:00');

const bill = (month, due, extra = {}) => ({
  id: `b-${month}`, month, dueAmount: due, dueDate: `${month}-05`,
  status: 'pending', payments: [], ...extra,
});
function fakeState(bills, extra = {}) {
  return { customers: [
    {
      id: 'fake-1', customerNumber: 102, name: 'Pattern One',
      phone: '03001234567', area: 'Fake Area', archived: false,
      bills, manualBaqaya: [],
      subContributors: [{ id: 'SC-1', name: 'Pattern Neighbour', sharePKR: 1000 }],
      ...extra,
    },
    {
      id: 'fake-2', customerNumber: 103, name: 'Pattern Payer',
      phone: '03007654321', area: 'Fake Area', archived: false,
      bills: [bill('2026-12', 2000)], manualBaqaya: [],
    },
  ] };
}
const paymentsOf = (state) => state.customers[0].bills.flatMap((b) => b.payments);

// --- Fix 1: keypad decimal 10x ----------------------------------------

test('B28 QC1 task examples: 1500.50+backspace=1500, +0=1500, 2000.00+backspace=2000', () => {
  assert.equal(amountKeypadApplyKey('1500.50', 'backspace'), '1500');
  assert.equal(amountKeypadApplyKey('1500.50', '0'), '1500', 'kabhi 15000 nahi');
  assert.equal(amountKeypadApplyKey('2000.00', 'backspace'), '2000', 'kabhi 200 nahi');
  assert.equal(amountKeypadBackspace('2000.00'), '2000');
  assert.equal(amountKeypadAppendDigit('1500.50', '0'), '1500');
});

test('B28 QC1 doosra press aam edit: tail saaf honay ke baad digit/backspace normal', () => {
  assert.equal(amountKeypadApplyKey(amountKeypadApplyKey('2000.00', 'backspace'), 'backspace'), '200');
  assert.equal(amountKeypadApplyKey(amountKeypadApplyKey('1500.50', '0'), '0'), '15000',
    'doosra 0 operator ki marzi hai, pehla kabhi nahi');
  assert.equal(amountKeypadApplyKey('1500', '5'), '15005', 'bina tail purana rawayya');
  assert.equal(amountKeypadApplyKey('1505', 'backspace'), '150');
  assert.equal(amountKeypadApplyKey('2000.00', 'clear'), '', 'clear hamesha khaali');
});

test('B28 QC1 tail pehchan: grouped/Arabic decimal/Rs, word figure aur kharab figure nahi', () => {
  assert.equal(amountKeypadHasDecimalTail('1,500.50'), true);
  assert.equal(amountKeypadApplyKey('1,500.50', 'backspace'), '1500');
  assert.equal(amountKeypadHasDecimalTail('1500٫50'), true, 'Arabic decimal separator');
  assert.equal(amountKeypadApplyKey('Rs 1500.50', '0'), '1500');
  assert.equal(amountKeypadHasDecimalTail('1500'), false);
  assert.equal(amountKeypadHasDecimalTail('1.5 lakh'), false, 'word figure paisa tail nahi');
  assert.equal(amountKeypadHasDecimalTail('abc'), false);
  assert.equal(amountKeypadHasDecimalTail(''), false);
  assert.equal(amountKeypadHasDecimalTail(null), false);
  assert.equal(amountKeypadApplyKey('1500.50', 'enter'), '1500', 'unknown key tail se aagay nahi barhta');
});

test('B28 QC1 dono keypads ek hi seam: form + one-screen amountKeypadApplyKey (source pin)', () => {
  assert.ok(navSrc.includes('amountInputOne.value = amountKeypadApplyKey(amountInputOne.value'),
    'one-screen keypad');
  assert.ok(navSrc.includes('amountInput.value = amountKeypadApplyKey(amountInput.value'),
    'form keypad');
});

// --- Fix 2: split cross-payer / contributor ----------------------------

const splitSpec = (extra = {}) => ({
  customerId: 'fake-1', month: '2026-12', date: '2026-12-30',
  crossPayment: { payerName: 'Pattern Payer', payerCustomerId: 'fake-2', relationship: 'neighbour' },
  paidByContributorId: 'SC-1',
  legs: [
    { amount: 1200, method: 'Cash' },
    { amount: 800, method: 'Easypaisa', transactionId: 'TIDFAKE28' },
  ],
  ...extra,
});

test('B28 QC2 split: crossPayment + contributor dono legs par stamp, record mehfooz', () => {
  const result = executeSplitTenderCollection(
    fakeState([bill('2026-12', 2000)]), splitSpec(),
    { execute: executeQuickCollection, referenceDate: REF });
  const legs = paymentsOf(result.nextState).sort((a, b) => a.splitLeg - b.splitLeg);
  assert.equal(legs.length, 2);
  for (const leg of legs) {
    assert.deepEqual(leg.crossPayment,
      { payerName: 'Pattern Payer', payerCustomerId: 'fake-2', relationship: 'neighbour' },
      `leg ${leg.splitLeg} cross-payer`);
    assert.deepEqual(leg.paidByContributor, { id: 'SC-1', name: 'Pattern Neighbour' },
      `leg ${leg.splitLeg} contributor`);
  }
  // Contributor ka paid total dono legs jodta hai — sirf leg 1 nahi.
  const status = contributorSplitStatus(
    result.nextState.customers[0], result.nextState.customers[0].bills[0], { price: 2000 });
  assert.equal(status.rows[0].paid, 2000);
  assert.equal(status.main.paid, 0);
});

test('B28 QC2 combined receipt: cross-payer + contributor mehfooz record se, WhatsApp/HTML mein', () => {
  const result = executeSplitTenderCollection(
    fakeState([bill('2026-12', 2000)]), splitSpec(),
    { execute: executeQuickCollection, referenceDate: REF });
  assert.deepEqual(result.combinedReceipt.crossPayment,
    { payerName: 'Pattern Payer', payerCustomerId: 'fake-2', relationship: 'neighbour' });
  assert.deepEqual(result.combinedReceipt.paidByContributor, { id: 'SC-1', name: 'Pattern Neighbour' });
  const text = formatSplitTenderWhatsAppText(result.combinedReceipt);
  assert.match(text, /Paid by Pattern Payer \(neighbour\)/);
  assert.match(text, /Contributor \/ حصہ دار:\* Pattern Neighbour/);
  const html = generateSplitTenderReceiptHtml(result.combinedReceipt);
  assert.match(html, /Pattern Payer \(neighbour\)/);
  assert.match(html, /Pattern Neighbour/);
});

test('B28 QC2 bina cross/contributor split purana: koi stamp nahi, combined null', () => {
  const spec = splitSpec();
  delete spec.crossPayment;
  delete spec.paidByContributorId;
  const result = executeSplitTenderCollection(
    fakeState([bill('2026-12', 2000)]), spec,
    { execute: executeQuickCollection, referenceDate: REF });
  for (const leg of paymentsOf(result.nextState)) {
    assert.equal(leg.crossPayment, undefined);
    assert.equal(leg.paidByContributor, undefined);
  }
  assert.equal(result.combinedReceipt.crossPayment, null);
  assert.equal(result.combinedReceipt.paidByContributor, null);
  assert.doesNotMatch(formatSplitTenderWhatsAppText(result.combinedReceipt), /Contributor/);
});

test('B28 QC2 validate: shared mein thread, ghalat contributor id untagged (single jaisa)', () => {
  const clean = validateSplitTender(fakeState([bill('2026-12', 2000)]), splitSpec(), REF);
  assert.equal(clean.shared.crossPayment.payerName, 'Pattern Payer');
  assert.equal(clean.shared.paidByContributorId, 'SC-1');
  assert.deepEqual(clean.shared.paidByContributor, { id: 'SC-1', name: 'Pattern Neighbour' });
  const bad = validateSplitTender(
    fakeState([bill('2026-12', 2000)]), splitSpec({ paidByContributorId: 'SC-99' }), REF);
  assert.equal(bad.shared.paidByContributor, undefined, 'na-maujood contributor stamp nahi banta');
});

test('B28 QC2 nav submit: split spec single jaisa cross + contributor bhejta hai (source pin)', () => {
  const splitAt = navSrc.indexOf('executeSplitTenderCollection(state, {');
  const splitBlock = navSrc.slice(splitAt, splitAt + 2600);
  assert.ok(splitBlock.includes('crossPayment: crossPaymentVal || undefined'));
  assert.ok(splitBlock.includes('paidByContributorId: contributorSelect && contributorField'));
});

// --- Fix 3: proof re-pick fail, purana proof mehfooz -------------------

test('B28 QC3 failure key: purana proof ho to kept-old, na ho to plain refusal', () => {
  assert.equal(quickCollectProofPickFailureKey('data:image/jpeg;base64,FAKE'),
    'qc_proof_pick_failed_kept_old');
  assert.equal(quickCollectProofPickFailureKey(''), 'proof_too_large');
  assert.equal(quickCollectProofPickFailureKey(null), 'proof_too_large');
  assert.equal(quickCollectProofPickFailureKey('   '), 'proof_too_large');
  // Integrator key laganay tak EN fallback saaf kehta hai purana mehfooz hai.
  assert.match(qcText('qc_proof_pick_failed_kept_old',
    'That image could not be stored as proof. Your previous proof is still attached.'),
  /previous proof is still attached/);
});

test('B28 QC3 catch purana proof nahi mitaata, draft nahi likhta; Remove ab bhi saaf karta hai (source pin)', () => {
  const start = navSrc.indexOf('function wireProofPicker(leg, input, removeBtn, guard)');
  assert.notEqual(start, -1);
  const block = navSrc.slice(start, start + 2200);
  const catchAt = block.indexOf('} catch {');
  const removeAt = block.indexOf("removeBtn?.addEventListener('click'");
  const catchBlock = block.slice(catchAt, removeAt);
  assert.ok(!catchBlock.includes("showProofPreview(leg, '')"), 'catch preview khaali nahi karta');
  assert.ok(!catchBlock.includes('saveQuickCollectDraft()'), 'catch draft par khaali proof nahi likhta');
  assert.ok(catchBlock.includes('leg === 2 ? splitScreenshotDataUrl : currentScreenshotDataUrl'),
    'dono legs ka purana proof parha jata hai');
  assert.ok(catchBlock.includes('quickCollectProofPickFailureKey(existingProof)'));
  assert.ok(catchBlock.includes("input.value = ''"), 'wahi file dobara pick ho sakti hai');
  const removeBlock = block.slice(removeAt);
  assert.ok(removeBlock.includes("showProofPreview(leg, '')"), 'Remove jaan boojh kar saaf karta hai');
  assert.ok(navSrc.includes('wireProofPicker(1, screenshotInput, removeScreenshotBtn, proofRaceGuardLeg1)'));
  assert.ok(navSrc.includes('wireProofPicker(2, splitScreenshotInput, splitRemoveScreenshotBtn, proofRaceGuardLeg2)'));
});

// --- Fix 4: receipt editor bari Cash, approver lazmi -------------------

test('B28 QC4 guard: Cash-family threshold oopar bina approver band, approver ho to khula', () => {
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', amount: 15000, approver: '' }), 'large-cash');
  assert.equal(receiptEditorSaveGuard({ method: 'Cash at Hassan shop', amount: 15000, approver: '' }),
    'large-cash', 'shop cash bhi cash-family');
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', amount: 15000, approver: 'Pattern Owner' }), null);
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', amount: 15000, approver: 'unknown' }),
    'large-cash', 'placeholder naam approver nahi');
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', amount: 10000, approver: '' }), null,
    'threshold barabar par lazmi nahi');
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', amount: 9999, approver: '' }), null);
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', approver: '' }), null,
    'amount na ho to Batch27 rawayya');
});

test('B28 QC4 guard digital qaida barqarar: TID lazmi, duplicate card, digital par approver nahi', () => {
  assert.equal(receiptEditorSaveGuard(
    { method: 'Easypaisa', amount: 15000, approver: '', transactionId: '', overrideReason: '' }),
  'tid-required');
  assert.equal(receiptEditorSaveGuard(
    { method: 'Easypaisa', amount: 15000, approver: '', transactionId: 'TIDFAKE28', overrideReason: '' }),
  null, 'bari digital par approver lazmi nahi');
  assert.equal(receiptEditorSaveGuard(
    { method: 'Easypaisa', amount: 15000, transactionId: 'TIDFAKE28', duplicate: { id: 'x' }, duplicateBypassed: false }),
  'duplicate');
});

test('B28 QC4 editor field: bari Cash par approver input, digital/chhoti Cash par nahi', () => {
  const base = {
    receiptNumber: 'RCPT-FAKE-28', customerId: 'fake-1', customerName: 'Pattern One',
    customerNumber: 102, date: '2026-12-30', month: '2026-12', area: 'Fake Area',
    payableRemaining: 0, newTotalDues: 0, phone: '03001234567',
  };
  const editor = {
    editingDateMethod: true, dateMethodDateValue: '2026-12-30',
    dateMethodApproverValue: 'Pattern Owner',
  };
  const cashHtml = renderQuickCollectReceiptCardHtml(
    { ...base, amount: 15000, method: 'Easypaisa' },
    { ...editor, dateMethodMethodValue: 'Cash' });
  assert.ok(cashHtml.includes('data-qc-datemethod-approver'), 'approver field mojood');
  assert.ok(cashHtml.includes('value="Pattern Owner"'), 'prefill value');
  const digitalHtml = renderQuickCollectReceiptCardHtml(
    { ...base, amount: 15000, method: 'Easypaisa' },
    { ...editor, dateMethodMethodValue: 'Easypaisa' });
  assert.ok(!digitalHtml.includes('data-qc-datemethod-approver'));
  assert.ok(digitalHtml.includes('data-qc-datemethod-txn'));
  const smallHtml = renderQuickCollectReceiptCardHtml(
    { ...base, amount: 5000, method: 'Easypaisa' },
    { ...editor, dateMethodMethodValue: 'Cash' });
  assert.ok(!smallHtml.includes('data-qc-datemethod-approver'), 'chhoti Cash par field nahi');
});

test('B28 QC4 correctPayment: Easypaisa 15000 -> Cash approver stamp, bina approver core band', () => {
  const state = fakeState([bill('2026-12', 20000, {
    payments: [{
      id: 'pay-fake-28', date: '2026-12-30', amount: 15000,
      method: 'Easypaisa', transactionId: 'TIDFAKE28',
    }],
  })]);
  assert.throws(() => correctPayment(state, 'fake-1', '2026-12', 'pay-fake-28',
    { date: '2026-12-30', method: 'Cash', amount: 15000, largeCashThresholdCents: 1000000 }, REF),
  /approval/);
  const corrected = correctPayment(state, 'fake-1', '2026-12', 'pay-fake-28',
    {
      date: '2026-12-30', method: 'Cash', amount: 15000,
      largeCashApproval: 'Pattern Owner', largeCashThresholdCents: 1000000,
    }, REF);
  const payment = paymentsOf(corrected)[0];
  assert.equal(payment.method, 'Cash');
  assert.deepEqual(payment.largeCashApproval, { by: 'Pattern Owner' });
});

test('B28 QC4 fresh bari Cash receipt approver stamp rakhti hai (editor prefill ka zariya)', () => {
  const result = executeQuickCollection(fakeState([bill('2026-12', 20000)]), {
    customerId: 'fake-1', month: '2026-12', date: '2026-12-30',
    amount: 15000, method: 'Cash',
    largeCashApproval: 'Pattern Owner', largeCashThresholdCents: 1000000,
  }, REF);
  assert.deepEqual(result.receipt.largeCashApproval, { by: 'Pattern Owner' });
  assert.deepEqual(paymentsOf(result.nextState)[0].largeCashApproval, { by: 'Pattern Owner' });
});

test('B28 QC4 editor save wiring: guard, inline error, threshold thread, stamp (source pin)', () => {
  const saveAt = navSrc.indexOf("closest?.('[data-qc-datemethod-save]')");
  const saveBlock = navSrc.slice(saveAt, saveAt + 6500);
  assert.ok(saveBlock.includes('amount: livePayment?.amount, approver: approverValue'));
  assert.ok(saveBlock.includes("guard === 'large-cash'"));
  assert.ok(saveBlock.includes("qcText('qc_receipt_large_cash_approver_required'"));
  assert.ok(saveBlock.includes("focusEditorInput('[data-qc-datemethod-approver]')"));
  assert.ok(saveBlock.includes('largeCashApproval: approverValue, largeCashThresholdCents: LARGE_CASH_DEFAULT_THRESHOLD_CENTS'));
  assert.ok(saveBlock.includes('...digitalFields, ...largeCashFields'));
  assert.ok(saveBlock.includes('largeCashApproval: { by: approverValue }'));
  assert.ok(navSrc.includes("closest?.('[data-qc-datemethod-approver]')"), 'input listener');
  assert.ok(navSrc.includes('storedPayment?.largeCashApproval?.by'), 'editor prefill live record se');
});
