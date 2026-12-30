// Batch29 Quick Collect (2026-12-30): one-screen draft save,
// rich form draft one-screen par nazar + Save par form review,
// one-screen khultay pichlay customer quick-amounts, aur purana
// draft aaj ke payable/mahinay se milana. Pattern-fake data only.
// Naye i18n keys (8, EN+UR nav-language.js mein lagay):
//   qc_draft_payable_line, qc_draft_warn_over_payable,
//   qc_draft_warn_no_dues, qc_draft_warn_other_month,
//   qc_draft_rich_banner, qc_draft_one_screen_banner,
//   qc_draft_review, qc_draft_discard_new
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getCustomerPaymentDefaults, mergeQuickCollectOneScreenDraft,
  parseQuickCollectDraftMap, quickCollectDraftDetail,
  quickCollectDraftIsRich, quickCollectDraftPayableWarnings,
  quickCollectDraftTotalAmount, quickCollectOneScreenDraftBannerText,
  upsertQuickCollectDraft,
} from '../nav-quick-collect.js';

const read = (n) => readFileSync(new URL(`../${n}`, import.meta.url), 'utf8');
const navSrc = read('nav-quick-collect.js');
const langSrc = read('nav-language.js');
const NOW = new Date('2026-12-30T12:00:00+05:00').getTime();
const richDraft = (extra = {}) => ({
  customerId: 'fake-1', savedAt: NOW - 3600000, source: 'form',
  fields: {
    amount: '1500', method: 'Easypaisa', month: '2026-12',
    transactionId: 'TIDFAKE29', proofAttached: true,
    split: true, splitAmount: '500', splitMethod: 'Cash',
    note: 'pattern note', remainderWaadaDate: '2027-01-05',
    senderName: 'Pattern Sender', senderDigits: '1234',
  },
  ...extra,
});

// --- Fix 1: one-screen draft save -------------------------------------

test('B29 QC1 naya one-screen draft: amount/method/month, source one-screen, rich nahi', () => {
  const draft = mergeQuickCollectOneScreenDraft(null, {
    customerId: 'fake-1', amount: '900', method: 'Cash',
    month: '2026-12', savedAt: NOW,
  });
  assert.deepEqual(draft, {
    customerId: 'fake-1', savedAt: NOW, source: 'one-screen',
    fields: { amount: '900', method: 'Cash', month: '2026-12' },
  });
  assert.equal(quickCollectDraftIsRich(draft), false);
  assert.equal(mergeQuickCollectOneScreenDraft(null, { amount: '900' }), null,
    'customer baghair draft nahi banta');
});

test('B29 QC1 rich draft merge: sirf amount/method badlay, TID/proof/split/waada/note mehfooz', () => {
  const before = richDraft();
  const merged = mergeQuickCollectOneScreenDraft(before, {
    customerId: 'fake-1', amount: '1800', method: 'Cash',
    month: '2027-01', savedAt: NOW,
  });
  assert.equal(merged.source, 'form', 'rich source barqarar');
  assert.equal(merged.fields.amount, '1800');
  assert.equal(merged.fields.method, 'Cash');
  assert.equal(merged.fields.month, '2026-12', 'rich month nahi badla');
  for (const key of ['transactionId', 'proofAttached', 'split', 'splitAmount',
    'splitMethod', 'note', 'remainderWaadaDate', 'senderName', 'senderDigits']) {
    assert.deepEqual(merged.fields[key], before.fields[key], key);
  }
  assert.equal(before.fields.amount, '1500', 'asal draft object nahi badla');
});

test('B29 QC1 doosray customer ka draft merge nahi hota; map mein dono mehfooz', () => {
  const other = richDraft();
  const mine = mergeQuickCollectOneScreenDraft(other, {
    customerId: 'fake-2', amount: '700', method: 'Cash',
    month: '2026-12', savedAt: NOW,
  });
  assert.equal(mine.source, 'one-screen');
  assert.equal(mine.fields.transactionId, undefined, 'doosray ka TID nahi aaya');
  let map = upsertQuickCollectDraft({}, other);
  map = upsertQuickCollectDraft(map, mine);
  assert.equal(map['fake-1'].fields.transactionId, 'TIDFAKE29');
  assert.equal(map['fake-2'].fields.amount, '700');
  // Stored map wapas parha jaye to source/fields zinda rehtay hain.
  const parsed = parseQuickCollectDraftMap(JSON.stringify(map), NOW);
  assert.equal(parsed['fake-1'].source, 'form');
  assert.equal(parsed['fake-2'].source, 'one-screen');
});

