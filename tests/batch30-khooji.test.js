import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildBusinessMashirAggregate, buildMashirPrompt, mashirChartBars,
  mashirPreviewLines, mashirQuestionWarnings, mashirRoadmapDropReason,
  sanitizeMashirPayloadForSend
} from '../business-mashir.js';
import {
  renderMashirChartHtml, renderMashirPreviewLinesHtml, mashirUiText
} from '../business-mashir-ui.js';

// Pattern-fake data only — never a real customer, never a real key.
const REF = new Date(2026, 11, 15); // 15 Dec 2026, local
const barOf = (payload, id) => mashirChartBars(payload).find((bar) => bar.id === id);
const catOf = (payload, category) => barOf(payload, 'expenses')
  .categories.find((row) => row.category === category);
const cust = (id, payments, extra = {}) => ({
  id, archived: false,
  bills: [{ month: '2026-12', dueAmount: 1000, payments }],
  ...extra
});
function expenseRows(rows) {
  // rows: [category, totalAmount, date, entries]
  const expenses = [];
  for (const [category, total, date, entries] of rows) {
    for (let i = 0; i < entries; i += 1) {
      expenses.push({ category, amount: total / entries, date });
    }
  }
  return expenses;
}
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
function assertPreviewCovers(payload) {
  const covered = mashirPreviewLines(payload).flatMap((line) => line.fields ?? []);
  const missing = leafPaths(payload).filter((leaf) => !covered.some(
    (field) => leaf === field || leaf.startsWith(`${field}.`)));
  assert.deepEqual(missing, [], `preview mein field ghayab: ${missing.join(', ')}`);
}

/* ---------- 1: expense category delta ---------- */

function categoryDeltaState() {
  return {
    customers: [],
    expenses: expenseRows([
      ['Cable', 60000, '2026-11-02', 3],
      ['Electricity', 6000, '2026-11-03', 3],
      ['Cable', 30000, '2026-12-02', 3],
      ['Electricity', 15000, '2026-12-03', 3]
    ])
  };
}

test('batch30 khooji 1: byCategoryPrevious payload/preview/prompt, kahani exact', () => {
  const sent = buildBusinessMashirAggregate(categoryDeltaState(), { referenceDate: REF });
  // Kul 66,000 -> 45,000 ke peeche Cable 60,000->30,000 aur
  // Electricity 6,000->15,000 hai — ab dono taraf payload mein hai.
  assert.equal(sent.expenses.current, 45000);
  assert.equal(sent.expenses.previous, 66000);
  assert.deepEqual(sent.expenses.byCategoryCurrent,
    { Cable: 30000, Electricity: 15000 });
  assert.deepEqual(sent.expenses.byCategoryPrevious,
    { Cable: 60000, Electricity: 6000 });
  assert.equal(sent.expenses.byCategoryPreviousSuppressed, undefined);
  // Same-days bheje payload mein hai hi nahi.
  assert.equal(sent.localChart, undefined);
  assert.ok(!JSON.stringify(sent).includes('SameDays'));
  // Preview har naya leaf dikhata hai.
  assertPreviewCovers(sent);
  const preview = renderMashirPreviewLinesHtml(sent);
  assert.ok(preview.includes('Expense category previous month Cable: PKR 60,000'), preview);
  assert.ok(preview.includes('Expense category previous month Electricity: PKR 6,000'), preview);
  // Prompt tareef: jaari adhoora, pichhla poora, ghayab zero nahi.
  const prompt = buildMashirPrompt(sent);
  assert.ok(prompt.includes('expenses.byCategoryCurrent jaari mahinay ki categories hain'));
  assert.ok(prompt.includes('jaari mahina adhoora hai (sirf asOfDay din tak)'));
  assert.ok(prompt.includes('expenses.byCategoryPrevious pichhle poore mahinay ki categories hain'));
  assert.ok(prompt.includes('seedha girawat ya barhawa ka daawa na karein'));
  assert.ok(prompt.includes('byCategoryPrevious null ho to woh chhoti tadaad ki hifazat mein roka gaya hai, zero nahi hai'));
  assert.ok(prompt.includes('Koi category ek taraf ghayab ho to usay zero na samjhein'));
  assert.ok(prompt.includes('jis category ka number dono taraf na ho us ka farq ya percent na nikalein'));
  assert.ok(prompt.includes('"byCategoryPrevious":{"Cable":60000,"Electricity":6000}'));
});

