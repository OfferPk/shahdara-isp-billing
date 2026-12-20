import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../connection-register.js';
import * as R from '../reconnection-fees.js';
import * as P from '../customer-history-purge.js';

const fee = { id: 'RF-1', customerId: 'C1', suspensionId: 'S1', billId: 'B1', feeAmount: 500, dateCharged: '2026-12-01' };

test('1 placeholder customerId holds no port', () => {
  assert.equal(C.normalizeConnectionRecord({ customerId: 'n/a', ponPort: '3' }), null);
  assert.equal(C.normalizeConnectionRecord({ customerId: '-', ponPort: '3' }), null);
});
test('2 fullwidth/Urdu digit PON port is the same port', () => {
  const rows = [{ customerId: 'C1', oltId: 'OLT-1', ponPort: '3' }];
  assert.ok(C.findPortClash(rows, { customerId: 'C2', oltId: 'OLT-1', ponPort: '３' }));
  assert.ok(C.findPortClash(rows, { customerId: 'C2', oltId: 'OLT-1', ponPort: '۳' }));
});
test('3 tatweel/invisible marks do not split an OLT or port', () => {
  const rows = [{ customerId: 'C1', oltId: 'OLT-1', ponPort: '3' }];
  assert.ok(C.findPortClash(rows, { customerId: 'C2', oltId: 'OLT\u0640-1', ponPort: '3' }));
  assert.ok(C.findPortClash(rows, { customerId: 'C2', oltId: 'OLT-1', ponPort: '3\u200B' }));
});
test('4 leading-zero numeric id is one customer, last row wins', () => {
  const out = C.normalizeConnectionRecords([{ customerId: '07', ponPort: '1' }, { customerId: 7, ponPort: '2' }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].ponPort, '2');
});
test('5 absurd install years are not dates', () => {
  assert.equal(C.normalizeConnectionRecord({ customerId: 'C1', installDate: '0000-01-01' }).installDate, null);
  assert.equal(C.normalizeConnectionRecord({ customerId: 'C1', installDate: '9999-01-01' }).installDate, null);
});
test('6 a throwing getter record drops, the list survives', () => {
  const bad = {}; Object.defineProperty(bad, 'customerId', { get() { throw new Error('x'); } });
  assert.equal(C.normalizeConnectionRecords([bad, { customerId: 'C1', ponPort: '1' }]).length, 1);
});
test('7 placeholder ONU serial is no serial, swap to it refused', () => {
  assert.equal(C.normalizeConnectionRecord({ customerId: 'C1', onuSerial: 'n/a' }).onuSerial, '');
  assert.equal(C.swapOnu({ customerId: 'C1', onuSerial: 'ONU1' }, 'n/a').onuSerial, 'ONU1');
});
test('8 forged register shape never crashes the HTML', () => {
  assert.equal(typeof C.connectionRegisterHtml({ olts: [{ label: 'OLT-1', usedPorts: ['1'], freePorts: '2,3', totalPorts: 4 }], clashes: [] }, []), 'string');
  assert.equal(typeof C.connectionRegisterHtml({ olts: [null], clashes: [null] }, []), 'string');
});
test('9 placeholder ids name nobody on a fee', () => {
  assert.equal(R.normalizeReconnectionFee({ ...fee, customerId: 'unknown' }), null);
  assert.equal(R.normalizeReconnectionFee({ ...fee, suspensionId: 'tbd' }), null);
});
test('10 second fee for a suspension variant spelling needs a reason', () => {
  assert.equal(R.upsertReconnectionFee([fee], { ...fee, id: 'RF-2', suspensionId: 's1' }).length, 1);
  assert.equal(R.upsertReconnectionFee([{ ...fee, suspensionId: 'S-01' }], { ...fee, id: 'RF-2', suspensionId: 'S-1' }).length, 1);
});
test('11 fee id variant spellings dedupe to one fee', () => {
  assert.equal(R.normalizeReconnectionFeeList([fee, { ...fee, id: 'RF-01' }]).length, 1);
  assert.equal(R.normalizeReconnectionFeeList([fee, { ...fee, id: 'RF\u0640-1' }]).length, 1);
});
test('12 sub-cent and fractional-cent fees are refused, never rounded', () => {
  assert.equal(R.normalizeReconnectionFee({ ...fee, feeAmount: 100.005 }), null);
  assert.equal(R.normalizeReconnectionFee({ ...fee, feeAmount: undefined, feeCents: 100.5 }), null);
});
test('13 an absurd fee figure is refused', () => {
  assert.equal(R.normalizeReconnectionFee({ ...fee, feeAmount: 1e15 }), null);
});
test('14 absurd fee years are not dates', () => {
  assert.equal(R.validReconnectionFeeDate('0000-01-01'), false);
  assert.equal(R.validReconnectionFeeDate('9999-01-01'), false);
});
test('15 a dateless waiver is refused', () => {
  assert.equal(R.normalizeReconnectionFeeWaiver({ id: 'W1', feeId: 'RF-1', approvalId: 'A1', reason: 'ok' }), null);
});
test('16 a throwing getter fee drops, the list survives', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(R.normalizeReconnectionFeeList([bad, fee]).length, 1);
});
test('17 a CR inside a CSV field is quoted', () => {
  assert.ok(R.reconnectionFeeCsv([{ ...fee, billLine: 'line\rX' }], []).includes('"line\rX"'));
});
test('18 a waiver naming a fee variant spelling still waives it once', () => {
  const w = { id: 'W1', feeId: 'rf-1', approvalId: 'A1', reason: 'ok', date: '2026-12-02' };
  assert.equal(R.addReconnectionFeeWaiver([fee], [], w).length, 1);
  assert.equal(R.addReconnectionFeeWaiver([fee], [{ ...w, feeId: 'RF-1' }], { ...w, id: 'W2', feeId: 'rf-01' }).length, 1);
});
test('19 fullwidth/tatweel id history purges, placeholder purges nothing', () => {
  const mk = (customer) => ({ shahdara_wada_records_v1: [{ customer, v: 1 }, { customer: 'C2', v: 2 }] });
  assert.equal(P.purgeCustomerHistoryStores(mk('Ｃ1'), { customerId: 'C1' }).stores.shahdara_wada_records_v1.length, 1);
  assert.equal(P.purgeCustomerHistoryStores(mk('C\u06401'), { customerId: 'C1' }).stores.shahdara_wada_records_v1.length, 1);
  assert.equal(P.purgeCustomerHistoryStores(mk('unknown'), { customerId: 'unknown' }).stores.shahdara_wada_records_v1.length, 2);
});
test('20 throwing getters never crash purge or restore', () => {
  const badRow = {}; Object.defineProperty(badRow, 'customer', { get() { throw new Error('x'); } });
  assert.equal(P.purgeCustomerHistoryStores({ shahdara_wada_records_v1: [badRow, { customer: 'C1' }] }, { customerId: 'C1' }).stores.shahdara_wada_records_v1.length, 1);
  const badStore = {}; Object.defineProperty(badStore, 'shahdara_wada_records_v1', { get() { throw new Error('x'); } });
  assert.equal(typeof P.purgeCustomerHistoryStores(badStore, { customerId: 'C1' }), 'object');
  const badTaken = {}; Object.defineProperty(badTaken, 'index', { get() { throw new Error('x'); } });
  assert.ok(Array.isArray(P.restoreCustomerHistoryStores({}, { shahdara_wada_records_v1: [badTaken] }).shahdara_wada_records_v1));
});
