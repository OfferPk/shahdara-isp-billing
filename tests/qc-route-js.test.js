import test from 'node:test';
import assert from 'node:assert/strict';
import {
  routeMohallaKey, routeMohallaLabel, isRouteStopCollected, isWaadaBroken,
  sequenceRouteStops, restoreRouteOrder,
} from '../route-sequencing.js';
import {
  validRouteLoadDate, normalizeRouteLoadRecord, normalizeRouteLoadList,
  routeLoadCsv, routeLoadRecordHtml, routeLoadsForDate,
} from '../route-balancing.js';
import {
  validRouteProofDate, normalizeRouteProof, normalizeRouteProofList, routeProofCsv,
} from '../route-proof.js';

// Pattern-fake data only.
const TODAY = '2026-12-18';
const load = (o = {}) => ({
  id: 'r1', date: TODAY, collector: 'Collector A', mohallas: ['Bani'], stopsPlanned: 10, ...o,
});
const proof = (o = {}) => ({
  id: 'p1', route: 'Route A', date: TODAY, collector: 'Collector A',
  planned: ['Stop 1', 'Stop 2'], visited: ['Stop 1'],
  skipped: [{ stop: 'Stop 2', reason: 'Band tha' }], ...o,
});

test('1 blank/non-string mohalla falls through to area; bidi marks strip', () => {
  assert.equal(routeMohallaKey({ mohalla: '   ', area: 'Gangall' }), 'gangall');
  assert.equal(routeMohallaKey({ mohalla: ['Bani'], area: 'Gangall' }), 'gangall');
  assert.equal(routeMohallaKey({ mohalla: true }), 'unassigned');
  assert.equal(routeMohallaKey({ mohalla: 'Ba\u202eni' }), 'banii');
  assert.equal(routeMohallaLabel({ mohalla: '\u202eBani' }), 'Banii');
});

test('2 null stops/options and non-object stops never throw or spread', () => {
  assert.equal(routeMohallaKey(null), 'unassigned');
  assert.equal(isRouteStopCollected(null), false);
  const { stops } = sequenceRouteStops(['abc', 42, null], null);
  assert.equal(stops.length, 3);
  assert.equal(stops[0]['0'], undefined);
});

test('3 outcome and promiseStatus fold case and whitespace', () => {
  assert.equal(isRouteStopCollected({ outcome: 'Paid' }), true);
  assert.equal(isRouteStopCollected({ outcome: ' partial ' }), true);
  assert.equal(isWaadaBroken({ promiseStatus: ' Broken ' }, TODAY), true);
});

test('4 promise dates are real calendar dates; Urdu digits fold', () => {
  assert.equal(isWaadaBroken({ promiseDate: '2026-02-31' }, TODAY), false);
  assert.equal(isWaadaBroken({ promiseDate: '۲۰۲۶-۱۲-۰۱' }, TODAY), true);
  assert.equal(isWaadaBroken({ promiseDate: '2026-12-01' }, '۲۰۲۶-۱۲-۱۸'), true);
});

test('5 totalDue: Urdu/comma strings read; hex/bool/array/negative are zero', () => {
  const { groups } = sequenceRouteStops([
    { id: 'a', mohalla: 'Bani', totalDue: '۵۰۰' },
    { id: 'b', mohalla: 'Bani', totalDue: '1,000' },
    { id: 'c', mohalla: 'Bani', totalDue: '0x10' },
    { id: 'd', mohalla: 'Bani', totalDue: true },
    { id: 'e', mohalla: 'Bani', totalDue: [700] },
    { id: 'f', mohalla: 'Gangall', totalDue: -500 },
    { id: 'g', mohalla: 'Gangall', totalDue: 300 },
  ], { todayStr: TODAY });
  assert.equal(groups[0].pendingDue, 1500);
  assert.equal(groups[1].pendingDue, 300);
});

test('6 earliestUnpaidMonth must be a real YYYY-MM; garbage is undated', () => {
  const { stops } = sequenceRouteStops([
    { id: 'garbage', mohalla: 'Bani', totalDue: 5, earliestUnpaidMonth: 'abc' },
    { id: 'm13', mohalla: 'Bani', totalDue: 5, earliestUnpaidMonth: '2026-13' },
    { id: 'real', mohalla: 'Bani', totalDue: 5, earliestUnpaidMonth: '۲۰۲۶-۰۷' },
  ], { todayStr: TODAY });
  assert.equal(stops[0].id, 'real');
});

test('7 compareAreas NaN/non-number falls back to label order', () => {
  const { groups } = sequenceRouteStops([
    { id: 'a', mohalla: 'Gangall', totalDue: 5 },
    { id: 'b', mohalla: 'Bani', totalDue: 5 },
  ], { todayStr: TODAY, compareAreas: () => NaN });
  assert.deepEqual(groups.map((g) => g.label), ['Banii', 'Gangall']);
});

