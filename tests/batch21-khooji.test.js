import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBusinessMashirAggregate, buildMashirPrompt, guardMashirQuestion,
  guardMashirPayload, sanitizeMashirPayloadForSend, foldMashirDigits,
  createGeminiMashirProvider, loadMashirRoadmap, saveMashirRoadmap
} from '../business-mashir.js';
import { initBusinessMashirCard, formatMashirCooldownDate } from '../business-mashir-ui.js';
import {
  addGeminiKey, getGeminiKeys, maskGeminiKey, removeAllGeminiKeys,
  markKeyExhausted, recordKeyTest, getNextUsableKey,
  testGeminiKey, callGemini, geminiRetryAfterMs
} from '../gemini-keys.js';

// Pattern-fake data only — never a real customer, never a real key.
const REF = new Date(2026, 11, 15); // 15 Dec 2026, local
const FAKE_PHONE = '0300-1234567';
const FAKE_CNIC = '35202-1234567-1';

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

/* ---------- (2) aggregate: Salary majmooi + chhoti bucket/category ---------- */

test('batch21 khooji: Salary—Naam ek majmooi Salary, chhoti category Other mein (complementary)', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary — Saad', amount: 10000 },
      { date: '2026-12-01', category: 'Salary — Umair', amount: 8000 },
      { date: '2026-12-02', category: 'Salary — PatternFakeName', amount: 2000 },
      { date: '2026-12-03', category: 'Nayatel bill', amount: 2500 },
      { date: '2026-12-04', category: 'Cable', amount: 500 },
      { date: '2026-12-05', category: 'Cable', amount: 500 },
      { date: '2026-12-06', category: 'Cable', amount: 500 },
      { date: '2026-12-07', category: 'PatternFakeName kharcha', amount: 300 }
    ]
  }, { referenceDate: REF });
  // Nayatel (1) + unknown (1) = Other 2 entries <3, is liye Cable (3)
  // bhi Other mein mila — warna total-minus-named se chhoti raqam khul jati.
  assert.deepEqual(payload.expenses.byCategoryCurrent, {
    Salary: 20000, 'Other expenses': 4300
  });
  const wire = JSON.stringify(payload);
  for (const name of ['Saad', 'Umair', 'PatternFakeName']) {
    assert.ok(!wire.includes(name), `payload leaked: ${name}`);
  }
});

test('batch21 khooji: akeli salary ek shakhs ki tankhwah hai — Salary naam se nahi jati', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary — Saad', amount: 10000 },
      { date: '2026-12-04', category: 'Cable', amount: 500 },
      { date: '2026-12-05', category: 'Cable', amount: 500 },
      { date: '2026-12-06', category: 'Cable', amount: 500 }
    ]
  }, { referenceDate: REF });
  assert.deepEqual(payload.expenses.byCategoryCurrent, { 'Other expenses': 11500 });
  assert.ok(!JSON.stringify(payload).includes('Saad'));
});

test('batch21 khooji: Salary ke saath chhoti category subtraction se nahi khulti', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { date: '2026-12-01', category: 'Salary — Saad', amount: 10000 },
      { date: '2026-12-01', category: 'Salary — Umair', amount: 8000 },
      { date: '2026-12-03', category: 'Nayatel bill', amount: 2500 }
    ]
  }, { referenceDate: REF });
  // Nayatel akela Other mein rokta to total-minus-Salary = 2500 khul jata;
  // is liye majmooi Salary bhi Other mein mila, breakdown kul jama ke barabar.
  assert.deepEqual(payload.expenses.byCategoryCurrent, { 'Other expenses': 20500 });
});

test('batch21 khooji: breakdown bohat chhota ho to raqam rok di jati hai (suppressed)', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [{ date: '2026-12-03', category: 'Nayatel bill', amount: 2500 }]
  }, { referenceDate: REF });
  assert.deepEqual(payload.expenses.byCategoryCurrent, {});
  assert.equal(payload.expenses.byCategorySuppressed, true);
  // Batch 22: headline bhi roka gaya — pehle ye pin kamzori ko pakka
  // karta tha (ek entry ki raqam expenses.current se khul jati thi).
  assert.equal(payload.expenses.current, null);
  assert.equal(payload.munafa.current, null);
  assert.ok(payload.headlineSuppressed.includes('expenses.current'));
  assert.ok(!JSON.stringify(payload).includes('2500'));
});

