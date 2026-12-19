// QC clear-payment-records / collector-performance / receipt-image-history
// JS batch pins (20 fixes). Pattern-fake data only — invented ids/names,
// never a real customer record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countPaymentRecords, clearPaymentRecords, writePaymentRecordStores } from '../clear-payment-records.js';
import {
  normalizeCollectorName, normalizePerformanceOutcome, classifyPromise,
  buildCollectorPerformance, collectorPerformanceCsv,
} from '../collector-performance.js';
import {
  sanitizeReceiptImageMetaRow, receiptImageIsStale, findReceiptImagePayment,
} from '../receipt-image-history.js';

const st = (payments, due = 1500, id = 'c1') => ({ customers: [{ id, bills: [{ month: '2026-10', dueAmount: due, payments }] }] });

// ---- clear-payment-records ----
test('1 clear: voided every spelling is not live, written false is live', () => {
  const r = countPaymentRecords(st([
    { amount: 1000, voided: 'true' }, { amount: 500, voided: 1 },
    { amount: 300, voided: 'yes' }, { amount: 200, voided: 'false' },
  ]));
  assert.equal(r.payments, 1); assert.equal(r.totalCents, 20000);
});
test('2 clear: Urdu/comma amounts count, bool/Infinity never poison total', () => {
  const r = countPaymentRecords(st([
    { amount: '۱۵۰۰' }, { amount: '1,500' }, { amount: true }, { amount: Infinity }, { amount: '' },
  ]));
  assert.equal(r.totalCents, 300000);
});
test('3 clear: Urdu-digit dueAmount counts bills becoming unpaid', () => {
  assert.equal(countPaymentRecords(st([{ amount: 100 }], '۱۵۰۰')).billsBecomingUnpaid, 1);
});
test('4 clear: missing/placeholder customer ids never collapse, trim canonical', () => {
  const r = countPaymentRecords({ customers: [
    { bills: [{ dueAmount: 100, payments: [{ amount: 10 }] }] },
    { id: 'N/A', bills: [{ dueAmount: 100, payments: [{ amount: 10 }] }] },
    { id: ' c9 ', bills: [{ dueAmount: 100, payments: [{ amount: 10 }] }] },
    { id: 'c9', bills: [{ dueAmount: 100, payments: [{ amount: 10 }] }] },
  ] });
  assert.equal(r.customers, 3);
});
test('5 clear: damaged non-object customer passes through unshredded', () => {
  const w = clearPaymentRecords({ customers: ['garbage-string', null,
    { id: 'c1', bills: [{ month: '2026-10', payments: [{ amount: 5 }] }] }] });
  assert.equal(w.nextState.customers[0], 'garbage-string');
  assert.equal(w.nextState.customers[1], null);
  assert.equal(w.nextState.customers[2].bills[0].payments.length, 0);
});
test('6 clear: failed satellite write is not reported as written', () => {
  const written = writePaymentRecordStores(
    { setItem() { throw new Error('quota'); } },
    { shahdara_offline_payment_queue: [1] }, { shahdara_offline_payment_queue: [] });
  assert.deepEqual(written, []);
});

