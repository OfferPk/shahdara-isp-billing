import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildBusinessMashirAggregate, buildMashirPrompt, mashirChartBars,
  mashirPreviewLines, sanitizeMashirPayloadForSend,
  MASHIR_DELTA_PERCENT_LIMIT
} from '../business-mashir.js';
import {
  renderMashirChartHtml, renderMashirPreviewLinesHtml, mashirUiText
} from '../business-mashir-ui.js';

// Pattern-fake data only — never a real customer, never a real key.
const barOf = (payload, id) => mashirChartBars(payload).find((bar) => bar.id === id);

/* ---------- 1: kul baqaya delta hisse se nahi ---------- */

test('batch29 khooji 1: baqaya bar previous/delta nahi, hisse satar exact', () => {
  // Kul 21,000 banam pichhle mahine ka hissa 1,000 purani shakl
  // mein +2000% jhoota rukh deta tha.
  const payload = {
    currentMonth: '2026-12', asOfDay: 15, daysInMonth: 31,
    collection: { current: 0, previous: 0 },
    baqi: { current: 5000, previous: 1000, total: 21000 },
    customers: { active: 0, total: 0 },
    munafa: { current: 0, previous: 0 }
  };
  const baqaya = barOf(payload, 'baqaya');
  assert.equal(baqaya.value, 21000);
  assert.equal(baqaya.previous, null);
  assert.equal(baqaya.previousPercent, null);
  assert.equal(baqaya.deltaAmount, null);
  assert.equal(baqaya.deltaPercent, null);
  assert.deepEqual(baqaya.components,
    { current: 5000, previous: 1000, residual: 15000 });
  const html = renderMashirChartHtml(payload);
  assert.ok(html.includes(
    'This month PKR 5,000 · previous month PKR 1,000 '
    + '· older + manual + future PKR 15,000'), html);
  assert.ok(!html.includes('2000'), 'jhoota +2000% chart mein aaya');
  assert.ok(!html.includes('previous full month PKR 1,000'));

  // Residual negative (dashboard kul hisso se kam) to satar rukti hai.
  const negative = {
    ...payload, baqi: { current: 5000, previous: 1000, total: 4000 }
  };
  assert.equal(barOf(negative, 'baqaya').components, null);
  assert.ok(!renderMashirChartHtml(negative).includes('older + manual + future'));
  // Hissa roka gaya (null) ho to bhi satar nahi banti, zero nahi.
  const held = {
    ...payload, baqi: { current: null, previous: 1000, total: 21000 }
  };
  assert.equal(barOf(held, 'baqaya').components, null);
});

test('batch29 khooji 1: prompt baqi.previous kul nahi, farq/rukh mana', () => {
  const prompt = buildMashirPrompt({
    currentMonth: '2026-12', previousMonth: '2026-11',
    asOfDay: 15, daysInMonth: 31,
    baqi: { current: 5000, previous: 1000, total: 21000 }
  });
  assert.ok(prompt.includes(
    'baqi.previous sirf pichhle mahinay ke billon ka baqaya hissa hai'));
  assert.ok(prompt.includes('pichhle mahinay ka kul baqaya NAHI hai'));
  assert.ok(prompt.includes(
    'baqi.total aur baqi.previous ke farq se baqaya ka rukh ya percent kabhi na nikalein'));
});

/* ---------- 2: jaari mahina same-days farq ---------- */

function sameDaysState() {
  return {
    customers: [{
      id: 'c-same29', archived: false, connectionDate: '2026-01-01',
      bills: [
        {
          month: '2026-12', dueAmount: 1000,
          payments: [{ id: 'pay-dec29', amount: 1000, date: '2026-12-02' }]
        },
        {
          month: '2026-11', dueAmount: 10000,
          payments: [
            { id: 'pay-nov29-a', amount: 600, date: '2026-11-02' },
            { id: 'pay-nov29-b', amount: 400, date: '2026-11-03' },
            { id: 'pay-nov29-c', amount: 9000, date: '2026-11-20' }
          ]
        }
      ]
    }],
    expenses: [
      { category: 'Cable', amount: 100, date: '2026-12-02' },
      { category: 'Cable', amount: 200, date: '2026-11-03' },
      { category: 'Cable', amount: 800, date: '2026-11-20' }
    ]
  };
}
const REF3 = new Date(2026, 11, 3); // 3 Dec 2026, local