function owingCustomers(specs) {
  // specs: [month, remaining] har ek alag pattern-fake customer ka ek bill
  return specs.map(([month, due], i) => ({
    id: `c-${i}`, name: `PatternFakeName${i}`, archived: false,
    bills: [{ month, dueAmount: due, payments: [] }]
  }));
}

test('batch21 khooji: bills<3 wali baqaya-age bucket otherAge mein milti hai', () => {
  const payload = buildBusinessMashirAggregate({
    customers: owingCustomers([
      ['2026-12', 1000], ['2026-12', 1000], ['2026-12', 1000],
      ['2026-11', 2000],
      ['2026-10', 3000],
      ['2026-09', 500], ['2026-08', 500], ['2026-07', 500], ['2026-06', 500]
    ]),
    expenses: []
  }, { referenceDate: REF });
  // oneMonth(1)+twoMonths(1)=2 <3, complementary: currentMonth(3) bhi mila.
  assert.deepEqual(payload.baqayaAge.currentMonth, { bills: 3, amount: null });
  assert.deepEqual(payload.baqayaAge.oneMonthOld, { bills: 1, amount: null });
  assert.deepEqual(payload.baqayaAge.twoMonthsOld, { bills: 1, amount: null });
  assert.deepEqual(payload.baqayaAge.threePlusMonthsOld, { bills: 4, amount: 2000 });
  assert.deepEqual(payload.baqayaAge.otherAge, { bills: 5, amount: 8000 });
});

test('batch21 khooji: kul baqaya bills<3 hon to age raqam rok di jati hai', () => {
  const payload = buildBusinessMashirAggregate({
    customers: owingCustomers([['2026-12', 7777]]),
    expenses: []
  }, { referenceDate: REF });
  assert.deepEqual(payload.baqayaAge.otherAge, { bills: 1, amount: null });
  assert.ok(!JSON.stringify(payload.baqayaAge).includes('7777'));
  // Batch 22: poora serialized payload — headline se bhi nahi khulta.
  assert.equal(payload.baqi.current, null);
  assert.equal(payload.baqi.total, null);
  assert.equal(payload.billed.current, null);
  assert.ok(!JSON.stringify(payload).includes('7777'));
});

/* ---------- (2)+(3) ek hi guard: sawal / roadmap / purana mashwara ---------- */

test('batch21 khooji: sawal guard Urdu/Arabic digit, dot, slash, zero-width sab pakarta hai', () => {
  assert.equal(foldMashirDigits('۰۱۲۳٤٥٦７۸۹'), '0123456789');
  const blocked = [
    ['۰۳۰۰۱۲۳۴۵۶۷ par call karoon?', 'phone'], // Urdu digits
    ['٠٣٠٠١٢٣٤٥٦٧', 'phone'], // Arabic-Indic digits
    ['0300.1234567 ka baqaya?', 'phone'], // dot
    ['0300/1234567', 'phone'], // slash
    ['0300\u200B1234567', 'phone'], // zero-width
    ['+۹۲ ۳۰۰ ۱۲۳۴۵۶۷', 'phone'], // +92 Urdu digits mein
    ['35202.1234567.1', 'cnic'],
    ['35202/1234567/1', 'cnic'],
    ['۳۵۲۰۲-۱۲۳۴۵۶۷-۱', 'cnic'], // CNIC Urdu digits mein
    [FAKE_PHONE, 'phone'],
    [FAKE_CNIC, 'cnic']
  ];
  for (const [text, reason] of blocked) {
    assert.deepEqual(guardMashirQuestion(text), { ok: false, reason }, text);
  }
  assert.equal(guardMashirQuestion('Baqaya 230000 ho gaya, 2026 mein kya karoon?').ok, true);
  assert.equal(guardMashirQuestion('Kharcha 2.5 lakh hai, collection kaise barhayein?').ok, true);
  assert.equal(guardMashirQuestion('Collection barhanay ka pehla qadam?').ok, true);
});

