// Batch29 Dashboard (Chief, 2026-12-30): wada stats ke 4 fix —
// (1) late/on-time screen kholnay se nahi, payment ki PKT tareekh se;
// payment save par mark, dashboard display write baghair effective
// bucket, reconcile sirf settlement promise ke baad, zero-balance
// future wada kept nahi. (2) Stats strip aur bucket lists ek canonical
// bucket, ginti lists ki lambai se; void actionable nahi, date-less
// ghayb nahi. (3) Reschedule par asal pehli tareekh mehfooz, asal ke
// baad payment late-kept, card line dobara tareekh N baar. (4) Percent
// ke saath bunyaad kept/decided aur Aaj/Toota raqam; cancelled-only
// durust jumla EN/UR. Pattern-fake sirf — asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  summarizeWadaPromises, wadaPromiseBucket, wadaPktDate,
  wadaOriginalPromisedDate, wadaRescheduleInfo
} from '../wada-stats.js';
import {
  getCollectionPromises, recordCustomerPromise, markPromiseFulfilled,
  cancelPromise, reschedulePromise, getPromiseToPayFollowupList,
  reconcileWadaPromisesOnPaymentSave, COLLECTION_PROMISES_STORAGE_KEY
} from '../reminder-queue.js';
import { t } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const TODAY = '2026-12-10';

const store = (rows = []) => {
  let saved = null;
  return {
    getItem: (key) => (key === COLLECTION_PROMISES_STORAGE_KEY
      ? (saved ?? JSON.stringify(rows)) : null),
    setItem: (key, value) => { if (key === COLLECTION_PROMISES_STORAGE_KEY) saved = value; },
    removeItem: () => {},
    get saved() { return saved; },
    rows() { return JSON.parse(saved ?? JSON.stringify(rows)); }
  };
};
const cust = (bills, extra = {}) => ({
  id: 'fake-1', name: 'Pattern Fake', customerNumber: 9001,
  phone: '03000000000', mohalla: 'Pattern Mohalla', bills, ...extra
});
const bill = (month, dueAmount, payments = []) => ({ month, dueAmount, payments });
const pay = (id, amount, date) => ({ id, amount, date, method: 'Cash' });
const promise = (extra = {}) => ({
  id: 'prom-1', customerId: 'fake-1', customerName: 'Pattern Fake',
  promisedDate: '2026-12-03', promisedAmount: 1000, status: 'pending',
  createdAt: '2026-12-01T04:00:00.000Z', fulfilledAt: null, ...extra
});

// ---- Fix 1: payment tareekh PKT, display write baghair, settlement baad ----

test('B29 fix1: payment save ke baad fulfilledAt payment tareekh + payment id, late-kept', () => {
  const storage = store([promise()]);
  const state = { customers: [cust([bill('2026-12', 1000, [pay('pay-9', 1000, '2026-12-05')])])] };
  // Display pehle: effective fulfilled/late, magar store achhoota.
  const followup = getPromiseToPayFollowupList(state, { todayString: TODAY, storage });
  assert.equal(followup.fulfilled.length, 1);
  assert.equal(followup.late.length, 1);
  assert.equal(followup.fulfilled[0].fulfilledAt, '2026-12-05');
  assert.equal(followup.fulfilled[0].fulfilledPaymentId, 'pay-9');
  assert.equal(storage.saved, null, 'dashboard display ne store nahi likha');
  assert.equal(storage.rows()[0].status, 'pending');
  // Payment-save reconcile: stored mark payment tareekh ke saath.
  const result = reconcileWadaPromisesOnPaymentSave(state, { todayString: TODAY, storage });
  assert.equal(result.changed, 1);
  const stored = storage.rows()[0];
  assert.equal(stored.status, 'fulfilled');
  assert.equal(stored.fulfilledAt, '2026-12-05');
  assert.equal(stored.fulfilledPaymentId, 'pay-9');
  // Idempotent: doosri save par dobara nahi.
  assert.equal(reconcileWadaPromisesOnPaymentSave(state, { todayString: TODAY, storage }).changed, 0);
});

