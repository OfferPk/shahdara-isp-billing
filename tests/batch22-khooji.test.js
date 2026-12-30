import test from 'node:test';
import assert from 'node:assert/strict';

import { TRANSLATIONS } from '../nav-language.js';
import {
  buildBusinessMashirAggregate, buildMashirPrompt, guardMashirQuestion,
  mashirQuestionWarnings, mashirHukmLanguage, parseMashirAdvice,
  validateMashirAdvice, createGeminiMashirProvider, sanitizeMashirPayloadForSend,
  saveMashirAdvice, loadMashirAdvice, mergeMashirRoadmapSteps,
  loadMashirRoadmap, mashirChartBars
} from '../business-mashir.js';
import { initBusinessMashirCard } from '../business-mashir-ui.js';
import { addGeminiKey } from '../gemini-keys.js';

// Pattern-fake data only — never a real customer, never a real key.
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

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

function owingCustomers(specs) {
  return specs.map(([month, due], i) => ({
    id: `c-${i}`, name: `PatternFakeName${i}`, archived: false,
    bills: [{ month, dueAmount: due, payments: [] }]
  }));
}

/* ---------- (1) headline suppression ---------- */

test('batch22 khooji: ek unpaid + ek salary poora serialized payload mein nahi khulta', () => {
  const payload = buildBusinessMashirAggregate({
    customers: owingCustomers([['2026-12', 7777]]),
    expenses: [{ date: '2026-12-03', category: 'Salary — PatternFakeName', amount: 12345 }]
  }, { referenceDate: REF, dashboard: { totalDue: 7777, expectedMonthlyPackageProfit: 4321 } });
  assert.equal(payload.baqi.current, null);
  assert.equal(payload.baqi.total, null);
  assert.equal(payload.billed.current, null);
  assert.equal(payload.expenses.current, null);
  assert.equal(payload.munafa.current, null);
  assert.equal(payload.munafa.expectedPackageProfit, null);
  assert.equal(payload.collectionRatePercent, null);
  assert.equal(payload.currentMonthBills.unpaid, 1);
  for (const field of ['baqi.current', 'baqi.total', 'expenses.current', 'munafa.current']) {
    assert.ok(payload.headlineSuppressed.includes(field), `suppressed missing: ${field}`);
  }
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  for (const secret of ['7777', '12345', '4321', 'PatternFakeName']) {
    assert.ok(!wire.includes(secret), `payload leaked: ${secret}`);
  }
  assert.ok(buildMashirPrompt(payload).includes('zero na samjhein'));
});

test('batch22 khooji: do unpaid ka majmooa exact jata hai, ek ka nahi', () => {
  const payload = buildBusinessMashirAggregate({
    customers: owingCustomers([['2026-12', 1000], ['2026-12', 2000]]),
    expenses: []
  }, { referenceDate: REF });
  assert.equal(payload.baqi.current, 3000);
  assert.equal(payload.baqi.total, 3000);
  assert.equal(payload.billed.current, 3000);
  assert.equal(payload.headlineSuppressed, undefined);
});

test('batch22 khooji: salary shakhs tadaad — ek shakhs ki teen entries bhi ek tankhwah', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary — PatternFakeName', amount: 10000 },
      { date: '2026-12-08', category: 'Salary — PatternFakeName', amount: 5000 },
      { date: '2026-12-15', category: 'Salary: PatternFakeName', amount: 5000 },
      { date: '2026-12-04', category: 'Cable', amount: 500 },
      { date: '2026-12-05', category: 'Cable', amount: 500 },
      { date: '2026-12-06', category: 'Cable', amount: 500 }
    ]
  }, { referenceDate: REF });
  // Salary naam se nahi gayi; sab Other mein mila, kul jama exact hai
  // magar ek shakhs ki 20000 tankhwah subtraction se nahi nikalti.
  assert.deepEqual(payload.expenses.byCategoryCurrent, { 'Other expenses': 21500 });
  assert.equal(payload.expenses.current, 21500);
  assert.ok(!JSON.stringify(payload).includes('PatternFakeName'));
  assert.ok(!JSON.stringify(payload).includes('20000'));

  const alone = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary — PatternFakeName', amount: 10000 },
      { date: '2026-12-08', category: 'Salary — PatternFakeName', amount: 5000 }
    ]
  }, { referenceDate: REF });
  assert.equal(alone.expenses.current, null);
  assert.equal(alone.munafa.current, null);
  assert.ok(!JSON.stringify(alone).includes('15000'));
});

