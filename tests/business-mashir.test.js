import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS } from '../nav-language.js';
import { createJsonBackup } from '../core.js';
import { getGeminiKeys, GEMINI_KEYS_STORAGE_KEY } from '../gemini-keys.js';
import {
  buildBusinessMashirAggregate, buildMashirPrompt, parseMashirAdvice,
  guardMashirQuestion, createGeminiMashirProvider,
  loadMashirAdvice, saveMashirAdvice, mashirDailyAdviceDue,
  loadMashirRoadmap, saveMashirRoadmap, mergeMashirRoadmapSteps,
  toggleMashirRoadmapStep, mashirChartBars,
  MASHIR_ADVICE_STORAGE_KEY, MASHIR_ROADMAP_STORAGE_KEY
} from '../business-mashir.js';
import { initBusinessMashirCard, renderMashirChartHtml } from '../business-mashir-ui.js';

// Pattern-fake data only — never a real customer, never a real key.
const FAKE_NAME = 'PatternFakeNameAlpha';
const FAKE_PHONE = '0300-1234567';
const FAKE_CNIC = '35202-1234567-1';
const FAKE_KEY = 'test-key-mashir-0001';
const REF = new Date(2026, 11, 15); // 15 Dec 2026, local

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    _data: data
  };
}

function fixtureState() {
  return {
    customers: [
      {
        id: 'c-a', name: FAKE_NAME, phone: FAKE_PHONE, cnic: FAKE_CNIC,
        address: 'PatternFake Street 1', archived: false, connectionDate: '2026-12-02',
        bills: [
          { month: '2026-12', dueAmount: 2000, payments: [
            { date: '2026-12-05', amount: 2000 },
            { date: '2026-12-09', amount: 9999, voided: true }
          ] },
          { month: '2026-11', dueAmount: 2000, payments: [{ date: '2026-11-06', amount: 1500 }] },
          { month: '2026-09', dueAmount: 2000, payments: [] }
        ]
      },
      {
        id: 'c-b', name: 'PatternFakeNameBravo', phone: '0300-7654321', archived: false,
        connectionDate: '2025-01-10',
        bills: [
          { month: '2026-12', dueAmount: 3000, payments: [{ date: '2026-12-07', amount: 1000 }] },
          { month: '2026-11', dueAmount: 3000, payments: [{ date: '2026-12-03', amount: 3000 }] }
        ]
      },
      {
        id: 'c-c', name: 'PatternFakeNameCharlie', archived: false, connectionDate: '2025-06-01',
        bills: [
          { month: '2026-12', dueAmount: 1500, payments: [] },
          { month: '2026-10', dueAmount: 1500, payments: [] }
        ]
      },
      {
        id: 'c-d', name: 'PatternFakeNameDelta', archived: true, archivedAt: '2026-12-10',
        connectionDate: '2024-03-01',
        bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }]
      }
    ],
    expenses: [
      { date: '2026-12-04', category: 'Nayatel bill', amount: 2500 },
      { date: '2026-12-08', category: 'Cable', amount: 500 },
      { date: '2026-12-09', category: `${FAKE_NAME} kharcha`, amount: 300 },
      { date: '2026-11-12', category: 'Electricity', amount: 1000 }
    ]
  };
}

/* ---------------- aggregate: exact numbers ---------------- */