test('B29 fix1: waqt par payment on-time; future wada jaldi settlement bhi on-time kept', () => {
  const onTimeState = { customers: [cust([bill('2026-12', 1000, [pay('pay-1', 1000, '2026-12-03')])])] };
  const f1 = getPromiseToPayFollowupList(onTimeState, { todayString: TODAY, storage: store([promise()]) });
  assert.equal(f1.onTime.length, 1);
  assert.equal(f1.late.length, 0);
  const future = promise({ promisedDate: '2026-12-20' });
  const earlyState = { customers: [cust([bill('2026-12', 1000, [pay('pay-2', 1000, '2026-12-02')])])] };
  const f2 = getPromiseToPayFollowupList(earlyState, { todayString: TODAY, storage: store([future]) });
  assert.equal(f2.onTime.length, 1, 'promise ke baad settlement, tareekh se pehle = on-time kept');
  assert.equal(f2.upcoming.length, 0);
});

test('B29 fix1: zero-balance future wada kept nahi — settlement promise se pehle tha', () => {
  const future = promise({ promisedDate: '2026-12-20' });
  const state = { customers: [cust([bill('2026-11', 1000, [pay('pay-old', 1000, '2026-11-20')])])] };
  const storage = store([future]);
  const followup = getPromiseToPayFollowupList(state, { todayString: TODAY, storage });
  assert.equal(followup.upcoming.length, 1);
  assert.equal(followup.fulfilled.length, 0);
  assert.equal(reconcileWadaPromisesOnPaymentSave(state, { todayString: TODAY, storage }).changed, 0);
  assert.equal(storage.rows()[0].status, 'pending');
});

test('B29 fix1: adhoori payment ya puranay mahinay ka baqaya settlement nahi', () => {
  const partial = { customers: [cust([bill('2026-12', 1000, [pay('pay-1', 400, '2026-12-05')])])] };
  const f1 = getPromiseToPayFollowupList(partial, { todayString: TODAY, storage: store([promise()]) });
  assert.equal(f1.fulfilled.length, 0);
  assert.equal(f1.broken.length, 1);
  assert.equal(f1.broken[0].currentBalance, 600);
  // Is mahinay zero magar November baqaya: kul outstanding zero nahi.
  const oldDues = { customers: [cust([
    bill('2026-11', 1000, []),
    bill('2026-12', 1000, [pay('pay-2', 1000, '2026-12-05')])
  ])] };
  const f2 = getPromiseToPayFollowupList(oldDues, { todayString: TODAY, storage: store([promise()]) });
  assert.equal(f2.fulfilled.length, 0);
  assert.equal(f2.broken[0].currentBalance, 1000);
});

test('B29 fix1: fulfilledAt UTC instant PKT din se parha jata hai, UTC slice se nahi', () => {
  // 20:30 UTC = 01:30 PKT aglay din: promised 3 Dec, payment 4 Dec PKT.
  assert.equal(wadaPktDate('2026-12-03T20:30:00.000Z'), '2026-12-04');
  assert.equal(wadaPromiseBucket(
    { status: 'fulfilled', promisedDate: '2026-12-03', fulfilledAt: '2026-12-03T20:30:00.000Z' }, TODAY), 'late');
  // 18:30 UTC = 23:30 PKT usi din: on-time.
  assert.equal(wadaPktDate('2026-12-03T18:30:00.000Z'), '2026-12-03');
  assert.equal(wadaPromiseBucket(
    { status: 'fulfilled', promisedDate: '2026-12-03', fulfilledAt: '2026-12-03T18:30:00.000Z' }, TODAY), 'onTime');
  // Plain PKT payment date aur offset wali shakal bhi wahi din.
  assert.equal(wadaPktDate('2026-12-05'), '2026-12-05');
  assert.equal(wadaPktDate('2026-12-05T01:30:00+05:00'), '2026-12-05');
  assert.equal(wadaPktDate('2026/12/05'), '2026-12-05');
  assert.equal(wadaPktDate('2026-12-05XYZ'), '');
});

test('B29 fix1: app save() ledger persist ke baad wada reconcile karta hai, paisa logic achhoota', () => {
  const app = read('app.js');
  const saveStart = app.indexOf('function save() {');
  const saveBody = app.slice(saveStart, app.indexOf('function checkMonthlyBilling()', saveStart));
  const persistAt = saveBody.indexOf('persistState(state, localStorage)');
  const reconcileAt = saveBody.indexOf('reconcileWadaPromisesOnPaymentSave(state)');
  assert.ok(persistAt >= 0 && reconcileAt > persistAt, 'reconcile persist ke baad');
  assert.ok(saveBody.includes('if (storageAvailable)'), 'sirf kamyab persist par');
});