test('B29 QC1 wiring: har asal tabdeeli persist, pick/prefill draft nahi likhta (source pin)', () => {
  // Definition + 6 edit sites: method pill, shop pill, chip,
  // keypad, amount input, Back safety.
  assert.equal((navSrc.match(/persistOneScreenDraft/g) || []).length, 7);
  const bindAt = navSrc.indexOf('function bindOneScreenControls(');
  const bindBlock = navSrc.slice(bindAt, navSrc.indexOf('function submitOneScreenPayment()', bindAt));
  const changeAt = bindBlock.indexOf("customerSelect?.addEventListener('change'");
  const changeBlock = bindBlock.slice(changeAt, bindBlock.indexOf('saveBtn?.addEventListener', changeAt));
  assert.ok(!changeBlock.includes('persistOneScreenDraft()'),
    'pick/prefill par draft nahi banta, savedAt nahi badalta');
  assert.ok(changeBlock.includes('readQuickCollectDraftMap()[customerId]'),
    'pick draft map parhta hai');
  assert.ok(bindBlock.includes("amountInputOne?.addEventListener('input'"), 'rakam typing');
  assert.ok(bindBlock.includes('amountKeypadApplyKey(amountInputOne.value'), 'keypad');
  assert.ok(bindBlock.includes("closest?.('[data-qab-amount]')"), 'quick chip');
  assert.ok(bindBlock.includes('mergeQuickCollectOneScreenDraft('), 'merge seam');
  assert.ok(bindBlock.includes('writeQuickCollectDraftMaps(draftMap, proofMap)'),
    'per-customer map + proof prune');
  const backBlock = bindBlock.slice(bindBlock.indexOf('backBtn?.addEventListener'));
  assert.ok(backBlock.includes('persistOneScreenDraft()'), 'Back safety save');
  assert.ok(backBlock.includes('oneScreenBaseline'), 'untouched prefill draft nahi banata');
});

test('B29 QC1 reopen/pick banner + Discard; save par maujooda clear barqarar (source pin)', () => {
  const bindAt = navSrc.indexOf('function bindOneScreenControls(');
  const bindBlock = navSrc.slice(bindAt, navSrc.indexOf('function submitOneScreenPayment()', bindAt));
  assert.ok(bindBlock.includes("draftBanner.id = 'qosOneScreenDraftBanner'"));
  assert.ok(bindBlock.includes('renderOneScreenDraftBanner(existingDraft)'),
    'pick par banner');
  assert.ok(bindBlock.includes('data-qos-draft-action="discard"'), 'Discard ikhtiyar');
  assert.ok(bindBlock.includes('clearQuickCollectDraft(customerId)'),
    'Discard wazeh tap par hi draft mitata hai');
  // Asal save ke baad maujooda clear (dono submit kamyabi raastay).
  assert.ok((navSrc.match(/clearQuickCollectDraft\(activeCustomerId\)/g) || []).length >= 2);
});

// --- Fix 2: rich draft one-screen par nazar, Save form review ---------

test('B29 QC2 rich pehchan: form/legacy/rich-field rich, plain one-screen nahi', () => {
  assert.equal(quickCollectDraftIsRich(richDraft()), true);
  const legacy = richDraft(); delete legacy.source;
  assert.equal(quickCollectDraftIsRich(legacy), true, 'purana bina-source draft rich');
  assert.equal(quickCollectDraftIsRich({
    customerId: 'fake-1', savedAt: NOW, source: 'one-screen',
    fields: { amount: '900', method: 'Cash', proofAttached: true },
  }), true, 'proof wala one-screen bhi rich');
  assert.equal(quickCollectDraftIsRich({
    customerId: 'fake-1', savedAt: NOW, source: 'one-screen',
    fields: { amount: '900', method: 'Cash', month: '2026-12' },
  }), false);
  assert.equal(quickCollectDraftIsRich(null), false);
  assert.equal(quickCollectDraftTotalAmount(richDraft()), 2000, 'split total');
});

test('B29 QC2 banner: rich rakam/method/waqt/proof + review satar; plain alag satar', () => {
  const rich = quickCollectOneScreenDraftBannerText(richDraft(),
    { payableTotal: 2000, targetMonth: '2026-12' });
  assert.match(rich, /detailed draft found/);
  assert.match(rich, /full form for review/);
  assert.match(rich, /Easypaisa/, 'method nazar');
  assert.match(rich, /PKR 2,000/, 'split total rakam');
  assert.match(rich, /last edited/, 'waqt nazar');
  assert.match(rich, /[Pp]roof/, 'proof nazar');
  const plain = quickCollectOneScreenDraftBannerText({
    customerId: 'fake-1', savedAt: NOW, source: 'one-screen',
    fields: { amount: '900', method: 'Cash', month: '2026-12' },
  }, { payableTotal: 2000, targetMonth: '2026-12' });
  assert.match(plain, /one-screen draft on this device/);
  assert.doesNotMatch(plain, /full form for review/);
  assert.equal(quickCollectOneScreenDraftBannerText(null), '');
});

