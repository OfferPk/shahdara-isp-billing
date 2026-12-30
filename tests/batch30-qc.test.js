// Batch30 Quick Collect (2026-12-30): voided ki EK sach (canonical
// isVoidedPayment har jagah), draft proof expiry draft ke saath,
// stale-date tanbeeh + Draft chip + eviction toast, one-screen bari
// Cash form step par. Pattern-fake data only, asal data kabhi nahi.
// Naye i18n keys (3, integrator nav-language.js EN+UR lagaye):
//   qc_draft_warn_stale_date, qc_draft_chip, qc_draft_evicted
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addPayment, applyFirstMonthWaiverToBill, calculateMethodCollectionTotals,
  calculatePaymentAllocations, correctPayment, deletePayment,
  findDuplicatePaymentReference, listTransactions,
  manualBaqayaOutstandingCents, monthFeeTakenCents, recordedAmount,
  summarizeCustomerReceipts,
} from '../core.js';
import { isVoidedPayment } from '../payment-void-audit.js';
import {
  isReversalEntry, reversalEntryOf, reversalLinkMarkup, reversalPairNetCents,
} from '../reversal-link.js';
import {
  getCustomerPaymentDefaults, getPendingCollectionCustomers,
  mergeQuickCollectOneScreenDraft, oneScreenLargeCashNeedsForm,
  parseQuickCollectDraftProofMap, quickCollectDraftChipHtml,
  quickCollectDraftCustomerIds, quickCollectDraftDetail,
  quickCollectDraftPayableWarnings, renderQuickCollectCustomerListHtml,
  upsertQuickCollectDraft, QUICK_COLLECT_DRAFT_TTL_MS,
} from '../nav-quick-collect.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const navSrc = read('nav-quick-collect.js');
const coreSrc = read('core.js');
const REF = new Date('2026-12-30T12:00:00+05:00');
const NOW = REF.getTime();

// Canonical voided shaklein + 'false'/'0' zinda.
const VOIDED = [true, 1, 'true', 'yes', 'y', '1', 'void', 'voided', ' Voided ', 'YES'];
const LIVE = [false, 0, 'false', '0', undefined, null, 'nahi'];
const ORIG = { id: 'P-ORIG', date: '2026-11-05', amount: 1000, method: 'Cash' };
const REV = {
  id: 'P-REV', date: '2026-11-06', amount: -1000, method: 'Cash',
  reversalLink: { reversesPaymentId: 'P-ORIG', reason: 'pattern undo', date: '2026-11-06' },
};
const stateWith = (payments, dueAmount = 2000, extra = {}) => ({
  customers: [{
    id: 'fake-1', customerNumber: 901, name: 'Pattern One', area: 'Fake Area',
    phone: '03001234567', archived: false, ...extra,
    bills: [{ id: 'B1', month: '2026-11', dueAmount, status: 'pending', payments }],
  }],
});

// --- Fix 1: voided ek sach --------------------------------------------

test('B30 QC1 canonical shaklein: har voided shakl true jaisi, false/0 zinda', () => {
  for (const shape of VOIDED) {
    assert.equal(isVoidedPayment({ voided: shape }), true, String(shape));
  }
  for (const shape of LIVE) {
    assert.equal(isVoidedPayment({ voided: shape }), false, String(shape));
  }
  // reversal-link set canonical barabar + haan/nahi qaida barqarar.
  for (const shape of [...VOIDED, 'haan']) {
    assert.equal(isReversalEntry({ ...REV, voided: shape }), false,
      `voided reversal ${String(shape)} link nahi`);
    assert.equal(reversalPairNetCents(ORIG, { ...REV, voided: shape }), null);
    assert.equal(reversalEntryOf(ORIG, [ORIG, { ...REV, voided: shape }]), null);
    assert.equal(reversalLinkMarkup(ORIG, [ORIG, { ...REV, voided: shape }]), '');
  }
  for (const shape of LIVE) {
    assert.equal(isReversalEntry({ ...REV, voided: shape }), true,
      `zinda reversal ${String(shape)}`);
    assert.equal(reversalPairNetCents(ORIG, { ...REV, voided: shape }), 0);
  }
});