// ---- Fix 2: ek canonical bucket, stats ginti lists se ----

test('B29 fix2: synonyms aur date-less row — strip ginti aur lists ek', () => {
  const rows = [
    promise({ id: 'p-void', status: 'void', promisedDate: '2026-12-01' }),
    promise({ id: 'p-done', status: 'done', promisedDate: '2026-12-01', fulfilledAt: '2026-12-04' }),
    promise({ id: 'p-keptlate', status: 'keptLate', promisedDate: '2026-12-01', fulfilledAt: null }),
    promise({ id: 'p-broken', status: 'broken', promisedDate: '2026-12-20' }),
    promise({ id: 'p-dateless', status: 'pending', promisedDate: '' }),
    promise({ id: 'p-today', status: 'pending', promisedDate: TODAY }),
    promise({ id: 'p-cancelled', status: 'cancelled', promisedDate: '2026-12-01' })
  ];
  const state = { customers: [cust([bill('2026-12', 5000, [])])] };
  const followup = getPromiseToPayFollowupList(state, { todayString: TODAY, storage: store(rows) });
  const summary = summarizeWadaPromises(rows, TODAY);
  assert.equal(followup.cancelled.length, 2, 'void + cancelled');
  assert.equal(followup.late.length, 2, 'done late + keptLate');
  assert.equal(followup.broken.length, 1, 'explicit broken, future date ke bawajood');
  assert.equal(followup.upcoming.length, 1, 'date-less ghayb nahi, upcoming');
  assert.equal(followup.today.length, 1);
  // Strip counts = bucket list lengths, summary se bhi ek.
  assert.equal(followup.summary.onTimeCount, followup.onTime.length);
  assert.equal(followup.summary.lateCount, followup.late.length);
  assert.equal(followup.summary.brokenCount, followup.broken.length);
  assert.equal(followup.summary.cancelledCount, followup.cancelled.length);
  assert.equal(followup.onTime.length, summary.onTime.length);
  assert.equal(followup.late.length, summary.late.length);
  assert.equal(followup.broken.length, summary.broken.length);
  assert.equal(followup.today.length, summary.today.length);
  assert.equal(followup.upcoming.length, summary.upcoming.length);
  assert.equal(followup.cancelled.length, summary.cancelled.length);
  assert.equal(followup.summary.percentKept, summary.percentKept);
  // Void row actionable lists mein kahin nahi.
  const actionable = [...followup.today, ...followup.broken, ...followup.upcoming].map((r) => r.id);
  assert.ok(!actionable.includes('p-void'));
  assert.equal(followup.cancelled.find((r) => r.id === 'p-void').bucket, 'cancelled');
});

test('B29 fix2: app strip counts bucket lengths se, row canonical bucket se', () => {
  const app = read('app.js');
  const section = app.slice(app.indexOf('function renderWadaSection() {'));
  const sectionBody = section.slice(0, section.indexOf('function wadaQuickAddResetForm()'));
  assert.ok(sectionBody.includes('String(followup.onTime.length)'));
  assert.ok(sectionBody.includes('String(followup.late.length)'));
  assert.ok(sectionBody.includes('String(followup.broken.length)'));
  assert.ok(!sectionBody.includes('summarizeWadaPromises(getCollectionPromises()'),
    'doosri raw summary strip par nahi');
  const row = app.slice(app.indexOf('function wadaSectionRowHtml(p) {'));
  const rowBody = row.slice(0, row.indexOf('function wadaSectionBucketHtml'));
  assert.ok(rowBody.includes("const bucket = p.bucket || wadaPromiseBucket(p, getTodayDateString())"));
  assert.ok(rowBody.includes('!isFulfilled && !isCancelled'));
  assert.ok(!rowBody.includes("p.status === 'fulfilled'"));
});

// ---- Fix 3: reschedule asal tareekh, late-kept, card line ----