test('B29 QC2 wiring: pick draft figures, Save form review, discard-new wazeh (source pin)', () => {
  const bindAt = navSrc.indexOf('function bindOneScreenControls(');
  const bindBlock = navSrc.slice(bindAt, navSrc.indexOf('function submitOneScreenPayment()', bindAt));
  assert.ok(bindBlock.includes('existingDraft.fields?.amount'),
    'pick suggested ki jagah draft rakam dikhata hai');
  assert.ok(bindBlock.includes('setOneScreenMethod(existingDraft.fields.method)'),
    'pick draft method dikhata hai, remembered sirf draft na ho to');
  assert.ok(bindBlock.includes('data-qos-draft-action="review"'), 'Review ikhtiyar');
  assert.ok(bindBlock.includes("qcText('qc_draft_discard_new'"), 'draft-chhod-kar-naya ikhtiyar');
  const submitAt = navSrc.indexOf('function submitOneScreenPayment()');
  const submitBlock = navSrc.slice(submitAt, navSrc.indexOf('function openOneScreen()', submitAt));
  assert.ok(submitBlock.includes('quickCollectDraftIsRich(existingDraft)'));
  assert.ok(submitBlock.includes('openCustomerCollectionForm(pickedCustomerId)'),
    'Save form step draft restore review le jata hai');
  assert.ok(submitBlock.indexOf('quickCollectDraftIsRich(existingDraft)')
    < submitBlock.indexOf('paymentForm.requestSubmit()'),
  'rich jaanch save se pehle, khamoshi se mitna band');
  assert.ok(!submitBlock.includes('localStorage'), 'submit khud persist nahi karta');
  assert.ok(!submitBlock.includes('clearQuickCollectDraft'),
    'submit draft nahi mitata — sirf wazeh Discard ya asal save');
  // Form edit source stamp: form mein chhua draft rich ban jata hai.
  assert.ok(navSrc.includes("source: 'form', fields"));
});

// --- Fix 3: one-screen khultay pichlay customer figures nahi ----------

test('B29 QC3 wiring: openOneScreen active/defaults saaf, chips pick se pehle saada (source pin)', () => {
  const openAt = navSrc.indexOf('function openOneScreen()');
  const openBlock = navSrc.slice(openAt, openAt + 700);
  assert.ok(openBlock.indexOf('activeCustomerId = null;') < openBlock.indexOf('renderOneScreen();'),
    'render se pehle active saaf');
  assert.ok(openBlock.indexOf('activeDefaults = null;') < openBlock.indexOf('renderOneScreen();'),
    'render se pehle defaults saaf');
  const chipsAt = navSrc.indexOf('function renderOneScreenQuickAmounts()');
  const chipsBlock = navSrc.slice(chipsAt, navSrc.indexOf('function bindOneScreenControls(', chipsAt));
  assert.ok(chipsBlock.includes("stepOneScreen.querySelector('#qosOneScreenCustomer')?.value"),
    'chips sirf is screen ke pick ko dekhtay hain');
  assert.ok(chipsBlock.includes('activeDefaults?.customerId === pickedId'),
    'pichlay customer defaults chips nahi bhartay');
  assert.ok(chipsBlock.includes('fullDues: defaults?.suggestedAmount ?? null'),
    'pick se pehle saada alfaaz, rakam nahi');
});

// --- Fix 4: purana draft aaj ke payable/mahinay se --------------------

test('B29 QC4 warnings: rakam>payable, dues zero, mahina mukhtalif; barabar par khamosh', () => {
  const draft = {
    customerId: 'fake-1', savedAt: NOW - 3600000, source: 'one-screen',
    fields: { amount: '1500', method: 'Cash', month: '2026-11' },
  };
  assert.deepEqual(
    quickCollectDraftPayableWarnings(draft, { payableTotal: 1000, targetMonth: '2026-12' }),
    ['over-payable', 'other-month']);
  assert.deepEqual(
    quickCollectDraftPayableWarnings(draft, { payableTotal: 0, targetMonth: '2026-11' }),
    ['no-dues'], 'dues zero alag tanbeeh, over-payable dohraya nahi');
  assert.deepEqual(
    quickCollectDraftPayableWarnings(draft, { payableTotal: 1500, targetMonth: '2026-11' }),
    [], 'rakam payable barabar + wahi mahina = koi tanbeeh nahi');
  assert.deepEqual(
    quickCollectDraftPayableWarnings(draft, { payableTotal: 2000, targetMonth: '2026-12' }),
    ['other-month']);
  assert.deepEqual(quickCollectDraftPayableWarnings(draft, {}), [],
    'context na ho to andaza nahi');
  assert.deepEqual(quickCollectDraftPayableWarnings(
    { customerId: 'fake-1', savedAt: NOW, fields: { amount: '', month: 'junk' } },
    { payableTotal: 0, targetMonth: '2026-12' }), [],
  'khaali rakam/kharab mahina tanbeeh nahi banata');
});