test('batch22 khooji: do shakhs ki majmooi Salary naam se jati hai', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary — PatternFakeNameA', amount: 10000 },
      { date: '2026-12-01', category: 'Salary — PatternFakeNameB', amount: 8000 },
      { date: '2026-12-04', category: 'Cable', amount: 500 },
      { date: '2026-12-05', category: 'Cable', amount: 500 },
      { date: '2026-12-06', category: 'Cable', amount: 500 }
    ]
  }, { referenceDate: REF });
  assert.equal(payload.expenses.byCategoryCurrent.Salary, 18000);
  assert.ok(!JSON.stringify(payload).includes('PatternFakeName'));
});

test('batch22 khooji: ek customer ke teen bill age bucket mein bhi ek hi raqam hai', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [{
      id: 'c-0', name: 'PatternFakeName0', archived: false,
      bills: [
        { month: '2026-12', dueAmount: 1111, payments: [] },
        { month: '2026-11', dueAmount: 2222, payments: [] },
        { month: '2026-10', dueAmount: 3333, payments: [] }
      ]
    }],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(payload.baqi.total, null);
  assert.equal(payload.baqayaAge.otherAge.amount, null);
  const wire = JSON.stringify(payload);
  for (const secret of ['1111', '2222', '3333', '6666']) {
    assert.ok(!wire.includes(secret), `payload leaked: ${secret}`);
  }
});

test('batch22 khooji: munafa subtraction se salary nahi khulti', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      { archived: false, bills: [{ month: '2026-12', dueAmount: 5000, payments: [{ date: '2026-12-05', amount: 5000 }] }] },
      { archived: false, bills: [{ month: '2026-12', dueAmount: 5000, payments: [{ date: '2026-12-06', amount: 5000 }] }] }
    ],
    expenses: [{ date: '2026-12-03', category: 'Salary — PatternFakeName', amount: 8765 }]
  }, { referenceDate: REF });
  assert.equal(payload.collection.current, 10000);
  assert.equal(payload.expenses.current, null);
  assert.equal(payload.munafa.current, null);
  assert.ok(!JSON.stringify(payload).includes('8765'));
  assert.ok(!JSON.stringify(payload).includes('1235')); // 10000-8765 bhi nahi
});

test('batch22 khooji: manual baqaya ek customer ka ho to dashboard total roka gaya', () => {
  const customers = owingCustomers([['2026-12', 1000], ['2026-12', 2000]]);
  customers.push({
    id: 'c-m', name: 'PatternFakeNameM', archived: false, bills: [],
    manualBaqaya: [{ id: 'MBQ-1', amount: 4321, date: '2026-10-01', note: 'PatternFakeNote' }]
  });
  const payload = buildBusinessMashirAggregate(
    { customers, expenses: [] },
    { referenceDate: REF, dashboard: { totalDue: 7321 } }
  );
  assert.equal(payload.baqi.current, 3000);
  assert.equal(payload.baqi.total, null);
  const wire = JSON.stringify(payload);
  assert.ok(!wire.includes('4321') && !wire.includes('7321') && !wire.includes('PatternFakeNote'));
});

test('batch22 khooji: chart local number, bheja payload suppressed, prompt local ko rokta hai', () => {
  const state = { customers: owingCustomers([['2026-12', 7777]]), expenses: [] };
  const chartPayload = buildBusinessMashirAggregate(state, { referenceDate: REF, forLocalChart: true });
  assert.equal(chartPayload.baqi.total, 7777);
  assert.equal(mashirChartBars(chartPayload).find((b) => b.id === 'baqaya').value, 7777);
  const sentPayload = buildBusinessMashirAggregate(state, { referenceDate: REF });
  assert.equal(mashirChartBars(sentPayload).find((b) => b.id === 'baqaya').value, null);
  // Local payload galti se prompt mein jaye to headline number nahi jatay.
  const prompt = buildMashirPrompt(chartPayload);
  assert.ok(!prompt.includes('7777'));
  assert.equal(sanitizeMashirPayloadForSend(chartPayload).baqi.total, null);
});

/* ---------- (2) sawal guard ---------- */