test('B29 fix3: do baar reschedule — asal pehli tareekh aur count mehfooz', () => {
  const storage = store([]);
  const recorded = recordCustomerPromise({
    customerId: 'fake-1', customerName: 'Pattern Fake',
    promisedDate: '2026-12-01', promisedAmount: 1000
  }, storage);
  reschedulePromise(recorded.id, '2026-12-05', storage);
  const moved = reschedulePromise(recorded.id, '2026-12-09', storage);
  assert.equal(moved.promisedDate, '2026-12-09');
  assert.equal(moved.previousPromisedDate, '2026-12-05');
  assert.equal(moved.originalPromisedDate, '2026-12-01', 'asal pehli tareekh ghayb nahi');
  assert.equal(moved.rescheduleCount, 2);
  assert.deepEqual(wadaRescheduleInfo(moved), { count: 2, exact: true });
  assert.equal(wadaOriginalPromisedDate(moved), '2026-12-01');
  // Update record bhi tareekh/count nahi mitata.
  const updated = recordCustomerPromise({
    id: recorded.id, customerId: 'fake-1', customerName: 'Pattern Fake',
    promisedDate: '2026-12-09', promisedAmount: 1000, note: 'note badla'
  }, storage);
  assert.equal(updated.originalPromisedDate, '2026-12-01');
  assert.equal(updated.rescheduleCount, 2);
});

test('B29 fix3: asal tareekh ke baad payment late-kept, reschedule ke bawajood', () => {
  const row = promise({
    promisedDate: '2026-12-09', originalPromisedDate: '2026-12-01',
    previousPromisedDate: '2026-12-05', rescheduleCount: 2,
    status: 'fulfilled', fulfilledAt: '2026-12-07'
  });
  assert.equal(wadaPromiseBucket(row, TODAY), 'late',
    'payment nayi tareekh se pehle magar asal ke baad = late-kept');
  // Effective raasta bhi wahi: pending rescheduled + settlement 7 Dec.
  const pending = { ...row, status: 'pending', fulfilledAt: null };
  const state = { customers: [cust([bill('2026-12', 1000, [pay('pay-7', 1000, '2026-12-07')])])] };
  const followup = getPromiseToPayFollowupList(state, { todayString: TODAY, storage: store([pending]) });
  assert.equal(followup.late.length, 1);
  assert.equal(followup.late[0].rescheduleCount, 2);
  assert.equal(followup.late[0].originalPromisedDate, '2026-12-01');
});

test('B29 fix3: legacy previous-only row kam-az-kam ek nishan, data delete nahi', () => {
  const legacy = promise({
    promisedDate: '2026-12-09', previousPromisedDate: '2026-12-01'
  });
  assert.deepEqual(wadaRescheduleInfo(legacy), { count: 1, exact: false });
  assert.equal(wadaOriginalPromisedDate(legacy), '2026-12-01');
  const app = read('app.js');
  assert.ok(app.includes("t('wada_rescheduled_line', null, { count: info.count, date: dateText })"));
  assert.ok(app.includes("t('wada_rescheduled_at_least', null, { count: info.count, date: dateText })"));
  assert.ok(app.includes('wadaRescheduleLineHtml(p)'));
});

test('B29 fix3 neighbours: fulfilled/cancelled reschedule se zinda nahi hotay', () => {
  const storage = store([
    promise({ id: 'p-done', status: 'fulfilled', fulfilledAt: '2026-12-03' }),
    promise({ id: 'p-void', status: 'void' })
  ]);
  assert.equal(reschedulePromise('p-done', '2026-12-20', storage), null);
  assert.equal(reschedulePromise('p-void', '2026-12-20', storage), null);
  assert.equal(markPromiseFulfilled('p-void', null, storage), null);
  const rows = getCollectionPromises(storage);
  assert.equal(rows.find((r) => r.id === 'p-done').status, 'fulfilled');
  assert.equal(rows.find((r) => r.id === 'p-void').status, 'void');
  // Aam raasta barqarar: pending cancel aur manual fulfill.
  const storage2 = store([promise({ id: 'p-a' }), promise({ id: 'p-b' })]);
  assert.equal(cancelPromise('p-a', 'operator', storage2).status, 'cancelled');
  const manual = markPromiseFulfilled('p-b', null, storage2);
  assert.equal(manual.status, 'fulfilled');
  assert.ok(manual.fulfilledAt);
});