test('batch30 khooji 1: kharcha bar + category satrein same-days bunyaad par', () => {
  const local = buildBusinessMashirAggregate(categoryDeltaState(), {
    referenceDate: REF, forLocalChart: true
  });
  assert.equal(local.localChart.expensesPreviousSameDays, 66000);
  assert.deepEqual(local.localChart.expenseCategoryPreviousSameDays,
    { Cable: 60000, Electricity: 6000 });
  // Sanitize pin barqarar: same-days prompt mein kabhi nahi.
  const clean = sanitizeMashirPayloadForSend(local);
  assert.equal(clean.localChart, undefined);
  assert.ok(!JSON.stringify(clean).includes('SameDays'));
  assert.ok(!buildMashirPrompt(local).includes('expenseCategoryPreviousSameDays'));
  assert.ok(!buildMashirPrompt({
    expenses: {
      current: 1, previousSameDays: 777,
      byCategoryPreviousSameDays: { Cable: 888 }
    }
  }).includes('777'));
  assert.ok(!buildMashirPrompt({
    expenses: { current: 1, byCategoryPreviousSameDays: { Cable: 888 } }
  }).includes('888'));

  const bars = mashirChartBars(local);
  assert.deepEqual(bars.map((bar) => bar.id),
    ['collection', 'baqaya', 'customers', 'expenses', 'munafa']);
  const expenses = barOf(local, 'expenses');
  assert.equal(expenses.value, 45000);
  assert.equal(expenses.previous, 66000);
  assert.equal(expenses.sameDaysPrevious, 66000);
  assert.equal(expenses.deltaBasis, 'sameDays');
  assert.equal(expenses.deltaAmount, -21000);
  assert.equal(expenses.deltaPercent, -31.8);
  // Scale mein kharcha previous bhi hai: 45,000/66,000.
  assert.equal(expenses.percent, 68.2);
  assert.equal(expenses.previousPercent, 100);

  const cable = catOf(local, 'Cable');
  assert.deepEqual(
    [cable.value, cable.sameDaysPrevious, cable.previous,
      cable.deltaAmount, cable.deltaPercent, cable.deltaBasis],
    [30000, 60000, 60000, -30000, -50, 'sameDays']);
  const electricity = catOf(local, 'Electricity');
  assert.deepEqual(
    [electricity.value, electricity.sameDaysPrevious, electricity.previous,
      electricity.deltaAmount, electricity.deltaPercent],
    [15000, 6000, 6000, 9000, 150]);

  const html = renderMashirChartHtml(local);
  assert.ok(html.includes('Expenses this month'), html);
  assert.ok(html.includes('bm-bar-fill--expenses bm-bar-fill--nonzero" style="width:68.2%"'), html);
  assert.ok(html.includes(
    'Cable: PKR 30,000 · previous month first 15 days PKR 60,000 '
    + '· difference -PKR 30,000 (-50%) · previous full month PKR 60,000'), html);
  assert.ok(html.includes(
    'Electricity: PKR 15,000 · previous month first 15 days PKR 6,000 '
    + '· difference +PKR 9,000 (+150%) · previous full month PKR 6,000'), html);
  assert.ok(html.includes('previous month first 15 days PKR 66,000 · difference -PKR 21,000 (-31.8%)'), html);
  assert.ok(html.includes('previous full month PKR 66,000'), html);
});

