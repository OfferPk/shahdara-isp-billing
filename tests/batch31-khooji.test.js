import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBusinessMashirAggregate, buildMashirPrompt, createGeminiMashirProvider,
  mashirHukmLanguage, mashirPersonalAmount, mashirQuestionWarnings,
  mashirRoadmapDropReason, validateMashirAdvice
} from '../business-mashir.js';
import {
  initBusinessMashirCard, renderMashirChartHtml
} from '../business-mashir-ui.js';
import { addGeminiKey } from '../gemini-keys.js';

// Pattern-fake data only — never a real customer, never a real key.
const REF = new Date(2026, 11, 15); // 15 Dec 2026, local
const rows = (category, total, date, entries) => Array.from(
  { length: entries },
  () => ({ category, amount: total / entries, date }));

/* ---------- 1: zero-raqam kharcha contributor nahi ---------- */

test('batch31 khooji 1: Salary asal + zero doosra shakhs named nahi, headline roka', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Salary — PatternFakeA', amount: 77777, date: '2026-12-02' },
      { category: 'Salary — PatternFakeB', amount: 0, date: '2026-12-02' },
      ...rows('Cable', 30000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF });
  // Zero entry doosra shakhs nahi hai: ek shakhs ki 77,777 tankhwah
  // Salary naam se nahi khulti, Other majmooi mein milti hai.
  assert.equal(payload.expenses.byCategoryCurrent.Salary, undefined);
  assert.deepEqual(payload.expenses.byCategoryCurrent,
    { 'Other expenses': 107777 });
  const wire = JSON.stringify(payload) + buildMashirPrompt(payload);
  assert.ok(!wire.includes('77777'), 'ek shakhs ki tankhwah khul gayi');
  assert.ok(!wire.includes('PatternFake'), 'salary naam khul gaya');

  // Sirf salary ho to headline bhi roka gaya rehta hai.
  const alone = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Salary — PatternFakeA', amount: 77777, date: '2026-12-02' },
      { category: 'Salary — PatternFakeB', amount: 0, date: '2026-12-02' }
    ]
  }, { referenceDate: REF });
  assert.equal(alone.expenses.current, null);
  assert.ok(alone.headlineSuppressed.includes('expenses.current'));
  assert.deepEqual(alone.expenses.byCategoryCurrent, {});
  assert.equal(alone.expenses.byCategorySuppressed, true);
});

test('batch31 khooji 1: Other/Cable zero padding contributor nahi banata', () => {
  const other = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'PatternFakeCatA', amount: 5000, date: '2026-12-02' },
      { category: 'PatternFakeCatB', amount: 0, date: '2026-12-02' },
      { category: 'PatternFakeCatC', amount: 0, date: '2026-12-02' },
      ...rows('Cable', 30000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF });
  // Ek asal unknown zariya hai; zero walay do zariye nahi hain,
  // is liye Other 5,000 alag nahi khulta.
  assert.deepEqual(other.expenses.byCategoryCurrent,
    { 'Other expenses': 35000 });

  const cable = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Cable', amount: 60000, date: '2026-12-02' },
      { category: 'Cable', amount: 0, date: '2026-12-03' },
      { category: 'Cable', amount: '0.00', date: '2026-12-04' },
      ...rows('Electricity', 6000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF });
  assert.deepEqual(cable.expenses.byCategoryCurrent,
    { 'Other expenses': 66000 });

  // Zero-only category cell hi nahi banti (0 wali satar ghayab).
  const zeroOnly = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      ...rows('Electricity', 0, '2026-12-02', 3),
      ...rows('Cable', 30000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF });
  assert.deepEqual(zeroOnly.expenses.byCategoryCurrent, { Cable: 30000 });
  assert.equal(zeroOnly.expenses.current, 30000);
});

test('batch31 khooji 1: pichhla + same-days shakl bhi zero contributor nahi', () => {
  const local = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Salary — PatternFakeA', amount: 77777, date: '2026-11-02' },
      { category: 'Salary — PatternFakeB', amount: 0, date: '2026-11-02' },
      ...rows('Cable', 30000, '2026-11-03', 3),
      ...rows('Cable', 30000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF, forLocalChart: true });
  assert.equal(local.expenses.byCategoryPrevious.Salary, undefined);
  assert.deepEqual(local.expenses.byCategoryPrevious,
    { 'Other expenses': 107777 });
  assert.equal(
    local.localChart.expenseCategoryPreviousSameDays.Salary, undefined);
  assert.deepEqual(local.localChart.expenseCategoryPreviousSameDays,
    { 'Other expenses': 107777 });
});