test('batch29 khooji 2: asOf payload/preview/prompt, same-days sirf phone', () => {
  const sent = buildBusinessMashirAggregate(sameDaysState(), { referenceDate: REF3 });
  assert.equal(sent.asOfDay, 3);
  assert.equal(sent.daysInMonth, 31);
  // Same-days bheje payload mein hai hi nahi.
  assert.equal(sent.localChart, undefined);
  assert.ok(!JSON.stringify(sent).includes('SameDays'));
  const prompt = buildMashirPrompt(sent);
  assert.ok(prompt.includes('"asOfDay":3'));
  assert.ok(prompt.includes('"daysInMonth":31'));
  assert.ok(prompt.includes('Mahina jaari hai'));
  assert.ok(prompt.includes('poore pichhle mahinay se seedha toal kar girawat'));
  assert.ok(!prompt.includes('collectionPreviousSameDays'));
  // Preview satar din dikhati hai.
  const asOf = mashirPreviewLines(sent).find((line) => line.id === 'asOf');
  assert.deepEqual(asOf.value, { asOfDay: 3, daysInMonth: 31 });
  assert.deepEqual(asOf.fields, ['asOfDay', 'daysInMonth']);
  assert.ok(renderMashirPreviewLinesHtml(sent)
    .includes('Month so far: day 3 of 31'));

  const local = buildBusinessMashirAggregate(sameDaysState(), {
    referenceDate: REF3, forLocalChart: true
  });
  // Pehle 3 din: collection 600+400 (20 Nov wala 9,000 bahar),
  // munafa 1000-200. Poora previous alag rehta hai.
  assert.deepEqual(local.localChart, {
    collectionPreviousSameDays: 1000,
    munafaPreviousSameDays: 800,
    expensesPreviousSameDays: 200,
    expenseCategoryPreviousSameDays: null,
    expenseCategoryPreviousSameDaysSuppressed: true
  });
  assert.equal(local.collection.previous, 10000);
  assert.equal(local.munafa.previous, 9000);
  // Local payload galti se bhejnay ki koshish: same-days prompt
  // mein kabhi nahi jata.
  const clean = sanitizeMashirPayloadForSend(local);
  assert.equal(clean.localChart, undefined);
  assert.ok(!buildMashirPrompt(local).includes('collectionPreviousSameDays'));
  assert.ok(!buildMashirPrompt({
    collection: { current: 1, previousSameDays: 777 },
    munafa: { current: 1, previousSameDays: 888 }
  }).includes('777'));
});

test('batch29 khooji 2: chart farq same-days se, -90% jhooti girawat nahi', () => {
  const local = buildBusinessMashirAggregate(sameDaysState(), {
    referenceDate: REF3, forLocalChart: true
  });
  const collection = barOf(local, 'collection');
  assert.equal(collection.value, 1000);
  assert.equal(collection.previous, 10000);
  assert.equal(collection.sameDaysPrevious, 1000);
  assert.equal(collection.deltaBasis, 'sameDays');
  assert.equal(collection.deltaAmount, 0);
  assert.equal(collection.deltaPercent, 0);
  const munafa = barOf(local, 'munafa');
  assert.equal(munafa.value, 900);
  assert.equal(munafa.sameDaysPrevious, 800);
  assert.equal(munafa.deltaAmount, 100);
  assert.equal(munafa.deltaPercent, 12.5);

  const html = renderMashirChartHtml(local);
  assert.ok(html.includes('Month 2026-12 in progress — day 3 of 31'), html);
  assert.ok(html.includes('previous month first 3 days PKR 1,000'), html);
  assert.ok(html.includes('difference PKR 0 (0%)'), html);
  assert.ok(html.includes('previous full month PKR 10,000'), html);
  assert.ok(!html.includes('-90'), 'poore mahinay se -90% chart mein aaya');
});

/* ---------- 3: delta percent sign-flip / chhoti bunyaad ---------- */

