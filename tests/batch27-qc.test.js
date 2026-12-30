// Batch27 Quick Collect (2026-12-30): future bill due-now ek qaida
// har satah, waiver/concession snap sirf forgiven rakam se, receipt
// editor duplicate-TID guard + same-method digital TID lazmi, aur
// one-screen no-silent-Cash. Pattern-fake data only — asal customer
// data kabhi nahi. Naye i18n keys: koi nahi (mojooda keys reuse).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  executeQuickCollection, getPendingCollectionCustomers,
  getCustomerPaymentDefaults, quickCollectSnapAmountCents,
  receiptEditorDuplicateTid, receiptEditorSaveGuard,
  renderQuickCollectReceiptCardHtml,
} from '../nav-quick-collect.js';
import { calculatePaymentAllocations, correctPayment } from '../core.js';
import {
  quickCollectOneScreenResolveMethod, quickCollectOneScreenMethodPillsHtml,
  quickCollectOneScreenDraft,
} from '../quick-collect-one-screen.js';
import { stillOwesCents, stillOwesLine } from '../quick-collect-still-owes.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const src = read('nav-quick-collect.js');
const REF = new Date('2026-12-30T12:00:00+05:00');

const bill = (month, due, extra = {}) => ({
  id: `b-${month}`, month, dueAmount: due, dueDate: `${month}-05`,
  status: 'pending', payments: [], ...extra,
});
const BAQAYA = [{ id: 'MBQ-1', amount: 500, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }];
function fakeState(bills, extra = {}) {
  return { customers: [{
    id: 'fake-1', customerNumber: 102, name: 'Pattern One',
    phone: '03001234567', area: 'Fake Area', archived: false,
    bills, manualBaqaya: BAQAYA.map((e) => ({ ...e })), ...extra,
  }] };
}
const decJan = () => fakeState([bill('2026-12', 2000), bill('2027-01', 2000)]);
const decOnly = () => fakeState([bill('2026-12', 2000)]);
const balance = (state, month) =>
  calculatePaymentAllocations(state).forMonth('fake-1', month)?.balanceDueCents;
const baqayaSettled = (state) => state.customers[0].bills
  .flatMap((b) => b.payments)
  .flatMap((p) => p.manualBaqayaSettlements ?? [])
  .reduce((sum, line) => sum + Math.round(Number(line.amount || 0) * 100), 0);
const collect = (state, opts = {}) => executeQuickCollection(state, {
  customerId: 'fake-1', month: '2026-12', date: '2026-12-30',
  method: 'Cash', ...opts,
}, REF);

// --- Fix 1: future bill due-now, har satah ----------------------------

test('B27 QC1 picker: Dec2000+Jan2000+baqaya500 = 2500, form jaisa; future named alag', () => {
  const [entry] = getPendingCollectionCustomers(decJan(), '', 'all', REF);
  assert.equal(entry.totalDues, 2500);
  assert.equal(entry.dueNowCents, 250000);
  assert.equal(entry.futureBill, 2000);
  assert.equal(entry.futureMonth, '2027-01');
  assert.equal(entry.earliestUnpaidMonth, '2026-12');
  const defaults = getCustomerPaymentDefaults(decJan(), 'fake-1', REF);
  assert.equal(defaults.payableTotal, 2500, 'picker aur form ek figure');
  assert.equal(defaults.suggestedAmount, 2500);
  assert.equal(defaults.futureBill, 2000);
});

test('B27 QC1 picker: future-only customer paid pool mein, all-dues mein nahi', () => {
  const state = fakeState([bill('2027-01', 2000)], { manualBaqaya: [] });
  const [entry] = getPendingCollectionCustomers(state, '', 'all', REF);
  assert.equal(entry.totalDues, 0);
  assert.equal(entry.earliestUnpaidMonth, null);
  assert.equal(entry.futureBill, 2000);
  assert.equal(getPendingCollectionCustomers(state, '', 'paid', REF).length, 1);
  assert.equal(getPendingCollectionCustomers(state, '', 'all-dues', REF).length, 0);
  const defaults = getCustomerPaymentDefaults(state, 'fake-1', REF);
  assert.equal(defaults.earliestUnpaidMonth, null);
  assert.equal(defaults.prefill, null);
  assert.equal(defaults.payableTotal, 0);
  assert.equal(defaults.suggestedAmount, 2000, 'advance rakam future bill ki');
  assert.equal(defaults.targetMonth, '2026-12');
});