test('batch30 khooji 1: folded category delta nahi, residual dono shown tab delta', () => {
  // Pichhle Cable ek entry hai — Other mein milti hai, named nahi.
  const folded = buildBusinessMashirAggregate({
    customers: [],
    expenses: expenseRows([
      ['Cable', 60000, '2026-11-02', 1],
      ['Electricity', 6000, '2026-11-03', 3],
      ['Routers', 3000, '2026-11-04', 3],
      ['Cable', 30000, '2026-12-02', 3],
      ['Electricity', 15000, '2026-12-03', 3],
      ['Routers', 3000, '2026-12-04', 3]
    ])
  }, { referenceDate: REF, forLocalChart: true });
  assert.deepEqual(folded.expenses.byCategoryPrevious,
    { Electricity: 6000, 'Other expenses': 63000 });
  const cable = catOf(folded, 'Cable');
  assert.equal(cable.currentShown, true);
  assert.equal(cable.previousShown, false);
  assert.equal(cable.sameDaysShown, false);
  // Delta nahi — subtraction se folded 60,000 na khulay.
  assert.equal(cable.deltaAmount, null);
  assert.equal(cable.deltaPercent, null);
  const other = catOf(folded, 'Other expenses');
  assert.equal(other.currentShown, false);
  assert.equal(other.previousShown, true);
  assert.equal(other.deltaAmount, null);
  const html = renderMashirChartHtml(folded);
  const cableLine = html.split('<div class="bm-note" dir="auto">')
    .find((part) => part.startsWith('Cable:')) ?? '';
  assert.ok(cableLine.includes('previous not shown separately'), cableLine);
  assert.ok(!cableLine.includes('difference'), cableLine);
  assert.ok(!cableLine.includes('60,000'), cableLine);

  // Residual dono taraf shown ho to delta banta hai.
  const residual = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      ...expenseRows([
        ['Cable', 30000, '2026-12-02', 3],
        ['Cable', 60000, '2026-11-02', 3]
      ]),
      { category: 'PatternFakeCatA', amount: 1000, date: '2026-12-03' },
      { category: 'PatternFakeCatB', amount: 1000, date: '2026-12-03' },
      { category: 'PatternFakeCatC', amount: 1000, date: '2026-12-03' },
      { category: 'PatternFakeCatA', amount: 2000, date: '2026-11-03' },
      { category: 'PatternFakeCatB', amount: 2000, date: '2026-11-03' },
      { category: 'PatternFakeCatC', amount: 2000, date: '2026-11-03' }
    ]
  }, { referenceDate: REF, forLocalChart: true });
  assert.equal(residual.expenses.byCategoryCurrent['Other expenses'], 3000);
  assert.equal(residual.expenses.byCategoryPrevious['Other expenses'], 6000);
  const otherRow = catOf(residual, 'Other expenses');
  assert.deepEqual(
    [otherRow.value, otherRow.sameDaysPrevious, otherRow.deltaAmount,
      otherRow.deltaPercent],
    [3000, 6000, -3000, -50]);
  const wire = JSON.stringify(residual) + buildMashirPrompt(residual)
    + renderMashirChartHtml(residual) + renderMashirPreviewLinesHtml(residual);
  assert.ok(!wire.includes('PatternFakeCat'), 'unknown category naam khul gaya');
});

test('batch30 khooji 1: Salary 2+ exempt jaari, ek shakhs pichhla force-fold', () => {
  const local = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Salary — PatternFakeA', amount: 10000, date: '2026-12-02' },
      { category: 'Salary — PatternFakeB', amount: 10000, date: '2026-12-02' },
      ...expenseRows([['Cable', 30000, '2026-12-03', 3]]),
      { category: 'Salary — PatternFakeA', amount: 18000, date: '2026-11-02' },
      ...expenseRows([['Cable', 60000, '2026-11-03', 3]])
    ]
  }, { referenceDate: REF, forLocalChart: true });
  assert.equal(local.expenses.byCategoryCurrent.Salary, 20000);
  // Ek shakhs ki pichhli salary Other mein mili, Salary naam se nahi.
  assert.deepEqual(local.expenses.byCategoryPrevious, { 'Other expenses': 78000 });
  const salary = catOf(local, 'Salary');
  assert.equal(salary.currentShown, true);
  assert.equal(salary.previousShown, false);
  assert.equal(salary.deltaAmount, null);
  const wire = JSON.stringify(local) + buildMashirPrompt(local)
    + renderMashirChartHtml(local) + renderMashirPreviewLinesHtml(local);
  assert.ok(!wire.includes('PatternFake'), 'salary naam khul gaya');
});

