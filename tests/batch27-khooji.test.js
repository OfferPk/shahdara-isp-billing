import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBusinessMashirAggregate, createGeminiMashirProvider,
  guardMashirQuestion, mashirHukmLanguage, mashirQuestionWarnings,
  mashirRoadmapDropReason, parseMashirAdvice, validateMashirAdvice,
  loadMashirAdvice, loadMashirRoadmap, saveMashirAdvice, saveMashirRoadmap,
  buildMashirPrompt, mashirPreviewLines, mashirAdviceFailureReason,
  mashirAdviceShortText, mashirChartBars
} from '../business-mashir.js';
import {
  initBusinessMashirCard, renderMashirPreviewLinesHtml, mashirUiText
} from '../business-mashir-ui.js';
import {
  addGeminiKey, addGeminiKeysBulk, callGemini, getGeminiKeys,
  normalizeGeminiKeyInput, parseBulkGeminiKeys, testGeminiKey
} from '../gemini-keys.js';

// Pattern-fake data only — never a real customer, never a real key.
const REF = new Date(2026, 11, 15); // 15 Dec 2026, local
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

function fakeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
    _data: data
  };
}

/* ---------- 1: truncated / blocked jawab save nahi hota ---------- */

test('batch27 khooji 1: provider MAX_TOKENS truncated, safety blocked, STOP chalta hai', async () => {
  const providerFor = (result) => createGeminiMashirProvider({
    callGeminiFn: async () => result
  });
  // Adhoora jawab text samait aagay nahi jata.
  assert.deepEqual(
    await providerFor({
      ok: true, text: '{"mashwara":"adhoora', finishReason: 'MAX_TOKENS'
    }).ask('prompt'),
    { ok: false, error: 'truncated', finishReason: 'MAX_TOKENS' });
  // Raw jawab se bhi finishReason parha jata hai.
  assert.deepEqual(
    await providerFor({
      ok: true, text: '{"mashwara":"adhoora',
      raw: { candidates: [{ finishReason: 'MAX_TOKENS' }] }
    }).ask('prompt'),
    { ok: false, error: 'truncated', finishReason: 'MAX_TOKENS' });
  assert.deepEqual(
    await providerFor({ ok: true, text: '', finishReason: 'SAFETY' }).ask('prompt'),
    { ok: false, error: 'blocked', finishReason: 'SAFETY' });
  assert.deepEqual(
    await providerFor({
      ok: true, text: '', raw: { promptFeedback: { blockReason: 'SAFETY' } }
    }).ask('prompt'),
    { ok: false, error: 'blocked', blockReason: 'SAFETY' });
  // Mukammal jawab waisa hi chalta hai.
  assert.deepEqual(
    await providerFor({
      ok: true, text: '{"mashwara":"M"}', finishReason: 'STOP'
    }).ask('prompt'),
    { ok: true, text: '{"mashwara":"M"}' });
  assert.deepEqual(
    await providerFor({ ok: true, text: '{"mashwara":"M"}' }).ask('prompt'),
    { ok: true, text: '{"mashwara":"M"}' });
});

test('batch27 khooji 1: callGemini finishReason + blockReason aagay deta hai', async () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-batch27-0001', storage);
  const fetchFn = async () => ({
    ok: true, status: 200,
    json: async () => ({
      candidates: [{
        finishReason: 'MAX_TOKENS',
        content: { parts: [{ text: '{"mashwara":"adhoora' }] }
      }],
      promptFeedback: { blockReason: 'SAFETY' }
    })
  });
  const result = await callGemini({
    contents: [{ role: 'user', parts: [{ text: 'prompt' }] }],
    fetchFn, storage
  });
  assert.equal(result.ok, true);
  assert.equal(result.finishReason, 'MAX_TOKENS');
  assert.equal(result.blockReason, 'SAFETY');
  assert.ok(!JSON.stringify(result).includes('pattern-key-batch27-0001'));
});