test('B27 QC1 execute differential: Jan ho ya na ho, baqaya settle ek jaisa', () => {
  const withJan = collect(decJan(), { amount: 2500 });
  const withoutJan = collect(decOnly(), { amount: 2500 });
  assert.equal(baqayaSettled(withJan.nextState), 50000);
  assert.equal(baqayaSettled(withJan.nextState), baqayaSettled(withoutJan.nextState));
  assert.equal(balance(withJan.nextState, '2027-01'), 200000, 'advance tick baghair future juzwi paid nahi');
  assert.equal(balance(withJan.nextState, '2026-12'), 0);
  assert.equal(withJan.receipt.newTotalDues, 0);
  assert.equal(withJan.receipt.payableRemaining, 0);
  assert.equal(withJan.receipt.isSettled, true);
  assert.equal(withJan.receipt.futureBill, 2000);
  assert.equal(withJan.receipt.futureMonth, '2027-01');
});

test('B27 QC1 excess: choice baghair/credit par future achhoota, excess held credit', () => {
  for (const opts of [{ amount: 3000 }, { amount: 3000, overpaymentChoice: 'credit' }]) {
    const r = collect(decJan(), opts);
    assert.equal(baqayaSettled(r.nextState), 50000, 'baqaya pehle settle');
    assert.equal(balance(r.nextState, '2027-01'), 200000);
    assert.equal(r.receipt.advanceCreditGenerated, 500);
    assert.equal(r.receipt.futureBill, 2000);
  }
});

test('B27 QC1 excess: overpayment advance choice par baqaya ke baad future ko jata hai', () => {
  const r = collect(decJan(), { amount: 3000, overpaymentChoice: 'advance' });
  assert.equal(baqayaSettled(r.nextState), 50000);
  assert.equal(balance(r.nextState, '2027-01'), 150000);
  assert.equal(r.receipt.futureBill, 1500);
});

test('B27 QC1 advance tick: future bill wasool hota hai', () => {
  const state = fakeState([bill('2027-01', 2000)], { manualBaqaya: [] });
  const r = collect(state, { amount: 2000, kind: 'advance', advanceTargetMonth: '2027-01' });
  assert.equal(balance(r.nextState, '2027-01'), 0);
  assert.equal(r.receipt.futureBill, 0);
  assert.equal(r.receipt.isSettled, true);
});

test('B27 QC1 waada: remainder future bahar (1000 diya, waada 1500, Jan nahi)', () => {
  const r = collect(decJan(), { amount: 1000, remainderWaadaDate: '2027-01-05' });
  assert.equal(r.receipt.newTotalDues, 1000);
  assert.equal(r.receipt.payableRemaining, 1500);
  assert.equal(r.receipt.isSettled, false);
  assert.equal(r.receipt.remainderWaada.promiseAmount, 1500);
  assert.equal(r.receipt.futureBill, 2000);
});

test('B27 QC1 still-owes: current-month qaida future bahar, baghair month purana rawaiya', () => {
  const state = decJan();
  const customer = state.customers[0];
  const allocations = calculatePaymentAllocations(state);
  assert.equal(stillOwesCents(customer, allocations, 50000, '2026-12'), 250000);
  assert.equal(stillOwesCents(customer, allocations, 50000), 450000);
  assert.equal(stillOwesLine(customer, allocations, 50000, '2026-12').stillOwed, 2500);
  assert.ok(src.includes("stillOwesLine(postSaveCustomer, calculatePaymentAllocations(postSaveState), baqayaCents, monthsForHistory()[0])"),
    'nav call site current month bhejta hai');
});

