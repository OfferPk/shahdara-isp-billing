import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBusinessMashirAggregate, buildMashirPrompt,
  guardMashirQuestion, mashirQuestionWarnings, mashirRoadmapDropReason,
  mashirPersonalAmount, mashirHukmLanguage, validateMashirAdvice,
  parseMashirAdvice, mashirPreviewLines, mashirAdviceFailureReason,
  mashirUrduScriptShare, sanitizeMashirPayloadForSend,
  mergeMashirRoadmapStepsDetailed
} from '../business-mashir.js';
import {
  renderMashirPreviewLinesHtml, mashirUiText
} from '../business-mashir-ui.js';
import {
  addGeminiKey, callGemini, getGeminiKeys
} from '../gemini-keys.js';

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

/* ---------- 1: guard bypass roadmap / purana mashwara ---------- */

test('batch28 khooji 1: chhota harf-lafz separator paar phone/CNIC exact rukta hai', () => {
  assert.deepEqual(guardMashirQuestion('35202 x 1234567 x 1'),
    { ok: false, reason: 'cnic' });
  assert.deepEqual(guardMashirQuestion('0300 x 123 x 4567'),
    { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('0300 dash 1234567'),
    { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('0300 ka number 1234567 par call karein'),
    { ok: false, reason: 'phone' });
  assert.deepEqual(guardMashirQuestion('+92 x 300 x 1234567'),
    { ok: false, reason: 'phone' });
  // Aam jumlay baghair rok chaltay hain — exact shakl hi rok hai.
  for (const text of [
    '2026 mein 300 ghar hain',
    'baqaya kitna hai',
    '2026 mein naye customer kitne aaye?',
    '300 ghar mein wasooli kaisi hai?'
  ]) {
    assert.equal(guardMashirQuestion(text).ok, true, text);
    assert.deepEqual(mashirQuestionWarnings(text), [], text);
  }
});

test('batch28 khooji 1: amount wala roadmap step / purana mashwara payload se bahar', () => {
  assert.equal(mashirRoadmapDropReason('1500 wala customer se wasooli karein'), 'amount');
  assert.equal(mashirRoadmapDropReason('35202 x 1234567 x 1 wala step'), 'cnic');
  assert.equal(mashirRoadmapDropReason('0300 dash 1234567 par call karein'), 'phone');
  assert.equal(mashirPersonalAmount('1500 wala customer se wasooli karein'), true);
  assert.equal(mashirPersonalAmount('ek customer par 50000 baqaya hai'), true);
  // Majmooi raqam wala step preview asal text ke saath chal sakta hai.
  assert.equal(mashirRoadmapDropReason('Baqaya 50000 kam karein'), null);
  assert.equal(mashirPersonalAmount('Pichhla hadaf 98764 tha'), false);

  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      roadmap: [
        { text: 'Wasooli pehle', done: true },
        { text: '1500 wala customer se wasooli karein', done: false },
        { text: '35202 x 1234567 x 1 wala step', done: false },
        { text: 'Baqaya 50000 kam karein', done: false }
      ],
      previousAdvice: {
        date: '2026-12-14',
        mashwara: '1500 wala customer se wasooli karein',
        qadam: 'Yaad dilayein'
      }
    });
  assert.deepEqual(payload.roadmap.steps.map((step) => step.text),
    ['Wasooli pehle', 'Baqaya 50000 kam karein']);
  assert.deepEqual(payload.roadmapDropped, { amount: 1, cnic: 1 });
  assert.equal(payload.previousAdvice, undefined);
  assert.ok(payload.privacyDropped.includes('previousAdvice'));
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  for (const secret of ['1500 wala', '35202', '1234567']) {
    assert.ok(!wire.includes(secret), `payload leaked: ${secret}`);
  }
  // Haath se bana payload bhi sanitize mein amount wajah deta hai.
  const clean = sanitizeMashirPayloadForSend({
    roadmap: {
      steps: [
        { text: '1500 wala customer se wasooli karein', done: false },
        { text: 'Saaf step', done: false }
      ]
    },
    previousAdvice: { mashwara: '1500 wala customer dekhein', qadam: 'Q' }
  });
  assert.deepEqual(clean.roadmap.steps, [{ text: 'Saaf step', done: false }]);
  assert.deepEqual(clean.roadmapDropped, { amount: 1 });
  assert.equal(clean.previousAdvice, undefined);
  // Naya AI step merge par bhi amount rok hai, mojooda step mehfooz.
  const merged = mergeMashirRoadmapStepsDetailed(
    [{ text: 'Purana step', done: false }],
    ['1500 wala customer se wasooli karein', 'Wasooli pehle karein']);
  assert.deepEqual(merged.steps.map((step) => step.text),
    ['Purana step', 'Wasooli pehle karein']);
  assert.equal(merged.droppedUnsafe, 1);
});