test('batch27 khooji 1: { se shuru adhoora JSON plain mashwara nahi banta', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] }, { referenceDate: REF });
  for (const text of [
    '{"mashwara":"وصولی پہلے رکھیں","qadam":"آج یاد دہانی',
    '```json\n{"mashwara":"وصولی پہلے رکھیں","steps":["پہلا قدم"',
    '{"mashwara":'
  ]) {
    const advice = parseMashirAdvice(text, payload);
    assert.equal(advice.mashwara, '', text);
    assert.equal(advice.qadam, '', text);
    assert.deepEqual(advice.steps, [], text);
    assert.equal(advice.error, 'truncated', text);
    assert.ok(advice.dropped.includes('truncated'), text);
  }
  // Aam plain-text jawab waisa hi chalta hai.
  const plain = parseMashirAdvice('وصولی پہلے رکھیں، خرچہ آمدنی سے باندھیں۔', payload);
  assert.equal(plain.mashwara, 'وصولی پہلے رکھیں، خرچہ آمدنی سے باندھیں۔');
  assert.equal(plain.error, undefined);
  // Mukammal JSON bhi waisa hi chalta hai.
  const whole = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی بھیجیں',
    number: '', steps: ['وصولی پہلے']
  }), payload);
  assert.equal(whole.mashwara, 'وصولی پہلے رکھیں۔');
  assert.deepEqual(whole.steps, ['وصولی پہلے']);
});

/* card flow fixture (batch24 wala hi tareeqa) */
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
function fakeActionTarget(action) {
  const target = {
    getAttribute: (name) => (name === 'data-bm-action' ? action : null),
    closest: (selector) => (selector === '[data-bm-action]' ? target : null)
  };
  return target;
}
function cardFixture(provider) {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-batch27-card', storage);
  saveMashirAdvice(
    { mashwara: 'Purana mashwara', qadam: 'Purana qadam', number: '' }, storage, REF);
  saveMashirRoadmap([{ text: 'Purana step', done: false }], storage);
  const elements = {};
  for (const id of ['businessMashirCard', 'bmKeyInput', 'bmQuestionInput', 'bmChart']) {
    elements[id] = fakeElement(id);
  }
  const doc = { getElementById: (id) => elements[id] ?? null, _elements: elements };
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false,
    provider,
    getState: () => ({
      customers: [0, 1, 2].map((i) => ({
        id: `c-card-${i}`, archived: false,
        bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }]
      })),
      expenses: []
    })
  });
  return { storage, doc, controller, card: elements.businessMashirCard };
}

test('batch27 khooji 1: truncated/blocked par save bilkul nahi, roadmap nahi badalta', async () => {
  for (const [result, messageKey] of [
    [{ ok: false, error: 'truncated', finishReason: 'MAX_TOKENS' }, 'bm_error_truncated'],
    [{ ok: false, error: 'blocked', finishReason: 'SAFETY' }, 'bm_error_blocked'],
    // Provider se bach kar adhoora JSON aa jaye to parse bhi rokta hai.
    [{ ok: true, text: '{"mashwara":"naya adhoora","steps":["naya step"' }, 'bm_error_truncated']
  ]) {
    const { storage, card } = cardFixture({ id: 'gemini', ask: async () => result });
    const adviceBefore = loadMashirAdvice(storage);
    const roadmapBefore = loadMashirRoadmap(storage);
    card.fire('click', { target: fakeActionTarget('get-advice') });
    await tick();
    card.fire('click', { target: fakeActionTarget('confirm-send') });
    await tick();
    assert.deepEqual(loadMashirAdvice(storage), adviceBefore, messageKey);
    assert.deepEqual(loadMashirRoadmap(storage), roadmapBefore, messageKey);
    // Integrator: nav-language mein EN/UR key jod di gayi, is liye card par
    // key ka naam nahi, asal paighaam aata hai — wahi pin karein.
    const expectedMessage = messageKey === 'bm_error_truncated'
      ? 'The advice came back incomplete, so nothing was saved — please try again.'
      : 'Google stopped this answer before it finished, so nothing was saved — please try again.';
    assert.ok(card.innerHTML.includes(expectedMessage), `paighaam nahi: ${messageKey}`);
    assert.ok(!card.innerHTML.includes('naya adhoora'), 'adhoora text screen par aaya');
    assert.ok(!card.innerHTML.includes('pattern-key-batch27-card'), 'key khul gayi');
  }
});

/* ---------- 2: naam subject kitna/kab warning ---------- */