test('B30 QC1 balance: voided reversal original nahi khata (100000, 200000 nahi)', () => {
  for (const shape of VOIDED) {
    const state = stateWith([ORIG, { ...REV, voided: shape }]);
    const summary = calculatePaymentAllocations(state).forMonth('fake-1', '2026-11');
    assert.equal(summary.balanceDueCents, 100000, String(shape));
    assert.equal(summary.actualReceiptsCents, 100000, String(shape));
  }
  for (const shape of LIVE) {
    const state = stateWith([ORIG, { ...REV, voided: shape }]);
    assert.equal(
      calculatePaymentAllocations(state).forMonth('fake-1', '2026-11').balanceDueCents,
      200000, `zinda reversal ${String(shape)} original khata hai`);
  }
  // Voided ORIGINAL har shakl mein paisa nahi.
  for (const shape of VOIDED) {
    const state = stateWith([{ ...ORIG, voided: shape }]);
    assert.equal(
      calculatePaymentAllocations(state).forMonth('fake-1', '2026-11').balanceDueCents,
      200000, String(shape));
  }
});

test('B30 QC1 guards: voided original reversal/correct/delete har shakl mein band', () => {
  const fields = {
    date: '2026-11-06', amount: -1000, method: 'Cash',
    reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-11-06' },
  };
  for (const shape of VOIDED) {
    const state = stateWith([{ ...ORIG, voided: shape }]);
    assert.throws(() => addPayment(state, 'fake-1', '2026-11', fields, REF),
      /voided/, `dobara reversal ${String(shape)}`);
    assert.throws(() => correctPayment(state, 'fake-1', '2026-11', 'P-ORIG',
      { date: '2026-11-05', amount: 900, method: 'Cash' }, REF),
    /Cannot correct a voided/, String(shape));
    assert.throws(() => deletePayment(state, 'fake-1', '2026-11', 'P-ORIG', REF),
      /Cannot delete a voided/, String(shape));
  }
  // 'false'/'0' zinda: correct/delete/reversal aam qaiday se.
  for (const shape of ['false', '0']) {
    const state = stateWith([{ ...ORIG, voided: shape }]);
    const next = addPayment(state, 'fake-1', '2026-11', fields, REF);
    assert.equal(next.customers[0].bills[0].payments.length, 2, shape);
  }
  // Standing reversal ki hifazat: voided-spelled reversal original
  // ko freeze nahi karta (assertPaymentNotReversed canonical).
  for (const shape of VOIDED) {
    const state = stateWith([ORIG, { ...REV, voided: shape }]);
    const next = deletePayment(state, 'fake-1', '2026-11', 'P-ORIG', REF);
    assert.equal(next.customers[0].bills[0].payments.length, 1, String(shape));
  }
  // Already-reversed ginti: voided-spelled purani reversal nayi
  // reversal ko over-reversal nahi banati.
  for (const shape of VOIDED) {
    const state = stateWith([ORIG, { ...REV, voided: shape }]);
    const next = addPayment(state, 'fake-1', '2026-11', fields, REF);
    assert.equal(next.customers[0].bills[0].payments.length, 3, String(shape));
  }
});

test('B30 QC1 paisa surfaces: TID/totals/recorded/receipts/monthFee/list har shakl', () => {
  for (const shape of VOIDED) {
    const payment = {
      ...ORIG, voided: shape, method: 'Easypaisa', transactionId: 'TIDFAKE30',
    };
    const state = stateWith([payment]);
    assert.equal(findDuplicatePaymentReference(state, 'TIDFAKE30'), null,
      `voided TID dobara istemal ${String(shape)}`);
    assert.equal(calculateMethodCollectionTotals(state).total, 0, String(shape));
    assert.equal(recordedAmount(state.customers[0].bills[0]), 0, String(shape));
    assert.equal(summarizeCustomerReceipts(state.customers[0]).total, 0, String(shape));
    assert.equal(monthFeeTakenCents(state.customers[0], '2026-11'), 0, String(shape));
    const rows = listTransactions(state, {}, REF);
    assert.equal(rows[0].voided, true, `list voided nishan ${String(shape)}`);
  }
  for (const shape of ['false', '0']) {
    const payment = {
      ...ORIG, voided: shape, method: 'Easypaisa', transactionId: 'TIDFAKE30',
    };
    const state = stateWith([payment]);
    assert.ok(findDuplicatePaymentReference(state, 'TIDFAKE30'), shape);
    assert.equal(calculateMethodCollectionTotals(state).total, 1000, shape);
    assert.equal(recordedAmount(state.customers[0].bills[0]), 1000, shape);
    assert.equal(listTransactions(state, {}, REF)[0].voided, false, shape);
  }
});