test('batch28 khooji 1: naam subject fe\u2019l shakl warning, aam subject mehfooz', () => {
  for (const text of [
    'patternfake bill nahi deta',
    'patternfake nahi aata',
    'patternfake bill deta hai',
    'احمد بل نہیں دیتا',
    'احمد نہیں آتا',
    'احمد بل دیتا ہے'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(text), ['name'], text);
  }
  assert.equal(mashirRoadmapDropReason('patternfake bill nahi deta'), 'name');
  assert.equal(mashirRoadmapDropReason('احمد بل نہیں دیتا'), 'name');
  for (const text of [
    'customer bill nahi deta',
    'گاہک بل نہیں دیتا',
    'fiber nahi chalta',
    'بجلی نہیں آتی',
    'baqaya kitna hai',
    '2026 mein 300 ghar hain'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(text), [], text);
  }
});

/* ---------- 2: preview satrein mukammal ---------- */

function leafPaths(value, path = '', out = []) {
  if (Array.isArray(value)) {
    if (!value.length) out.push(path);
    value.forEach((item, index) => leafPaths(item, `${path}.${index}`, out));
    return out;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    if (!entries.length) out.push(path);
    for (const [key, item] of entries) {
      leafPaths(item, path ? `${path}.${key}` : key, out);
    }
    return out;
  }
  out.push(path);
  return out;
}

test('batch28 khooji 2: payload har bheja field preview satar mein hai', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      ...[0, 1, 2].map((i) => ({
        id: `c-prev28-${i}`, archived: false,
        connectionDate: '2026-12-02',
        bills: [
          {
            month: '2026-12', dueAmount: 1000,
            payments: [{ id: `pay-dec-${i}`, amount: 1000, date: '2026-12-05' }]
          },
          {
            month: '2026-11', dueAmount: 1000,
            payments: [{ id: `pay-nov-${i}`, amount: 500, date: '2026-11-05' }]
          }
        ]
      })),
      { id: 'c-prev28-archived', archived: true, bills: [] },
      {
        id: 'c-prev28-unpriced', archived: false,
        bills: [{ month: '2026-12', dueAmount: null, payments: [] }]
      }
    ],
    expenses: [0, 1, 2].map((i) => ({
      category: 'Electricity', amount: 100, date: `2026-12-0${i + 1}`
    }))
  }, {
    referenceDate: REF,
    dashboard: {
      totalDue: 1500,
      expectedMonthlyPackageProfit: 42000,
      completeProfitProfiles: 3
    },
    roadmap: [
      { text: 'Wasooli pehle karein', done: true },
      { text: 'Baqaya 50000 kam karein', done: false }
    ],
    previousAdvice: {
      date: '2026-12-14',
      mashwara: 'Pichhla hadaf 98764 tha',
      qadam: 'Yaad dilayein'
    },
    question: 'Baqaya kitna hai?'
  });
  const lines = mashirPreviewLines(payload);
  const covered = lines.flatMap((line) => line.fields ?? []);
  const leaves = leafPaths(payload);
  const missing = leaves.filter((leaf) => !covered.some(
    (field) => leaf === field || leaf.startsWith(`${field}.`)));
  assert.deepEqual(missing, [], `preview mein field ghayab: ${missing.join(', ')}`);

  const byId = (id) => lines.find((line) => line.id === id);
  assert.equal(byId('customersTotal').value, 5);
  assert.equal(byId('customersArchived').value, 1);
  assert.equal(byId('unpricedBills').value, 1);
  assert.equal(byId('expectedPackageProfit').value, 42000);
  assert.equal(byId('settlementPercent').value, payload.currentMonthSettlementPercent);
  assert.equal(byId('collectionBreakdown:current:billCash').value,
    payload.collectionBreakdown.current.billCash);
  assert.equal(byId('collectionBreakdown:previous:billCash').value,
    payload.collectionBreakdown.previous.billCash);
  assert.equal(byId('expenseCategory:Electricity').value, 300);
  assert.deepEqual(byId('baqayaAge:oneMonthOld').value,
    payload.baqayaAge.oneMonthOld);
  assert.deepEqual(byId('roadmapStep:1').value,
    { text: 'Baqaya 50000 kam karein', done: false });
  assert.equal(byId('previousAdviceMashwara').value, 'Pichhla hadaf 98764 tha');
  assert.equal(byId('previousAdviceQadam').value, 'Yaad dilayein');
  assert.equal(byId('previousAdviceDate').value, '2026-12-14');
  assert.equal(byId('question').value, 'Baqaya kitna hai?');

  const html = renderMashirPreviewLinesHtml(payload);
  for (const text of [
    'Baqaya 50000 kam karein', 'Pichhla hadaf 98764 tha',
    'Baqaya kitna hai?', 'Electricity', 'PKR 42,000'
  ]) {
    assert.ok(html.includes(text), `preview html mein nahi: ${text}`);
  }
  assert.ok(!html.includes('c-prev28-0'), 'customer id preview mein aaya');
});