test('batch22 khooji: tamam ghair-digit separator bypass band hain', () => {
  const blocked = [
    ['0300—1234567', 'phone'], // em-dash
    ['0300–1234567', 'phone'], // en-dash
    ['0300:1234567', 'phone'], // colon
    ['0300|1234567', 'phone'], // pipe
    ['0300#1234567', 'phone'], // hash
    ['0300~1234567', 'phone'],
    ['0300*1234567', 'phone'],
    ['0300+1234567', 'phone'],
    ['+92—300—1234567', 'phone'],
    ['35202—1234567—1', 'cnic'],
    ['35202:1234567:1', 'cnic'],
    ['35202|1234567|1', 'cnic'],
    ['35202#1234567#1', 'cnic'],
    ['35202~1234567~1', 'cnic']
  ];
  for (const [text, reason] of blocked) {
    assert.deepEqual(guardMashirQuestion(text), { ok: false, reason }, text);
  }
  // Aam baat harfon ki wajah se nahi phansti.
  assert.equal(guardMashirQuestion('2026 mein 300 ghar hain, collection kaise barhayein?').ok, true);
  assert.equal(guardMashirQuestion('Baqaya 230000 ho gaya, 2026 mein kya karoon?').ok, true);
});

test('batch22 khooji: naam/pata/raqam shak warning, aam sawal saaf', () => {
  assert.ok(mashirQuestionWarnings('PatternFakeName ka baqaya kya karoon?').includes('name'));
  assert.ok(mashirQuestionWarnings('Mr PatternFakeName ka bill?').includes('name'));
  assert.ok(mashirQuestionWarnings('Gali number 5 walay customer ka kya karoon?').includes('address'));
  assert.ok(mashirQuestionWarnings('Mohalla PatternFake mein wasooli kaise ho?').includes('address'));
  assert.ok(mashirQuestionWarnings('اس کا نام احمد ہے، کیا کروں؟').includes('name'));
  assert.ok(mashirQuestionWarnings('Baqaya Rs 50000 ho gaya hai').includes('amount'));
  assert.ok(mashirQuestionWarnings('Kharcha 2.5 lakh hai').includes('amount'));
  assert.deepEqual(mashirQuestionWarnings('Baqaya kyun barh raha hai?'), []);
  assert.deepEqual(mashirQuestionWarnings('Collection barhanay ka pehla qadam kya ho?'), []);
  assert.deepEqual(mashirQuestionWarnings('Naye customer barhanay ke liye kya karoon?'), []);
});

test('batch22 khooji: roadmap/previous par structured rok, sawal par warning nishan', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      question: 'PatternFakeName ka baqaya 50000 hai, kya karoon?',
      roadmap: [
        { text: 'Wasooli pehle', done: true },
        { text: 'PatternFakeName ko call karein', done: false },
        { text: 'Baqaya 50000 kam karein', done: false }
      ],
      previousAdvice: { date: '2026-12-14', mashwara: 'PatternFakeName ka bill dekhein', qadam: 'Q' }
    }
  );
  assert.equal(payload.question, 'PatternFakeName ka baqaya 50000 hai, kya karoon?');
  assert.ok(payload.questionWarnings.includes('name'));
  assert.ok(payload.questionWarnings.includes('amount'));
  assert.deepEqual(payload.roadmap.steps.map((s) => s.text),
    ['Wasooli pehle', 'Baqaya 50000 kam karein']);
  assert.equal(payload.previousAdvice, undefined);
  assert.ok(payload.privacyDropped.includes('roadmapStep'));
  assert.ok(payload.privacyDropped.includes('previousAdvice'));
});

/* ---------- (3) jawab validation ---------- */

function advicePayload() {
  return buildBusinessMashirAggregate({
    customers: owingCustomers([['2026-12', 1000], ['2026-12', 1000], ['2026-12', 1000]]),
    expenses: []
  }, { referenceDate: REF });
}