test('batch31 khooji 1: negative refund contributor rehta hai', () => {
  const salary = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Salary — PatternFakeA', amount: 50000, date: '2026-12-02' },
      { category: 'Salary — PatternFakeB', amount: -10000, date: '2026-12-03' },
      ...rows('Cable', 30000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF });
  // Do shakhs asal hain (ek refund bhi asal entry hai): majmooi
  // Salary named rehti hai.
  assert.equal(salary.expenses.byCategoryCurrent.Salary, 40000);

  const cable = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Cable', amount: 60000, date: '2026-12-02' },
      { category: 'Cable', amount: -5000, date: '2026-12-03' },
      { category: 'Cable', amount: 1000, date: '2026-12-04' },
      ...rows('Electricity', 6000, '2026-12-03', 3)
    ]
  }, { referenceDate: REF });
  assert.equal(cable.expenses.byCategoryCurrent.Cable, 56000);
});

/* ---------- 2: lafzon raqam + owes warning ---------- */

test('batch31 khooji 2: lafzon raqam warning/personal/roadmap rok', () => {
  for (const text of [
    'ek customer par paanch lakh baqaya hai',
    'customer par paanch lakh baqaya hai',
    'paanch hazar wala customer se wasooli karein',
    'ایک گاہک پر پانچ لاکھ بقایا ہے'
  ]) {
    assert.ok(mashirQuestionWarnings(text).includes('amount'), text);
    assert.equal(mashirPersonalAmount(text), true, text);
    assert.equal(mashirRoadmapDropReason(text), 'amount', text);
  }
  // Roadmap payload mein ek ki lafz-raqam nahi jati, majmooi jati hai.
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      roadmap: [
        { text: 'ek customer par paanch lakh baqaya hai', done: false },
        { text: 'Kul baqaya paanch lakh kam karein', done: false }
      ]
    });
  assert.deepEqual(payload.roadmap.steps,
    [{ text: 'Kul baqaya paanch lakh kam karein', done: false }]);
  assert.deepEqual(payload.roadmapDropped, { amount: 1 });
});

test('batch31 khooji 2: majmooi lafz-raqam chalti hai, gintee nahi phansti', () => {
  // Majmooi shakl: amount warning hai (preview confirm), magar
  // ek shakhs ki raqam nahi, roadmap chalti hai.
  assert.deepEqual(
    mashirQuestionWarnings('Kul baqaya paanch lakh kam karein'), ['amount']);
  assert.equal(mashirPersonalAmount('Kul baqaya paanch lakh kam karein'), false);
  assert.equal(mashirRoadmapDropReason('Kul baqaya paanch lakh kam karein'), null);
  // Gintee shakl raqam nahi hai.
  for (const text of [
    'teen hazar customer hain, wasooli kaise barhayein?',
    'do hazar gahak hain',
    'تین ہزار گاہک ہیں',
    '300 customer hain, collection kaise barhayein?'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(text), [], text);
    assert.equal(mashirPersonalAmount(text), false, text);
    assert.equal(mashirRoadmapDropReason(text), null, text);
  }
});

test('batch31 khooji 2: owes shakhs-feel naam warning hai', () => {
  for (const text of [
    'patternfake owes 1500',
    'patternfake owes baqaya',
    'patternfake bill owes hai'
  ]) {
    assert.ok(mashirQuestionWarnings(text).includes('name'), text);
    assert.equal(mashirRoadmapDropReason(text), 'name', text);
  }
  // Aam subject mehfooz hai.
  assert.deepEqual(mashirQuestionWarnings('customer owes baqaya to kya karein?'), []);
});

/* ---------- 3: jawab validation saal / hukm do / language ---------- */

const YEAR_PAYLOAD = {
  currentMonth: '2026-12', previousMonth: '2026-11',
  collection: { current: 500000, previous: 0 }
};