test('batch30 khooji 1: pichhla breakdown na banay to null + suppressed, preview held', () => {
  const sent = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      ...expenseRows([['Cable', 30000, '2026-12-02', 3]]),
      { category: 'Salary — PatternFakeA', amount: 18000, date: '2026-11-02' }
    ]
  }, { referenceDate: REF });
  assert.equal(sent.expenses.byCategoryPrevious, null);
  assert.equal(sent.expenses.byCategoryPreviousSuppressed, true);
  assertPreviewCovers(sent);
  const line = mashirPreviewLines(sent)
    .find((row) => row.id === 'expenseCategoryPrevious');
  assert.deepEqual(line.fields,
    ['expenses.byCategoryPrevious', 'expenses.byCategoryPreviousSuppressed']);
  const held = mashirPreviewLines(sent).find((row) => row.id === 'heldBack');
  assert.equal(held.detail.categoryPreviousSuppressed, true);
  assert.ok(renderMashirPreviewLinesHtml(sent).includes(
    'Previous month expense category breakdown held back (small count).'));
  const wire = JSON.stringify(sent) + buildMashirPrompt(sent);
  assert.ok(!wire.includes('PatternFake'), 'salary naam khul gaya');
  assert.ok(!wire.includes('18000'), 'ek shakhs ki tankhwah khul gayi');

  // Same-days breakdown roka gaya ho to delta nahi, magar poora
  // previous note phir bhi dikhta hai.
  const local = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Salary — PatternFakeA', amount: 18000, date: '2026-11-02' },
      ...expenseRows([
        ['Cable', 60000, '2026-11-20', 3],
        ['Electricity', 6000, '2026-11-20', 3],
        ['Cable', 30000, '2026-12-02', 3],
        ['Electricity', 15000, '2026-12-03', 3]
      ])
    ]
  }, { referenceDate: REF, forLocalChart: true });
  assert.equal(local.localChart.expenseCategoryPreviousSameDays, null);
  assert.equal(local.localChart.expenseCategoryPreviousSameDaysSuppressed, true);
  assert.equal(local.expenses.byCategoryPrevious.Cable, 60000);
  const cable = catOf(local, 'Cable');
  assert.equal(cable.previousShown, true);
  assert.equal(cable.deltaAmount, null);
  const html = renderMashirChartHtml(local);
  const cableLine = html.split('<div class="bm-note" dir="auto">')
    .find((part) => part.startsWith('Cable:')) ?? '';
  assert.ok(cableLine.includes('previous full month PKR 60,000'), cableLine);
  assert.ok(!cableLine.includes('difference'), cableLine);
});

test('batch30 khooji 1: category percent Batch29 qaiday, haath payload previous bunyaad', () => {
  const payload = {
    currentMonth: '2026-12', asOfDay: 15, daysInMonth: 31,
    collection: { current: 0, previous: 0 },
    baqi: { current: 0, previous: 0, total: 0 },
    customers: { active: 0, total: 0 },
    munafa: { current: 0, previous: 0 },
    expenses: {
      current: 5000, previous: 4000,
      byCategoryCurrent: {
        Cable: 5000, Electricity: 100100, Routers: -500, ONU: 1000
      },
      byCategoryPrevious: {
        Cable: 0, Electricity: 100, Routers: 1000, ONU: -200
      }
    }
  };
  // Same-days na mile to bunyaad poora previous, deltaBasis saaf.
  assert.equal(barOf(payload, 'expenses').deltaBasis, 'previousMonth');
  const cable = catOf(payload, 'Cable');
  assert.deepEqual([cable.deltaAmount, cable.deltaPercent, cable.deltaNote],
    [5000, null, 'previousZero']);
  const electricity = catOf(payload, 'Electricity');
  assert.deepEqual(
    [electricity.deltaAmount, electricity.deltaPercent, electricity.deltaNote],
    [100000, null, 'smallBase']);
  const routers = catOf(payload, 'Routers');
  assert.deepEqual([routers.deltaAmount, routers.deltaPercent, routers.deltaNote],
    [-1500, null, 'negativeCurrent']);
  const onu = catOf(payload, 'ONU');
  assert.deepEqual([onu.deltaAmount, onu.deltaPercent, onu.deltaNote],
    [1200, null, 'previousNegative']);
  const html = renderMashirChartHtml(payload);
  assert.ok(html.includes('previous was zero — percent not shown'), html);
  assert.ok(html.includes('previous base too small — percent not shown'), html);
  assert.ok(html.includes('this month is negative — percent not shown'), html);
  assert.ok(html.includes('previous was negative — percent not shown'), html);
  assert.ok(!html.includes('100,000%'), html);
});