test('batch29 khooji 3: farq raqam hamesha, percent sirf saaf bunyaad par', () => {
  const base = {
    currentMonth: '2026-12', asOfDay: 15, daysInMonth: 31,
    baqi: { current: 0, previous: 0, total: 0 },
    customers: { active: 0, total: 0 }
  };
  // Nuqsan se munafa: +200 banam -200, percent nahi, lafz hai.
  let payload = {
    ...base,
    collection: { current: 0, previous: 0 },
    munafa: { current: 200, previous: -200 },
    localChart: { collectionPreviousSameDays: 0, munafaPreviousSameDays: -200 }
  };
  let munafa = barOf(payload, 'munafa');
  assert.equal(munafa.deltaAmount, 400);
  assert.equal(munafa.deltaPercent, null);
  assert.equal(munafa.deltaNote, 'lossToProfit');
  let html = renderMashirChartHtml(payload);
  assert.ok(html.includes('difference +PKR 400'), html);
  assert.ok(html.includes('from loss to profit — percent not shown'), html);
  assert.ok(!html.includes('+200%'), html);

  // Munafa se nuqsan: -200 banam +200.
  payload = {
    ...base,
    collection: { current: 0, previous: 0 },
    munafa: { current: -200, previous: 200 },
    localChart: { collectionPreviousSameDays: 0, munafaPreviousSameDays: 200 }
  };
  munafa = barOf(payload, 'munafa');
  assert.equal(munafa.deltaAmount, -400);
  assert.equal(munafa.deltaPercent, null);
  assert.equal(munafa.deltaNote, 'profitToLoss');
  html = renderMashirChartHtml(payload);
  assert.ok(html.includes('difference -PKR 400'), html);
  assert.ok(html.includes('from profit to loss — percent not shown'), html);

  // Chhoti bunyaad: 100,100 banam 100 = +100,000% be-maani.
  payload = {
    ...base,
    collection: { current: 100100, previous: 100 },
    munafa: { current: 0, previous: 0 },
    localChart: { collectionPreviousSameDays: 100, munafaPreviousSameDays: 0 }
  };
  const collection = barOf(payload, 'collection');
  assert.equal(collection.deltaAmount, 100000);
  assert.equal(collection.deltaPercent, null);
  assert.equal(collection.deltaNote, 'smallBase');
  html = renderMashirChartHtml(payload);
  assert.ok(html.includes('difference +PKR 100,000'), html);
  assert.ok(html.includes('previous base too small — percent not shown'), html);
  assert.ok(!html.includes('100,000%'), html);

  // Pichhla zero: percent nahi, lafz hai, raqam grouped.
  payload = {
    ...base,
    collection: { current: 5000, previous: 0 },
    munafa: { current: 0, previous: 0 },
    localChart: { collectionPreviousSameDays: 0, munafaPreviousSameDays: 0 }
  };
  assert.equal(barOf(payload, 'collection').deltaNote, 'previousZero');
  assert.equal(barOf(payload, 'collection').deltaPercent, null);
  html = renderMashirChartHtml(payload);
  assert.ok(html.includes('difference +PKR 5,000'), html);
  assert.ok(html.includes('previous was zero — percent not shown'), html);

  // Hadd exact: +500% chalta hai, us se oopar percent rukta hai.
  assert.equal(MASHIR_DELTA_PERCENT_LIMIT, 500);
  const atLimit = {
    ...base,
    collection: { current: 6000, previous: 1000 },
    munafa: { current: 0, previous: 0 },
    localChart: { collectionPreviousSameDays: 1000, munafaPreviousSameDays: 0 }
  };
  assert.equal(barOf(atLimit, 'collection').deltaPercent, 500);
  const overLimit = {
    ...atLimit, collection: { current: 6001, previous: 1000 }
  };
  assert.equal(barOf(overLimit, 'collection').deltaPercent, null);
  assert.equal(barOf(overLimit, 'collection').deltaNote, 'smallBase');
  // Aam saaf percent waisa hi chalta hai.
  const normal = {
    ...base,
    collection: { current: 1500, previous: 1000 },
    munafa: { current: 0, previous: 0 },
    localChart: { collectionPreviousSameDays: 1000, munafaPreviousSameDays: 0 }
  };
  assert.equal(barOf(normal, 'collection').deltaPercent, 50);
  assert.ok(renderMashirChartHtml(normal).includes('difference +PKR 500 (+50%)'));
});

test('batch29 khooji 3: negative collection par lafz, percent nahi', () => {
  const payload = {
    currentMonth: '2026-12', asOfDay: 15, daysInMonth: 31,
    collection: { current: -500, previous: 1000 },
    baqi: { current: 0, previous: 0, total: 0 },
    customers: { active: 0, total: 0 },
    munafa: { current: 0, previous: 0 },
    localChart: { collectionPreviousSameDays: 1000, munafaPreviousSameDays: 0 }
  };
  const collection = barOf(payload, 'collection');
  assert.equal(collection.negative, true);
  assert.equal(collection.deltaAmount, -1500);
  assert.equal(collection.deltaPercent, null);
  assert.equal(collection.deltaNote, 'negativeCurrent');
  const html = renderMashirChartHtml(payload);
  assert.ok(html.includes('PKR -500 (negative collection)'), html);
  assert.ok(html.includes('bm-bar-fill--collection bm-bar-fill--negative'), html);
  assert.ok(html.includes('this month is negative — percent not shown'), html);
});

/* ---------- 4: scale / marker / customer / aria ---------- */