// ---- collector-performance ----
test('7 perf: voided spellings skipped from cash, false stays live', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19', payments: [
    { collector: 'Saad', amount: 1000, voided: 'true' },
    { collector: 'Saad', amount: 500, voided: 'false' }] });
  assert.equal(v.totals.cashCollected, 500); assert.equal(v.totals.paymentCount, 1);
});
test('8 perf: Urdu/comma money counts, boolean is not Rs.1', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19', payments: [
    { collector: 'Saad', amount: '۱۵۰۰' }, { collector: 'Saad', amount: '1,500' },
    { collector: 'Saad', amount: true }] });
  assert.equal(v.totals.cashCollected, 3000);
});
test('9 perf: CSV formula guard on collector name', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19', payments: [{ collector: '=2+5', amount: 100 }] });
  assert.ok(collectorPerformanceCsv(v).includes("'=2+5"));
});
test('10 perf: placeholder collector is Unassigned, bidi stripped', () => {
  assert.equal(normalizeCollectorName('N/A'), 'Unassigned');
  assert.equal(normalizeCollectorName('‮Saad'), 'Saad');
});
test('11 perf: outcome hyphen/space variants recognised', () => {
  assert.equal(normalizePerformanceOutcome('not-home'), 'visited');
  assert.equal(normalizePerformanceOutcome('call later'), 'visited');
  assert.equal(normalizePerformanceOutcome('Paid'), 'collected');
});
test('12 perf: fake fulfilment evidence ignored, Urdu/datetime promise date breaks', () => {
  assert.equal(classifyPromise(
    { status: 'pending', fulfilledAt: 'false', fulfilledPaymentId: 'N/A', promisedDate: '۲۰۲۶-۱۲-۰۱' },
    '2026-12-19'), 'broken');
  assert.equal(classifyPromise(
    { status: 'pending', promisedDate: '2026-12-01T10:00:00' }, '2026-12-19'), 'broken');
});
test('13 perf: Urdu attempt 2 is not first-attempt, placeholder planned skipped', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19',
    visits: [{ collector: 'Saad', customerId: 'c1', outcome: 'paid', attempt: '۲' }],
    plannedVisits: [{ collector: 'Saad', customerId: 'N/A' }, { collector: 'Saad', customerId: 'N/A' }] });
  assert.equal(v.totals.firstAttemptCollections, 0);
  assert.equal(v.totals.visitsPlanned, 0);
});
test('14 perf: cash total rounded to cents', () => {
  const v = buildCollectorPerformance({ today: '2026-12-19', payments: [
    { collector: 'Saad', amount: 0.1 }, { collector: 'Saad', amount: 0.2 }] });
  assert.equal(v.totals.cashCollected, 0.3);
});

// ---- receipt-image-history ----
test('15 img: Urdu-digit amount sanitises to real amount', () => {
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p1', amount: '۱۵۰۰' }).amount, 1500);
});
test('16 img: comma amount counts, blank purgeAfter is null not epoch 0', () => {
  const row = sanitizeReceiptImageMetaRow({ paymentId: 'p1', amount: '1,500', purgeAfter: '' });
  assert.equal(row.amount, 1500); assert.equal(row.purgeAfter, null);
});
test('17 img: placeholder paymentId dropped, blank blobKey falls back, object customerNumber nulled', () => {
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'N/A' }), null);
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: ' p1 ', blobKey: '  ' }).paymentId, 'p1');
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p1', blobKey: '  ' }).blobKey, 'p1');
  assert.equal(sanitizeReceiptImageMetaRow({ paymentId: 'p1', customerNumber: { x: 1 } }).customerNumber, null);
});
test('18 img: Urdu amount + method case/space is not stale', () => {
  assert.equal(receiptImageIsStale(
    { amount: '۱۵۰۰', date: '2026-10-05', method: 'Cash' },
    { amount: 1500, date: '2026-10-05', method: ' cash ' }), false);
});
test('19 img: damaged state never crashes lookup, numeric ids canonical', () => {
  assert.equal(findReceiptImagePayment({ customers: 'damaged' },
    { customerId: 'c1', month: '2026-10', paymentId: 'p1' }), null);
  const found = findReceiptImagePayment(
    { customers: [{ id: 42, bills: [{ month: '2026-10', payments: [{ id: 7, amount: 100 }] }] }] },
    { customerId: '42', month: '2026-10', paymentId: '7' });
  assert.ok(found);
});
test('20 img: Urdu sequence, numeric customerId canonical, bidi note stripped', () => {
  const row = sanitizeReceiptImageMetaRow(
    { paymentId: 'p1', receiptSequence: '۴۲', customerId: 42, note: '‮hello' });
  assert.equal(row.receiptSequence, 42);
  assert.equal(row.customerId, '42');
  assert.ok(!row.note.includes('‮'));
});