test('batch27 khooji 2: naam subject kitna/kitni/kitne/kab + Urdu warning', () => {
  for (const question of [
    'patternfake kitna baqaya deta hai?',
    'patternfake kitni wasooli deta hai?',
    'patternfake kitne din se nahi aaya?',
    'patternfake kab aayega?',
    'Patternfake kitna baqaya deta hai?',
    'احمد کتنا بقایا دیتا ہے؟',
    'احمد کتنی وصولی دیتا ہے؟',
    'احمد کتنے دن سے نہیں آیا؟',
    'احمد کب آئے گا؟'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), ['name'], question);
  }
  // Roadmap step bhi isi rok par hai.
  assert.equal(mashirRoadmapDropReason('patternfake kitna deta hai'), 'name');
  assert.equal(mashirRoadmapDropReason('احمد کب آئے گا'), 'name');
});

test('batch27 khooji 2: aam sawal kitna/kab ke saath baghair warning', () => {
  for (const question of [
    'baqaya kitna hai?',
    'collection kitni hui?',
    'kharcha kitna aata hai?',
    'munafa kitna hua?',
    'customer kitne hain?',
    'wasooli kab hogi?',
    'salary kab deni hai?',
    'kaam kitna hua?',
    'وصولی کتنی ہوئی؟',
    'بقایا کتنا ہے؟',
    'خرچہ کتنا آتا ہے؟',
    'تنخواہ کب دینی ہے؟',
    'کام کتنا ہوا؟'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), [], question);
  }
});

/* ---------- 3: lafzon wali raqam + sirf numeric field allowed ---------- */

test('batch27 khooji 3: paanch lakh / پانچ لاکھ payload mein na ho to satar girti hai', () => {
  const payload = { collection: { current: 3000 }, baqi: { total: 3000 } };
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ Collection paanch lakh ho gayi hai۔ وصولی پانچ لاکھ ہو گئی ہے۔',
    qadam: 'Paanch lakh wasool karein',
    number: 'پانچ لاکھ',
    steps: ['وصولی پہلے', 'Paanch lakh ka hadaf rakhein']
  }), payload);
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  assert.equal(advice.qadam, '');
  assert.equal(advice.number, '');
  assert.deepEqual(advice.steps, ['وصولی پہلے']);
  assert.ok(advice.dropped.includes('number'));
  const wire = JSON.stringify(advice);
  assert.ok(!wire.includes('paanch lakh') && !wire.includes('پانچ لاکھ'));
});

test('batch27 khooji 3: milti lafzon wali raqam chalti hai, compound bhi', () => {
  const cleaned = validateMashirAdvice({
    mashwara: 'Collection paanch lakh hai. وصولی پانچ لاکھ ہے۔ '
      + 'Baqaya do lakh tees hazar hai. Kharcha sau hazar hai.',
    qadam: 'Aaj yaad dilayein', number: 'Collection paanch lakh', steps: []
  }, {
    collection: { current: 500000 }, baqi: { total: 230000 },
    expenses: { current: 100000 }
  });
  assert.equal(cleaned.mashwara,
    'Collection paanch lakh hai. وصولی پانچ لاکھ ہے۔ '
    + 'Baqaya do lakh tees hazar hai. Kharcha sau hazar hai.');
  assert.equal(cleaned.number, 'Collection paanch lakh');
  assert.deepEqual(cleaned.dropped, []);
  // Crore lafz aur digit dono parkhay jatay hain.
  const crore = validateMashirAdvice({
    mashwara: 'Munafa ek crore hai. Collection 2 crore hai. وصولی پہلے رکھیں۔',
    qadam: '', number: '', steps: []
  }, { collection: { current: 3000 } });
  assert.equal(crore.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(crore.dropped.includes('number'));
});

test('batch27 khooji 3: sawal/roadmap/purana mashwara text number allowed nahi', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      question: 'Target 98765 rakhein?',
      roadmap: [{ text: '9876 target rakhein', done: false }],
      previousAdvice: {
        date: '2026-12-14', mashwara: 'Pichhla hadaf 98764 tha', qadam: 'Yaad dilayein'
      }
    });
  // Text payload mein hai (preview mein dikhta hai) magar jawab ki
  // raqam ko jaiz nahi banata — allowed sirf numeric field hai.
  assert.equal(payload.question, 'Target 98765 rakhein?');
  assert.deepEqual(payload.roadmap.steps, [{ text: '9876 target rakhein', done: false }]);
  assert.ok(payload.previousAdvice.mashwara.includes('98764'));
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ Target 9876 rakhein۔ Hadaf 98765 rakhein۔ Pichhla 98764 tha۔',
    qadam: '9876 wasool karein',
    number: '98765',
    steps: ['وصولی پہلے', '98764 ka step']
  }), payload);
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  assert.equal(advice.qadam, '');
  assert.equal(advice.number, '');
  assert.deepEqual(advice.steps, ['وصولی پہلے']);
  assert.ok(advice.dropped.includes('number'));
  const wire = JSON.stringify(advice);
  for (const secret of ['9876', '98765', '98764']) {
    assert.ok(!wire.includes(secret), `jawab mein text number bach gaya: ${secret}`);
  }
});