test('batch28 khooji 2: roka pichhla mahina labelled, held gintee har qism', () => {
  const payload = {
    kind: 'business-mashir-aggregate-v1',
    currency: 'PKR',
    currentMonth: '2026-12',
    previousMonth: '2026-11',
    billed: { current: 3000, previous: null },
    collection: { current: null, previous: 1500 },
    expenses: {
      current: 900, previous: null,
      byCategoryCurrent: { Electricity: 900 },
      byCategorySuppressed: true
    },
    baqayaAge: {
      futureMonth: { bills: 0, amount: 0 },
      currentMonth: { bills: 2, amount: null },
      oneMonthOld: { bills: 3, amount: 1500 },
      otherAge: { bills: 1, amount: null }
    },
    roadmap: { doneCount: 0, pendingCount: 1, steps: [{ text: 'Saaf step', done: false }] },
    roadmapDropped: { amount: 2, name: 1 },
    headlineSuppressed: ['collection.current', 'billed.previous'],
    privacyDropped: ['roadmapStep', 'previousAdvice']
  };
  const lines = mashirPreviewLines(payload);
  const billed = lines.find((line) => line.id === 'billed');
  assert.equal(billed.hasPrevious, true);
  assert.equal(billed.previous, null);
  assert.equal(billed.previousHeld, true);
  const html = renderMashirPreviewLinesHtml(payload);
  assert.ok(/previous held back/.test(html) || html.includes('پچھلا روکا گیا'),
    'roka gaya pichhla mahina labelled nahi');
  // Held: headline 2 + privacy (roadmap 3 + previous 1) +
  // category 1 + age 2 = 9.
  const held = lines.find((line) => line.id === 'heldBack');
  assert.equal(held.value, 9);
  assert.deepEqual(held.detail.ageSuppressed, ['currentMonth', 'otherAge']);
  assert.equal(held.detail.categorySuppressed, true);
  assert.deepEqual(held.detail.roadmapDropped, { amount: 2, name: 1 });
  // Har leaf yahan bhi preview mein hai.
  const covered = lines.flatMap((line) => line.fields ?? []);
  const missing = leafPaths(payload).filter((leaf) => !covered.some(
    (field) => leaf === field || leaf.startsWith(`${field}.`)));
  assert.deepEqual(missing, []);
});

/* ---------- 3: key rotation har usable key ek dafa ---------- */

function geminiOk(text = 'jawab') {
  return {
    ok: true, status: 200,
    json: async () => ({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }]
    })
  };
}
function geminiHttp(status, body = {}) {
  return { ok: false, status, json: async () => body };
}
function storageWithKeys(count) {
  const storage = fakeStorage();
  for (let i = 0; i < count; i += 1) {
    addGeminiKey(`K${i + 1}`, `pattern-key-batch28-${i + 1}`, storage);
  }
  return storage;
}
const CONTENTS = [{ role: 'user', parts: [{ text: 'ping' }] }];

test('batch28 khooji 3: 3 keys, pehli do 429, teesri theek to jawab aata hai', async () => {
  const storage = storageWithKeys(3);
  const seen = [];
  const fetchFn = async (url, options) => {
    seen.push(options.headers['x-goog-api-key']);
    return seen.length <= 2 ? geminiHttp(429) : geminiOk('teesri key');
  };
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, true);
  assert.equal(result.text, 'teesri key');
  assert.deepEqual(seen, [
    'pattern-key-batch28-1', 'pattern-key-batch28-2', 'pattern-key-batch28-3'
  ]);
  assert.deepEqual(getGeminiKeys(storage).map((entry) => entry.status),
    ['exhausted', 'exhausted', 'active']);
});

