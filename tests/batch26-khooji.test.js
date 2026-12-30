import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBusinessMashirAggregate, buildMashirPrompt, mashirHukmLanguage,
  mashirQuestionWarnings, mashirRoadmapDropReason, parseMashirAdvice
} from '../business-mashir.js';
import { calculateDashboard } from '../core.js';

// Pattern-fake data only — never a real customer, never a real key.
const REF = new Date(2026, 11, 15); // 15 Dec 2026, local
const REF_JAN = new Date(2026, 0, 15); // 15 Jan 2026, local
const cust = (id, bills, extra = {}) => ({ id, archived: false, bills, ...extra });
const bill = (month, dueAmount, payments = [], extra = {}) => ({
  month, dueAmount, payments, ...extra
});

/* ---------- 1: duplicate record ek hi contributor ---------- */

test('batch26 khooji 1: ek id do record headline 4000 nahi khulta', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      cust('dup-1', [bill('2026-12', 2000)]),
      cust('dup-1', [bill('2026-12', 2000)])
    ],
    expenses: []
  }, { referenceDate: REF });
  // Rakam jama dashboard wali hi hai (andar 4000), magar ek shakhs
  // ki raqam headline mein exact nahi jati.
  assert.equal(payload.baqi.current, null);
  assert.equal(payload.baqi.total, null);
  assert.equal(payload.billed.current, null);
  assert.equal(payload.collectionRatePercent, null);
  assert.equal(payload.currentMonthSettlementPercent, null);
  assert.equal(payload.baqayaAge.currentMonth.amount, null);
  assert.equal(payload.baqayaAge.otherAge.amount, null);
  for (const field of ['baqi.current', 'baqi.total', 'billed.current']) {
    assert.ok(payload.headlineSuppressed.includes(field), `suppressed missing: ${field}`);
  }
  assert.ok(!JSON.stringify(payload).includes('4000'), 'ek shakhs ki raqam khul gayi');
});

