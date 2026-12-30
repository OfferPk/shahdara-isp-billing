import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildBusinessMashirAggregate, buildMashirPrompt, mashirPromptPayload,
  mashirQuestionWarnings, mashirRoadmapDropReason, sanitizeMashirPayloadForSend,
  parseMashirAdvice, mergeMashirRoadmapStepsDetailed, clearMashirDoneRoadmapSteps,
  saveMashirRoadmap, loadMashirRoadmap, loadMashirAdvice, mashirChartBars,
  MASHIR_MAX_ROADMAP_STEPS
} from '../business-mashir.js';
import { initBusinessMashirCard, renderMashirChartHtml } from '../business-mashir-ui.js';
import { addGeminiKey } from '../gemini-keys.js';
import { TRANSLATIONS } from '../nav-language.js';

// Batch24 integrator: 23 keys nav-language EN+UR mein lag gaye, is
// liye card par key ka naam nahi asal jumla dikhta hai — assertion
// asal matan par hai (sab se lamba literal hissa, {count} chhor kar).
const bmText = (key) => TRANSLATIONS.en[key].split(/\{\w+\}/)
  .sort((a, b) => b.length - a.length)[0].trim()
  .replace(/&/g, '&amp;').replace(/'/g, '&#39;');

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

/* ---------- K1: warning aati hai, aam sawal saaf chalta hai ---------- */

test('batch24 khooji K1: chhota-harf naam, Urdu naam, 3-4 digit raqam warning', () => {
  assert.deepEqual(mashirQuestionWarnings('patternfake ka baqaya kitna hai?'), ['name']);
  assert.deepEqual(mashirQuestionWarnings('patternfake ko call karoon?'), ['name']);
  assert.deepEqual(mashirQuestionWarnings('patternfake se baqaya lena hai'), ['name']);
  assert.deepEqual(mashirQuestionWarnings('احمد کا بقایا کتنا ہے؟'), ['name']);
  assert.deepEqual(mashirQuestionWarnings('احمد کو کال کروں؟'), ['name']);
  assert.deepEqual(mashirQuestionWarnings('احمد سے بقایا لینا ہے'), ['name']);
  assert.deepEqual(
    mashirQuestionWarnings('ek customer par 1500 baqaya hai, kya karoon?'), ['amount']);
  assert.deepEqual(mashirQuestionWarnings('1500 wala customer kya karoon?'), ['amount']);
  assert.deepEqual(mashirQuestionWarnings('1500 ka customer'), ['amount']);
  assert.deepEqual(mashirQuestionWarnings('customer ka 1500 hai'), ['amount']);
  assert.deepEqual(mashirQuestionWarnings('گاہک پر 1500 بقایا ہے'), ['amount']);
  assert.deepEqual(mashirQuestionWarnings('۱۵۰۰ والا گاہک'), ['amount']);
  // Naam + raqam dono hon to dono qism aati hain (K3 alag satar ke liye).
  assert.deepEqual(
    [...mashirQuestionWarnings('patternfake ka baqaya 1500 hai?')].sort(),
    ['amount', 'name']);
});

test('batch24 khooji K1: aam sawal baghair warning chalta hai', () => {
  for (const question of [
    'Baqaya kyun barh raha hai?',
    'Collection barhanay ke liye pehla qadam kya ho?',
    'Baqaya kam karnay ka sab se asar-daar tareeqa kya hai?',
    'Kharchon mein kahan bachat ho sakti hai baghair service kharab kiye?',
    'Naye customer barhanay aur chhornay walay kam karnay ke liye kya karoon?',
    '300 customer hain, collection kaise barhayein?',
    '2026 mein naye customer kitne hon?',
    'baqaya 2026 mein kitna hoga?',
    'wasooli se munafa kaise barhayein?',
    'mahinay ka kharcha kitna hai?',
    'وصولی کا پہلا قدم کیا ہو؟',
    'بقایا والوں کو یاد دہانی بھیجیں',
    'مہینے کا منافع دیکھیں',
    'ہر گاہک کو یاد دہانی بھیجیں'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), [], question);
  }
});