/* ---------- 2: naam warning darmiyani known cheez ---------- */

test('batch30 khooji 2: darmiyani baqaya/bill/collection/wasooli par naam warning', () => {
  for (const question of [
    'patternfake baqaya kitna hai',
    'patternfake bill kab dega',
    'احمد بل کب دے گا',
    'patternfake collection kitni deta hai',
    'patternfake wasooli kab karega',
    'patternfake bill nahi dega',
    'Patternfake baqaya kitna hai?',
    'احمد بقایا کتنا ہے',
    'احمد وصولی کب کرے گا',
    'احمد بل دے گا',
    'احمد دے گا'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), ['name'], question);
  }
  // Roadmap step bhi isi rok par hai; sawal par warning hi hai,
  // sakht rok nahi — preview mein dobara confirm mangta hai.
  assert.equal(mashirRoadmapDropReason('patternfake baqaya kitna hai'), 'name');
  assert.equal(mashirRoadmapDropReason('احمد بل کب دے گا'), 'name');
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    { referenceDate: REF, question: 'patternfake baqaya kitna hai?' });
  assert.equal(payload.question, 'patternfake baqaya kitna hai?');
  assert.deepEqual(payload.questionWarnings, ['name']);
});

test('batch30 khooji 2: aam sawal darmiyani cheez ke saath baghair warning', () => {
  for (const question of [
    'baqaya kitna hai',
    'collection kitni hui',
    'وصولی کتنی ہوئی',
    'mera baqaya kitna hai',
    'kul baqaya kitna hai',
    'customer bill kab dega',
    'گاہک بل کب دے گا',
    'میرا بقایا کتنا ہے',
    'بقایا کتنا ہے',
    'mahinay ka kharcha kitna hai',
    'wasooli kab hogi?',
    // دیں hukm hai, shakhs-fe'l nahi — aam qadam mehfooz hai.
    'بقایا پر توجہ دیں تو وصولی کیسے بڑھے؟'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), [], question);
  }
});

/* ---------- 3: collection canonical ---------- */

test('batch30 khooji 3: slash/Urdu tareekh aur comma raqam collection baqi barabar', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      cust('c-a', [{ id: 'p1', amount: 1000, date: '2026/12/02' }]),
      cust('c-b', [{ id: 'p2', amount: '1,000', date: '2026-12-02' }]),
      cust('c-c', [{ id: 'p3', amount: '۱۰۰۰', date: '۲۰۲۶-۱۲-۰۲' }])
    ],
    expenses: []
  }, { referenceDate: REF });
  // Pehle collection 0 aur baqi 0 ka tazad tha; ab dono 3,000/0 sach.
  assert.equal(payload.collection.current, 3000);
  assert.equal(payload.baqi.current, 0);
  assert.equal(payload.baqi.total, 0);

  // Pichhle mahine slash tareekh same-days mein bhi gintii hai.
  const local = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => ({
      id: `c-prev-${i}`, archived: false,
      bills: [{
        month: '2026-11', dueAmount: 1000,
        payments: [{ id: `p-prev-${i}`, amount: 1000, date: '2026/11/02' }]
      }]
    })),
    expenses: []
  }, { referenceDate: REF, forLocalChart: true });
  assert.equal(local.collection.previous, 3000);
  assert.equal(local.localChart.collectionPreviousSameDays, 3000);

  // Feb31 andazay se February mein nahi jati.
  const feb = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => ({
      id: `c-feb-${i}`, archived: false,
      bills: [{
        month: '2026-02', dueAmount: 1000,
        payments: [{ id: `p-feb-${i}`, amount: 1000, date: '2026-02-31' }]
      }]
    })),
    expenses: []
  }, { referenceDate: new Date(2026, 2, 15) });
  assert.equal(feb.collection.previous, 0);
  const impossible = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => cust(`c-imp-${i}`,
      [{ id: `p-imp-${i}`, amount: 1000, date: '2026-12-32' }])),
    expenses: []
  }, { referenceDate: REF });
  assert.equal(impossible.collection.current, 0);
});