test('batch29 khooji 4: moneyMax previous samait, marker + legend, 3px', () => {
  const payload = {
    currentMonth: '2026-12', asOfDay: 15, daysInMonth: 31,
    collection: { current: 1000, previous: 10000 },
    baqi: { current: 0, previous: 0, total: 0 },
    customers: { active: 115, total: 130, newThisMonth: 5, leftThisMonth: 2 },
    munafa: { current: 10, previous: 0 },
    localChart: { collectionPreviousSameDays: 1000, munafaPreviousSameDays: 0 }
  };
  const collection = barOf(payload, 'collection');
  // Previous scale mein hai: 1,000/10,000 = 10%, marker 100% par.
  assert.equal(collection.percent, 10);
  assert.equal(collection.previousPercent, 100);
  const munafa = barOf(payload, 'munafa');
  assert.equal(munafa.percent, 0.1);
  const html = renderMashirChartHtml(payload);
  assert.ok(html.includes('bm-bar-marker" style="inset-inline-start:max(0px,min(calc(100% - 1.5px),calc(100% - 3px)))"'), html);
  assert.ok(html.includes(
    'The mark on the bar shows the previous full month.'), html);
  // Nonzero chhoti bar 3px class ke saath, zero baqaya baghair.
  assert.ok(html.includes('bm-bar-fill--munafa bm-bar-fill--nonzero" style="width:0.1%"'), html);
  assert.ok(html.includes('bm-bar-fill--baqaya" style="width:0%"'), html);
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.bm-bar-fill--nonzero { min-width: 3px; }'));
  assert.ok(css.includes('.bm-bar-marker { position: absolute;'));
  assert.ok(/\.bm-bar-track \{[^}]*position: relative;/.test(css));
});

test('batch29 khooji 4: customers 115/130 naye/chhoray, aria khulasa group', () => {
  const payload = {
    currentMonth: '2026-12', asOfDay: 15, daysInMonth: 31,
    collection: { current: 1000, previous: 10000 },
    baqi: { current: 500, previous: 250, total: 2000 },
    customers: { active: 115, total: 130, newThisMonth: 5, leftThisMonth: 2 },
    munafa: { current: 300, previous: 200 },
    localChart: { collectionPreviousSameDays: 900, munafaPreviousSameDays: 200 }
  };
  const customers = barOf(payload, 'customers');
  assert.equal(customers.value, 115);
  assert.equal(customers.total, 130);
  assert.equal(customers.percent, 88.5);
  assert.equal(customers.newThisMonth, 5);
  assert.equal(customers.leftThisMonth, 2);
  const html = renderMashirChartHtml(payload);
  assert.ok(html.includes('>115/130<'), html);
  assert.ok(html.includes('New this month 5 · left this month 2'), html);
  assert.ok(html.includes('role="group"'), html);
  assert.ok(!html.includes('role="img"'), html);
  const aria = /aria-label="([^"]*)"/.exec(html)?.[1] ?? '';
  assert.ok(aria.includes('day 15 of 31'), aria);
  assert.ok(aria.includes('PKR 1,000'), aria);
  assert.ok(aria.includes('115/130'), aria);
  assert.ok(aria.includes('PKR 2,000'), aria);
  // Grouping customer gintee par bhi.
  const big = renderMashirChartHtml({
    ...payload,
    customers: { active: 1115, total: 1300, newThisMonth: 0, leftThisMonth: 0 }
  });
  assert.ok(big.includes('>1,115/1,300<'), big);
});

/* ---------- preview har field + i18n fallback ---------- */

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

test('batch29 khooji: preview har bheja field, asOf samait', () => {
  const payload = buildBusinessMashirAggregate(sameDaysState(), {
    referenceDate: REF3,
    roadmap: [{ text: 'Wasooli pehle karein', done: true }],
    question: 'Baqaya kitna hai?'
  });
  const covered = mashirPreviewLines(payload).flatMap((line) => line.fields ?? []);
  const missing = leafPaths(payload).filter((leaf) => !covered.some(
    (field) => leaf === field || leaf.startsWith(`${field}.`)));
  assert.deepEqual(missing, [], `preview mein field ghayab: ${missing.join(', ')}`);
});

test('batch29 khooji: naye i18n keys EN+UR fallback dono mein', () => {
  const keys = [
    'bm_preview_as_of', 'bm_chart_month_progress', 'bm_chart_baqaya_parts',
    'bm_chart_customers_note', 'bm_chart_previous_full', 'bm_chart_same_days',
    'bm_chart_delta_amount', 'bm_chart_delta_percent',
    'bm_chart_delta_loss_to_profit', 'bm_chart_delta_profit_to_loss',
    'bm_chart_delta_previous_zero', 'bm_chart_delta_previous_negative',
    'bm_chart_delta_negative_current', 'bm_chart_delta_small_base',
    'bm_chart_negative_collection', 'bm_chart_marker_legend'
  ];
  assert.equal(keys.length, 16);
  for (const key of keys) {
    const en = mashirUiText(key, {}, 'en');
    const ur = mashirUiText(key, {}, 'ur');
    assert.notEqual(en, key, `${key} en fallback ghayab`);
    assert.notEqual(ur, key, `${key} ur fallback ghayab`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${key} ur Urdu script nahi: ${ur}`);
  }
});