/* ---------- 4: salary naram pehchan + unknown contributor ---------- */

test('batch27 khooji 4: teen Salary PatternFake shaklein ek shakhs, headline suppressed', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary PatternFake', amount: 15000 },
      { date: '2026-12-08', category: 'Salary (PatternFake)', amount: 15000 },
      { date: '2026-12-15', category: 'PatternFake salary', amount: 15000 }
    ]
  }, { referenceDate: REF });
  assert.equal(payload.expenses.current, null);
  assert.equal(payload.munafa.current, null);
  assert.ok(payload.headlineSuppressed.includes('expenses.current'));
  assert.equal(payload.expenses.byCategoryCurrent.Salary, undefined);
  const wire = JSON.stringify(payload);
  assert.ok(!wire.includes('PatternFake'), 'naam payload mein gaya');
  assert.ok(!wire.includes('45000'), 'ek shakhs ki tankhwah khul gayi');
});

test('batch27 khooji 4: do shakhs salary majmooi Salary jati hai, naam kabhi nahi', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary PatternFakeA', amount: 10000 },
      { date: '2026-12-01', category: 'PatternFakeB salary', amount: 8000 },
      { date: '2026-12-04', category: 'Cable', amount: 500 },
      { date: '2026-12-05', category: 'Cable', amount: 500 },
      { date: '2026-12-06', category: 'Cable', amount: 500 }
    ]
  }, { referenceDate: REF });
  assert.equal(payload.expenses.byCategoryCurrent.Salary, 18000);
  assert.equal(payload.expenses.current, 19500);
  assert.ok(!JSON.stringify(payload).includes('PatternFake'));
});

test('batch27 khooji 4: unknown category contributor normalized text, entry nahi', () => {
  // Ek hi unknown category ki teen entries ek hi zariya hain.
  const same = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'PatternFake kharcha', amount: 15000 },
      { date: '2026-12-08', category: 'patternfake  kharcha.', amount: 15000 },
      { date: '2026-12-15', category: 'PATTERNFAKE KHARCHA', amount: 15000 }
    ]
  }, { referenceDate: REF });
  assert.equal(same.expenses.current, null);
  assert.equal(same.munafa.current, null);
  assert.ok(same.headlineSuppressed.includes('expenses.current'));
  assert.equal(same.expenses.byCategoryCurrent['Other expenses'], undefined);
  const sameWire = JSON.stringify(same);
  assert.ok(!sameWire.toLowerCase().includes('patternfake'));
  assert.ok(!sameWire.includes('45000'));
  // Teen mukhtalif unknown category teen contributor — Other majmooi chalta hai.
  const different = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'PatternFakeA kharcha', amount: 1000 },
      { date: '2026-12-02', category: 'PatternFakeB kharcha', amount: 1000 },
      { date: '2026-12-03', category: 'PatternFakeC kharcha', amount: 1000 }
    ]
  }, { referenceDate: REF });
  assert.equal(different.expenses.current, 3000);
  assert.equal(different.expenses.byCategoryCurrent['Other expenses'], 3000);
  assert.ok(!JSON.stringify(different).includes('PatternFake'));
});

/* ---------- chhoti notes ---------- */