test('batch31 khooji 3: saal payload mahinon ±1 jaiz, ghara saal girta hai', () => {
  const kept = validateMashirAdvice({
    mashwara: '2026 mein wasooli behtar rakhein. '
      + '2027 ka hadaf soch kar rakhein. 2025 ka hisaab bhi dekhein.',
    qadam: 'Aaj yaad dilayein', number: '', steps: []
  }, YEAR_PAYLOAD);
  assert.ok(kept.mashwara.includes('2026 mein'), kept.mashwara);
  assert.ok(kept.mashwara.includes('2027 ka'), kept.mashwara);
  assert.ok(kept.mashwara.includes('2025 ka'), kept.mashwara);
  assert.ok(!kept.dropped.includes('number'), kept.dropped.join(','));

  const dropped = validateMashirAdvice({
    mashwara: 'وصولی پہلے رکھیں۔ 2028 mein sab theek ho jayega.',
    qadam: '', number: '', steps: []
  }, YEAR_PAYLOAD);
  assert.equal(dropped.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(dropped.dropped.includes('number'));

  // '2026 lakh' saal nahi, ghari hui raqam hai — nahi bachti.
  const lakh = validateMashirAdvice({
    mashwara: 'وصولی پہلے رکھیں۔ Baqaya 2026 lakh hai.',
    qadam: '', number: '', steps: []
  }, YEAR_PAYLOAD);
  assert.equal(lakh.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(lakh.dropped.includes('number'));

  // Raqam ke saath wala 2026 bhi saal nahi hai.
  const rupay = validateMashirAdvice({
    mashwara: 'وصولی پہلے رکھیں۔ Baqaya 2026 rupay hai.',
    qadam: '', number: '', steps: []
  }, YEAR_PAYLOAD);
  assert.equal(rupay.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(rupay.dropped.includes('number'));

  // Saal badalnay par dono mahinay ginay jatay hain.
  const jan = validateMashirAdvice({
    mashwara: '2028 ka hadaf soch kar rakhein.',
    qadam: '', number: '', steps: []
  }, { currentMonth: '2027-01', previousMonth: '2026-12' });
  assert.ok(jan.mashwara.includes('2028'), jan.mashwara);
});

test('batch31 khooji 3: Urdu hukm do shaklein bhi rukti hain', () => {
  for (const text of [
    'کنکشن بند کر دو',
    'کسٹمر کاٹ دو',
    'گاہک نکال دو',
    'قیمت بڑھا دو',
    'پیکیج مہنگا کر دو',
    'ریٹ گھٹا دو'
  ]) {
    assert.equal(mashirHukmLanguage(text), true, text);
  }
  // دو gintee ke tor par aam baat hai, hukm nahi.
  for (const text of [
    'دو گاہک نئے آئے ہیں',
    'قیمت دو ہزار ہے',
    'دو مہینے سے وصولی بہتر ہے',
    'بقایا پر توجہ دو'
  ]) {
    assert.equal(mashirHukmLanguage(text), false, text);
  }
  const advice = validateMashirAdvice({
    mashwara: 'وصولی پہلے رکھیں۔ کنکشن بند کر دو۔',
    qadam: '', number: '', steps: []
  }, YEAR_PAYLOAD);
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  assert.ok(advice.dropped.includes('hukm'));
});

test('batch31 khooji 3: English qadam/steps bhi language par girtay hain', () => {
  const english = 'You should collect the dues from all of your '
    + 'customers this month';
  const advice = validateMashirAdvice({
    mashwara: 'وصولی پہلے رکھیں اور بقایا کم کریں۔',
    qadam: english,
    number: '',
    steps: [english, 'Wasooli pehle karein aur baqaya kam karein']
  }, YEAR_PAYLOAD);
  assert.equal(advice.qadam, '');
  assert.ok(advice.dropped.includes('language'), advice.dropped.join(','));
  assert.ok(advice.dropped.includes('qadam'));
  assert.ok(advice.dropped.includes('step'));
  assert.deepEqual(advice.steps, ['Wasooli pehle karein aur baqaya kam karein']);
  assert.equal(advice.stepsDropped, 1);

  // Roman Urdu qadam English nahi hai, chalta hai.
  const roman = validateMashirAdvice({
    mashwara: 'وصولی پہلے رکھیں۔',
    qadam: 'Wasooli pehle karein aur baqaya kam karein',
    number: '', steps: []
  }, YEAR_PAYLOAD);
  assert.equal(roman.qadam, 'Wasooli pehle karein aur baqaya kam karein');
  assert.ok(!roman.dropped.includes('language'));
});

/* ---------- 4: naye/chhoray canonical gintee ---------- */

const newCount = (customers) => buildBusinessMashirAggregate(
  { customers, expenses: [] }, { referenceDate: REF }).customers.newThisMonth;
const leftCount = (customers) => buildBusinessMashirAggregate(
  { customers, expenses: [] }, { referenceDate: REF }).customers.leftThisMonth;
const cust = (id, extra = {}) => ({ id, archived: false, bills: [], ...extra });

test('batch31 khooji 4: naye canonical tareekh dashboard qaiday par', () => {
  const cases = [
    [{ connectionDate: '2026/12/02' }, 1, 'slash connection'],
    [{ connectionDate: '۲۰۲۶-۱۲-۰۲' }, 1, 'Urdu digit connection'],
    [{ addedOn: '2026-12-03' }, 1, 'sirf addedOn'],
    [{ added_on: '2026/12/03' }, 1, 'added_on snake'],
    [{ joined_date: '2026-12-04' }, 1, 'joined_date snake'],
    [{ connection_date: '2026-12-05' }, 1, 'connection_date snake'],
    [{ connectionDate: 'unknown', addedOn: '2026-12-03' }, 1,
      'placeholder connection, addedOn qaida'],
    [{ connectionDate: '2026-12-32' }, 0, 'namumkin din'],
    [{ connectionDate: '2026-13-02' }, 0, 'namumkin mahina'],
    [{ connectionDate: '2026-12-32', addedOn: '2026-12-03' }, 0,
      'namumkin connection addedOn rescue rokta hai (dashboard)'],
    [{ connectionDate: '2026-11-20' }, 0, 'pichhla mahina'],
    [{ connectionDate: '2026-12-02', archived: 'false' }, 1,
      "archived 'false' zinda"],
    [{ connectionDate: '2026-12-02', archived: true }, 0, 'archived'],
    [{ connectionDate: '2026-12-02', status: 'deleted' }, 0,
      'status deleted (dashboard gone)'],
    [{ connectionDate: '2026-12-02', status: 'cancelled' }, 0,
      'status cancelled (dashboard gone)'],
    [{ connectionDate: '2026-12-02', isDeleted: true }, 0, 'isDeleted'],
    [{ connectionDate: '2026-12-02', archived: 'deleted' }, 0,
      "archived 'deleted'"]
  ];
  for (const [extra, expected, label] of cases) {
    assert.equal(newCount([cust('c-x', extra)]), expected, label);
  }
  // Duplicate record ek hi customer hai (dashboard canonical id).
  assert.equal(newCount([
    cust('C-001', { connectionDate: '2026-12-02' }),
    cust('c-1', { connectionDate: '2026-12-03' })
  ]), 1, 'duplicate C-001/c-1');
  assert.equal(newCount([
    cust('#7', { connectionDate: '2026-12-02' }),
    cust(7, { connectionDate: '2026-12-03' })
  ]), 1, 'duplicate #7/7');
  // Baghair id walay alag record alag gintay hain.
  assert.equal(newCount([
    { archived: false, bills: [], connectionDate: '2026-12-02' },
    { archived: false, bills: [], connectionDate: '2026-12-03' }
  ]), 2, 'baghair id do record');
});

test('batch31 khooji 4: chhoray canonical tareekh, duplicate ek dafa', () => {
  const cases = [
    [{ cancellationDate: '2026/12/10' }, 1, 'slash cancellation'],
    [{ cancellationDate: '۲۰۲۶-۱۲-۱۰' }, 1, 'Urdu cancellation'],
    [{ cancellation_date: '2026-12-10' }, 1, 'cancellation_date snake'],
    [{ archived: true, archivedAt: '2026/12/10' }, 1, 'slash archivedAt'],
    [{ archived: true, archived_at: '2026-12-10' }, 1, 'archived_at snake'],
    [{ status: 'deleted', archivedAt: '2026-12-10' }, 1,
      'dashboard gone + archivedAt'],
    [{ cancellationDate: '2026-12-32' }, 0, 'namumkin cancellation'],
    [{ cancellationDate: '2026-11-10' }, 0, 'pichhla mahina'],
    [{ archivedAt: '2026-12-10' }, 0,
      'zinda customer ka archivedAt chhorna nahi']
  ];
  for (const [extra, expected, label] of cases) {
    assert.equal(leftCount([cust('c-x', extra)]), expected, label);
  }
  assert.equal(leftCount([
    cust('C-001', { cancellationDate: '2026-12-10' }),
    cust('c-1', { cancellationDate: '2026-12-11' })
  ]), 1, 'duplicate left ek dafa');
});

/* ---------- enhancements: provider throw + same-days asal din ---------- */

test('batch31 khooji E1: provider throw wajah ke saath rukta hai, text nahi khulta', async () => {
  const provider = createGeminiMashirProvider({
    callGeminiFn: async () => { throw new Error('pattern-secret-detail'); }
  });
  const result = await provider.ask('prompt');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'error');
  assert.ok(!JSON.stringify(result).includes('pattern-secret-detail'));
});

test('batch31 khooji E1: UI provider throw par wajah + retry, kuch save nahi', async () => {
  const data = {};
  const storage = {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
  addGeminiKey('A', 'pattern-key-batch31-0001', storage);
  const elements = {};
  for (const id of ['businessMashirCard', 'bmKeyInput', 'bmQuestionInput', 'bmChart']) {
    const listeners = {};
    elements[id] = {
      id, value: '', textContent: '', innerHTML: '', hidden: false,
      addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
      fire(type, event = {}) {
        const full = { ...event, target: event.target ?? elements[id], preventDefault() {} };
        for (const fn of listeners[type] ?? []) fn(full);
      },
      setAttribute() {}, getAttribute: () => null, closest: () => null
    };
  }
  const doc = { getElementById: (id) => elements[id] ?? null };
  initBusinessMashirCard({
    document: doc, storage, listenLanguage: false, listenMode: false,
    provider: {
      id: 'gemini',
      ask: async () => { throw new Error('pattern-secret-detail'); }
    },
    getState: () => ({
      customers: [0, 1, 2].map((i) => ({
        id: `c-card-${i}`, archived: false,
        bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }]
      })),
      expenses: []
    })
  });
  const card = elements.businessMashirCard;
  const target = (action) => {
    const el = {
      getAttribute: (name) => (name === 'data-bm-action' ? action : null),
      closest: (selector) => (selector === '[data-bm-action]' ? el : null)
    };
    return el;
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
  card.fire('click', { target: target('get-advice') });
  await tick();
  card.fire('click', { target: target('confirm-send') });
  await tick();
  assert.ok(card.innerHTML.includes('data-bm-action="retry-advice"'),
    'retry button nahi aaya');
  assert.ok(!card.innerHTML.includes('pattern-secret-detail'),
    'throw tafseel screen par khul gayi');
  assert.ok(!card.innerHTML.includes('pattern-key-batch31'),
    'key screen par khul gayi');
});

test('batch31 khooji E2: same-days label asal din (Feb 28)', () => {
  const html = renderMashirChartHtml({
    currentMonth: '2026-03', previousMonth: '2026-02',
    asOfDay: 31, daysInMonth: 31,
    collection: { current: 31000, previous: 28000 },
    baqi: { current: 0, previous: 0, total: 0 },
    customers: { active: 0, total: 0, newThisMonth: 0, leftThisMonth: 0 },
    expenses: { current: 0, previous: 0, byCategoryCurrent: {} },
    munafa: { current: 31000, previous: 28000 },
    localChart: {
      collectionPreviousSameDays: 28000,
      munafaPreviousSameDays: 28000,
      expensesPreviousSameDays: 0,
      expenseCategoryPreviousSameDays: {}
    }
  });
  // Pichhla mahina Feb hai: pehle 31 din nahi, asal 28 din hain.
  assert.ok(html.includes('previous month first 28 days'), html);
  assert.ok(!html.includes('first 31 days'), html);
});