test('B29 QC4 banner satar: Draft PKR X · Payable today PKR Y + tanbeeh, rakam khudkaar nahi badli', () => {
  const draft = {
    customerId: 'fake-1', savedAt: NOW - 3600000, source: 'form',
    fields: { amount: '1500', method: 'Cash', month: '2026-11' },
  };
  const detail = quickCollectDraftDetail(draft,
    { payableTotal: 1000, targetMonth: '2026-12' });
  assert.match(detail, /Draft PKR 1,500 · Payable today PKR 1,000/);
  assert.match(detail, /more than today's payable/);
  assert.match(detail, /draft is for 2026-11, today is for 2026-12/);
  assert.equal(draft.fields.amount, '1500', 'rakam verbatim, khudkaar tabdeeli nahi');
  const zero = quickCollectDraftDetail(draft,
    { payableTotal: 0, targetMonth: '2026-11' });
  assert.match(zero, /Payable today PKR 0/);
  assert.match(zero, /no dues are payable today/);
  // Context baghair purani satar bilkul waisi hi (Batch13/24 pin).
  const plain = quickCollectDraftDetail(draft);
  assert.doesNotMatch(plain, /Payable today/);
  assert.match(plain, /Draft amount PKR 1,500/);
});

test('B29 QC4 asal defaults se: payable/targetMonth banner mein (pattern-fake)', () => {
  const state = {
    customers: [{
      id: 'fake-1', customerNumber: 102, name: 'Pattern One',
      phone: '03001234567', area: 'Fake Area', archived: false,
      bills: [{
        id: 'b-2026-12', month: '2026-12', dueAmount: 1000,
        dueDate: '2026-12-05', status: 'pending', payments: [],
      }],
      manualBaqaya: [],
    }],
  };
  const defaults = getCustomerPaymentDefaults(
    state, 'fake-1', new Date('2026-12-30T12:00:00+05:00'), []);
  assert.equal(defaults.payableTotal, 1000);
  assert.equal(defaults.targetMonth, '2026-12');
  const detail = quickCollectDraftDetail({
    customerId: 'fake-1', savedAt: NOW - 3600000, source: 'one-screen',
    fields: { amount: '1500', method: 'Cash', month: '2026-12' },
  }, { payableTotal: defaults.payableTotal, targetMonth: defaults.targetMonth });
  assert.match(detail, /Draft PKR 1,500 · Payable today PKR 1,000/);
  assert.match(detail, /more than today's payable/);
});

test('B29 QC4 wiring: form restore/save/language + one-screen banner context (source pin)', () => {
  assert.ok((navSrc.match(/quickCollectDraftDetail\(draft, qcDraftPayableContext\(\)\)/g) || []).length >= 2,
    'form restore + language refresh payable satar');
  assert.ok(navSrc.includes('quickCollectDraftDetail(draftRecord, qcDraftPayableContext())'),
    'edit par banner tanbeeh taza');
  assert.ok(navSrc.includes('quickCollectOneScreenDraftBannerText(draft, oneScreenDraftContext())'),
    'one-screen draft par bhi payable muqabla');
  // One-screen draft form mein restore ho to Advance pre-tick mehfooz.
  assert.ok(navSrc.includes("if (advanceCheckbox && 'advance' in f)"));
  assert.ok(navSrc.includes("if (splitToggle && 'split' in f)"));
});

test('B29 i18n: 8 naye keys EN+UR dono, har key bilkul 2 martaba', () => {
  for (const key of ['qc_draft_payable_line', 'qc_draft_warn_over_payable',
    'qc_draft_warn_no_dues', 'qc_draft_warn_other_month',
    'qc_draft_rich_banner', 'qc_draft_one_screen_banner',
    'qc_draft_review', 'qc_draft_discard_new']) {
    assert.equal((langSrc.match(new RegExp(`${key}:`, 'g')) || []).length, 2, key);
  }
});