test('batch24 khooji K1/K4: naam wala step/purana mashwara payload se bahar, wajah gintee mein', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      roadmap: [
        { text: 'Wasooli pehle', done: true },
        { text: 'patternfake ka baqaya dekhein', done: false },
        { text: 'Gali number 5 par jayein', done: false },
        { text: '0300-1234567 par call karein', done: false },
        { text: '35202-1234567-1 wala step', done: false }
      ],
      previousAdvice: { date: '2026-12-14', mashwara: 'احمد کا بل دیکھیں', qadam: 'Q' }
    }
  );
  assert.deepEqual(payload.roadmap.steps, [{ text: 'Wasooli pehle', done: true }]);
  assert.deepEqual(payload.roadmapDropped, { name: 1, address: 1, phone: 1, cnic: 1 });
  assert.ok(payload.privacyDropped.includes('roadmapStep'));
  assert.equal(payload.previousAdvice, undefined);
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  for (const secret of ['patternfake', '1234567', '35202', 'احمد']) {
    assert.ok(!wire.includes(secret), `payload leaked: ${secret}`);
  }
  assert.equal(mashirRoadmapDropReason('Wasooli pehle'), null);
  // Haath se bana payload bhi sanitize mein wajah gintee deta hai.
  const clean = sanitizeMashirPayloadForSend({
    roadmap: { steps: [{ text: 'patternfake ko call karein', done: false }, { text: 'Saaf step', done: false }] }
  });
  assert.deepEqual(clean.roadmap.steps, [{ text: 'Saaf step', done: false }]);
  assert.deepEqual(clean.roadmapDropped, { name: 1 });
  // Jawab ki naam wali satar save nahi hoti.
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ احمد کا بل دیکھیں۔', qadam: '', number: '', steps: []
  }), payload);
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  // Rokay gaye step ki gintee exact hai (K4 paighaam ke liye).
  const withSteps = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔', qadam: '', number: '',
    steps: ['Wasooli pehle', 'patternfake ko call karein', '0300:1234567 par call karein']
  }), payload);
  assert.deepEqual(withSteps.steps, ['Wasooli pehle']);
  assert.equal(withSteps.stepsDropped, 2);
});

test('batch24 khooji: prompt mein sawal ek dafa, JSON mein dobara nahi', () => {
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    { referenceDate: REF, question: 'Baqaya kyun barh raha hai?' }
  );
  const prompt = buildMashirPrompt(payload);
  assert.equal(prompt.split('Baqaya kyun barh raha hai?').length - 1, 1);
  const promptPayload = mashirPromptPayload(payload);
  assert.equal(promptPayload.question, undefined);
  assert.equal(promptPayload.questionWarnings, undefined);
  assert.ok(!JSON.stringify(promptPayload).includes('Baqaya kyun'));
});

/* ---------- K4: cap gintee + ho gaye step saaf ---------- */

test('batch24 khooji K4: cap par gintee exact, khamoshi se ghayab nahi', () => {
  const existing = Array.from({ length: 19 }, (_, i) => ({ text: `Step ${i + 1}`, done: false }));
  const merged = mergeMashirRoadmapStepsDetailed(existing, [
    'Naya step A', 'Naya step B', 'Naya step C', 'Step 1', 'patternfake ko call karein'
  ]);
  assert.equal(merged.steps.length, MASHIR_MAX_ROADMAP_STEPS);
  assert.equal(merged.added, 1);
  assert.equal(merged.droppedCap, 2);
  assert.equal(merged.duplicate, 1);
  assert.equal(merged.droppedUnsafe, 1);
  assert.equal(merged.steps[19].text, 'Naya step A');
});

test('batch24 khooji K4: ho gaye step saaf, pending waisay ke waisay', () => {
  const cleared = clearMashirDoneRoadmapSteps([
    { text: 'Ho gaya A', done: true },
    { text: 'Reh gaya B', done: false },
    { text: 'Ho gaya C', done: true }
  ]);
  assert.deepEqual(cleared, { steps: [{ text: 'Reh gaya B', done: false }], cleared: 2 });
  assert.deepEqual(clearMashirDoneRoadmapSteps([]), { steps: [], cleared: 0 });
});

/* ---------- K5: chart negative munafa ---------- */