test('batch26 khooji 1: id shaklein normalized, alag id alag contributor', () => {
  // Case/space aur adad wali id ki shaklein ek hi shakhs hain.
  for (const ids of [[' DUP-1 ', 'dup-1'], [1, '001']]) {
    const payload = buildBusinessMashirAggregate({
      customers: ids.map((id) => cust(id, [bill('2026-12', 2000)])),
      expenses: []
    }, { referenceDate: REF });
    assert.equal(payload.baqi.current, null, `ids: ${ids}`);
    assert.equal(payload.baqi.total, null, `ids: ${ids}`);
  }
  // Alag id walay do customer do contributor hain — headline chalta hai.
  const two = buildBusinessMashirAggregate({
    customers: [
      cust('cust-a', [bill('2026-12', 2000)]),
      cust('cust-b', [bill('2026-12', 2000)])
    ],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(two.baqi.current, 4000);
  assert.equal(two.baqi.total, 4000);
  assert.equal(two.billed.current, 4000);
  // Id na ho to har record apna contributor (index token).
  const noId = buildBusinessMashirAggregate({
    customers: [
      { archived: false, bills: [bill('2026-12', 2000)] },
      { archived: false, bills: [bill('2026-12', 2000)] }
    ],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(noId.baqi.current, 4000);
});

test('batch26 khooji 1: duplicate record collection/manual/install bhi ek contributor', () => {
  const paid = (id, paymentId) => cust(id, [bill('2026-12', 2000, [
    { id: paymentId, amount: 2000, date: '2026-12-05' }
  ])]);
  const payload = buildBusinessMashirAggregate({
    customers: [paid('dup-1', 'pay-a'), paid('dup-1', 'pay-b')],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(payload.collection.current, null);
  assert.equal(payload.munafa.current, null);
  assert.deepEqual(payload.collectionBreakdown.current, {
    billCash: null, ticketCharges: null, addonCharges: null, manualBaqayaSettled: null
  });
  assert.ok(!JSON.stringify(payload).includes('4000'));

  const manual = buildBusinessMashirAggregate({
    customers: [0, 1].map(() => cust('dup-1', [], {
      manualBaqaya: [{ id: 'MBQ-1', amount: 1500, date: '2026-12-01' }],
      connectionFee: 8000, connectionFeeCollected: 3000
    })),
    expenses: []
  }, { referenceDate: REF });
  assert.equal(manual.otherDues.manualBaqaya, null);
  assert.equal(manual.otherDues.installationFeePendingRecorded, null);
  assert.equal(manual.baqi.total, null);
});

/* ---------- 2: naam warning ne/par/wala + Urdu ---------- */

test('batch26 khooji 2: ne/par/wala aur نے/پر/والا naam warning', () => {
  for (const question of [
    'patternfake ne baqaya nahi diya',
    'patternfake par baqaya hai',
    'patternfake wala customer',
    'patternfake walay customer',
    'Patternfake ne baqaya nahi diya?',
    'Patternfake wala customer kya karoon?',
    'احمد نے بقایا نہیں دیا',
    'احمد پر بقایا ہے',
    'احمد والا گاہک',
    'احمد والے گاہک'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), ['name'], question);
  }
  // Roadmap step aur purana mashwara bhi isi rok par hain.
  assert.equal(mashirRoadmapDropReason('patternfake ne baqaya nahi diya'), 'name');
  assert.equal(mashirRoadmapDropReason('احمد والا گاہک دیکھیں'), 'name');
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] },
    {
      referenceDate: REF,
      roadmap: [{ text: 'patternfake par baqaya hai', done: false }],
      previousAdvice: { date: '2026-12-14', mashwara: 'احمد نے بقایا نہیں دیا', qadam: 'Q' }
    }
  );
  assert.deepEqual(payload.roadmap.steps, []);
  assert.deepEqual(payload.roadmapDropped, { name: 1 });
  assert.equal(payload.previousAdvice, undefined);
});

test('batch26 khooji 2: aam sawal ne/par/wala ke saath baghair warning', () => {
  for (const question of [
    'customer ne baqaya nahi diya to kya karoon?',
    'baqaya par tawajjo dein to collection kaise barhay?',
    'customer wala package kaise behtar ho?',
    'main ne wasooli ki, ab agla qadam kya ho?',
    'logon ne package kyun chhora?',
    'team ne wasooli par kitna kaam kiya?',
    'mahinay par kharcha kitna aata hai?',
    'collection par zor dein ya naye customer par?',
    'naye customer barhanay aur chhornay walay kam karnay ke liye kya karoon?',
    'purana wala package band karna chahiye ya nahi?',
    'گاہک نے بقایا نہیں دیا تو کیا کروں؟',
    'بقایا پر توجہ دیں تو وصولی کیسے بڑھے؟',
    'میں نے وصولی کی، اب اگلا قدم کیا ہو؟',
    'لوگوں نے پیکیج کیوں چھوڑا؟',
    'مہینے پر خرچہ کتنا آتا ہے؟',
    'پرانا والا پیکیج کیسا ہے؟'
  ]) {
    assert.deepEqual(mashirQuestionWarnings(question), [], question);
  }
});

/* ---------- 3a: unlinked negative collection nahi ghatata ---------- */

test('batch26 khooji 3a: unlinked negative bahar, linked reversal net', () => {
  const base = (extraPayment) => ({
    customers: [
      cust('cust-a', [bill('2026-12', 2000, [
        { id: 'pay-1', amount: 2000, date: '2026-12-05' }
      ])]),
      cust('cust-b', [bill('2026-12', 2000, [
        { id: 'pay-2', amount: 2000, date: '2026-12-06' },
        extraPayment
      ])])
    ],
    expenses: []
  });
  // Baghair link -500 kharab satar hai: dashboard 4000, Khooji bhi 4000.
  const unlinkedState = base({ id: 'pay-3', amount: -500, date: '2026-12-07' });
  const unlinked = buildBusinessMashirAggregate(unlinkedState, { referenceDate: REF });
  assert.equal(unlinked.collection.current, 4000);
  assert.equal(unlinked.collectionBreakdown.current.billCash, 4000);
  assert.equal(unlinked.munafa.current, 4000);
  // String shakl wali negative satar bhi bahar hai.
  const stringNegative = buildBusinessMashirAggregate(
    base({ id: 'pay-3', amount: '-500', date: '2026-12-07' }), { referenceDate: REF });
  assert.equal(stringNegative.collection.current, 4000);
  // Asal linked reversal net rehta hai: 4000 - 500 = 3500.
  const linked = buildBusinessMashirAggregate(base({
    id: 'pay-3', amount: -500, date: '2026-12-07',
    reversalLink: { reversesPaymentId: 'pay-2', date: '2026-12-07' }
  }), { referenceDate: REF });
  assert.equal(linked.collection.current, 3500);
  assert.equal(linked.collectionBreakdown.current.billCash, 3500);
  assert.ok(buildMashirPrompt(linked)
    .includes('baghair reversal-link negative satar collection mein shamil nahi'));
});

/* ---------- 3b: canonical mahina ---------- */

test('batch26 khooji 3b: 2026-1 canonical mahina gintaa hai', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => cust(`cust-${i}`, [bill('2026-1', 2000)])),
    expenses: []
  }, { referenceDate: REF_JAN });
  assert.equal(payload.billed.current, 6000);
  assert.equal(payload.baqi.current, 6000);
  assert.equal(payload.baqi.total, 6000);
  assert.deepEqual(payload.currentMonthBills, { paid: 0, partial: 0, unpaid: 3 });
  assert.deepEqual(payload.baqayaAge.currentMonth, { bills: 3, amount: 6000 });
});