test('batch22 khooji: ghara number/phone/naam/hukm satar save nahi hoti', () => {
  const payload = advicePayload();
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'Baqaya 3000 hai, wasooli pehle rakhein. Munafa 99999 ho gaya hai. '
      + 'Number 0300—1234567 par call karein. PatternFakeName ka bill dekhein. '
      + 'Qeemat foran barha dein.',
    qadam: 'Customer ko nikaal dein',
    number: 'Ghara number 88888',
    steps: ['Wasooli pehle', '0300:1234567 par call karein',
      'Kharcha 77777 kam karein', 'Qeemat barha dein']
  }), payload);
  assert.equal(advice.mashwara, 'Baqaya 3000 hai, wasooli pehle rakhein.');
  assert.equal(advice.qadam, '');
  assert.equal(advice.number, '');
  assert.deepEqual(advice.steps, ['Wasooli pehle']);
  for (const reason of ['number', 'privacy', 'hukm']) {
    assert.ok(advice.dropped.includes(reason), `dropped missing: ${reason}`);
  }
  const wire = JSON.stringify(advice);
  for (const secret of ['99999', '1234567', 'PatternFakeName', '88888', '77777']) {
    assert.ok(!wire.includes(secret), `advice leaked: ${secret}`);
  }
});

test('batch22 khooji: lakh/hazar raqam payload se mile to chalti hai, na mile to satar nahi', () => {
  const cleaned = validateMashirAdvice({
    mashwara: 'Collection 2.3 lakh hai. Baqaya 50 hazar hai. Kharcha 40 hazar hai.',
    qadam: 'Aaj 5 ghar yaad dilayein', number: 'Collection 230000', steps: []
  }, { collection: { current: 230000 }, baqi: { total: 50000 } });
  assert.equal(cleaned.mashwara, 'Collection 2.3 lakh hai. Baqaya 50 hazar hai.');
  assert.equal(cleaned.qadam, 'Aaj 5 ghar yaad dilayein');
  assert.equal(cleaned.number, 'Collection 230000');
  assert.ok(cleaned.dropped.includes('number'));
});

test('batch22 khooji: hukm zabaan pehchan, aam qadam hukm nahi', () => {
  assert.equal(mashirHukmLanguage('Qeemat foran barha dein'), true);
  assert.equal(mashirHukmLanguage('Connection kaat dein'), true);
  assert.equal(mashirHukmLanguage('You must disconnect them'), true);
  assert.equal(mashirHukmLanguage('قیمت بڑھا دیں'), true);
  assert.equal(mashirHukmLanguage('Wasooli pehle karein, udhaar ki hadd rakhein'), false);
  assert.equal(mashirHukmLanguage('Aaj baqaya walon ko yaad dilayein'), false);
});

test('batch22 khooji: save guard phone wala mashwara save nahi karta, merge step parkhta hai', () => {
  const storage = fakeStorage();
  assert.equal(saveMashirAdvice({ mashwara: 'Call 0300|1234567', qadam: '', number: '' }, storage, REF), null);
  assert.equal(loadMashirAdvice(storage), null);
  const steps = mergeMashirRoadmapSteps([], [
    'Wasooli pehle', '0300#1234567 par call', 'PatternFakeName ko call karein', 'Qeemat barha dein'
  ]);
  assert.deepEqual(steps, [{ text: 'Wasooli pehle', done: false }]);
});

test('batch22 khooji: provider JSON mode + output hadd bhejta hai', async () => {
  let captured = null;
  const provider = createGeminiMashirProvider({
    callGeminiFn: async (args) => { captured = args; return { ok: true, text: '{"mashwara":"M"}' }; }
  });
  const result = await provider.ask('prompt-text');
  assert.equal(result.ok, true);
  assert.equal(captured.generationConfig.responseMimeType, 'application/json');
  // Batch27: adhoora jawab rokne ke saath output hadd 1024 se 2048.
  assert.equal(captured.generationConfig.maxOutputTokens, 2048);
  assert.equal(captured.contents[0].parts[0].text, 'prompt-text');
});

/* ---------- card flow ---------- */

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

function cardFixture(provider) {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-batch22-0001', storage);
  const doc = fakeDocument();
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, provider,
    getState: () => ({
      customers: owingCustomers([['2026-12', 1000], ['2026-12', 1000], ['2026-12', 1000]]),
      expenses: []
    })
  });
  return { storage, doc, controller, card: doc._elements.businessMashirCard };
}

const CLEAN_ADVICE = JSON.stringify({
  mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی بھیجیں',
  number: 'بقایا 3000', steps: ['وصولی پہلے']
});