test('batch21 khooji: aggregate sawal/roadmap/purana mashwara teeno par guard lagata hai', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      question: `Customer ${FAKE_PHONE} ka kya karoon?`,
      roadmap: [
        { text: 'Wasooli pehle', done: true },
        { text: `CNIC ${FAKE_CNIC} walay ko call`, done: false }
      ],
      previousAdvice: { date: '2026-12-14', mashwara: `Number 0300.1234567 par yaad dilayein`, qadam: 'Q' }
    }
  );
  assert.equal(payload.question, undefined);
  assert.equal(payload.previousAdvice, undefined);
  assert.deepEqual(payload.roadmap.steps, [{ text: 'Wasooli pehle', done: true }]);
  assert.deepEqual(payload.roadmap.doneCount, 1);
  assert.deepEqual(payload.roadmap.pendingCount, 0);
  assert.deepEqual(
    [...payload.privacyDropped].sort(),
    ['previousAdvice', 'question', 'roadmapStep']
  );
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  assert.ok(!wire.includes('03001234567') && !wire.includes('35202'));
});

test('batch21 khooji: haath se bana payload bhi prompt/payload guard se nahi guzarta', () => {
  const dirty = {
    question: '0300/1234567?',
    previousAdvice: { mashwara: 'theek', qadam: FAKE_CNIC },
    roadmap: { steps: [{ text: '۰۳۰۰۱۲۳۴۵۶۷', done: false }, { text: 'Saaf step', done: false }] }
  };
  assert.equal(guardMashirPayload(dirty).ok, false);
  assert.equal(guardMashirPayload(dirty).field, 'question');
  const clean = sanitizeMashirPayloadForSend(dirty);
  assert.equal(clean.question, undefined);
  assert.equal(clean.previousAdvice, undefined);
  assert.deepEqual(clean.roadmap.steps, [{ text: 'Saaf step', done: false }]);
  assert.ok(!buildMashirPrompt(dirty).includes('1234567'));
});

/* ---------- (4) key: mask sirf aakhri 4, header, URL saaf ---------- */

test('batch21 khooji: mask sirf aakhri 4, pehle 4 aur lambai nahi khulti', () => {
  assert.equal(maskGeminiKey('zzzz-pattern-key-9876'), '••••••••9876');
  assert.equal(maskGeminiKey('short'), '••••••••');
  assert.equal(maskGeminiKey('12345678'), '••••••••');
  assert.ok(!maskGeminiKey('zzzz-pattern-key-9876').includes('zzzz'));
});

function capturingFetch(handler) {
  const calls = [];
  const fetchFn = async (url, options = {}) => {
    calls.push({ url, options });
    return handler(url, options, calls.length);
  };
  fetchFn.calls = calls;
  return fetchFn;
}

const okJson = (text) => ({
  ok: true, status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] })
});
const CONTENTS = [{ role: 'user', parts: [{ text: 'test question' }] }];

test('batch21 khooji: callGemini + test key sirf x-goog-api-key header mein, URL mein kabhi nahi', async () => {
  const storage = fakeStorage();
  const key = 'pattern-key-header-4321';
  addGeminiKey('A', key, storage);
  const fetchFn = capturingFetch(async () => okJson('jawab'));
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, true);
  assert.equal(fetchFn.calls.length, 1);
  assert.ok(!fetchFn.calls[0].url.includes(key), 'key URL mein gayi');
  assert.ok(!fetchFn.calls[0].url.includes('key='), 'URL mein key param hai');
  assert.equal(fetchFn.calls[0].options.headers['x-goog-api-key'], key);

  const testFetch = capturingFetch(async () => ({ ok: true, status: 200, json: async () => ({ models: [] }) }));
  assert.deepEqual(await testGeminiKey(key, testFetch), { ok: true, status: 'ok' });
  assert.ok(!testFetch.calls[0].url.includes(key));
  assert.equal(testFetch.calls[0].options.headers['x-goog-api-key'], key);
});

/* ---------- (5) error sachai: invalid vs quota vs net vs timeout ---------- */

test('batch21 khooji: akeli ghalat key quota nahi kehlati (reason invalid)', async () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-bad-0001', storage).entry;
  const fetchFn = async () => ({ ok: false, status: 401, json: async () => ({}) });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'all-exhausted');
  assert.equal(result.reason, 'invalid');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === entry.id).status, 'failed');
});