test('batch26 khooji 3b: canonical duplicate ek dafa, namumkin mahina bahar', () => {
  // '2026-1' + '2026-01' ek hi mahina hai — dugna nahi gintaa.
  const dup = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => cust(`cust-${i}`, [
      bill('2026-1', 2000), bill('2026-01', 2000)
    ])),
    expenses: []
  }, { referenceDate: REF_JAN });
  assert.equal(dup.billed.current, 6000);
  assert.equal(dup.baqi.current, 6000);
  assert.deepEqual(dup.currentMonthBills, { paid: 0, partial: 0, unpaid: 3 });
  assert.deepEqual(dup.baqayaAge.currentMonth, { bills: 3, amount: 6000 });
  // Slash aur Urdu-digit shaklein bhi wahi mahina hain.
  const shapes = buildBusinessMashirAggregate({
    customers: [
      cust('cust-a', [bill('2026/1', 2000)]),
      cust('cust-b', [bill('۲۰۲۶-۱', 2000)]),
      cust('cust-c', [bill('2026-01', 2000)])
    ],
    expenses: []
  }, { referenceDate: REF_JAN });
  assert.equal(shapes.baqi.current, 6000);
  // Namumkin mahina (2026-13) andazay se kisi mahinay mein nahi jata.
  const impossible = buildBusinessMashirAggregate({
    customers: [0, 1, 2].map((i) => cust(`cust-${i}`, [bill('2026-13', 2000)])),
    expenses: []
  }, { referenceDate: REF_JAN });
  assert.equal(impossible.billed.current, 0);
  assert.equal(impossible.baqi.current, 0);
  assert.equal(impossible.baqi.total, 0);
  assert.deepEqual(impossible.currentMonthBills, { paid: 0, partial: 0, unpaid: 0 });
});

/* ---------- 3c: future bill alag bucket ---------- */

test('batch26 khooji 3c: future bill futureMonth bucket mein, current mein nahi', () => {
  const state = {
    customers: [
      ...[0, 1, 2].map((i) => cust(`cust-${i}`, [bill('2026-12', 1000)])),
      ...[0, 1, 2].map((i) => cust(`future-${i}`, [bill('2027-01', 1000)]))
    ],
    expenses: []
  };
  const payload = buildBusinessMashirAggregate(state, { referenceDate: REF });
  assert.deepEqual(payload.baqayaAge.currentMonth, { bills: 3, amount: 3000 });
  assert.deepEqual(payload.baqayaAge.futureMonth, { bills: 3, amount: 3000 });
  assert.equal(payload.baqi.current, 3000);
  // Future baqaya baqi.total mein hai — dashboard total barabar.
  assert.equal(payload.baqi.total, 6000);
  assert.equal(payload.baqi.total, calculateDashboard(state, REF).totalDue);
  assert.ok(buildMashirPrompt(payload)
    .includes('baqayaAge.futureMonth aanay walay mahinay ke bill hain'));
});

test('batch26 khooji 3c: ek future customer ki raqam bucket/total se nahi khulti', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      ...[0, 1, 2].map((i) => cust(`cust-${i}`, [bill('2026-12', 1000)])),
      cust('future-0', [bill('2027-01', 7777)])
    ],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(payload.baqayaAge.futureMonth.amount, null);
  assert.equal(payload.baqayaAge.otherAge.amount, null);
  assert.equal(payload.baqi.total, null);
  assert.equal(payload.baqi.current, 3000);
  assert.ok(!JSON.stringify(payload).includes('7777'));
});

/* ---------- 3d: unpriced bill sirf gintee ---------- */