test('8 restoreRouteOrder: only real integer indexes restore position', () => {
  const restored = restoreRouteOrder([
    { id: 'bool', originalIndex: true },
    { id: 'second', originalIndex: 1 },
    { id: 'str', originalIndex: '0' },
    { id: 'first', originalIndex: 0 },
    { id: 'neg', originalIndex: -5 },
  ]);
  assert.deepEqual(restored.map((s) => s.id), ['first', 'second', 'bool', 'str', 'neg']);
});

test('9 balancing mohallas dedupe by case/whitespace identity', () => {
  const record = normalizeRouteLoadRecord(load({ mohallas: ['Bani', ' bani ', 'BANI', 'Gangall'] }));
  assert.deepEqual(record.mohallas, ['Bani', 'Gangall']);
});

test('10 collector identity folds double space and bidi marks', () => {
  const list = normalizeRouteLoadList([
    load(),
    load({ id: 'r2', collector: 'Collector  A' }),
    load({ id: 'r3', collector: 'Collector\u202e A' }),
  ]);
  assert.equal(list.length, 1);
});

test('11 stop counts read numeric/Urdu strings; absurd counts refused', () => {
  assert.equal(normalizeRouteLoadRecord(load({ stopsPlanned: '12' })).stopsPlanned, 12);
  assert.equal(normalizeRouteLoadRecord(load({ stopsPlanned: '۱۲' })).stopsPlanned, 12);
  assert.equal(normalizeRouteLoadRecord(load({ stopsPlanned: 1000000000 })), null);
  assert.equal(normalizeRouteLoadRecord(load({ stopsPlanned: true })), null);
  assert.equal(normalizeRouteLoadRecord(load({ stopsPlanned: '0x10' })), null);
});

test('12 load dates fold Urdu digits and store ASCII; year 0000 refused', () => {
  assert.equal(validRouteLoadDate('۲۰۲۶-۱۲-۱۸'), true);
  assert.equal(validRouteLoadDate('0000-02-29'), false);
  const record = normalizeRouteLoadRecord(load({ date: '۲۰۲۶-۱۲-۱۸' }));
  assert.equal(record.date, TODAY);
  assert.equal(routeLoadsForDate([record], '۲۰۲۶-۱۲-۱۸').length, 1);
});

test('13 load CSV neutralises formula cells', () => {
  const csv = routeLoadCsv([load({ collector: '=cmd', note: '+evil' })]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'+evil"));
});

test('14 load text strips control/bidi marks; HTML escapes quotes', () => {
  const html = routeLoadRecordHtml(load({ note: "ok\u202eevil\u0007 'x'" }));
  assert.ok(!html.includes('\u202e'));
  assert.ok(html.includes('&#39;x&#39;'));
});

test('15 proof list enforces one proof per route day on load', () => {
  assert.equal(normalizeRouteProofList([proof(), proof({ id: 'p2' })]).length, 1);
  assert.equal(normalizeRouteProofList([proof(), proof({ id: 'p2', route: 'Route  A' })]).length, 1);
});

test('16 stop identity folds whitespace/NFKC; planned spelling wins', () => {
  const a = normalizeRouteProof(proof({ planned: ['Stop  1', 'Stop 2'] }));
  assert.deepEqual(a.visited, ['Stop 1']);
  const b = normalizeRouteProof(proof({ visited: ['Ｓｔｏｐ 1'] }));
  assert.deepEqual(b.visited, ['Stop 1']);
  const c = normalizeRouteProof(proof({ visited: ['STOP 1'] }));
  assert.deepEqual(c.visited, ['Stop 1']);
});

test('17 proof dates fold Urdu digits to ASCII; year 0000 refused', () => {
  assert.equal(validRouteProofDate('۲۰۲۶-۱۲-۱۸'), TODAY);
  assert.equal(validRouteProofDate('0000-02-29'), null);
});

test('18 proof CSV neutralises formula cells', () => {
  const csv = routeProofCsv([proof({ route: '=cmd', collector: '+evil' })]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'+evil"));
});

test('19 proof text strips control/bidi marks from route and reason', () => {
  const clean = normalizeRouteProof(proof({
    route: 'Route\u202e A',
    skipped: [{ stop: 'Stop 2', reason: 'band\u0007 tha' }],
  }));
  assert.equal(clean.route, 'Route A');
  assert.equal(clean.skipped[0].reason, 'band tha');
});

test('20 a visited stop listed twice is refused, never silently dropped', () => {
  assert.equal(normalizeRouteProof(proof({ visited: ['Stop 1', 'stop 1'] })), null);
  assert.equal(normalizeRouteProof([]), null);
});