test('batch21 khooji: quota par cooldown tareekh Google ke retry waqt se, store mein save', async () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-quota-0002', storage).entry;
  const before = Date.now();
  const fetchFn = async () => ({
    ok: false, status: 429,
    headers: { get: (name) => (name === 'retry-after' ? '3600' : null) },
    json: async () => ({ error: { details: [{ retryDelay: '30s' }] } })
  });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.reason, 'quota');
  assert.ok(result.cooldownUntil >= before + 3600_000);
  assert.ok(result.cooldownUntil <= Date.now() + 3600_000 + 5000);
  const stored = getGeminiKeys(storage).find((k) => k.id === entry.id);
  assert.equal(stored.status, 'exhausted');
  assert.ok(Number.isFinite(stored.exhaustedAt));
  assert.equal(stored.cooldownUntil, result.cooldownUntil);
  // RetryInfo body se bhi waqt parha jata hai jab header na ho.
  assert.equal(geminiRetryAfterMs(null, { error: { details: [{ retryDelay: '45s' }] } }), 45000);
  assert.equal(geminiRetryAfterMs(null, {}), null);
});

test('batch21 khooji: invalid + quota milay to reason mixed, dono status sachhay', async () => {
  const storage = fakeStorage();
  const a = addGeminiKey('A', 'pattern-key-mix-0001', storage).entry;
  const b = addGeminiKey('B', 'pattern-key-mix-0002', storage).entry;
  const fetchFn = async (url, options) => (options.headers['x-goog-api-key'].endsWith('0001')
    ? { ok: false, status: 403, json: async () => ({}) }
    : { ok: false, status: 429, json: async () => ({}) });
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.reason, 'mixed');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === a.id).status, 'failed');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === b.id).status, 'exhausted');
});

test('batch21 khooji: timeout alag, net alag, status dono par nahi hilta', async () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-slow-0003', storage).entry;
  const hangFetch = (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      reject(err);
    });
  });
  const timed = await callGemini({ contents: CONTENTS, fetchFn: hangFetch, storage, timeoutMs: 5 });
  assert.deepEqual(timed, { ok: false, error: 'timeout' });
  assert.equal(getGeminiKeys(storage).find((k) => k.id === entry.id).status, 'unused');
  assert.deepEqual(
    await testGeminiKey('pattern-key-slow-0003', hangFetch, { timeoutMs: 5 }),
    { ok: false, status: 'timeout' }
  );
  const offline = async () => { throw new Error('offline'); };
  assert.deepEqual(
    await callGemini({ contents: CONTENTS, fetchFn: offline, storage }),
    { ok: false, error: 'network' }
  );
  assert.deepEqual(await testGeminiKey('pattern-key-slow-0003', offline), { ok: false, status: 'network' });
});

test('batch21 khooji: 400 sirf API_KEY_INVALID par invalid, warna generic error', async () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-400-0004', storage).entry;
  const badRequest = async () => ({
    ok: false, status: 400,
    json: async () => ({ error: { status: 'INVALID_ARGUMENT', message: 'contents missing' } })
  });
  const generic = await callGemini({ contents: CONTENTS, fetchFn: badRequest, storage });
  assert.equal(generic.error, 'error');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === entry.id).status, 'unused');

  const badKey = async () => ({
    ok: false, status: 400,
    json: async () => ({ error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } })
  });
  const invalid = await callGemini({ contents: CONTENTS, fetchFn: badKey, storage });
  assert.equal(invalid.reason, 'invalid');
  assert.equal(getGeminiKeys(storage).find((k) => k.id === entry.id).status, 'failed');
});

test('batch21 khooji: cooldown guzar jaye to exhausted key dobara usable, andar ho to skip', () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-cool-0005', storage).entry;
  const now = Date.now();
  markKeyExhausted(entry.id, storage, { now: now - 1000, cooldownUntil: now + 60_000 });
  assert.equal(getNextUsableKey(storage, now), null);
  assert.equal(getNextUsableKey(storage, now + 61_000).id, entry.id);
  // recordKeyTest quota cooldown save karta hai, ok saaf kar deta hai.
  recordKeyTest(entry.id, { status: 'quota', cooldownUntil: now + 5000 }, storage);
  assert.equal(getGeminiKeys(storage)[0].cooldownUntil, now + 5000);
  recordKeyTest(entry.id, { status: 'ok' }, storage);
  const revived = getGeminiKeys(storage)[0];
  assert.equal(revived.status, 'active');
  assert.equal(revived.cooldownUntil, null);
  assert.equal(revived.exhaustedAt, null);
});