test('batch24 khooji K5: negative munafa alag rang, nuqsan lafz, mahina', () => {
  const payload = {
    currentMonth: '2026-12',
    collection: { current: 1000 },
    baqi: { total: 0 },
    customers: { active: 2, total: 2 },
    munafa: { current: -1000 }
  };
  const bars = mashirChartBars(payload);
  const munafa = bars.find((bar) => bar.id === 'munafa');
  assert.equal(munafa.value, -1000);
  assert.equal(munafa.percent, 100);
  assert.equal(munafa.negative, true);
  assert.equal(bars.find((bar) => bar.id === 'collection').negative, false);
  const labels = {
    bm_chart_collection: 'Collection', bm_chart_baqaya: 'Baqaya',
    bm_chart_customers: 'Customers', bm_chart_munafa: 'Munafa',
    bm_chart_title: 'Chart', bm_chart_nuqsan: 'Loss',
    bm_chart_month: 'Month: {month}', bm_suppressed_small: 'Held back'
  };
  const translate = (key, _lang, params = {}) => {
    let text = labels[key] ?? key;
    for (const [name, value] of Object.entries(params)) text = text.replace(`{${name}}`, value);
    return text;
  };
  const html = renderMashirChartHtml(payload, translate);
  assert.ok(html.includes('bm-bar-fill--munafa bm-bar-fill--negative'));
  assert.ok(html.includes('PKR -1,000 (Loss)'));
  assert.ok(html.includes('Month: 2026-12'));
  const positive = renderMashirChartHtml(
    { ...payload, munafa: { current: 1000 } }, translate);
  assert.ok(!positive.includes('bm-bar-fill--negative'));
  assert.ok(positive.includes('PKR 1,000'));
  assert.ok(!positive.includes('Loss'));
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.bm-bar-fill--negative { background: var(--ds-danger); }'));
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

function fakeDocument(ids) {
  const elements = {};
  for (const id of ids) elements[id] = fakeElement(id);
  return { getElementById: (id) => elements[id] ?? null, _elements: elements };
}

function fakeActionTarget(action) {
  const target = {
    getAttribute: (name) => (name === 'data-bm-action' ? action : null),
    closest: (selector) => (selector === '[data-bm-action]' ? target : null)
  };
  return target;
}

function fakeChipTarget(chipKey) {
  const target = {
    getAttribute: (name) => (name === 'data-bm-chip' ? chipKey : null),
    closest: (selector) => (selector === '[data-bm-chip]' ? target : null)
  };
  return target;
}

const CARD_IDS = ['businessMashirCard', 'bmKeyInput', 'bmQuestionInput', 'bmChart'];
const cardState = () => ({
  customers: [0, 1, 2].map((i) => ({
    id: `c-card-${i}`, archived: false,
    bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }]
  })),
  expenses: []
});
const CLEAN_ADVICE = JSON.stringify({
  mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی بھیجیں',
  number: 'بقایا 3000', steps: ['وصولی پہلے']
});

function cardFixture(provider, prepare) {
  const storage = fakeStorage();
  addGeminiKey('A', 'pattern-key-batch24-0001', storage);
  if (prepare) prepare(storage);
  const doc = fakeDocument(CARD_IDS);
  const controller = initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false,
    provider, getState: cardState
  });
  return { storage, doc, controller, card: doc._elements.businessMashirCard };
}