test('B27 QC1 receipt card: future alag named line, remaining mein nahi', () => {
  const html = renderQuickCollectReceiptCardHtml({
    receiptNumber: 'RCPT-FAKE-1', amount: 2500, customerId: 'fake-1',
    customerName: 'Pattern One', customerNumber: 102, date: '2026-12-30',
    month: '2026-12', method: 'Cash', area: 'Fake Area',
    payableRemaining: 0, newTotalDues: 0, phone: '03001234567',
    futureBill: 2000, futureMonth: '2027-01',
  }, { whatsappPhone: '03001234567' });
  assert.ok(html.includes('data-qc-receipt-future-bill'), 'future named line mojood');
  assert.match(html, /2,000/);
});

test('B27 QC1 preview walk: due-now base, future sirf advance choice par charges ke baad (source pin)', () => {
  assert.ok(src.includes('const walkBills = isAdvance ? bills : bills.filter((bill) => bill.month <= currentMonth);'));
  assert.ok(src.includes("pickedChoice === 'advance'"));
  assert.ok(src.includes('label: `${monthLabel(future.month)} bill (advance)`'));
  assert.ok(src.includes("overpaymentChoiceBox?.addEventListener?.('change', () => renderSettlementPreview());"));
});

// --- Fix 2: waiver/concession snap ------------------------------------

test('B27 QC2 snap helper: 4700 payable, waiver 200 tick = 4500 (2000 nahi), untick = 4700', () => {
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 470000, payableCents: 470000, forgivenCents: 20000, applied: true }), 450000);
  // Untick reads the NET payable that stood while ticked.
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 450000, payableCents: 450000, forgivenCents: 20000, applied: false }), 470000);
  // Blank tender reads the payable.
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 0, payableCents: 470000, forgivenCents: 20000, applied: true }), 450000);
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 0, payableCents: 450000, forgivenCents: 20000, applied: false }), 470000);
  // A partial tender stands — tick and untick dono par.
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 300000, payableCents: 470000, forgivenCents: 20000, applied: true }), 300000);
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 300000, payableCents: 450000, forgivenCents: 20000, applied: false }), 300000);
  // Principal-only tender is never forgiven twice (plan626 pin).
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 300000, payableCents: 330000, forgivenCents: 30000, applied: true }), 300000);
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 300000, payableCents: 300000, forgivenCents: 30000, applied: false }), 330000);
  // Overpay intent survives: extra above payable stands.
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 500000, payableCents: 470000, forgivenCents: 20000, applied: true }), 480000);
});

test('B27 QC2 single-bill purana rawaiya pin: 2200 -> tick 2000 -> untick 2200', () => {
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 220000, payableCents: 220000, forgivenCents: 20000, applied: true }), 200000);
  assert.equal(quickCollectSnapAmountCents({ tenderCents: 200000, payableCents: 200000, forgivenCents: 20000, applied: false }), 220000);
});

test('B27 QC2 execute waiver: Nov2000+Dec2000+fee200+baqaya500, 4500 par sab settle', () => {
  const feeBill = bill('2026-12', 2000, { lateFee: 200, lateFeeAppliedAt: '2026-12-10T00:00:00.000Z', lateFeeReason: 'Late' });
  const state = fakeState([bill('2026-11', 2000), feeBill]);
  assert.equal(getCustomerPaymentDefaults(state, 'fake-1', REF).payableTotal, 4700);
  const r = collect(state, { amount: 4500, waiveLateFee: true });
  assert.equal(baqayaSettled(r.nextState), 50000, 'fee baqaya ka hissa nahi khaati');
  assert.equal(balance(r.nextState, '2026-11'), 0);
  assert.equal(balance(r.nextState, '2026-12'), 0);
  assert.equal(r.receipt.payableRemaining, 0);
  assert.equal(r.receipt.isSettled, true);
  assert.equal(r.receipt.advanceCreditGenerated, 0);
});