test('batch30 khooji 3: copy tareekh/rakam/id har shakl ek dafa, alag raqam asal', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      {
        id: 'c-copy', archived: false,
        bills: [
          {
            month: '2026-12', dueAmount: 3000,
            payments: [{ id: ' p1 ', amount: '1000.00', date: '2026-12-2' }]
          },
          {
            month: '2026-11', dueAmount: 3000,
            payments: [{ id: 'p1', amount: 1000, date: '2026-12-02' }]
          }
        ]
      },
      cust('c-other', [{ id: 'p9', amount: 2000, date: '2026-12-03' }], {
        bills: [{
          month: '2026-12', dueAmount: 2000,
          payments: [{ id: 'p9', amount: 2000, date: '2026-12-03' }]
        }]
      })
    ],
    expenses: []
  }, { referenceDate: REF });
  // Pehle 4,000 tha, asal 3,000 hai (copy ek dafa + 2,000).
  assert.equal(payload.collection.current, 3000);

  // Adad wali id aur string id wali copy bhi ek dafa.
  const numericId = buildBusinessMashirAggregate({
    customers: [
      {
        id: 'c-num', archived: false,
        bills: [
          {
            month: '2026-12', dueAmount: 3000,
            payments: [{ id: 7, amount: 1000, date: '2026-12-02' }]
          },
          {
            month: '2026-11', dueAmount: 3000,
            payments: [{ id: '7', amount: '1,000', date: '2026/12/02' }]
          }
        ]
      },
      cust('c-n1', [{ id: 'pn1', amount: 2000, date: '2026-12-03' }]),
      cust('c-n2', [{ id: 'pn2', amount: 2000, date: '2026-12-03' }])
    ],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(numericId.collection.current, 5000);

  // Wahi id alag raqam asal adaigi hai, sab gintii hai.
  const distinct = buildBusinessMashirAggregate({
    customers: [
      cust('c-d1', [
        { id: 'p1', amount: 1000, date: '2026-12-02' },
        { id: 'p1', amount: 1500, date: '2026-12-02' }
      ]),
      cust('c-d2', [{ id: 'p2', amount: 1000, date: '2026-12-03' }]),
      cust('c-d3', [{ id: 'p3', amount: 1000, date: '2026-12-03' }])
    ],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(distinct.collection.current, 4500);
});

/* ---------- 4: archived + kharcha canonical ---------- */

test('batch30 khooji 4: archived false zinda, har jagah canonical pehchan', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      cust('c-a', []), cust('c-b', []),
      cust('c-c', [], { archived: 'false' })
    ],
    expenses: []
  }, { referenceDate: REF });
  // Pehle active 2/3 aur baqi 2,000/3,000 tha.
  assert.deepEqual(payload.customers,
    { total: 3, active: 3, archived: 0, newThisMonth: 0, leftThisMonth: 0 });
  assert.equal(payload.baqi.current, 3000);

  for (const value of ['false', '0', 0, false, '']) {
    const alive = buildBusinessMashirAggregate(
      { customers: [{ id: 'c-x', archived: value, bills: [] }], expenses: [] },
      { referenceDate: REF });
    assert.deepEqual([alive.customers.active, alive.customers.archived], [1, 0],
      `archived=${JSON.stringify(value)} zinda hona chahiye`);
  }
  for (const value of [true, 1, 'true', '1', 'yes', ' YES ']) {
    const gone = buildBusinessMashirAggregate(
      { customers: [{ id: 'c-x', archived: value, bills: [] }], expenses: [] },
      { referenceDate: REF });
    assert.deepEqual([gone.customers.active, gone.customers.archived], [0, 1],
      `archived=${JSON.stringify(value)} band hona chahiye`);
  }

  // Billed/baqi/manual/installation/churn sab ek hi pehchan par.
  const shape = (archived) => [0, 1, 2].map((i) => ({
    id: `c-shape-${i}`, archived, archivedAt: '2026-12-10',
    connectionFee: 8000, connectionFeeCollected: 3000,
    manualBaqaya: [{ id: `MBQ-30${i}`, amount: 200, date: '2026-12-01' }],
    bills: [{ month: '2026-12', dueAmount: 1000, payments: [] }]
  }));
  const alive = buildBusinessMashirAggregate(
    { customers: shape('false'), expenses: [] }, { referenceDate: REF });
  assert.equal(alive.customers.active, 3);
  assert.equal(alive.customers.leftThisMonth, 0);
  assert.equal(alive.billed.current, 3000);
  assert.equal(alive.baqi.current, 3000);
  assert.equal(alive.baqi.total, 3600);
  assert.equal(alive.otherDues.manualBaqaya, 600);
  assert.equal(alive.otherDues.installationFeePendingRecorded, 15000);

  const gone = buildBusinessMashirAggregate(
    { customers: shape('yes'), expenses: [] }, { referenceDate: REF });
  assert.equal(gone.customers.archived, 3);
  assert.equal(gone.customers.leftThisMonth, 3);
  assert.equal(gone.billed.current, 0);
  assert.equal(gone.baqi.current, 0);
  assert.equal(gone.otherDues.manualBaqaya, 0);
  assert.equal(gone.otherDues.installationFeePendingRecorded, 0);
});