test('batch24 khooji K2: tick / sawal edit / refresh par purana preview band', async () => {
  let providerCalls = 0;
  const provider = {
    id: 'gemini',
    ask: async () => { providerCalls += 1; return { ok: true, text: CLEAN_ADVICE }; }
  };
  // Tick par band.
  {
    const { card, controller } = cardFixture(provider, (storage) => {
      saveMashirRoadmap([{ text: 'Wasooli pehle', done: false }], storage);
    });
    card.fire('click', { target: fakeActionTarget('get-advice') });
    await tick();
    assert.ok(controller._pendingPayload(), 'preview nahi bana');
    card.fire('change', {
      target: { getAttribute: (name) => (name === 'data-bm-step' ? '0' : null) }
    });
    await tick();
    assert.equal(controller._pendingPayload(), null, 'tick ke baad purana preview reh gaya');
    assert.ok(card.innerHTML.includes(bmText('bm_preview_stale')));
    card.fire('click', { target: fakeActionTarget('confirm-send') });
    await tick();
    assert.equal(providerCalls, 0, 'band preview bhej gaya');
  }
  // Sawaal edit par band, likha sawal screen par rehta hai.
  {
    const { doc, card, controller } = cardFixture(provider);
    doc._elements.bmQuestionInput.value = 'Baqaya kyun barh raha hai?';
    card.fire('click', { target: fakeActionTarget('ask') });
    await tick();
    assert.ok(controller._pendingPayload(), 'preview nahi bana');
    card.fire('input', {
      target: { id: 'bmQuestionInput', value: 'Baqaya kyun barh raha hai? naya sawal' }
    });
    await tick();
    assert.equal(controller._pendingPayload(), null, 'edit ke baad purana sawal reh gaya');
    assert.ok(card.innerHTML.includes(bmText('bm_preview_stale')));
    assert.ok(card.innerHTML.includes('naya sawal'), 'likha sawal ur gaya');
    assert.equal(providerCalls, 0);
  }
  // Data refresh par band.
  {
    const { card, controller } = cardFixture(provider);
    card.fire('click', { target: fakeActionTarget('get-advice') });
    await tick();
    assert.ok(controller._pendingPayload(), 'preview nahi bana');
    controller.refreshData({ totalDue: 3000 });
    assert.equal(controller._pendingPayload(), null, 'refresh ke baad purana preview reh gaya');
    assert.ok(card.innerHTML.includes(bmText('bm_preview_stale')));
    assert.equal(providerCalls, 0);
  }
});

test('batch24 khooji K3/K7: warning qism alag, label badla, double-tap band, sawal khaali', async () => {
  const prompts = [];
  const { doc, card } = cardFixture({
    id: 'gemini',
    ask: async (prompt) => { prompts.push(prompt); return { ok: true, text: CLEAN_ADVICE }; }
  });
  doc._elements.bmQuestionInput.value = 'patternfake ka baqaya 1500 hai?';
  card.fire('click', { target: fakeActionTarget('ask') });
  await tick();
  assert.ok(card.innerHTML.includes(bmText('bm_warn_name')), 'naam warning satar nahi');
  assert.ok(card.innerHTML.includes(bmText('bm_warn_amount')), 'raqam warning satar nahi');
  assert.ok(!card.innerHTML.includes(bmText('bm_warn_address')), 'pata warning ghalat aayi');
  assert.ok(card.innerHTML.includes(bmText('bm_send_check_warning')), 'pehla label tasdeeq ka nahi');
  assert.ok(!card.innerHTML.includes('pattern-key-batch24-0001'), 'key preview mein khul gayi');
  // Pehla confirm sirf tasdeeq hai.
  card.fire('click', { target: fakeActionTarget('confirm-send'), timeStamp: 1000 });
  await tick();
  assert.equal(prompts.length, 0, 'pehla confirm bhej gaya');
  assert.ok(card.innerHTML.includes(bmText('bm_send_suspect_ack')), 'ack par label nahi badla');
  // Foran double-tap nahi chalta.
  card.fire('click', { target: fakeActionTarget('confirm-send'), timeStamp: 1100 });
  await tick();
  assert.equal(prompts.length, 0, 'double-tap bhej gaya');
  assert.ok(card.innerHTML.includes(bmText('bm_send_wait')));
  // Muddat ke baad bhejna chalta hai, sawal prompt mein ek dafa.
  card.fire('click', { target: fakeActionTarget('confirm-send'), timeStamp: 2000 });
  await tick();
  assert.equal(prompts.length, 1, 'doosra confirm nahi gaya');
  assert.equal(prompts[0].split('patternfake ka baqaya 1500 hai?').length - 1, 1);
  assert.ok(!prompts[0].includes('pattern-key-batch24-0001'), 'key prompt mein khul gayi');
  // K7: kamyab send par bheja sawal screen se khaali.
  assert.ok(!card.innerHTML.includes('patternfake'), 'bheja sawal screen par reh gaya');
  assert.equal(doc._elements.bmQuestionInput.value, '');
});