test('batch22 khooji: shak wala sawal warning + dobara confirm ke baad hi jata hai', async () => {
  let providerCalls = 0;
  const { doc, card } = cardFixture({
    id: 'gemini',
    ask: async () => { providerCalls += 1; return { ok: true, text: CLEAN_ADVICE }; }
  });
  doc._elements.bmQuestionInput.value = 'PatternFakeName ka baqaya 50000 hai, kya karoon?';
  card.fire('click', { target: fakeActionTarget('ask') });
  await tick();
  assert.ok(card.innerHTML.includes('bm-preview-json'), 'preview nahi bana');
  assert.ok(card.innerHTML.includes('role="alert"'), 'warning nahi dikhi');
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(providerCalls, 0, 'pehla confirm bhej gaya');
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(providerCalls, 1, 'doosra confirm nahi gaya');
});

test('batch22 khooji: separator wala phone sawal preview se pehle rukta hai', async () => {
  let providerCalls = 0;
  const { doc, card, controller } = cardFixture({
    id: 'gemini',
    ask: async () => { providerCalls += 1; return { ok: true, text: CLEAN_ADVICE }; }
  });
  doc._elements.bmQuestionInput.value = '0300—1234567 walay ka kya karoon?';
  card.fire('click', { target: fakeActionTarget('ask') });
  await tick();
  assert.equal(controller._pendingPayload(), null);
  assert.equal(providerCalls, 0);
  assert.ok(!card.innerHTML.includes('1234567'));
});

test('batch22 khooji: jawab ki ghari satar save nahi hoti, saaf mashwara bach jata hai', async () => {
  const { storage, card } = cardFixture({
    id: 'gemini',
    ask: async () => ({
      ok: true,
      text: JSON.stringify({
        mashwara: 'وصولی پہلے رکھیں۔ منافع 99999 ہو گیا ہے۔',
        qadam: 'آج یاد دہانی بھیجیں', number: 'بقایا 3000',
        steps: ['وصولی پہلے', '0300:1234567 پر کال کریں']
      })
    })
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  const saved = loadMashirAdvice(storage);
  assert.equal(saved.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(!JSON.stringify(saved).includes('99999'));
  assert.deepEqual(loadMashirRoadmap(storage), [{ text: 'وصولی پہلے', done: false }]);
  assert.ok(/removed before saving|ہٹا دی گئی/.test(card.innerHTML), 'cleaned warning nahi dikhi');
});

test('batch22 khooji: poora jawab ghara ho to kuch save nahi hota', async () => {
  const { storage, card, controller } = cardFixture({
    id: 'gemini',
    ask: async () => ({
      ok: true,
      text: JSON.stringify({ mashwara: 'منافع 99999 ہو گیا ہے۔', qadam: '', number: '', steps: [] })
    })
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(loadMashirAdvice(storage), null);
  assert.equal(controller._pendingPayload(), null);
  assert.ok(/not saved|محفوظ نہیں ہوا/.test(card.innerHTML), 'rejected warning nahi dikhi');
});

test('batch22 khooji: key na ho to card waisa hi, kuch bheja nahi jata', async () => {
  const storage = fakeStorage();
  const doc = fakeDocument();
  let providerCalls = 0;
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false,
    provider: { id: 'gemini', ask: async () => { providerCalls += 1; return { ok: true, text: CLEAN_ADVICE }; } },
    getState: () => ({ customers: owingCustomers([['2026-12', 1000]]), expenses: [] })
  });
  const card = doc._elements.businessMashirCard;
  assert.ok(card.innerHTML.includes('bmKeyInput'));
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  assert.equal(providerCalls, 0);
  assert.ok(!card.innerHTML.includes('bm-preview-json'));
});

test('batch22 khooji: naye label EN + UR dono mein, UR warning Urdu script mein', () => {
  for (const key of ['bm_guard_suspect', 'bm_guard_suspect_confirm',
    'bm_preview_privacy_note', 'bm_advice_cleaned', 'bm_advice_rejected',
    'bm_suppressed_small']) {
    assert.ok(TRANSLATIONS.en[key], `missing en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `missing ur ${key}`);
    assert.ok(!TRANSLATIONS.en[key].includes('Mashir'), `en ${key} purana naam`);
    assert.ok(!TRANSLATIONS.ur[key].includes('Mashir'), `ur ${key} purana naam`);
  }
  assert.ok(/[\u0600-\u06FF]/.test(TRANSLATIONS.ur.bm_guard_suspect), 'UR warning Urdu script mein nahi');
});