test('B30 QC1 manual baqaya + first-month tag: voided settled nahi, tag band nahi', () => {
  const settled = {
    ...ORIG, amount: 2000,
    manualBaqayaSettlements: [{ entryId: 'MBQ-1', amount: 1000 }],
  };
  const extra = {
    manualBaqaya: [{ id: 'MBQ-1', amount: 1000, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }],
  };
  for (const shape of VOIDED) {
    const state = stateWith([{ ...settled, voided: shape }], 2000, extra);
    assert.equal(manualBaqayaOutstandingCents(state.customers[0]), 100000,
      `voided baqaya settled nahi ${String(shape)}`);
    // Sirf voided payment wala mahina first-month tag le sakta hai.
    const tagged = applyFirstMonthWaiverToBill(
      stateWith([{ ...ORIG, voided: shape }]), 'fake-1', '2026-11', {}, REF);
    assert.equal(tagged.customers[0].bills[0].firstMonthWaivedAmount, 2000,
      String(shape));
  }
  const live = stateWith([{ ...settled, voided: 'false' }], 2000, extra);
  assert.equal(manualBaqayaOutstandingCents(live.customers[0]), 0);
  assert.throws(() => applyFirstMonthWaiverToBill(
    stateWith([{ ...ORIG, voided: '0' }]), 'fake-1', '2026-11', {}, REF),
  /already has a payment/);
});

test('B30 QC1 QC prefill: voided payer/sender/method ride nahi, zinda ride karta hai', () => {
  const older = {
    id: 'P-OLD', date: '2026-10-05', amount: 900, method: 'Cash', paidBy: 'Pattern Old',
  };
  for (const shape of VOIDED) {
    const newerVoided = {
      id: 'P-NEW', date: '2026-11-20', amount: 1000, method: 'Easypaisa',
      paidBy: 'Pattern Voided', senderName: 'Pattern Sender', senderDigits: '4321',
      voided: shape,
    };
    const state = stateWith([older, newerVoided], 2000);
    state.customers[0].bills.push({
      id: 'B2', month: '2026-12', dueAmount: 2000, status: 'pending', payments: [],
    });
    const defaults = getCustomerPaymentDefaults(state, 'fake-1', REF, []);
    assert.equal(defaults.lastPaidBy, 'Pattern Old', String(shape));
    assert.notEqual(defaults.lastSenderDigits, '4321', String(shape));
    const pool = getPendingCollectionCustomers(state, '', 'all', REF);
    assert.equal(pool[0].lastPaidBy, 'Pattern Old', String(shape));
    assert.equal(pool[0].lastPaymentMethod, 'Cash', String(shape));
  }
});