test('batch24 khooji K4: cap paighaam, ho gaye step do-confirm par saaf', async () => {
  const { storage, card } = cardFixture({
    id: 'gemini',
    ask: async () => ({
      ok: true,
      text: JSON.stringify({
        mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی بھیجیں',
        number: 'بقایا 3000', steps: ['Naya step A', 'Naya step B']
      })
    })
  }, (store) => {
    saveMashirRoadmap(Array.from({ length: 20 }, (_, i) => ({
      text: `Step ${i + 1}`, done: i < 2
    })), store);
  });
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_cap_note')), 'cap note nahi dikha');
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_clear_done')), 'saaf karnay ka raasta nahi');
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_cap_full')), 'cap gintee paighaam nahi aaya');
  assert.equal(loadMashirRoadmap(storage).length, 20);
  // Pehla tap sirf gintee dikhata hai, double-tap nahi chalta.
  card.fire('click', { target: fakeActionTarget('clear-done-steps'), timeStamp: 1000 });
  await tick();
  assert.equal(loadMashirRoadmap(storage).length, 20, 'pehla tap saaf kar gaya');
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_clear_done_warn')));
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_clear_done_confirm')));
  card.fire('click', { target: fakeActionTarget('clear-done-steps'), timeStamp: 1100 });
  await tick();
  assert.equal(loadMashirRoadmap(storage).length, 20, 'double-tap saaf kar gaya');
  // Doosra confirm: sirf done hat-tay hain, pending 18 waisay hi.
  card.fire('click', { target: fakeActionTarget('clear-done-steps'), timeStamp: 2000 });
  await tick();
  const roadmap = loadMashirRoadmap(storage);
  assert.equal(roadmap.length, 18);
  assert.ok(roadmap.every((step) => !step.done));
  assert.equal(roadmap[0].text, 'Step 3');
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_done_cleared')));
});