test('batch27 khooji note: key test asal model par, quota farq saaf', async () => {
  const calls = [];
  const quotaFetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: false, status: 429, json: async () => ({}) };
  };
  const quota = await testGeminiKey(
    'pattern-key-batch27-model', quotaFetch, { model: 'gemini-2.5-flash' });
  assert.equal(quota.ok, false);
  assert.equal(quota.status, 'quota');
  assert.equal(quota.model, 'gemini-2.5-flash');
  assert.ok(calls[0].url.includes('models/gemini-2.5-flash:generateContent'));
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(
    calls[0].options.headers['x-goog-api-key'], 'pattern-key-batch27-model');
  assert.ok(!calls[0].url.includes('pattern-key-batch27-model'), 'key URL mein gayi');
  assert.ok(!calls[0].options.body.includes('pattern-key-batch27-model'));
  assert.ok(calls[0].options.body.includes('ping'));
  // Model theek jawab de to ok, model naam saath.
  const ok = await testGeminiKey('pattern-key-batch27-model', async () => ({
    ok: true, status: 200, json: async () => ({})
  }), { model: 'gemini-2.5-flash' });
  assert.deepEqual(ok, { ok: true, status: 'ok', model: 'gemini-2.5-flash' });
  // Model na diya jaye to purana models-list test waisa hi hai.
  const legacyCalls = [];
  const legacy = await testGeminiKey('pattern-key-batch27-model', async (url, options) => {
    legacyCalls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({ models: [] }) };
  });
  assert.deepEqual(legacy, { ok: true, status: 'ok' });
  assert.ok(legacyCalls[0].url.endsWith('/v1beta/models'));
  assert.equal(legacyCalls[0].options.method, 'GET');
});

test('batch27 khooji note: paste key andar whitespace saaf', () => {
  assert.equal(normalizeGeminiKeyInput(' pattern key\n1234\t5678 '), 'patternkey12345678');
  const storage = fakeStorage();
  const added = addGeminiKey('A', ' pattern key\nbatch27 0001 ', storage);
  assert.equal(added.ok, true);
  assert.equal(added.entry.key, 'patternkeybatch270001');
  assert.equal(getGeminiKeys(storage)[0].key, 'patternkeybatch270001');
  // Saaf shakal dobara paste ho to duplicate hai, doosri key nahi banti.
  assert.equal(addGeminiKey('B', 'patternkeybatch270001', storage).error, 'duplicate');
  assert.equal(getGeminiKeys(storage).length, 1);
  // Bulk paste mein bhi har piece saaf hota hai.
  assert.deepEqual(
    parseBulkGeminiKeys('pattern key bulk 0001, patternkeybulk0002'),
    { candidates: ['patternkeybulk0001', 'patternkeybulk0002'], emptyCount: 0 });
  const bulkStorage = fakeStorage();
  const bulk = addGeminiKeysBulk(
    'pattern key bulk 0001\npatternkeybulk0002', bulkStorage);
  assert.equal(bulk.addedCount, 2);
  assert.deepEqual(
    getGeminiKeys(bulkStorage).map((entry) => entry.key),
    ['patternkeybulk0001', 'patternkeybulk0002']);
});

test('batch27 khooji note: phone guard harf-ghusa number rokta hai, aam baat chalti hai', () => {
  assert.deepEqual(guardMashirQuestion('0300x1234567 par call karein'),
    { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('03OO1234567 par call karein'),
    { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('0300 x 1234567 par call karein'),
    { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('35202x1234567x1 wala customer'),
    { ok: false, reason: 'cnic' });
  for (const text of [
    '2026 mein 300 ghar hain',
    'baqaya 50000 hai, collection 230000 hai',
    'customer2026 wala package kaisa hai?'
  ]) {
    assert.equal(guardMashirQuestion(text).ok, true, text);
  }
});

test('batch27 khooji note: rate/package mehnga + increase prices hukm, aam qadam chalta hai', () => {
  for (const text of [
    'Rate barha dein',
    'Package mehnga kar dein',
    'Increase the prices now',
    'Raise the rates',
    'پیکیج مہنگا کر دیں',
    'ریٹ بڑھا دیں'
  ]) {
    assert.equal(mashirHukmLanguage(text), true, text);
  }
  for (const text of [
    'wasooli pehle karein',
    'kharcha kam karna chahiye',
    'qeemat par sochna chahiye',
    'collection rate barhana chahiye',
    'package behtar karein',
    'increase collection ahista ahista',
    'وصولی پہلے کریں'
  ]) {
    assert.equal(mashirHukmLanguage(text), false, text);
  }
  // Jawab mein hukm satar girti hai, aam qadam bach jata hai.
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] }, { referenceDate: REF });
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ Rate barha dein۔',
    qadam: 'Package mehnga kar dein',
    number: '',
    steps: ['wasooli pehle karein', 'Increase the prices now']
  }), payload);
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  assert.equal(advice.qadam, '');
  assert.deepEqual(advice.steps, ['wasooli pehle karein']);
  assert.ok(advice.dropped.includes('hukm'));
});