test('B27 QC2 waiver + future: Jan achhoota, baqaya poora settle', () => {
  const feeBill = bill('2026-12', 2000, { lateFee: 200, lateFeeAppliedAt: '2026-12-10T00:00:00.000Z' });
  const state = fakeState([bill('2026-11', 2000), feeBill, bill('2027-01', 2000)]);
  const r = collect(state, { amount: 4500, waiveLateFee: true });
  assert.equal(baqayaSettled(r.nextState), 50000);
  assert.equal(balance(r.nextState, '2027-01'), 200000);
  assert.equal(r.receipt.futureBill, 2000);
  assert.equal(r.receipt.isSettled, true);
});

test('B27 QC2 tick/apply/remove: snap + sab derived lines refresh, split legs achhootay (source pin)', () => {
  assert.ok(src.includes('function refreshAmountDerivedLines()'));
  for (const fn of ['renderRemainingLine()', 'renderUnderpaymentWarning()',
    'renderOverpaymentWarningLine()', 'renderOverpaymentChoice()',
    'renderSettlementPreview()', 'renderRemainderWaadaRow()',
    'syncDirectSaveButton()']) {
    assert.ok(src.includes(fn), `refresh mein ${fn}`);
  }
  assert.ok(src.includes('function effectivePayableCents()'));
  // Waiver tick: split legs achhootay, warna delta snap.
  assert.ok(src.includes('if (!splitToggle?.checked) {\n            const grossPayableCents'));
  // Concession apply/remove: split par captured amount verbatim.
  assert.equal((src.match(/amountInput\.value = entriesBeforeConcession\.amountText \|\| '';/g) ?? []).length, 2);
  assert.ok(src.includes('forgivenCents: Math.round(Number(effective.suggestedAmount || 0) * 100)'));
  assert.ok(src.includes('forgivenCents: removedCents'));
});

// --- Fix 3: receipt editor TID ----------------------------------------

const dupState = () => ({ customers: [
  { id: 'a', customerNumber: 1, name: 'Fake A', bills: [{ month: '2026-12', dueAmount: 2000,
    payments: [{ id: 'p1', amount: 2000, method: 'Easypaisa', transactionId: 'TID123', date: '2026-12-01' }] }] },
  { id: 'b', customerNumber: 2, name: 'Fake B', bills: [{ month: '2026-12', dueAmount: 2000,
    payments: [
      { id: 'p2', amount: 2000, method: 'Easypaisa', transactionId: 'TID123', date: '2026-12-02' },
      { id: 'p3', amount: 100, method: 'Easypaisa', transactionId: 'TIDVOID', voided: true },
    ] }] },
] });

test('B27 QC3 duplicate finder: apni payment exclude, doosri milti hai, voided nahi', () => {
  const dup = receiptEditorDuplicateTid(dupState(), 'TID123', 'p1');
  assert.equal(dup.paymentId, 'p2');
  assert.equal(receiptEditorDuplicateTid(dupState(), 'TID123', 'p2').paymentId, 'p1');
  assert.equal(receiptEditorDuplicateTid(dupState(), 'TIDVOID', 'p1'), null);
  assert.equal(receiptEditorDuplicateTid(dupState(), '', 'p1'), null);
  assert.equal(receiptEditorDuplicateTid(dupState(), 'TIDNEW', 'p1'), null);
});

test('B27 QC3 guard: same-method digital TID/override hamesha lazmi, channel-change shart khatam', () => {
  assert.equal(receiptEditorSaveGuard({ method: 'Easypaisa', transactionId: '', overrideReason: '' }), 'tid-required');
  assert.equal(receiptEditorSaveGuard({ method: 'JazzCash', transactionId: '', overrideReason: 'legacy' }), null);
  assert.equal(receiptEditorSaveGuard({ method: 'Cash', transactionId: '', overrideReason: '' }), null);
  const dup = { paymentId: 'p2' };
  assert.equal(receiptEditorSaveGuard({ method: 'Easypaisa', transactionId: 'TID123', overrideReason: '', duplicate: dup, duplicateBypassed: false }), 'duplicate');
  assert.equal(receiptEditorSaveGuard({ method: 'Easypaisa', transactionId: 'TID123', overrideReason: '', duplicate: dup, duplicateBypassed: true }), null);
  assert.ok(!src.includes('channelChange'), 'channel-change shart kahin nahi');
  assert.ok(src.includes('strictDigitalReference: isDigitalPaymentMethod(method)'));
});

