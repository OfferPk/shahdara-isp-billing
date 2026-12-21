// QC collector-performance / receipt-image-history re-audit pins
// (18 fixes). Pattern-fake data only — invented ids/names, never a
// real customer record.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCollectorName, normalizePerformanceOutcome, classifyPromise,
  buildCollectorPerformance, collectorPerformanceCsv,
} from '../collector-performance.js';
import {
  sanitizeReceiptImageMetaRow, sanitizeReceiptImagePendingRow,
  receiptImageIsStale, findReceiptImagePayment, createReceiptImageHistory,
  saveReceiptImageMeta,
} from '../receipt-image-history.js';

const MARKS = '\u0640\u061c\u200b\u200c\u200d\u2060\ufeff';

// ---- collector-performance ----
test('1 perf: invisible marks clean in collector name, placeholder Unassigned', () => {
  assert.equal(normalizeCollectorName(`Dummy${MARKS} Collector`), 'Dummy Collector');
  assert.equal(normalizeCollectorName('N/A'), 'Unassigned');
});
test('2 perf: outcome dot/slash/trailing punctuation recognised, pending null', () => {
  assert.equal(normalizePerformanceOutcome('not.home'), 'visited');
  assert.equal(normalizePerformanceOutcome('call/later'), 'visited');
  assert.equal(normalizePerformanceOutcome('no.answer'), 'visited');
  assert.equal(normalizePerformanceOutcome('paid.'), 'collected');
  assert.equal(normalizePerformanceOutcome('partial,'), 'collected');
  assert.equal(normalizePerformanceOutcome('pending'), null);
  assert.equal(normalizePerformanceOutcome('something-else'), null);
});
test('3 perf: promise status marks/punctuation kept, pending open', () => {
  assert.equal(classifyPromise({ status: '\u202ekept', promisedDate: '2026-12-01' }, '2026-12-19'), 'kept');
  assert.equal(classifyPromise({ status: 'fulfilled.', promisedDate: '2026-12-01' }, '2026-12-19'), 'kept');
  assert.equal(classifyPromise({ status: 'pending', promisedDate: '2026-12-25' }, '2026-12-19'), 'open');
});
test('4 perf: fake fulfilment evidence never kept, real id kept', () => {
  assert.equal(classifyPromise({ status: 'pending', fulfilledPaymentId: 0, promisedDate: '2026-12-25' }, '2026-12-19'), 'open');
  assert.equal(classifyPromise({ status: 'pending', fulfilledPaymentId: -5, promisedDate: '2026-12-25' }, '2026-12-19'), 'open');
  assert.equal(classifyPromise({ status: 'pending', fulfilledAt: '0', promisedDate: '2026-12-25' }, '2026-12-19'), 'open');
  assert.equal(classifyPromise({ status: 'pending', fulfilledAt: 'no', promisedDate: '2026-12-25' }, '2026-12-19'), 'open');
  assert.equal(classifyPromise({ status: 'pending', fulfilledPaymentId: 'p-dummy-1', promisedDate: '2026-12-01' }, '2026-12-19'), 'kept');
});
test('5 perf: slash/dot promised date breaks, future stays open', () => {
  assert.equal(classifyPromise({ status: 'pending', promisedDate: '2026/12/01' }, '2026-12-19'), 'broken');
  assert.equal(classifyPromise({ status: 'pending', promisedDate: '2026.12.01' }, '2026-12-19'), 'broken');
  assert.equal(classifyPromise({ status: 'pending', promisedDate: '2026/12/25' }, '2026-12-19'), 'open');
});
test('6 perf: Rs/space-grouped/fullwidth-comma money counts, bool/Infinity 0', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19', payments: [
    { collector: 'Dummy Collector', amount: 'Rs. 1,500' },
    { collector: 'Dummy Collector', amount: '1 500' },
    { collector: 'Dummy Collector', amount: '1\uff0c500' },
    { collector: 'Dummy Collector', amount: true },
    { collector: 'Dummy Collector', amount: Infinity }] });
  assert.equal(v.totals.cashCollected, 4500);
});
test('7 perf: marked customerId matches planned visit, placeholder skipped', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19',
    plannedVisits: [{ collector: 'Dummy Collector', customerId: 'c-dummy-1' }, { collector: 'Dummy Collector', customerId: 'N/A' }],
    visits: [{ collector: 'Dummy Collector', customerId: `c-dummy-1${MARKS}`, outcome: 'paid' }] });
  assert.equal(v.totals.visitsPlanned, 1);
  assert.equal(v.totals.plannedVisitsDone, 1);
  assert.equal(v.totals.unplannedVisitsDone, 0);
});
test('8 perf: CSV space-formula guard and lone CR quoting, plain name preserved', () => {
  const row = (collector) => ({ collector, visitsPlanned: 0, visitsDone: 0, plannedVisitsDone: 0, unplannedVisitsDone: 0, visitCoverageRate: null, firstAttemptCollections: 0, firstAttemptRate: null, promisesMade: 0, promisesKept: 0, promisesBroken: 0, promisesOpen: 0, promiseKeptRate: null, cashCollected: 0, paymentCount: 0 });
  const csv = collectorPerformanceCsv({ valid: true, today: '2026-12-19', collectors: [row(' =2+5'), row('Dummy\rName'), row('Dummy Collector')], totals: row('Total') });
  assert.ok(csv.includes("' =2+5"));
  assert.ok(csv.includes('"Dummy\rName"'));
  assert.ok(csv.includes('\nDummy Collector,'));
});
test('9 perf: throwing getters never crash the view, clean totals stand', () => {
  const evilPay = { collector: 'Dummy Collector' };
  Object.defineProperty(evilPay, 'amount', { get() { throw new Error('x'); } });
  const evilPromise = { collector: 'Dummy Collector', promisedDate: '2026-12-25' };
  Object.defineProperty(evilPromise, 'status', { get() { throw new Error('x'); } });
  const v = buildCollectorPerformance({ today: '2026-12-19',
    payments: [evilPay, { collector: 'Dummy Collector', amount: 1500 }],
    promises: [evilPromise, { collector: 'Dummy Collector', status: 'kept', promisedDate: '2026-12-01' }] });
  assert.equal(v.totals.cashCollected, 1500);
  assert.equal(v.totals.promisesKept, 1);
});