/* ---------- Chief hukm 2026-12-30: Khooji mazeed enhance ---------- */

function freshCardFixture(provider) {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-batch27-enhance', storage);
  const elements = {};
  for (const id of ['businessMashirCard', 'bmKeyInput', 'bmQuestionInput', 'bmChart']) {
    elements[id] = fakeElement(id);
  }
  const doc = { getElementById: (id) => elements[id] ?? null, _elements: elements };
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false,
    provider,
    getState: () => ({
      customers: [0, 1, 2].map((i) => ({
        id: `c-enh-${i}`, archived: false,
        bills: [
          { month: '2026-12', dueAmount: 1000, payments: [{ amount: 1000, date: '2026-12-05', method: 'Cash' }] },
          { month: '2026-11', dueAmount: 1000, payments: [{ amount: 500, date: '2026-11-05', method: 'Cash' }] }
        ]
      })),
      expenses: []
    })
  });
  return { storage, doc, controller, card: elements.businessMashirCard };
}

test('batch27 khooji enhance 1: preview saaf satrein, JSON code fold mein', async () => {
  const payload = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => ({
      id: `c-prev-${i}`, archived: false,
      bills: [{ month: '2026-12', dueAmount: 1000, payments: [{ amount: 1000, date: '2026-12-05', method: 'Cash' }] }]
    })),
    expenses: []
  }, { referenceDate: REF });
  const lines = mashirPreviewLines(payload);
  const collection = lines.find((line) => line.id === 'collection');
  assert.equal(collection.value, 3000);
  assert.ok(lines.some((line) => line.id === 'months' && line.value === '2026-12'));
  assert.ok(lines.some((line) => line.id === 'question' && line.value === false));
  // Naam/phone/CNIC/ek ki raqam preview satron mein kabhi nahi.
  const html = renderMashirPreviewLinesHtml(payload);
  assert.ok(html.includes('PKR 3,000'));
  assert.ok(!html.includes('c-prev-0'));
  assert.ok(!html.includes('{'), 'saaf satron mein code aaya');
  // Card par satrein pehle, code details fold mein.
  const { card } = freshCardFixture({
    id: 'gemini', ask: async () => ({ ok: true, text: '{"mashwara":"وصولی ٹھیک ہے۔","qadam":"بقایا دیکھیں","number":"","steps":["بقایا دیکھیں"]}' })
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  const linesAt = card.innerHTML.indexOf('bm_preview_lines_title') >= 0
    ? card.innerHTML.indexOf('bm_preview_lines_title')
    : card.innerHTML.indexOf('This is what will be sent');
  const codeAt = card.innerHTML.indexOf('bm-preview-json');
  assert.ok(linesAt >= 0 && codeAt > linesAt, 'saaf satrein code se pehle nahi');
  assert.ok(card.innerHTML.includes('<details><summary>'), 'code fold nahi');
  assert.ok(card.innerHTML.includes('PKR 3,000'));
  assert.ok(!card.innerHTML.includes('pattern-key-batch27-enhance'), 'key khul gayi');
});