test('B30 QC1 source pin: core/nav mein .voided === true kahin nahi', () => {
  assert.doesNotMatch(coreSrc, /\.voided\s*[!=]==/);
  assert.doesNotMatch(navSrc, /\.voided\s*[!=]==/);
  assert.ok(navSrc.includes("from './payment-void-audit.js'"));
  assert.ok((navSrc.match(/isVoidedPayment\(/g) || []).length >= 5,
    'prefill/second-connection/split editor canonical');
});

// --- Fix 2: draft proof expiry + clear(null) ---------------------------

const PROOF = 'data:image/jpeg;base64,UEFUVEVSTg==';
test('B30 QC2 proof +25h: draft taza ho to proof zinda, draft purana ho to dono gaye', () => {
  const proofRaw = JSON.stringify({
    'fake-1': { leg1: PROOF, leg2: '', savedAt: NOW - 25 * 3600000 },
  });
  const freshDraft = {
    'fake-1': { customerId: 'fake-1', savedAt: NOW - 3600000, source: 'form', fields: {} },
  };
  const kept = parseQuickCollectDraftProofMap(proofRaw, NOW, freshDraft);
  assert.equal(kept['fake-1'].leg1, PROOF, 'draft taza, proof mehfooz');
  assert.equal(kept['fake-1'].savedAt, NOW - 3600000, 'savedAt draft ke saath fresh');
  // Draft bhi purana / ghayab: proof expire, purana qaida.
  assert.deepEqual(parseQuickCollectDraftProofMap(proofRaw, NOW, {}), {});
  assert.deepEqual(parseQuickCollectDraftProofMap(proofRaw, NOW), {});
  const staleDraft = {
    'fake-1': {
      customerId: 'fake-1', savedAt: NOW - QUICK_COLLECT_DRAFT_TTL_MS - 1,
      source: 'form', fields: {},
    },
  };
  assert.deepEqual(parseQuickCollectDraftProofMap(proofRaw, NOW, staleDraft), {});
  // Apni stamp taza ho to draft baghair bhi zinda (purana qaida).
  const ownFresh = JSON.stringify({
    'fake-1': { leg1: PROOF, leg2: '', savedAt: NOW - 3600000 },
  });
  assert.equal(parseQuickCollectDraftProofMap(ownFresh, NOW)['fake-1'].leg1, PROOF);
  // One-screen merge draft savedAt fresh karta hai, proof usi se zinda.
  const merged = mergeQuickCollectOneScreenDraft(
    { customerId: 'fake-1', savedAt: NOW - 25 * 3600000, source: 'form',
      fields: { amount: '1000', method: 'Cash', proofAttached: true } },
    { customerId: 'fake-1', amount: '1100', method: 'Cash', savedAt: NOW - 60000 });
  const afterMerge = parseQuickCollectDraftProofMap(
    proofRaw, NOW, { 'fake-1': merged });
  assert.equal(afterMerge['fake-1'].leg1, PROOF, 'one-screen merge par bhi proof zinda');
});

test('B30 QC2 wiring: proof read draft ke saath, typing re-serialise nahi, quota hifazat (source pin)', () => {
  assert.ok(navSrc.includes('Date.now(), readQuickCollectDraftMap())'),
    'proof read draft map ke saath');
  assert.ok(navSrc.includes('writeQuickCollectDraftMaps(draftMap, null)'),
    'one-screen merge proof key nahi chhuta');
  assert.ok(navSrc.includes('if (proofMap === null || proofMap === undefined) return;'));
  // Quota-fail par flags jhooti attached nahi kehtay (maujooda hifazat).
  assert.ok(navSrc.includes('fields.proofAttached = false;'));
  assert.ok(navSrc.includes('fields.splitProofAttached = false;'));
});

test('B30 QC2 clear(null) no-op: tamam draft urana band (source pin)', () => {
  const at = navSrc.indexOf('const clearQuickCollectDraft');
  const block = navSrc.slice(at, navSrc.indexOf('const qcDraftPayableContext', at));
  assert.ok(block.includes('if (!expectedCustomerId) return;'));
  assert.ok(!block.includes('removeItem(QUICK_COLLECT_DRAFT_KEY)'),
    'null par poori key nahi urti');
  assert.ok(block.includes('delete draftMap[expectedCustomerId];'),
    'sirf apna draft mita hai');
});

// --- Fix 3: stale-date + chip + eviction -------------------------------

test('B30 QC3 stale-date tanbeeh: kal ki date warn, aaj/aindah/kharab khamosh, date verbatim', () => {
  const draft = {
    customerId: 'fake-1', savedAt: NOW - 3600000, source: 'form',
    fields: { amount: '1000', method: 'Cash', month: '2026-12', date: '2026-12-29' },
  };
  const context = { payableTotal: 2000, targetMonth: '2026-12', todayDate: '2026-12-30' };
  assert.deepEqual(quickCollectDraftPayableWarnings(draft, context), ['stale-date']);
  const detail = quickCollectDraftDetail(draft, context);
  assert.match(detail, /draft date is 2026-12-29, today is 2026-12-30/);
  assert.equal(draft.fields.date, '2026-12-29', 'date khudkaar nahi badli');
  for (const date of ['2026-12-30', '2026-12-31', 'junk', '2026-02-30', '']) {
    const d = { ...draft, fields: { ...draft.fields, date } };
    assert.deepEqual(quickCollectDraftPayableWarnings(d, context), [], date);
  }
  assert.deepEqual(
    quickCollectDraftPayableWarnings(draft, { payableTotal: 2000, targetMonth: '2026-12' }),
    [], 'todayDate baghair andaza nahi');
  // Baqi tanbeehein saath chalti hain, tartib barqarar.
  assert.deepEqual(
    quickCollectDraftPayableWarnings(draft,
      { payableTotal: 500, targetMonth: '2027-01', todayDate: '2026-12-30' }),
    ['over-payable', 'other-month', 'stale-date']);
  // Context wiring dono banner raaston par.
  assert.equal((navSrc.match(/todayDate: getPakistanLocalDate\(\)/g) || []).length, 2);
  // Restore date verbatim rakhta hai.
  assert.ok(navSrc.includes('setVal(dateInput, f.date);'));
});

test('B30 QC3 Draft chip: picker card + combobox, draft na ho to chip nahi', () => {
  const customers = [{
    id: 'fake-1', customerNumber: 901, name: 'Pattern One', area: 'Fake Area',
    totalDues: 1000, totalBilled: 2000,
  }, {
    id: 'fake-2', customerNumber: 902, name: 'Pattern Two', area: 'Fake Area',
    totalDues: 0, totalBilled: 2000,
  }];
  const html = renderQuickCollectCustomerListHtml(
    customers, null, null, '', null, 100, ['fake-1']);
  assert.equal((html.match(/data-qc-draft-chip/g) || []).length, 1);
  assert.match(html, /data-qc-draft-chip>Draft</);
  const noDraft = renderQuickCollectCustomerListHtml(customers);
  assert.doesNotMatch(noDraft, /data-qc-draft-chip/);
  assert.match(quickCollectDraftChipHtml(), /data-qc-draft-chip>Draft</);
  const raw = JSON.stringify({
    'fake-1': { customerId: 'fake-1', savedAt: NOW - 1000, fields: {} },
    'fake-2': { customerId: 'fake-2', savedAt: NOW - QUICK_COLLECT_DRAFT_TTL_MS - 1, fields: {} },
  });
  assert.deepEqual(quickCollectDraftCustomerIds(raw, NOW), ['fake-1'],
    'expired draft chip nahi banata');
  // Wiring: picker options + combobox option chip.
  assert.ok(navSrc.includes('draftCustomerIds }'));
  assert.ok(navSrc.includes('comboboxDraftIds.includes(choice.value)'));
  assert.ok(navSrc.includes('quickCollectDraftChipHtml()'));
});

test('B30 QC3 eviction: upsert evicted id wapas, signature/stored shape na toota, toast wiring', () => {
  let map = {};
  for (let i = 1; i <= 5; i++) {
    map = upsertQuickCollectDraft(map, {
      customerId: `fake-${i}`, savedAt: NOW + i * 1000, fields: {},
    });
    assert.equal(map.evictedCustomerId, undefined, 'cap tak eviction nahi');
  }
  map = upsertQuickCollectDraft(map, {
    customerId: 'fake-6', savedAt: NOW + 6000, fields: {},
  });
  assert.equal(map.evictedCustomerId, 'fake-1', 'sab se purana evict');
  assert.deepEqual(map.evictedCustomerIds, ['fake-1']);
  assert.equal(Object.keys(map).length, 5);
  assert.equal(map['fake-1'], undefined);
  assert.ok(map['fake-6']);
  // Stored shape saaf: JSON/Object.keys mein evicted nishan nahi.
  assert.doesNotMatch(JSON.stringify(map), /evicted/);
  assert.ok(!Object.keys(map).includes('evictedCustomerId'));
  // Apna draft update eviction nahi.
  const again = upsertQuickCollectDraft(map, {
    customerId: 'fake-6', savedAt: NOW + 7000, fields: { amount: '5' },
  });
  assert.equal(again.evictedCustomerId, undefined);
  assert.equal(Object.keys(again).length, 5);
  // Toast dono save raaston par.
  assert.equal((navSrc.match(/toastDraftEviction\(draftMap\)/g) || []).length, 2);
  assert.ok(navSrc.includes("qcText('qc_draft_evicted'"));
});

// --- Fix 4: one-screen bari Cash ---------------------------------------

test('B30 QC4 one-screen bari Cash: approver baghair form, approver/chhoti/digital nahi', () => {
  assert.equal(oneScreenLargeCashNeedsForm(
    { amount: 15000, method: 'Cash', approver: '' }), true);
  assert.equal(oneScreenLargeCashNeedsForm(
    { amount: 15000, method: 'Cash', approver: 'Pattern Approver' }), false);
  assert.equal(oneScreenLargeCashNeedsForm(
    { amount: 9000, method: 'Cash', approver: '' }), false);
  assert.equal(oneScreenLargeCashNeedsForm(
    { amount: 15000, method: 'Easypaisa', approver: '' }), false);
  const at = navSrc.indexOf('function submitOneScreenPayment()');
  const block = navSrc.slice(at, navSrc.indexOf('function openOneScreen()', at));
  const guardAt = block.indexOf('oneScreenLargeCashNeedsForm({');
  assert.ok(guardAt > 0, 'one-screen submit large-cash jaanch');
  const after = block.slice(guardAt);
  assert.ok(after.includes("showStep('form');"), 'form step nazar');
  assert.ok(after.includes('renderMonthNoteConditionals();'), 'approver field unhide');
  assert.ok(after.includes('moreOptionsDetails.open = true;'), 'More Options khula');
  assert.ok(after.includes('largeCashApproverInput?.focus();'), 'approver focus');
  assert.ok(guardAt < block.indexOf('paymentForm.requestSubmit()'),
    'switch submit se pehle, guard toast nazar field par');
});