// ---- Fix 4: percent bunyaad + raqam, cancelled-only jumla ----

test('B29 fix4: 9x100 kept + 20000 broken = 90% magar raqam saath saaf', () => {
  const rows = [
    ...Array.from({ length: 9 }, (_, i) => promise({
      id: `kept-${i}`, promisedDate: '2026-12-01', promisedAmount: 100,
      status: 'fulfilled', fulfilledAt: '2026-12-01'
    })),
    promise({ id: 'broken-big', promisedDate: '2026-12-02', promisedAmount: 20000 }),
    promise({ id: 'today-1', promisedDate: TODAY, promisedAmount: 1500 })
  ];
  const summary = summarizeWadaPromises(rows, TODAY);
  assert.equal(summary.percentKept, 90);
  assert.equal(summary.decidedTotal, 10);
  assert.equal(summary.fulfilled.length, 9);
  assert.equal(summary.brokenAmount, 20000);
  assert.equal(summary.fulfilledAmount, 900);
  assert.equal(summary.todayAmount, 1500);
  const state = { customers: [cust([bill('2026-12', 50000, [])])] };
  const followup = getPromiseToPayFollowupList(state, { todayString: TODAY, storage: store(rows) });
  assert.equal(followup.summary.percentKept, 90);
  assert.equal(followup.summary.decidedTotal, 10);
  assert.equal(followup.summary.brokenAmount, 20000);
  assert.equal(followup.summary.todayAmount, 1500);
});

test('B29 fix4: card sub-line bunyaad aur Aaj/Toota raqam, cancelled-only durust jumla', () => {
  const app = read('app.js');
  const card = app.slice(app.indexOf('function renderWadaHomeCard() {'));
  const cardBody = card.slice(0, card.indexOf('// Batch29 fix 3'));
  assert.ok(cardBody.includes('getPromiseToPayFollowupList(state)'), 'effective bucket, raw store nahi');
  assert.ok(!cardBody.includes('getCollectionPromises()'));
  assert.ok(cardBody.includes("t('wada_home_basis', null, { kept, decided: summary.decidedTotal })"));
  assert.ok(cardBody.includes("t('wada_home_amounts', null, { today: rsText(summary.todayAmount), broken: rsText(summary.brokenAmount) })"));
  assert.ok(cardBody.includes("cancelledCount > 0 ? t('wada_home_cancelled_only') : t('wada_home_none')"));
  // Cancelled-only summary: percent null, magar row maujood hai.
  const summary = summarizeWadaPromises(
    [promise({ status: 'cancelled' }), promise({ id: 'p-2', status: 'void' })], TODAY);
  assert.equal(summary.percentKept, null);
  assert.equal(summary.cancelled.length, 2);
  assert.equal(summary.total, 2);
});

test('B29 fix4 i18n: 6 naye keys EN+UR dono, interpolation saaf', () => {
  const keys = [
    'wada_home_cancelled_only', 'wada_home_basis', 'wada_home_amounts',
    'wada_rescheduled_line', 'wada_rescheduled_at_least', 'wada_no_date'
  ];
  const params = { kept: 9, decided: 10, today: '1,500', broken: '20,000', count: 2, date: '1 Dec 2026' };
  for (const key of keys) {
    for (const lang of ['en', 'ur']) {
      const text = t(key, lang, params);
      assert.notEqual(text, key, `${key} ${lang} maujood`);
      assert.ok(!/\{\w+\}/.test(text), `${key} ${lang} placeholder baqi nahi: ${text}`);
    }
  }
  assert.equal(t('wada_home_basis', 'en', params), '9/10 kept');
  assert.equal(t('wada_home_amounts', 'en', params), 'Due today PKR 1,500 · Broken PKR 20,000');
  assert.ok(t('wada_home_cancelled_only', 'ur').includes('منسوخ'));
  assert.ok(t('wada_rescheduled_line', 'ur', params).includes('2'));
  const nav = read('nav-language.js');
  for (const key of keys) {
    assert.equal(nav.split(`${key}:`).length - 1, 2, `${key} EN+UR gintee 2`);
  }
});