test('batch24 khooji K4: giray step ki wajah preview mein, text JSON mein nahi', async () => {
  const { card } = cardFixture({
    id: 'gemini',
    ask: async () => ({ ok: true, text: CLEAN_ADVICE })
  }, (storage) => {
    saveMashirRoadmap([
      { text: 'patternfake ka baqaya dekhein', done: false },
      { text: 'Wasooli pehle', done: false }
    ], storage);
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_dropped_name')), 'giray step ki wajah nahi dikhi');
  const jsonStart = card.innerHTML.indexOf('bm-preview-json');
  const jsonEnd = card.innerHTML.indexOf('</pre>', jsonStart);
  const previewJson = card.innerHTML.slice(jsonStart, jsonEnd);
  assert.ok(!previewJson.includes('patternfake'), 'giray step ka text JSON mein hai');
  assert.ok(previewJson.includes('roadmapDropped'));
});

test('batch24 khooji K4: jawab ke rokay gaye step ka paighaam card par', async () => {
  const { storage, card } = cardFixture({
    id: 'gemini',
    ask: async () => ({
      ok: true,
      text: JSON.stringify({
        mashwara: 'وصولی پہلے رکھیں۔', qadam: 'آج یاد دہانی بھیجیں',
        number: 'بقایا 3000',
        steps: ['Wasooli pehle', 'patternfake ko call karein']
      })
    })
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.ok(card.innerHTML.includes(bmText('bm_roadmap_steps_held')), 'rokay step ka paighaam nahi aaya');
  assert.deepEqual(loadMashirRoadmap(storage), [{ text: 'Wasooli pehle', done: false }]);
});

test('batch24 khooji K6: busy mein Ask/chip band, jawab bandhay payload par parkha', async () => {
  const prompts = [];
  let resolveAsk;
  const { storage, doc, card, controller } = cardFixture({
    id: 'gemini',
    ask: (prompt) => {
      prompts.push(prompt);
      return new Promise((resolve) => { resolveAsk = resolve; });
    }
  }, (store) => {
    saveMashirRoadmap([{ text: 'Wasooli pehle', done: false }], store);
  });
  doc._elements.bmQuestionInput.value = 'Baqaya kyun barh raha hai?';
  card.fire('click', { target: fakeActionTarget('ask') });
  await tick();
  // Preview mein prompt khulasa + sawal ek dafa, JSON mein sawal nahi.
  assert.ok(card.innerHTML.includes(bmText('bm_preview_prompt_title')));
  assert.ok(card.innerHTML.includes(bmText('bm_preview_prompt_summary')));
  assert.ok(card.innerHTML.includes(bmText('bm_preview_question')));
  const jsonStart = card.innerHTML.indexOf('bm-preview-json');
  const previewJson = card.innerHTML.slice(jsonStart, card.innerHTML.indexOf('</pre>', jsonStart));
  assert.ok(!previewJson.includes('Baqaya kyun'), 'sawal preview JSON mein dobara hai');
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  assert.equal(prompts.length, 1);
  assert.ok(/data-bm-action="ask" disabled/.test(card.innerHTML), 'busy mein Ask band nahi');
  assert.ok(/data-bm-chip="bm_chip_collection" disabled/.test(card.innerHTML),
    'busy mein chip band nahi');
  // Busy mein Ask/chip naya preview nahi banatay.
  doc._elements.bmQuestionInput.value = 'Doosra sawal?';
  card.fire('click', { target: fakeActionTarget('ask') });
  card.fire('click', { target: fakeChipTarget('bm_chip_baqaya') });
  await tick();
  assert.equal(prompts.length, 1);
  assert.equal(controller._pendingPayload()?.question, 'Baqaya kyun barh raha hai?');
  // Busy ke dauraan tick: pending band, magar jawab bandhay bheje
  // payload ke numberon par parkha jata hai (number satar bachti hai).
  card.fire('change', {
    target: { getAttribute: (name) => (name === 'data-bm-step' ? '0' : null) }
  });
  await tick();
  assert.equal(controller._pendingPayload(), null);
  resolveAsk({ ok: true, text: CLEAN_ADVICE });
  await tick();
  const saved = loadMashirAdvice(storage);
  assert.equal(saved.mashwara, 'وصولی پہلے رکھیں۔');
  assert.equal(saved.number, 'بقایا 3000', 'jawab ghalat payload par parkha gaya');
  // Placeholder mein wohi jumla misaal ke tor par hai; asal input khaali hai.
  assert.ok(!card.innerHTML.includes('value="Baqaya kyun'), 'bheja sawal screen par reh gaya');
  assert.equal(doc._elements.bmQuestionInput.value, '');
});

test('batch24 khooji K6/K2: busy mein tick ke baad nakami par purana preview retry nahi', async () => {
  let resolveAsk;
  const { card, controller } = cardFixture({
    id: 'gemini',
    ask: () => new Promise((resolve) => { resolveAsk = resolve; })
  }, (store) => {
    saveMashirRoadmap([{ text: 'Wasooli pehle', done: false }], store);
  });
  card.fire('click', { target: fakeActionTarget('get-advice') });
  await tick();
  card.fire('click', { target: fakeActionTarget('confirm-send') });
  await tick();
  card.fire('change', {
    target: { getAttribute: (name) => (name === 'data-bm-step' ? '0' : null) }
  });
  await tick();
  resolveAsk({ ok: false, error: 'network' });
  await tick();
  assert.equal(controller._pendingPayload(), null, 'purana preview retry ke liye reh gaya');
  assert.ok(card.innerHTML.includes(bmText('bm_preview_stale')));
  assert.ok(/No net right now|نیٹ نہیں/.test(card.innerHTML), 'network paighaam nahi dikha');
});

test('batch24 khooji: 23 i18n keys UI mein istemal + nav-language EN+UR dono mein hain', () => {
  const ui = readFileSync(new URL('../business-mashir-ui.js', import.meta.url), 'utf8');
  const keys = [
    'bm_preview_stale', 'bm_warn_name', 'bm_warn_address', 'bm_warn_amount',
    'bm_send_check_warning', 'bm_send_suspect_ack', 'bm_send_wait',
    'bm_preview_prompt_title', 'bm_preview_prompt_summary', 'bm_preview_question',
    'bm_roadmap_dropped_name', 'bm_roadmap_dropped_address',
    'bm_roadmap_dropped_phone', 'bm_roadmap_dropped_cnic',
    'bm_roadmap_cap_note', 'bm_roadmap_cap_full', 'bm_roadmap_steps_held',
    'bm_roadmap_clear_done', 'bm_roadmap_clear_done_confirm',
    'bm_roadmap_clear_done_warn', 'bm_roadmap_done_cleared',
    'bm_chart_month', 'bm_chart_nuqsan'
  ];
  assert.equal(keys.length, 23);
  for (const key of keys) {
    assert.ok(ui.includes(key), `key UI mein nahi: ${key}`);
    assert.ok(TRANSLATIONS.en[key], `EN key nahi: ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `UR key nahi: ${key}`);
  }
});