test('batch21 khooji: provider reason + cooldownUntil aagay deta hai', async () => {
  const provider = createGeminiMashirProvider({
    callGeminiFn: async () => ({ ok: false, error: 'all-exhausted', reason: 'quota', cooldownUntil: 123456789 })
  });
  assert.deepEqual(await provider.ask('x'), {
    ok: false, error: 'all-exhausted', reason: 'quota', cooldownUntil: 123456789
  });
});

test('batch21 khooji: removeAllGeminiKeys sab keys delete, tadaad wapas', () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-all-0001', storage);
  addGeminiKey('B', 'pattern-key-all-0002', storage);
  assert.equal(removeAllGeminiKeys(storage), 2);
  assert.deepEqual(getGeminiKeys(storage), []);
  assert.equal(removeAllGeminiKeys(storage), 0);
});

/* ---------- (1)+(4) card: collector guard, DOM key, multi-key ---------- */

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
  const docListeners = {};
  return {
    getElementById: (id) => elements[id] ?? null,
    addEventListener(type, fn, capture) {
      (docListeners[type] ??= []).push({ fn, capture: capture === true });
    },
    fireDocument(type, event = {}) {
      for (const { fn } of docListeners[type] ?? []) fn({ target: null, ...event });
    },
    _elements: elements
  };
}

function fakeActionTarget(action) {
  const target = {
    getAttribute: (name) => (name === 'data-bm-action' ? action : null),
    closest: (selector) => (selector === '[data-bm-action]' ? target : null)
  };
  return target;
}

function fixtureState() {
  return {
    customers: owingCustomers([['2026-12', 1000], ['2026-12', 1000], ['2026-12', 1000]]),
    expenses: []
  };
}

test('batch21 khooji: collector hotay hi preview/chart saaf, confirm par send nahi', async () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-card-1111', storage);
  const doc = fakeDocument();
  let blocked = false;
  let providerCalls = 0;
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false,
    provider: { id: 'gemini', ask: async () => { providerCalls += 1; return { ok: true, text: '{"mashwara":"M"}' }; } },
    getState: fixtureState, isBlocked: () => blocked
  });
  const card = doc._elements.businessMashirCard;
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  assert.ok(controller._pendingPayload(), 'preview banna chahiye tha');
  assert.ok(card.innerHTML.includes('bm-preview-json'));

  blocked = true;
  // Mode switch ke baad pehli document click (capture) hi card saaf kar deti hai.
  doc.fireDocument('click');
  assert.equal(controller._pendingPayload(), null);
  assert.ok(!card.innerHTML.includes('bm-preview-json'), 'preview collector ko dikha');
  assert.ok(!card.innerHTML.includes('bmChart'), 'chart collector ko dikha');
  assert.ok(!card.innerHTML.includes('1111'), 'masked key collector ko dikhi');

  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(providerCalls, 0, 'collector mode mein send ho gaya');

  // refreshData bhi collector mein chart wapas nahi lata.
  controller.refreshData({ totalDue: 3000 });
  assert.ok(!card.innerHTML.includes('bmChart'));

  // Owner wapas: poora card dobara, magar purana preview nahi.
  blocked = false;
  controller.refreshData({ totalDue: 3000 });
  assert.ok(card.innerHTML.includes('bmChart'));
  assert.equal(controller._pendingPayload(), null);
});

test('batch21 khooji: collector mein save/test/delete/ask/tick sab band', async () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-card-2222', storage).entry;
  saveMashirRoadmap([{ text: 'Step ek', done: false }], storage);
  const doc = fakeDocument();
  let blocked = false;
  let fetchCalls = 0;
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false,
    fetchFn: async () => { fetchCalls += 1; return { ok: true, status: 200, json: async () => ({}) }; },
    provider: { id: 'gemini', ask: async () => ({ ok: true, text: '{"mashwara":"M"}' }) },
    getState: fixtureState, isBlocked: () => blocked
  });
  const card = doc._elements.businessMashirCard;
  blocked = true;
  for (const action of ['save-key', 'test-key', 'delete-key', 'delete-all-keys', 'get-advice', 'ask', 'confirm-send']) {
    card.fire('click', { target: fakeActionTarget(action) });
  }
  card.fire('change', {
    target: { getAttribute: (name) => (name === 'data-bm-step' ? '0' : null) }
  });
  await tick();
  assert.equal(fetchCalls, 0);
  assert.equal(getGeminiKeys(storage).length, 1);
  assert.equal(getGeminiKeys(storage)[0].id, entry.id);
  assert.deepEqual(loadMashirRoadmap(storage), [{ text: 'Step ek', done: false }]);
  assert.ok(!card.innerHTML.includes('2222'));
});