test('batch26 khooji 3d: unpricedBills gintee, settlement priced hadd saaf', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      cust('cust-a', [bill('2026-12', 1000, [
        { id: 'pay-1', amount: 1000, date: '2026-12-05' }
      ])]),
      cust('cust-b', [bill('2026-12', 1000, [
        { id: 'pay-2', amount: 1000, date: '2026-12-05' }
      ])]),
      cust('cust-c', [bill('2026-12', null)])
    ],
    expenses: []
  }, { referenceDate: REF });
  // Settlement 100% hai magar sirf priced billon par — unpriced
  // gintee saath jati hai, us ki koi raqam payload mein nahi.
  assert.equal(payload.currentMonthSettlementPercent, 100);
  assert.equal(payload.unpricedBills, 1);
  assert.deepEqual(payload.currentMonthBills, { paid: 2, partial: 0, unpaid: 0 });
  assert.equal(payload.billed.current, 2000);
  const prompt = buildMashirPrompt(payload);
  assert.ok(prompt.includes('sirf is mahinay ke priced billon par'));
  assert.ok(prompt.includes('unpricedBills is mahinay ke baghair-qeemat billon ki sirf gintee hai'));
  assert.ok(prompt.includes('"unpricedBills":1'));
});

test('batch26 khooji 3d: unpriced gintee sirf is mahina, archived/zero-priced bahar', () => {
  const payload = buildBusinessMashirAggregate({
    customers: [
      cust('cust-a', [bill('2026-11', null)]), // pichhla mahina
      cust('cust-b', [bill('2026-12', null)], { archived: true }),
      cust('cust-c', [bill('2026-12', 0, [], { isZeroPriced: true })]),
      cust('cust-d', [bill('2026-12', '')])
    ],
    expenses: []
  }, { referenceDate: REF });
  assert.equal(payload.unpricedBills, 1);
  assert.deepEqual(payload.currentMonthBills, { paid: 1, partial: 0, unpaid: 0 });
  // Koi unpriced na ho to gintee 0 saaf jati hai.
  const none = buildBusinessMashirAggregate(
    { customers: [], expenses: [] }, { referenceDate: REF });
  assert.equal(none.unpricedBills, 0);
  assert.deepEqual(none.baqayaAge.futureMonth, { bills: 0, amount: 0 });
});

/* ---------- 4: hukm zabaan Roman shaklein ---------- */

test('batch26 khooji 4: qeemat barhana / connection band karna hukm hai', () => {
  for (const text of [
    'Qeemat barhana behtar hai',
    'Qeemat barhanay ka sochna chahiye',
    'Qeemat ghataana behtar hai',
    'Qeemat ghatana chahiye',
    'Connection band karna chahiye',
    'Customer ka connection kaat karna chahiye',
    'Connection nikaal karne ka sochain',
    'Connection band karein',
    'قیمت بڑھانا بہتر ہے',
    'کنکشن بند کرنا چاہیے'
  ]) {
    assert.equal(mashirHukmLanguage(text), true, text);
  }
});

test('batch26 khooji 4: aam qadam hukm nahi, jawab mein save hota hai', () => {
  for (const text of [
    'wasooli pehle karein',
    'kharcha kam karna chahiye',
    'qeemat par sochna chahiye',
    'customer ko yaad dehani karein',
    'وصولی پہلے کریں',
    'خرچہ کم کرنا چاہیے'
  ]) {
    assert.equal(mashirHukmLanguage(text), false, text);
  }
  const payload = buildBusinessMashirAggregate(
    { customers: [], expenses: [] }, { referenceDate: REF });
  const advice = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔ Qeemat barhana behtar hai۔',
    qadam: 'Connection band karna chahiye',
    number: '',
    steps: ['wasooli pehle karein', 'Connection band karna chahiye']
  }), payload);
  assert.equal(advice.mashwara, 'وصولی پہلے رکھیں۔');
  assert.equal(advice.qadam, '');
  assert.deepEqual(advice.steps, ['wasooli pehle karein']);
  assert.ok(advice.dropped.includes('hukm'));
  // Aam qadam wali satar poori bachti hai.
  const clean = parseMashirAdvice(JSON.stringify({
    mashwara: 'وصولی پہلے رکھیں۔', qadam: 'kharcha kam karna chahiye',
    number: '', steps: []
  }), payload);
  assert.equal(clean.qadam, 'kharcha kam karna chahiye');
});