test('batch28 khooji 3: 10 keys mixed quota/invalid, aakhri theek; sab fail to mixed', async () => {
  const storage = storageWithKeys(10);
  let calls = 0;
  const fetchFn = async () => {
    calls += 1;
    if (calls === 10) return geminiOk('dasvin key');
    return calls % 2 === 1 ? geminiHttp(429) : geminiHttp(401);
  };
  const result = await callGemini({ contents: CONTENTS, fetchFn, storage });
  assert.equal(result.ok, true);
  assert.equal(calls, 10);
  assert.deepEqual(getGeminiKeys(storage).map((entry) => entry.status), [
    'exhausted', 'failed', 'exhausted', 'failed', 'exhausted',
    'failed', 'exhausted', 'failed', 'exhausted', 'active'
  ]);

  const storage2 = storageWithKeys(10);
  let calls2 = 0;
  const fetchFn2 = async () => {
    calls2 += 1;
    return calls2 % 2 === 1 ? geminiHttp(429) : geminiHttp(403);
  };
  const failed = await callGemini({ contents: CONTENTS, fetchFn: fetchFn2, storage: storage2 });
  assert.equal(failed.ok, false);
  assert.equal(failed.error, 'all-exhausted');
  assert.equal(failed.reason, 'mixed');
  assert.equal(calls2, 10);
});

test('batch28 khooji 3: network/timeout par wahin rukain, key kharab nahi ginni jati', async () => {
  // Pehli key network: doosri key parkhi hi nahi jati, status waisa hi.
  const storage = storageWithKeys(3);
  let calls = 0;
  const offline = async () => { calls += 1; throw new Error('offline'); };
  const network = await callGemini({ contents: CONTENTS, fetchFn: offline, storage });
  assert.deepEqual(
    { ok: network.ok, error: network.error }, { ok: false, error: 'network' });
  assert.equal(calls, 1);
  assert.deepEqual(getGeminiKeys(storage).map((entry) => entry.status),
    ['unused', 'unused', 'unused']);

  // Pehli 429, doosri timeout: wahin rukain, teesri nahi parkhi jati,
  // timeout wali key ka status nahi hilta.
  const storage2 = storageWithKeys(3);
  let calls2 = 0;
  const quotaThenHang = async (url, options) => {
    calls2 += 1;
    if (calls2 === 1) return geminiHttp(429);
    return new Promise((resolve, reject) => {
      options.signal?.addEventListener('abort', () => {
        const err = new Error('abort');
        err.name = 'AbortError';
        reject(err);
      });
    });
  };
  const timed = await callGemini({
    contents: CONTENTS, fetchFn: quotaThenHang, storage: storage2, timeoutMs: 5
  });
  assert.deepEqual(
    { ok: timed.ok, error: timed.error }, { ok: false, error: 'timeout' });
  assert.equal(calls2, 2);
  assert.deepEqual(getGeminiKeys(storage2).map((entry) => entry.status),
    ['exhausted', 'unused', 'unused']);
});

/* ---------- 4: jawab validation mukammal ---------- */

test('batch28 khooji 4: hukm shaklein kaatna/nikaalna, Urdu, English cut/remove', () => {
  for (const text of [
    'Connection kaatna chahiye',
    'Customer nikaalna behtar hoga',
    'کنکشن کاٹنا چاہیے',
    'کسٹمر نکالنا بہتر ہوگا',
    'Cut their connection',
    'Remove unpaid customers'
  ]) {
    assert.equal(mashirHukmLanguage(text), true, text);
  }
  for (const text of [
    'wasooli pehle karein',
    'customer ko yaad dehani karein',
    'وصولی پہلے کریں',
    'cut costs ahista ahista'
  ]) {
    assert.equal(mashirHukmLanguage(text), false, text);
  }
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ Connection kaatna chahiye۔',
    qadam: 'Remove unpaid customers',
    number: '',
    steps: ['wasooli pehle karein', 'Cut their connection', 'کسٹمر نکالنا بہتر ہوگا']
  }), { baqi: { total: 3000 } });
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  assert.equal(advice.qadam, '');
  assert.deepEqual(advice.steps, ['wasooli pehle karein']);
  assert.ok(advice.dropped.includes('hukm'));
});