test('business khooji: aggregate numbers are exact (voided + archived excluded)', () => {
  const payload = buildBusinessMashirAggregate(fixtureState(), { referenceDate: REF });
  assert.equal(payload.currentMonth, '2026-12');
  assert.equal(payload.previousMonth, '2026-11');
  assert.deepEqual(payload.customers, { total: 4, active: 3, archived: 1, newThisMonth: 1, leftThisMonth: 1 });
  assert.deepEqual(payload.billed, { current: 6500, previous: null });
  assert.deepEqual(payload.collection, { current: 6000, previous: null });
  assert.deepEqual(payload.baqi, { current: 3500, previous: null, total: null });
  assert.equal(payload.collectionRatePercent, 92.3);
  assert.equal(payload.expenses.current, 3300);
  assert.equal(payload.expenses.previous, null);
  // Batch21: <3-entry categories fold into Other (small-cell privacy).
  assert.deepEqual(payload.expenses.byCategoryCurrent, { 'Other expenses': 3300 });
  assert.equal(payload.munafa.current, 2700);
  // Batch22 headline suppression: previous month mein ek payment
  // (1500), ek owing customer (500) aur ek kharcha (1000) tha — ye
  // exact number pehle pin thay, ab null jatay hain aur total bhi
  // subtraction ki wajah se roka gaya hai.
  assert.equal(payload.munafa.previous, null);
  for (const field of ['baqi.previous', 'baqi.total', 'collection.previous',
    'billed.previous', 'expenses.previous', 'munafa.previous']) {
    assert.ok(payload.headlineSuppressed.includes(field), `suppressed missing: ${field}`);
  }
  assert.deepEqual(payload.currentMonthBills, { paid: 1, partial: 1, unpaid: 1 });
  // Batch21: small age buckets suppressed/folded, total preserved.
  assert.equal(payload.baqayaAge.otherAge.amount, 7500);
  assert.equal(payload.baqayaAge.currentMonth.amount, null);
});

test('business khooji: dashboard totals override total baqaya + expected profit exactly', () => {
  const payload = buildBusinessMashirAggregate(fixtureState(), {
    referenceDate: REF,
    // Batch23: expected profit sirf complete profiles gintee ke saath
    // jata hai (3 active − 1 incomplete = 2 complete).
    dashboard: {
      totalDue: 8123.5, expectedMonthlyPackageProfit: 4100,
      totalCustomers: 3, incompleteProfitProfiles: 1
    }
  });
  // Batch22: previous baqi ek customer ka hai, is liye dashboard
  // total bhi roka gaya (subtraction se woh raqam khul jati thi).
  assert.equal(payload.baqi.total, null);
  assert.equal(payload.munafa.expectedPackageProfit, 4100);
  // Chart ke local number par dashboard total waisa hi dikhta hai.
  const chartPayload = buildBusinessMashirAggregate(fixtureState(), {
    referenceDate: REF, forLocalChart: true,
    dashboard: { totalDue: 8123.5, expectedMonthlyPackageProfit: 4100 }
  });
  assert.equal(chartPayload.baqi.total, 8123.5);
  assert.equal(chartPayload.localOnlyChart, true);
});

test('business khooji: naam/phone/CNIC/pata/ek ki pehchan payload mein ghayab hai', () => {
  const payload = buildBusinessMashirAggregate(fixtureState(), {
    referenceDate: REF,
    roadmap: [{ text: 'Wasooli pehle', done: true }, { text: 'Kharcha bandhein', done: false }],
    previousAdvice: { date: '2026-12-14', mashwara: 'Purana mashwara', qadam: 'Purana qadam' },
    question: 'Baqaya kyun barh raha hai?'
  });
  const wire = JSON.stringify(payload);
  for (const secret of [FAKE_NAME, 'PatternFakeNameBravo', FAKE_PHONE, '03001234567',
    FAKE_CNIC, 'PatternFake Street', 'c-a', 'c-b']) {
    assert.ok(!wire.includes(secret), `payload leaked: ${secret}`);
  }
  assert.deepEqual(payload.roadmap, {
    doneCount: 1, pendingCount: 1,
    steps: [{ text: 'Wasooli pehle', done: true }, { text: 'Kharcha bandhein', done: false }]
  });
  assert.equal(payload.previousAdvice.mashwara, 'Purana mashwara');
  assert.equal(payload.question, 'Baqaya kyun barh raha hai?');
  // Prompt carries the same aggregate only.
  const prompt = buildMashirPrompt(payload);
  assert.ok(!prompt.includes(FAKE_NAME) && !prompt.includes(FAKE_CNIC));
  assert.ok(prompt.includes('salees Urdu'));
  assert.ok(prompt.includes('Kisi qaum ya giroh'));
});