test('B27 QC3 legacy TID-less date-only edit: strict rokta hai, override se save hota hai', () => {
  const legacy = { customers: [{ id: 'a', customerNumber: 1, name: 'Fake A', bills: [{
    month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05', status: 'paid',
    payments: [{ id: 'p1', amount: 2000, method: 'Easypaisa', date: '2026-12-01' }],
  }] }] };
  assert.throws(
    () => correctPayment(legacy, 'a', '2026-12', 'p1',
      { date: '2026-12-02', method: 'Easypaisa', amount: 2000, transactionId: '', reference: '', referenceOverrideReason: '' },
      undefined, { strictDigitalReference: true }),
    /Transaction ID/);
  const ok = correctPayment(legacy, 'a', '2026-12', 'p1',
    { date: '2026-12-02', method: 'Easypaisa', amount: 2000, transactionId: '', reference: '', referenceOverrideReason: 'legacy, no TID' },
    undefined, { strictDigitalReference: true });
  assert.equal(ok.customers[0].bills[0].payments[0].date, '2026-12-02');
  assert.equal(ok.customers[0].bills[0].payments[0].referenceOverrideReason, 'legacy, no TID');
});

test('B27 QC3 editor duplicate card: message + reason + save-anyway hooks, reason baghair disabled', () => {
  const html = renderQuickCollectReceiptCardHtml({
    receiptNumber: 'RCPT-FAKE-1', amount: 2000, customerId: 'fake-1',
    customerName: 'Pattern One', customerNumber: 102, date: '2026-12-02',
    month: '2026-12', method: 'Easypaisa', area: 'Fake Area',
    payableRemaining: 0, newTotalDues: 0, phone: '03001234567',
  }, { whatsappPhone: '03001234567', editingDateMethod: true,
    dateMethodDateValue: '2026-12-02', dateMethodMethodValue: 'Easypaisa',
    dateMethodTxnValue: 'TID123', dateMethodDupMessage: 'dup msg pattern',
    dateMethodDupReasonValue: '' });
  assert.ok(html.includes('data-qc-datemethod-dup'));
  assert.ok(html.includes('dup msg pattern'));
  assert.ok(html.includes('data-qc-datemethod-dup-reason'));
  assert.match(html, /data-qc-datemethod-dup-proceed disabled/);
  assert.ok(html.includes('data-qc-datemethod-dup-cancel'));
  assert.ok(src.includes('receiptEditorDuplicateTid(getState(), txnValue, activeReceipt.paymentId)'));
  assert.ok(src.includes('dateMethodDupBypassKey = duplicateTidBypassKey(activeReceipt.customerId'));
});

test('B27 QC3 digital->Cash previous stamp pin barqarar', () => {
  const html = renderQuickCollectReceiptCardHtml({
    receiptNumber: 'RCPT-FAKE-1', amount: 2000, customerId: 'fake-1',
    customerName: 'Pattern One', customerNumber: 102, date: '2026-12-02',
    month: '2026-12', method: 'Cash', area: 'Fake Area',
    payableRemaining: 0, newTotalDues: 0, phone: '03001234567',
    transactionId: 'TID123', referenceOverrideReason: 'old reason',
    senderTitle: 'Sender Fake',
  }, { whatsappPhone: '03001234567' });
  assert.match(html, /Previous Transaction ID/);
  assert.ok(html.includes('TID123'), 'purana TID mitaya nahi');
});

// --- Fix 4: one-screen no silent Cash ---------------------------------

const METHODS = ['Cash', 'Easypaisa', 'JazzCash', 'Cash at Hassan shop', 'Cash at Waseem Abbasi shop'];

