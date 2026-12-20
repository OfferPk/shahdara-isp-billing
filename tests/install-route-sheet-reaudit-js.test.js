import test from 'node:test';
import assert from 'node:assert/strict';
import { routeMohallaKey, routeMohallaLabel, isRouteStopCollected, isWaadaBroken, sequenceRouteStops } from '../route-sequencing.js';
import { validRouteLoadDate, normalizeRouteLoadRecord, normalizeRouteLoadList, findRouteLoadRecord, removeRouteLoad } from '../route-balancing.js';
import { validRouteProofDate, normalizeRouteProof, normalizeRouteProofList, findRouteProof, removeRouteProof } from '../route-proof.js';

// Pattern-fake dummy data only. Route-sheet trio re-audit (last touched 2026-12-18).
const T = '2026-12-18';
const load = (o = {}) => ({ id: 'RB-1', date: T, collector: 'Collector A', mohallas: ['Bani'], stopsPlanned: 10, ...o });
const proof = (o = {}) => ({ id: 'RP-1', route: 'Route A', date: T, collector: 'Collector A', planned: ['Stop 1', 'Stop 2'], visited: ['Stop 1'], skipped: [{ stop: 'Stop 2', reason: 'Band tha' }], ...o });

test('1 sequencing fullwidth promise date, unpaid month and due fold', () => {
  assert.equal(isWaadaBroken({ promiseDate: '２０２６-１２-０１' }, T), true);
  const r = sequenceRouteStops([
    { mohalla: 'Bani', totalDue: '１，０００', earliestUnpaidMonth: '２０２６-０７' },
    { mohalla: 'Bani', totalDue: 5 },
  ], { todayStr: T });
  assert.equal(r.groups[0].pendingDue, 1005);
});
test('2 sequencing tatweel/zero-width mohalla alias, outcome and promise status', () => {
  assert.equal(routeMohallaKey({ mohalla: 'Ba\u0640ni' }), 'banii');
  assert.equal(routeMohallaKey({ mohalla: 'Ba\u200bni' }), 'banii');
  assert.equal(isRouteStopCollected({ outcome: 'pa\u200bid' }), true);
  assert.equal(isWaadaBroken({ promiseStatus: 'bro\u0640ken' }, T), true);
});
test('3 sequencing placeholder mohalla falls through to area or unassigned', () => {
  assert.equal(routeMohallaKey({ mohalla: 'N/A', area: 'Gangall' }), 'gangall');
  assert.equal(routeMohallaKey({ mohalla: 'unknown' }), 'unassigned');
  assert.equal(routeMohallaKey({ mohalla: '---' }), 'unassigned');
  assert.equal(routeMohallaLabel({ mohalla: 'null' }), 'Unassigned');
});
test('4 sequencing archived/deleted stops are never pending or waada-broken', () => {
  const r = sequenceRouteStops([
    { id: 'a', mohalla: 'Bani', totalDue: 500, archived: 'true', promiseDate: '2026-12-01' },
    { id: 'b', mohalla: 'Bani', totalDue: 300, status: 'deleted' },
  ], { todayStr: T });
  assert.equal(r.groups[0].pendingDue, 0);
  assert.equal(r.groups[0].pendingStops, 0);
  assert.ok(r.stops.every((s) => !s.waadaBroken));
});
test('5 sequencing absurd total due never inflates a mohalla', () => {
  const r = sequenceRouteStops([
    { mohalla: 'Bani', totalDue: 1e15 },
    { mohalla: 'Bani', totalDue: '999999999999' },
  ], { todayStr: T });
  assert.equal(r.groups[0].pendingDue, 0);
});
test('6 sequencing duplicate customer stop counts once', () => {
  const r = sequenceRouteStops([
    { customerId: 'CUST-001', mohalla: 'Bani', totalDue: 500, name: 'Fake A' },
    { customerId: 'cust 1', mohalla: 'Bani', totalDue: 500, name: 'Fake A' },
  ], { todayStr: T });
  assert.equal(r.stops.length, 1);
  assert.equal(r.groups[0].pendingDue, 500);
});
test('7 sequencing throwing getter and compareAreas never crash the sheet', () => {
  const evil = { mohalla: 'Bani', totalDue: 5 };
  Object.defineProperty(evil, 'name', { get() { throw new Error('x'); } });
  const r = sequenceRouteStops([evil, { mohalla: 'Gangall', totalDue: 5 }], {
    todayStr: T,
    compareAreas() { throw new Error('y'); },
  });
  assert.equal(r.stops.length, 2);
});
test('8 balancing placeholder id, collector and mohalla refused', () => {
  assert.equal(normalizeRouteLoadRecord(load({ id: 'null' })), null);
  assert.equal(normalizeRouteLoadRecord(load({ collector: 'N/A' })), null);
  assert.equal(normalizeRouteLoadRecord(load({ mohallas: ['---', 'unknown'] })), null);
  assert.deepEqual(normalizeRouteLoadRecord(load({ mohallas: ['---', 'Bani'] })).mohallas, ['Bani']);
});
test('9 balancing numeric id reads, bool and array ids refused', () => {
  assert.equal(normalizeRouteLoadRecord(load({ id: 7 })).id, '7');
  assert.equal(normalizeRouteLoadRecord(load({ id: true })), null);
  assert.equal(normalizeRouteLoadRecord(load({ id: ['RB-1'] })), null);
});
test('10 balancing fullwidth date and stop count fold', () => {
  assert.equal(validRouteLoadDate('２０２６-１２-１８'), true);
  const r = normalizeRouteLoadRecord(load({ date: '２０２６-１２-１８', stopsPlanned: '１２' }));
  assert.equal(r.date, T);
  assert.equal(r.stopsPlanned, 12);
});
test('11 balancing tatweel/zero-width collector and mohalla identity', () => {
  assert.equal(normalizeRouteLoadList([load(), load({ id: 'RB-2', collector: 'Collector\u200b A' })]).length, 1);
  assert.equal(normalizeRouteLoadRecord(load({ mohallas: ['Ba\u0640ni', 'Bani'] })).mohallas.length, 1);
});
test('12 balancing canonical id variant duplicate, find and remove', () => {
  assert.equal(normalizeRouteLoadList([load(), load({ id: 'rb 1', collector: 'Collector B' })]).length, 1);
  assert.notEqual(findRouteLoadRecord([load()], 'rb-01'), null);
  assert.equal(removeRouteLoad([load()], 'RB 1').length, 0);
});
test('13 balancing throwing getter record does not kill the list', () => {
  const evil = load({ id: 'RB-9' });
  Object.defineProperty(evil, 'collector', { get() { throw new Error('x'); } });
  assert.equal(normalizeRouteLoadList([evil, load()]).length, 1);
});
test('14 balancing absurd year refused', () => {
  assert.equal(validRouteLoadDate('9999-12-31'), false);
  assert.equal(validRouteLoadDate('2101-01-01'), false);
});
test('15 proof placeholder id, route, stop and reason refused', () => {
  assert.equal(normalizeRouteProof(proof({ id: 'null' })), null);
  assert.equal(normalizeRouteProof(proof({ route: 'N/A' })), null);
  assert.equal(normalizeRouteProof(proof({ skipped: [{ stop: 'Stop 2', reason: 'n/a' }] })), null);
  assert.equal(normalizeRouteProof(proof({ planned: ['---', 'Stop 2'], visited: ['---'] })), null);
});
test('16 proof numeric id reads, bool id refused', () => {
  assert.equal(normalizeRouteProof(proof({ id: 7 })).id, '7');
  assert.equal(normalizeRouteProof(proof({ id: true })), null);
});
test('17 proof fullwidth date folds and absurd year refused', () => {
  assert.equal(validRouteProofDate('２０２６-１２-１８'), T);
  assert.equal(validRouteProofDate('9999-12-31'), null);
});
test('18 proof tatweel/zero-width stop and route identity', () => {
  assert.equal(normalizeRouteProof(proof({ visited: ['St\u200bop 1'] })).visited[0], 'Stop 1');
  assert.equal(normalizeRouteProofList([proof(), proof({ id: 'RP-2', route: 'Route\u0640 A' })]).length, 1);
});
test('19 proof canonical id variant duplicate, find and remove', () => {
  assert.equal(normalizeRouteProofList([proof(), proof({ id: 'rp 1', route: 'Route B' })]).length, 1);
  assert.notEqual(findRouteProof([proof()], 'rp-01'), null);
  assert.equal(removeRouteProof([proof()], 'RP 1').length, 0);
});
test('20 proof throwing getter does not kill the list', () => {
  const evil = proof({ id: 'RP-9', route: 'Route B' });
  Object.defineProperty(evil, 'planned', { get() { throw new Error('x'); } });
  assert.equal(normalizeRouteProofList([evil, proof()]).length, 1);
});