test('batch28 khooji 4: dhai/saade/paune aur Indian comma exact parhay jatay hain', () => {
  const check = (mashwara, total) => validateMashirAdvice(
    { mashwara, qadam: '', number: '', steps: [] },
    { baqi: { total } });
  // Dhai lakh = 250000: 230000 payload par pass nahi, 250000 par chalta hai.
  assert.equal(check('Baqaya dhai lakh hai.', 230000).mashwara, '');
  assert.equal(check('Baqaya dhai lakh hai.', 250000).mashwara,
    'Baqaya dhai lakh hai.');
  assert.equal(check('بقایا ڈھائی لاکھ ہے۔', 230000).mashwara, '');
  assert.equal(check('بقایا ڈھائی لاکھ ہے۔', 250000).mashwara,
    'بقایا ڈھائی لاکھ ہے۔');
  // Saade teen lakh = 350000, paune teen lakh = 275000.
  assert.equal(check('Baqaya saade teen lakh hai.', 300000).mashwara, '');
  assert.equal(check('Baqaya saade teen lakh hai.', 350000).mashwara,
    'Baqaya saade teen lakh hai.');
  assert.equal(check('Baqaya paune teen lakh hai.', 300000).mashwara, '');
  assert.equal(check('Baqaya paune teen lakh hai.', 275000).mashwara,
    'Baqaya paune teen lakh hai.');
  assert.equal(check('بقایا ساڑھے تین لاکھ ہے۔', 350000).mashwara,
    'بقایا ساڑھے تین لاکھ ہے۔');
  assert.equal(check('بقایا پونے تین لاکھ ہے۔', 275000).mashwara,
    'بقایا پونے تین لاکھ ہے۔');
  // Indian comma: 2,50,000 = 250000, 50000 payload par pass nahi.
  assert.equal(check('Baqaya 2,50,000 hai.', 50000).mashwara, '');
  assert.equal(check('Baqaya 2,50,000 hai.', 250000).mashwara,
    'Baqaya 2,50,000 hai.');
  // Western comma aur milti raqam baghair rok chalti hai.
  assert.equal(check('Baqaya 250,000 hai.', 250000).mashwara,
    'Baqaya 250,000 hai.');
  const dropped = check('Baqaya dhai lakh hai.', 230000);
  assert.ok(dropped.dropped.includes('number'));
  assert.equal(dropped.error, 'validation-number');
});

test('batch28 khooji 4: mukammal English mashwara Urdu tanasub par rukta hai, wajah + retry', () => {
  const english = parseMashirAdvice(JSON.stringify({
    mashwara: 'Your collection is weak and your expenses are high. '
      + 'You should focus on recovery and control your costs carefully.',
    qadam: 'Focus on recovery first',
    number: '',
    steps: ['wasooli pehle karein']
  }), { baqi: { total: 3000 } });
  assert.equal(english.mashwara, '');
  assert.ok(english.dropped.includes('language'));
  assert.equal(english.error, 'validation-language');
  assert.equal(mashirAdviceFailureReason(english), 'validation-language');
  assert.equal(english.urduScriptShare, 0);
  // UI wajah salees hai, khaam generic nahi.
  assert.ok(mashirUiText('bm_error_validation_language', {}, 'ur')
    .includes('سلیس اردو'));
  assert.ok(mashirUiText('bm_error_validation_language', {}, 'en')
    .includes('salees Urdu'));
  // Urdu script mashwara aur Roman Urdu aam qadam baghair rok chalta hai.
  const urdu = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں، خرچہ آمدنی سے باندھیں۔',
    qadam: 'wasooli pehle karein',
    number: '',
    steps: ['wasooli pehle karein']
  }), { baqi: { total: 3000 } });
  assert.equal(urdu.mashwara, 'وصولی پہلے رکھیں، خرچہ آمدنی سے باندھیں۔');
  assert.equal(urdu.qadam, 'wasooli pehle karein');
  assert.deepEqual(urdu.dropped, []);
  assert.ok(mashirUrduScriptShare(urdu.mashwara) > 0.9);
  // Mila hua jawab: Urdu satar bachti hai, English satar girti hai.
  const mixed = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ Your collection is weak and your '
      + 'expenses are high.',
    qadam: '', number: '', steps: []
  }), { baqi: { total: 3000 } });
  assert.equal(mixed.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(mixed.dropped.includes('language'));
});