// ---- receipt-image-history ----
test('10 img: marked paymentId canonical, placeholder dropped', () => {
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: `p-dummy-1${MARKS}` }).paymentId, 'p-dummy-1');
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'N/A' }), null);
});
test('11 img: Rs/space-grouped/fullwidth-comma amount counts, real change stale', () => {
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', amount: 'Rs. 1,500' }).amount, 1500);
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', amount: '1 500' }).amount, 1500);
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', amount: '1\uff0c500' }).amount, 1500);
  assert.equal(receiptImageIsStale(
    { amount: 'Rs. 1,500', date: '2026-10-05', method: 'Cash' },
    { amount: 2000, date: '2026-10-05', method: 'Cash' }), true);
});
test('12 img: source case/space and month space clean, unknown source qc', () => {
  const row = sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', source: ' Record ', month: ' 2026-10 ' });
  assert.equal(row.source, 'record');
  assert.equal(row.month, '2026-10');
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', source: 'pigeon' }).source, 'qc');
});
test('13 img: placeholder customerNumber null, clean number stands', () => {
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', customerNumber: 'N/A' }).customerNumber, null);
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', customerNumber: ' 42 ' }).customerNumber, '42');
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', customerNumber: 42 }).customerNumber, 42);
});
test('14 img: note controls/marks clean, cap never splits a surrogate pair', () => {
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', note: `a\tb\u0001c${MARKS}d` }).note, 'a bcd');
  const capped = sanitizeReceiptImageMetaRow({ paymentId: 'p-dummy-1', note: `${'x'.repeat(119)}\u{1F600}${'y'.repeat(10)}` }).note;
  assert.ok(capped.length <= 120);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(capped));
});
test('15 img: pending Urdu-digit dueAt and string failures count', () => {
  const row = sanitizeReceiptImagePendingRow({ paymentId: 'p-dummy-1', customerId: 'c-dummy-1', month: '2026-10', dueAt: '۱۷۰۰۰۰۰۰۰۰۰۰۰', failures: '2' });
  assert.equal(row.dueAt, 1700000000000);
  assert.equal(row.failures, 2);
});
test('16 img: month space/Urdu-digit lookup finds payment, wrong month null', () => {
  const state = { customers: [{ id: 'c-dummy-1', bills: [{ month: '2026-10', payments: [{ id: 'p-dummy-1', amount: 1500 }] }] }] };
  assert.ok(findReceiptImagePayment(state, { customerId: 'c-dummy-1', month: '2026-10 ', paymentId: 'p-dummy-1' }));
  assert.ok(findReceiptImagePayment(state, { customerId: 'c-dummy-1', month: '۲۰۲۶-۱۰', paymentId: 'p-dummy-1' }));
  assert.equal(findReceiptImagePayment(state, { customerId: 'c-dummy-1', month: '2026-11', paymentId: 'p-dummy-1' }), null);
});
test('17 img: method separator and slash date are not stale, real change is', () => {
  assert.equal(receiptImageIsStale(
    { amount: 1500, date: '2026-10-05', method: 'Jazz Cash' },
    { amount: 1500, date: '2026/10/05', method: 'jazz_cash' }), false);
  assert.equal(receiptImageIsStale(
    { amount: 1500, date: '2026-10-05', method: 'Jazz Cash' },
    { amount: 1500, date: '2026-10-05', method: 'jazz-cash' }), false);
  assert.equal(receiptImageIsStale(
    { amount: 1500, date: '2026-10-05', method: 'Cash' },
    { amount: 1500, date: '2026-10-06', method: 'Easypaisa' }), true);
});
test('18 img: numeric paymentId works across the factory, placeholder refused', async () => {
  const storeData = new Map();
  const store = {
    async put(id, blob) { storeData.set(id, blob); },
    async get(id) { return storeData.get(id) ?? null; },
    async remove(id) { storeData.delete(id); },
  };
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const history = createReceiptImageHistory({
    getState: () => ({ customers: [{ id: 'c-dummy-1', bills: [{ month: '2026-10', payments: [{ id: 7, amount: 1500, date: '2026-10-05', method: 'Cash' }] }] }] }),
    renderReceiptPng: async () => ({ blob: { size: 10 } }),
    store, storage,
    timers: { setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 2, clearInterval: () => {} },
    clock: () => 1700000000000,
  });
  assert.equal(history.schedule({ paymentId: 7, customerId: 'c-dummy-1', month: '2026-10', source: 'qc' }), true);
  assert.equal(history.cancelPending(7), true);
  saveReceiptImageMeta(storage, [{ paymentId: '7', customerId: 'c-dummy-1', month: '2026-10', amount: 1500, date: '2026-10-05', method: 'Cash', source: 'qc', savedAt: '2026-10-05T00:00:00.000Z', blobKey: '7', note: '' }]);
  storeData.set('7', { size: 10 });
  assert.equal(history.updateNote(7, 'dummy note'), true);
  assert.ok(await history.getImageBlob(7));
  assert.equal(await history.deleteImage(7), true);
  assert.equal(history.schedule({ paymentId: 'N/A', customerId: 'c-dummy-1', month: '2026-10' }), false);
});