test('batch27 khooji enhance 2: validation drop par saaf wajah + retry button', async () => {
  let calls = 0;
  const { storage, card } = freshCardFixture({
    id: 'gemini',
    ask: async () => {
      calls += 1;
      // Pehli baar ghara number — validation sab gira deti hai.
      if (calls === 1) {
        return { ok: true, text: JSON.stringify({ mashwara: 'منافع 99999 ہو گیا ہے۔', qadam: '', number: '', steps: [] }) };
      }
      return { ok: true, text: JSON.stringify({ mashwara: 'وصولی ٹھیک ہے۔', qadam: 'بقایا دیکھیں', number: '', steps: [] }) };
    }
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(loadMashirAdvice(storage), null, 'ghara jawab save ho gaya');
  assert.ok(card.innerHTML.includes('does not match your totals')
    || card.innerHTML.includes('نہیں ملتا'), 'wajah saaf nahi');
  assert.ok(card.innerHTML.includes('data-bm-action="retry-advice"'), 'retry button nahi');
  assert.ok(!card.innerHTML.includes('The advice did not come'), 'khaam generic paighaam');
  // Retry naya preview kholta hai, khudkaar send nahi.
  card.fire('click', { target: fakeActionTarget('retry-advice') });
  await tick();
  assert.equal(calls, 1, 'retry ne khudkaar bhej diya');
  assert.ok(card.innerHTML.includes('bm-preview-json'), 'retry par preview nahi khula');
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(calls, 2);
  assert.ok(loadMashirAdvice(storage)?.mashwara.includes('وصولی'));
  // Khaali jawab ki wajah bhi alag hai.
  assert.equal(mashirAdviceFailureReason(parseMashirAdvice('', null)), 'empty');
  assert.equal(
    mashirAdviceFailureReason({ mashwara: '', dropped: ['number'] }),
    'validation-number');
});

test('batch27 khooji enhance 3: salees Urdu pehle mukhtasar, prompt + card', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] }, { referenceDate: REF });
  const prompt = buildMashirPrompt(payload);
  assert.ok(prompt.includes('2 se 3 chhoti satar'));
  assert.ok(prompt.includes('steps lazmi hain'));
  assert.ok(prompt.includes('Lambi English tafseel bilkul nahi'));
  // Lamba mashwara: pehli 2 satar saamnay, baqi fold ke liye alag.
  const { short, rest } = mashirAdviceShortText('پہلی بات۔ دوسری بات۔ تیسری بات۔ چوتھی بات۔');
  assert.equal(short, 'پہلی بات۔ دوسری بات۔');
  assert.equal(rest, 'تیسری بات۔ چوتھی بات۔');
  // Mukhtasar sar Urdu mein bhi hai.
  assert.ok(mashirUiText('bm_subtitle_short', {}, 'ur').includes('صرف مجموعی نمبر'));
  assert.ok(mashirUiText('bm_retry', {}, 'ur').includes('دوبارہ کوشش'));
});

test('batch27 khooji enhance 4: chart mahina muqabla previous + farq percent', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => ({
      id: `c-chart-${i}`, archived: false,
      bills: [
        { month: '2026-12', dueAmount: 1000, payments: [{ amount: 1000, date: '2026-12-05', method: 'Cash' }] },
        { month: '2026-11', dueAmount: 1000, payments: [{ amount: 500, date: '2026-11-05', method: 'Cash' }] }
      ]
    })),
    expenses: []
  }, { referenceDate: REF });
  const bars = mashirChartBars(payload);
  const collection = bars.find((bar) => bar.id === 'collection');
  assert.equal(collection.value, 3000);
  assert.equal(collection.previous, 1500);
  assert.equal(collection.deltaPercent, 100);
  const customers = bars.find((bar) => bar.id === 'customers');
  assert.equal(customers.previous, null);
  assert.equal(customers.deltaPercent, null);
});

test('batch27 khooji enhance 5: pehla mashwara steps bharta hai, khaali roadmap wajah', async () => {
  // Jawab mein steps khaali hon to qadam/mashwara se lazmi bharte hain.
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] }, { referenceDate: REF });
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی بہتر ہے۔ بقایا کم کریں۔',
    qadam: 'آج بقایا دیکھیں',
    number: '',
    steps: []
  }), payload);
  assert.deepEqual(advice.steps, ['آج بقایا دیکھیں', 'وصولی بہتر ہے۔', 'بقایا کم کریں۔']);
  assert.equal(advice.stepsDerived, 3);
  // Card: pehle khaali roadmap ki wajah, mashwaray ke baad steps.
  const { storage, card } = freshCardFixture({
    id: 'gemini',
    ask: async () => ({
      ok: true,
      text: JSON.stringify({ mashwara: 'وصولی بہتر ہے۔', qadam: 'آج بقایا دیکھیں', number: '', steps: [] })
    })
  });
  assert.ok(card.innerHTML.includes('take the first advice')
    || card.innerHTML.includes('پہلا مشورہ لیں'), 'khaali roadmap wajah nahi');
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  const roadmap = loadMashirRoadmap(storage);
  assert.deepEqual(roadmap.map((step) => step.text), ['آج بقایا دیکھیں', 'وصولی بہتر ہے۔']);
  assert.ok(card.innerHTML.includes('آج بقایا دیکھیں'));
});