test('B27 QC4 resolver: khaali/unknown khaali rehta hai, remembered/shop waisa hi', () => {
  assert.equal(quickCollectOneScreenResolveMethod('', METHODS), '');
  assert.equal(quickCollectOneScreenResolveMethod(null, METHODS), '');
  assert.equal(quickCollectOneScreenResolveMethod('N/A', METHODS), '');
  assert.equal(quickCollectOneScreenResolveMethod('Bitcoin', METHODS), '');
  assert.equal(quickCollectOneScreenResolveMethod('Cash', METHODS), 'Cash');
  assert.equal(quickCollectOneScreenResolveMethod('Easypaisa', METHODS), 'Easypaisa');
  assert.equal(quickCollectOneScreenResolveMethod('JazzCash', METHODS), 'JazzCash');
  assert.equal(quickCollectOneScreenResolveMethod('Cash at Hassan shop', METHODS), 'Cash at Hassan Balla shop');
});

test('B27 QC4 pills: koi pill checked nahi, hidden khaali, error host mojood', () => {
  const html = quickCollectOneScreenMethodPillsHtml(METHODS, '');
  assert.ok(!html.includes('aria-checked="true"'), 'koi pill checked nahi');
  assert.ok(html.includes('id="qosOneScreenMethod" type="hidden" value=""'));
  assert.ok(html.includes('id="qosOneScreenMethodError"'));
  assert.match(html, /qosOneScreenMethodError"[^>]*hidden/);
});

test('B27 QC4 pills: remembered Easypaisa aur shop pre-select waisa hi', () => {
  const ep = quickCollectOneScreenMethodPillsHtml(METHODS, 'Easypaisa');
  assert.match(ep, /aria-checked="true" data-qos-method="Easypaisa"/);
  assert.ok(ep.includes('value="Easypaisa"'));
  const shop = quickCollectOneScreenMethodPillsHtml(METHODS, 'Cash at Waseem Abbasi shop');
  assert.match(shop, /aria-checked="true" data-qos-method="Cash at Waseem Abbasi shop"/);
  assert.ok(!/qosOneScreenShopRow"[^>]*hidden/.test(shop), 'shop row khula');
});

test('B27 QC4 draft + save wiring: method error EN/UR key, pehli pill focus (source pin)', () => {
  const draft = quickCollectOneScreenDraft({
    customerId: 'fake-1', amountText: '2000', method: '', methods: METHODS,
  });
  assert.equal(draft.ok, false);
  assert.equal(draft.field, 'method');
  assert.ok(src.includes("methodError.textContent = t('qc_err_method_required');"));
  assert.ok(src.includes("else if (result.field === 'method') stepOneScreen.querySelector('.qos-method-pill')?.focus();"));
  assert.ok(src.includes("setOneScreenMethod(activeDefaults.defaultMethod ?? '');"));
  // EN + UR dono mojood (Batch26 key reuse, naya key nahi).
  assert.equal(TRANSLATIONS.en.qc_err_method_required, 'Choose a payment method first.');
  assert.equal(TRANSLATIONS.ur.qc_err_method_required, 'پہلے ادائیگی کا طریقہ منتخب کریں۔');
  assert.ok(TRANSLATIONS.en.qc_head_future_bill && TRANSLATIONS.ur.qc_head_future_bill);
  assert.ok(TRANSLATIONS.en.qc_receipt_tid_required && TRANSLATIONS.ur.qc_receipt_tid_required);
});

test('B27 QC1 integrator: same-date ordinary leg pehle, reserve baad mein (id ulta bhi)', () => {
  // Split leg-1 ordinary 2,000 Dec settles; leg-2 excess 2,000 reserve
  // targeted 2027-02. Reserve payment id chhota ho tab bhi Jan achhoota:
  // allocation tartib id par nahi, ordinary-pehle par hai.
  const state = fakeState([
    bill('2026-12', 2000, { payments: [
      { id: 'z-ordinary', amount: 2000, date: '2026-12-30', method: 'Cash' },
      { id: 'a-reserve', amount: 2000, date: '2026-12-30', method: 'Easypaisa', kind: 'advance', targetMonth: '2027-02' },
    ] }),
    bill('2027-01', 2000),
  ], { manualBaqaya: [] });
  assert.equal(balance(state, '2026-12'), 0);
  assert.equal(balance(state, '2027-01'), 200000, 'future Jan achhoota, reserve Feb ke liye');
});
