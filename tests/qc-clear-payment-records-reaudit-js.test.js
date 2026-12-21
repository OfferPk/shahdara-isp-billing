// QC clear-payment-records re-audit JS batch pins (20 fixes).
// Pattern-fake data only — invented ids/amounts, never a real record.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countPaymentRecords, clearPaymentRecords,
  readPaymentRecordStores, writePaymentRecordStores
} from '../clear-payment-records.js';

const st = (payments, due = 1500, id = 'c1') => ({ customers: [{ id, bills: [{ month: '2026-10', dueAmount: due, payments }] }] });
const row = (id) => ({ id, bills: [{ dueAmount: 100, payments: [{ amount: 10 }] }] });

test('1 clear: Rs/PKR/space/fullwidth-comma//- amount spellings count', () => {
  const r = countPaymentRecords(st([
    { amount: 'Rs. 1,500' }, { amount: 'PKR 500' }, { amount: '1 500' },
    { amount: '1\uff0c500' }, { amount: '1,500/-' }]));
  assert.equal(r.totalCents, 650000);
});
test('2 clear: Arabic separators and NBSP grouping count', () => {
  const r = countPaymentRecords(st([
    { amount: '1\u066c500' }, { amount: '1500\u066b50' }, { amount: '1\u00a0500' }]));
  assert.equal(r.totalCents, 450050);
});
test('3 clear: invisible marks inside amount clean', () => {
  const r = countPaymentRecords(st([
    { amount: '1\u200b500' }, { amount: '1\u0640500' }, { amount: '\u061c1500' }]));
  assert.equal(r.totalCents, 450000);
});
test('4 clear: reversal spellings (500) and 500- reduce the net total', () => {
  const r = countPaymentRecords(st([{ amount: 2000 }, { amount: '(500)' }, { amount: '300-' }]));
  assert.equal(r.totalCents, 120000);
});
test('5 clear: hex string is not money', () => {
  assert.equal(countPaymentRecords(st([{ amount: '0x10' }, { amount: 100 }])).totalCents, 10000);
});
test('6 clear: cents round on decimal text, half-up', () => {
  assert.equal(countPaymentRecords(st([{ amount: '1.005' }, { amount: '1.005' }])).totalCents, 202);
  assert.equal(countPaymentRecords(st([{ amount: '-1.005' }])).totalCents, -101);
});
test('7 clear: dueAmount Rs/space spellings become unpaid, zero due does not', () => {
  assert.equal(countPaymentRecords(st([{ amount: 100 }], 'Rs. 1 500')).billsBecomingUnpaid, 1);
  assert.equal(countPaymentRecords(st([{ amount: 100 }], '0')).billsBecomingUnpaid, 0);
});
test('8 clear: voided spellings void/voided./yes./01 not live, false/no live', () => {
  const r = countPaymentRecords(st([
    { amount: 100, voided: 'void' }, { amount: 100, voided: 'voided.' },
    { amount: 100, voided: 'yes.' }, { amount: 100, voided: '01' },
    { amount: 200, voided: 'false' }, { amount: 300, voided: 'no' }]));
  assert.equal(r.payments, 2); assert.equal(r.totalCents, 50000);
});
test('9 clear: marks inside voided word clean, marked false stays live', () => {
  const r = countPaymentRecords(st([
    { amount: 100, voided: 'tr\u200bue' }, { amount: 100, voided: 'tr\u0640ue' },
    { amount: 200, voided: 'fa\u200blse' }]));
  assert.equal(r.payments, 1); assert.equal(r.totalCents, 20000);
});
test('10 clear: placeholder id punctuation rows never collapse', () => {
  const r = countPaymentRecords({ customers: [row('N/A.'), row('(none)'), row('N/A.')] });
  assert.equal(r.customers, 3);
});
test('11 clear: marked customer id collapses to the clean id', () => {
  const r = countPaymentRecords({ customers: [row('c\u200b9'), row('c9'), row('c\u06408'), row('c8')] });
  assert.equal(r.customers, 2);
});
test('12 clear: array payment entry is not a payment', () => {
  const r = countPaymentRecords(st([[{ amount: 500 }], { amount: 200 }]));
  assert.equal(r.payments, 1); assert.equal(r.totalCents, 20000);
});
test('13 clear: array customer/bill never counted beyond what wiper can wipe', () => {
  const arrCustomer = []; arrCustomer.bills = [{ dueAmount: 100, payments: [{ amount: 10 }] }];
  const arrBill = []; arrBill.payments = [{ amount: 10 }]; arrBill.dueAmount = 100;
  const state = { customers: [arrCustomer, { id: 'c2', bills: [arrBill] }] };
  assert.equal(countPaymentRecords(state).payments, 0);
  const w = clearPaymentRecords(state);
  assert.equal(w.nextState.customers[0], arrCustomer);
  assert.equal(w.nextState.customers[1].bills[0], arrBill);
});
test('14 clear: damaged/missing bills field preserved exactly', () => {
  const w = clearPaymentRecords({ customers: [
    { id: 'c1', bills: 'garbage' }, { id: 'c2' },
    { id: 'c3', bills: [{ dueAmount: 100, payments: [{ amount: 10 }] }] }] });
  assert.equal(w.nextState.customers[0].bills, 'garbage');
  assert.equal('bills' in w.nextState.customers[1], false);
  assert.equal(w.nextState.customers[2].bills[0].payments.length, 0);
});
test('15 clear: throwing getters never crash count/wipe/storage, clean totals stand', () => {
  const evilPayment = { amount: 200 };
  Object.defineProperty(evilPayment, 'voided', { get() { throw new Error('x'); } });
  const evilAmount = {};
  Object.defineProperty(evilAmount, 'amount', { get() { throw new Error('x'); } });
  const evilBill = { dueAmount: 100 };
  Object.defineProperty(evilBill, 'payments', { get() { throw new Error('x'); } });
  const evilCustomer = { id: 'c9' };
  Object.defineProperty(evilCustomer, 'bills', { get() { throw new Error('x'); } });
  const evilState = {};
  Object.defineProperty(evilState, 'customers', { get() { throw new Error('x'); } });
  const evilStores = {};
  Object.defineProperty(evilStores, 'shahdara_offline_payment_queue', { get() { throw new Error('x'); } });
  const evilStorage = {};
  Object.defineProperty(evilStorage, 'getItem', { get() { throw new Error('x'); } });
  const evilStorage2 = {};
  Object.defineProperty(evilStorage2, 'setItem', { get() { throw new Error('x'); } });
  const state = { customers: [
    { id: 'c1', bills: [{ dueAmount: 100, payments: [evilPayment, evilAmount, { amount: 300 }] }, evilBill] },
    evilCustomer] };
  const r = countPaymentRecords(state, evilStores);
  assert.equal(r.payments, 3); assert.equal(r.totalCents, 50000);
  assert.equal(clearPaymentRecords(state, evilStores).nextState.customers[0].bills[0].payments.length, 0);
  assert.equal(countPaymentRecords(evilState).payments, 0);
  assert.equal(clearPaymentRecords(evilState).nextState, evilState);
  assert.deepEqual(readPaymentRecordStores(evilStorage), {});
  assert.deepEqual(writePaymentRecordStores(evilStorage2,
    { shahdara_offline_payment_queue: [1] }, { shahdara_offline_payment_queue: [] }), []);
});
test('16 clear: satellite holes/null/undefined entries are not records', () => {
  const sparse = [{ id: 'q1' }, null, undefined]; sparse.length = 5;
  const r = countPaymentRecords({ customers: [] }, { shahdara_offline_payment_queue: sparse });
  assert.equal(r.satelliteCounts.shahdara_offline_payment_queue, 1);
});
test('17 clear: BOM-prefixed JSON store reads', () => {
  const storage = {
    getItem: (k) => k === 'shahdara_offline_payment_queue' ? '\ufeff[{"id":"q1"}]' : null,
    setItem() {}
  };
  assert.deepEqual(readPaymentRecordStores(storage).shahdara_offline_payment_queue, [{ id: 'q1' }]);
});
test('18 clear: write only stores actually emptied', () => {
  const writtenKeys = [];
  const storage = { setItem(k) { writtenKeys.push(k); } };
  const written = writePaymentRecordStores(storage,
    { shahdara_offline_payment_queue: [1], shahdara_payment_claims_v1: [1] },
    { shahdara_offline_payment_queue: [{ id: 'still-there' }], shahdara_payment_claims_v1: [] });
  assert.deepEqual(written, ['shahdara_payment_claims_v1']);
  assert.deepEqual(writtenKeys, ['shahdara_payment_claims_v1']);
});
test('19 clear: already-parsed store value accepted', () => {
  const storage = {
    getItem: (k) => k === 'shahdara_offline_payment_queue' ? [{ id: 'q1' }] : null,
    setItem() {}
  };
  assert.deepEqual(readPaymentRecordStores(storage).shahdara_offline_payment_queue, [{ id: 'q1' }]);
});
test('20 clear: inherited satellite key is not counted or wiped', () => {
  const stores = Object.create({ shahdara_offline_payment_queue: [{ id: 'q1' }] });
  const r = countPaymentRecords({ customers: [] }, stores);
  const w = clearPaymentRecords({ customers: [] }, stores);
  assert.equal('shahdara_offline_payment_queue' in r.satelliteCounts, false);
  assert.equal('shahdara_offline_payment_queue' in w.nextStores, false);
  assert.equal(stores.shahdara_offline_payment_queue.length, 1);
});