/* ---------------- number-guard ---------------- */

test('business khooji: sawal guard phone/CNIC rokta hai, raqam/saal chalta hai', () => {
  assert.deepEqual(guardMashirQuestion('Customer 0300-1234567 ka baqaya?'), { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('+92 300 1234567 par call karoon?'), { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('CNIC 35202-1234567-1 wala customer'), { ok: false, reason: 'cnic' });
  assert.deepEqual(guardMashirQuestion('3520212345671'), { ok: false, reason: 'cnic' });
  assert.equal(guardMashirQuestion('Baqaya 230000 ho gaya, 2026 mein kya karoon?').ok, true);
  assert.equal(guardMashirQuestion('Collection barhanay ka qadam?').ok, true);
});

/* ---------------- advice parse / store / daily ---------------- */

test('business khooji: advice JSON parse, plain-text fallback, steps cap 3', () => {
  const parsed = parseMashirAdvice('```json\n{"mashwara":"Wasooli pehle.","qadam":"Aaj 5 ghar","number":"Baqaya 7500","steps":["a","b","c","d"]}\n```');
  assert.equal(parsed.mashwara, 'Wasooli pehle.');
  assert.equal(parsed.qadam, 'Aaj 5 ghar');
  assert.deepEqual(parsed.steps, ['a', 'b', 'c']);
  assert.equal(parseMashirAdvice('Seedha mashwara').mashwara, 'Seedha mashwara');
  assert.equal(parseMashirAdvice('').mashwara, '');
});

test('business khooji: purana mashwara tareekh ke saath save, roz-due sirf key ke saath', () => {
  const storage = fakeStorage();
  assert.equal(loadMashirAdvice(storage), null);
  assert.equal(mashirDailyAdviceDue(null, false, REF), false);
  assert.equal(mashirDailyAdviceDue(null, true, REF), true);
  saveMashirAdvice({ mashwara: 'M', qadam: 'Q', number: 'N' }, storage, REF);
  const loaded = loadMashirAdvice(storage);
  assert.deepEqual(loaded, { date: '2026-12-15', mashwara: 'M', qadam: 'Q', number: 'N' });
  assert.equal(mashirDailyAdviceDue(loaded, true, REF), false);
  assert.equal(mashirDailyAdviceDue(loaded, true, new Date(2026, 11, 16)), true);
});

/* ---------------- roadmap memory ---------------- */

test('business khooji: roadmap merge dedupe, tick sirf haath se, save/load', () => {
  const storage = fakeStorage();
  let steps = mergeMashirRoadmapSteps([], ['Wasooli pehle', 'Kharcha bandhein']);
  steps = toggleMashirRoadmapStep(steps, 0);
  steps = mergeMashirRoadmapSteps(steps, ['Wasooli pehle', 'Naya step']);
  assert.deepEqual(steps, [
    { text: 'Wasooli pehle', done: true },
    { text: 'Kharcha bandhein', done: false },
    { text: 'Naya step', done: false }
  ]);
  saveMashirRoadmap(steps, storage);
  assert.deepEqual(loadMashirRoadmap(storage), steps);
  assert.deepEqual(toggleMashirRoadmapStep(steps, 99), steps);
});

/* ---------------- chart: app khud, asal number ---------------- */

test('business khooji: chart bars asal aggregate se, percent exact', () => {
  // Chart phone par local number se banta hai (forLocalChart);
  // bheja janay wala payload headline suppression ke saath alag hai.
  const payload = buildBusinessMashirAggregate(fixtureState(), { referenceDate: REF, forLocalChart: true });
  const bars = mashirChartBars(payload);
  assert.deepEqual(bars.map((b) => b.id), ['collection', 'baqaya', 'customers', 'expenses', 'munafa']);
  assert.equal(bars[0].value, 6000);
  assert.equal(bars[0].percent, 80); // 6000 / 7500
  assert.equal(bars[1].percent, 100);
  assert.equal(bars[2].value, 3);
  assert.equal(bars[2].percent, 75); // 3 / 4
  assert.equal(bars[3].value, 3300);
  assert.equal(bars[3].percent, 44); // 3300 / 7500
  assert.equal(bars[4].value, 2700);
  assert.equal(bars[4].percent, 36);
  const html = renderMashirChartHtml(payload, (k) => TRANSLATIONS.en[k] ?? k);
  assert.ok(html.includes('PKR 6,000'));
  assert.ok(html.includes('width:80%'));
  assert.ok(!html.includes(FAKE_NAME));
});

/* ---------------- provider interface ---------------- */

test('business khooji: gemini provider callGemini par, error saaf', async () => {
  const okProvider = createGeminiMashirProvider({
    callGeminiFn: async (args) => {
      assert.equal(args.contents[0].parts[0].text, 'prompt-text');
      return { ok: true, text: '{"mashwara":"M"}' };
    }
  });
  assert.equal(okProvider.id, 'gemini');
  assert.deepEqual(await okProvider.ask('prompt-text'), { ok: true, text: '{"mashwara":"M"}' });
  const quotaProvider = createGeminiMashirProvider({
    callGeminiFn: async () => ({ ok: false, error: 'all-exhausted' })
  });
  assert.deepEqual(await quotaProvider.ask('x'), { ok: false, error: 'all-exhausted' });
});

/* ---------------- key backup/export mein kabhi nahi ---------------- */

test('business khooji: key/advice/roadmap backup mein nahi jaatay (pin)', () => {
  const core = readFileSync(new URL('../core.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  for (const needle of [GEMINI_KEYS_STORAGE_KEY, MASHIR_ADVICE_STORAGE_KEY, MASHIR_ROADMAP_STORAGE_KEY,
    'aiGeminiKeys', 'businessMashir', 'geminiKeys']) {
    assert.ok(!core.includes(needle), `core.js backup path mentions ${needle}`);
  }
  const extrasStart = app.indexOf('function backupExtras()');
  const extras = app.slice(extrasStart, app.indexOf('function backupRestoreOptions()', extrasStart));
  for (const needle of ['aiGeminiKeys', 'businessMashir', 'gemini', 'mashir']) {
    assert.ok(!extras.toLowerCase().includes(needle.toLowerCase()), `backupExtras mentions ${needle}`);
  }
  // Even a state object cannot smuggle the key: backup is state + named
  // sections only, and none of them is the key store.
  const backup = createJsonBackup({ customers: [], expenses: [] }, new Date(2026, 11, 15), {
    aiGeminiKeys: [{ key: FAKE_KEY }], businessMashirAdvice: { mashwara: 'x' }
  });
  assert.ok(!backup.includes(FAKE_KEY), 'backup leaked the key');
  assert.ok(!backup.includes('aiGeminiKeys'));
});

/* ---------------- i18n parity ---------------- */

const BM_KEYS = [
  'bm_title', 'bm_subtitle', 'bm_limits', 'bm_key_label', 'bm_key_save', 'bm_key_test',
  'bm_key_delete', 'bm_key_saved', 'bm_key_none', 'bm_key_works', 'bm_key_invalid',
  'bm_key_quota', 'bm_key_network', 'bm_key_deleted', 'bm_key_empty', 'bm_key_short',
  'bm_daily_ready', 'bm_get_advice', 'bm_preview_title', 'bm_preview_note', 'bm_send',
  'bm_cancel', 'bm_sending', 'bm_advice_date', 'bm_qadam', 'bm_number_basis',
  'bm_no_advice', 'bm_offline_note', 'bm_error_no_key', 'bm_error_quota',
  'bm_error_network', 'bm_error_generic', 'bm_disclaimer', 'bm_chart_title',
  'bm_chart_collection', 'bm_chart_baqaya', 'bm_chart_customers', 'bm_chart_munafa',
  'bm_roadmap_title', 'bm_roadmap_empty', 'bm_roadmap_count', 'bm_question_title',
  'bm_question_warn', 'bm_question_placeholder', 'bm_question_ask', 'bm_guard_phone',
  'bm_guard_cnic', 'bm_chip_collection', 'bm_chip_baqaya', 'bm_chip_kharcha',
  'bm_chip_customer', 'bm_owner_only', 'bm_key_count', 'bm_key_delete_all',
  'bm_keys_deleted_all', 'bm_key_cooldown', 'bm_key_exhausted_since',
  'bm_error_timeout', 'bm_guard_suspect', 'bm_guard_suspect_confirm',
  'bm_preview_privacy_note', 'bm_advice_cleaned', 'bm_advice_rejected',
  'bm_suppressed_small'
];

test('business khooji: har bm_* label EN + UR dono mein (parity)', () => {
  assert.equal(BM_KEYS.length, 64);
  for (const key of BM_KEYS) {
    assert.ok(TRANSLATIONS.en[key], `missing en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `missing ur ${key}`);
  }
  // Haddain saaf: Free/Pro + billing shart nahi, faisla Chief ka.
  assert.ok(TRANSLATIONS.en.bm_limits.includes('Billing is not a condition'));
  assert.ok(TRANSLATIONS.ur.bm_limits.includes('Billing shart nahi'));
  assert.ok(TRANSLATIONS.ur.bm_disclaimer.includes('faisla hamesha aap ka hai'));
  // Chief 2026-12-29: user-visible naam Business Khooji hai, har bm_* label mein.
  for (const key of BM_KEYS) {
    assert.ok(!TRANSLATIONS.en[key].includes('Mashir'), `en ${key} purana naam`);
    assert.ok(!TRANSLATIONS.ur[key].includes('Mashir'), `ur ${key} purana naam`);
  }
  assert.ok(TRANSLATIONS.en.bm_title.includes('Business Khooji'));
  assert.ok(TRANSLATIONS.ur.bm_title.includes('Business Khooji'));
  assert.ok(TRANSLATIONS.ur.bm_question_title.includes('Business Khooji'));
});

/* ---------------- wiring + CSS ---------------- */

test('business khooji: card dashboard mein, Gemini Keys button visible, controller wired', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="businessMashirCard"'), 'card missing');
  assert.ok(html.includes('aria-label="Business Khooji"'), 'card aria naam Khooji nahi');
  assert.ok(html.indexOf('id="businessMashirCard"') > html.indexOf('id="wadaHomeCard"'), 'card not on dashboard');
  assert.ok(html.includes('id="mobileMoreGeminiKeysBtn">'), 'Gemini Keys button still hidden');
  assert.ok(!html.includes('AIza'), 'no real-looking key in markup');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("from './business-mashir-ui.js"), 'ui not imported');
  assert.ok(app.includes('initBusinessMashirCard({'), 'ui not initialised');
  assert.ok(app.includes('businessMashirController?.refreshData?.(totals)'), 'dashboard refresh not wired');
});

test('business khooji: CSS token-only, 360px, koi animation nahi (reduced motion)', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const start = css.indexOf('.business-mashir-card');
  assert.ok(start !== -1, 'card CSS missing');
  const block = css.slice(start, css.indexOf('@media (max-width: 380px)', start) + 120);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), 'new hex in mashir CSS');
  assert.ok(!/animation|transition/.test(block), 'mashir CSS must not animate');
  assert.ok(block.includes('max-width: 380px'), 'small-screen rule missing');
  assert.ok(block.includes('min-height: 44px'), 'touch target missing');
});

/* ---------------- controller: preview hadd + key flow ---------------- */

function fakeElement(id) {
  const listeners = {};
  const el = {
    id, value: '', textContent: '', innerHTML: '', hidden: false, disabled: false,
    _attrs: {},
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type, event = {}) {
      const full = { ...event, target: event.target ?? el, preventDefault() {} };
      for (const fn of listeners[type] ?? []) fn(full);
    },
    setAttribute(name, value) { el._attrs[name] = value; },
    getAttribute(name) { return el._attrs[name] ?? null; },
    closest() { return null; }
  };
  return el;
}

function fakeDocument() {
  const elements = {};
  for (const id of ['businessMashirCard', 'bmKeyInput', 'bmQuestionInput', 'bmChart']) {
    elements[id] = fakeElement(id);
  }
  return { getElementById: (id) => elements[id] ?? null, _elements: elements };
}

function fakeActionTarget(action) {
  const target = {
    getAttribute: (name) => (name === 'data-bm-action' ? action : null),
    closest: (selector) => (selector === '[data-bm-action]' ? target : null)
  };
  return target;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

test('business khooji: key save+test, preview baghair send nahi, confirm par mashwara save', async () => {
  const storage = fakeStorage();
  const doc = fakeDocument();
  let providerCalls = 0;
  const provider = {
    id: 'gemini',
    ask: async (prompt) => {
      providerCalls += 1;
      assert.ok(!prompt.includes(FAKE_NAME), 'prompt leaked a name');
      return { ok: true, text: '{"mashwara":"Wasooli pehle, udhaar baad mein.","qadam":"Aaj baqaya walon ko yaad dilayein","number":"Baqaya PKR 7,500","steps":["Wasooli pehle"]}' };
    }
  };
  const fetchFn = async () => ({ ok: true, status: 200, json: async () => ({ models: [] }) });
  const controller = initBusinessMashirCard({
    document: doc, storage, fetchFn, provider,
    getState: () => fixtureState(), listenLanguage: false
  });
  assert.ok(controller);
  assert.ok(doc._elements.businessMashirCard.innerHTML.includes('bmKeyInput'), 'key input missing');
  assert.ok(!doc._elements.businessMashirCard.innerHTML.includes(FAKE_KEY));

  // Save key -> auto test -> masked only.
  doc._elements.bmKeyInput.value = FAKE_KEY;
  doc._elements.businessMashirCard.fire('click', { target: fakeActionTarget('save-key') });
  await tick();
  assert.equal(getGeminiKeys(storage).length, 1);
  assert.ok(!doc._elements.businessMashirCard.innerHTML.includes(FAKE_KEY), 'full key rendered');

  // Get advice -> preview only, provider NOT called yet.
  doc._elements.businessMashirCard.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  assert.equal(providerCalls, 0, 'sent without preview confirm');
  assert.ok(controller._pendingPayload(), 'preview payload missing');
  assert.ok(doc._elements.businessMashirCard.innerHTML.includes('bm-preview-json'), 'preview not shown');

  // Confirm -> one call, advice + roadmap saved locally.
  doc._elements.businessMashirCard.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(providerCalls, 1);
  assert.equal(loadMashirAdvice(storage).mashwara, 'Wasooli pehle, udhaar baad mein.');
  assert.deepEqual(loadMashirRoadmap(storage), [{ text: 'Wasooli pehle', done: false }]);
  assert.ok(doc._elements.businessMashirCard.innerHTML.includes('Wasooli pehle, udhaar baad mein.'));

  // Question with a phone number is refused before any preview/send.
  doc._elements.bmQuestionInput.value = `Customer ${FAKE_PHONE} ka kya karoon?`;
  doc._elements.businessMashirCard.fire('click', { target: fakeActionTarget('ask') });
  await tick();
  assert.equal(providerCalls, 1, 'guarded question was sent');
  assert.equal(controller._pendingPayload(), null);

  // Delete key: store empty, card back to no-key state.
  doc._elements.businessMashirCard.fire('click', { target: fakeActionTarget('delete-key') });
  await tick();
  assert.equal(getGeminiKeys(storage).length, 0);
});

test('business khooji: collector mode mein card band, key nazar nahi aati', () => {
  const storage = fakeStorage();
  const doc = fakeDocument();
  initBusinessMashirCard({
    document: doc, storage, getState: () => fixtureState(),
    isBlocked: () => true, listenLanguage: false
  });
  const html = doc._elements.businessMashirCard.innerHTML;
  assert.ok(!html.includes('bmKeyInput'));
  assert.ok(!html.includes('PKR 6,000'));
});