test('batch21 khooji: type ki hui key DOM value mein wapas nahi aati', async () => {
  const storage = fakeStorage();
  const doc = fakeDocument();
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false,
    fetchFn: async () => ({ ok: true, status: 200, json: async () => ({}) }),
    getState: fixtureState
  });
  const card = doc._elements.businessMashirCard;
  assert.ok(card.innerHTML.includes('id="bmKeyInput"'));
  assert.ok(card.innerHTML.includes('value=""'), 'key input khaali render hona chahiye');

  doc._elements.bmKeyInput.value = 'typedsecret';
  controller.render();
  assert.ok(!card.innerHTML.includes('typedsecret'), 'typed key render mein wapas aayi');

  // Chhoti key save ki koshish: input foran saaf, render mein key nahi.
  doc._elements.bmKeyInput.value = 'shortkey';
  card.fire('click', { target: fakeActionTarget('save-key') });
  await tick();
  assert.equal(doc._elements.bmKeyInput.value, '');
  assert.ok(!card.innerHTML.includes('shortkey'));
  assert.equal(getGeminiKeys(storage).length, 0);
});

test('batch21 khooji: multi-key tadaad saaf + sab delete raasta, mask sirf aakhri 4', async () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'zzzz-pattern-9876', storage);
  addGeminiKey('B', 'pattern-key-multi-0002', storage);
  addGeminiKey('C', 'pattern-key-multi-0003', storage);
  const doc = fakeDocument();
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, getState: fixtureState
  });
  const card = doc._elements.businessMashirCard;
  assert.ok(/keys saved on this phone|چابیاں محفوظ/.test(card.innerHTML), 'keys ki tadaad wali line gayab');
  assert.ok(card.innerHTML.includes('data-bm-action="delete-all-keys"'), 'sab delete button gayab');
  assert.ok(card.innerHTML.includes('9876'), 'aakhri 4 dikhne chahiye');
  assert.ok(!card.innerHTML.includes('zzzz'), 'pehle 4 dikh gaye');
  assert.ok(!card.innerHTML.includes('zzzz-pattern-9876'), 'poori key dikh gayi');

  card.fire('click', { target: fakeActionTarget('delete-all-keys') });
  await tick();
  assert.deepEqual(getGeminiKeys(storage), []);
  assert.ok(/All keys deleted|تمام چابیاں/.test(card.innerHTML));
});

test('batch21 khooji: exhausted key par cooldown tareekh wali line', () => {
  const storage = fakeStorage();
  const entry = addGeminiKey('A', 'pattern-key-card-3333', storage).entry;
  const cooldownUntil = new Date(2026, 11, 30, 9, 0).getTime();
  markKeyExhausted(entry.id, storage, { now: Date.now(), cooldownUntil });
  const doc = fakeDocument();
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, getState: fixtureState
  });
  assert.ok(/Google limit finished|گوگل کی حد/.test(doc._elements.businessMashirCard.innerHTML));
  assert.ok(formatMashirCooldownDate(cooldownUntil).includes('2026'));
  assert.equal(formatMashirCooldownDate(null), '');
});

test('batch21 khooji: preview ke baad payload mein number ghus jaye to confirm rokta hai', async () => {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-card-4444', storage);
  const doc = fakeDocument();
  let providerCalls = 0;
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false,
    provider: { id: 'gemini', ask: async () => { providerCalls += 1; return { ok: true, text: '{"mashwara":"M"}' }; } },
    getState: fixtureState
  });
  const card = doc._elements.businessMashirCard;
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  controller._pendingPayload().question = `Customer ${FAKE_PHONE}`;
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(providerCalls, 0);
  assert.equal(controller._pendingPayload(), null);
  assert.ok(!card.innerHTML.includes(FAKE_PHONE));
});