test('batch30 khooji 4: kharcha raqam canonical, tareekh dashboard qaiday par', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [],
    expenses: [
      { category: 'Cable', amount: '60,000', date: '2026-12-02' },
      { category: 'Cable', amount: 100, date: '2026-12-02' },
      { category: 'Cable', amount: 100, date: '2026-12-03' },
      { category: 'Electricity', amount: '۱۰۰۰', date: '2026-12-02' },
      // Kharcha tareekh dashboard qaiday (mahina slice) se aagay
      // nahi badli: slash tareekh wala kharcha nahi gintaa.
      { category: 'Cable', amount: 99999, date: '2026/12/02' },
      { category: 'Cable', amount: '10,000', date: '2026-11-02' },
      { category: 'Cable', amount: '10,000', date: '2026-11-03' },
      { category: 'Cable', amount: '10,000', date: '2026-11-04' }
    ]
  }, { referenceDate: REF });
  // Pehle expenses 200 tha, asal 61,200 hai.
  assert.equal(payload.expenses.current, 61200);
  assert.equal(payload.expenses.previous, 30000);
  assert.deepEqual(payload.expenses.byCategoryPrevious, { Cable: 30000 });
});

/* ---------- i18n fallback + 360px RTL satar ---------- */

test('batch30 khooji: naye i18n keys EN+UR fallback, category satar 360px mehfooz', () => {
  const keys = [
    'bm_chart_expenses', 'bm_chart_negative_expenses', 'bm_chart_category',
    'bm_chart_category_not_shown', 'bm_chart_category_previous_not_shown',
    'bm_preview_expense_category_previous',
    'bm_preview_expense_category_previous_empty',
    'bm_preview_expense_category_previous_suppressed'
  ];
  assert.equal(keys.length, 8);
  for (const key of keys) {
    const en = mashirUiText(key, {}, 'en');
    const ur = mashirUiText(key, {}, 'ur');
    assert.notEqual(en, key, `${key} en fallback ghayab`);
    assert.notEqual(ur, key, `${key} ur fallback ghayab`);
    assert.ok(/[\u0600-\u06FF]/.test(ur), `${key} ur Urdu script nahi: ${ur}`);
  }
  // Category satar bm-note + dir auto hai; CSS overflow-wrap
  // anywhere hai, is liye 360px Urdu RTL par lafz kata/chhupa/
  // overlap nahi hota (bar value wala nowrap yahan nahi hai).
  const local = buildBusinessMashirAggregate(categoryDeltaState(), {
    referenceDate: REF, forLocalChart: true
  });
  const html = renderMashirChartHtml(local);
  assert.ok(html.includes('<div class="bm-note" dir="auto">Cable:'), html);
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.ok(/\.bm-note[^{]*\{[^}]*overflow-wrap: anywhere;/.test(css));
  assert.ok(/@media \(max-width: 380px\) \{ \.bm-bar-row/.test(css));
});
