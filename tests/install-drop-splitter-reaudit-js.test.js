// Installation drop-cable / splitter-occupancy / splitter-port-swap
// JS re-audit batch. Pattern-fake data only; no real customer data.
// One pin per numbered fix in the PR (20 fixes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as dc from '../drop-cable.js';
import * as so from '../splitter-occupancy.js';
import * as sw from '../splitter-port-swap.js';

const R = (o = {}) => ({ id: 'DC-1', customer: 'Fake One', date: '2026-11-01', condition: 'good', routeNote: 'pole 3', ...o });
const E = (o = {}) => ({ id: 'SO-1', splitter: 'SP-1', segment: 'Seg A', port: 3, status: 'free', customer: '', date: '2026-11-01', updates: [], ...o });

test('1 drop condition contraction negation is never good', () => {
  assert.equal(dc.cleanDropCableCondition("isn't good"), 'poor');
  assert.equal(dc.cleanDropCableCondition("isn't poor"), 'watch');
  assert.equal(dc.cleanDropCableCondition('not good'), 'poor');
});

test('2 drop gone status/flag variants are excluded', () => {
  assert.equal(dc.normalizeDropCableRecord(R({ status: 'deleted' })), null);
  assert.equal(dc.normalizeDropCableRecord(R({ archived: 'y' })), null);
  assert.equal(dc.normalizeDropCableRecord(R({ deleted: 'on' })), null);
  assert.notEqual(dc.normalizeDropCableRecord(R({ status: 'not deleted' })), null);
});

test('3 drop placeholder punctuation variants refused/cleared', () => {
  assert.equal(dc.normalizeDropCableRecord(R({ customer: 'unknown..' })), null);
  assert.equal(dc.normalizeDropCableRecord(R({ routeNote: '---' })).routeNote, '');
});

test('4 drop getter-throw record does not crash the list', () => {
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(dc.normalizeDropCableList([bad, R()]).length, 1);
});

test('5 drop fullwidth condition, hyphen date and id letters fold', () => {
  assert.equal(dc.cleanDropCableCondition('ｐｏｏｒ'), 'poor');
  assert.equal(dc.validDropCableDate('2026－11－01'), '2026-11-01');
  assert.notEqual(dc.findDropCableRecord([R()], 'ＤＣ-１'), null);
});

test('6 drop same-date latest agrees between history and watch list', () => {
  const list = [R({ id: 'DC-10', condition: 'poor' }), R({ id: 'DC-2', condition: 'good' })];
  assert.equal(
    dc.latestDropCableCondition(list, 'Fake One'),
    dc.customerLatestDropCableConditions(list)[0].condition,
  );
});

test('7 drop id find/dedupe is case-insensitive, display kept', () => {
  assert.notEqual(dc.findDropCableRecord([R()], 'dc-1'), null);
  assert.equal(dc.normalizeDropCableList([R(), R({ id: 'dc-1', condition: 'poor' })]).length, 1);
  assert.equal(dc.normalizeDropCableList([R()])[0].id, 'DC-1');
});

test('8 occupancy status punctuation and synonyms parse, busy refused', () => {
  assert.equal(so.normalizeSplitterOccupancyList([E({ status: 'occupied!', customer: 'Fake One' })])[0].status, 'occupied');
  assert.equal(so.normalizeSplitterOccupancyList([E({ status: 'vacant' })])[0].status, 'free');
  assert.equal(so.normalizeSplitterOccupancyList([E({ status: 'busy' })]).length, 0);
});

test('9 occupancy gone variants are excluded', () => {
  assert.equal(so.normalizeSplitterOccupancyList([
    E({ archived: 'y' }),
    E({ id: 'SO-2', port: 4, deleted: true }),
  ]).length, 0);
});

test('10 occupancy placeholder punctuation splitter/customer refused', () => {
  assert.equal(so.normalizeSplitterOccupancyList([E({ splitter: 'unknown..' })]).length, 0);
  assert.equal(so.normalizeSplitterOccupancyList([E({ status: 'occupied', customer: 'TBD!' })]).length, 0);
});

test('11 occupancy fullwidth status and hyphen date fold', () => {
  assert.equal(so.normalizeSplitterOccupancyList([E({ status: 'ｆｒｅｅ', date: '2026－11－01' })]).length, 1);
});

test('12 occupancy getter-throw entry/update does not crash', () => {
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const badU = {};
  Object.defineProperty(badU, 'date', { get() { throw new Error('x'); } });
  assert.equal(so.normalizeSplitterOccupancyList([bad, E({ updates: [badU] })]).length, 1);
});

test('13 occupancy current state derives from latest newer update', () => {
  const rows = so.normalizeSplitterOccupancyList([
    E({ updates: [{ date: '2026-11-05', status: 'occupied', customer: 'Fake One' }] }),
  ]);
  assert.equal(rows[0].status, 'occupied');
  assert.equal(rows[0].date, '2026-11-05');
  assert.equal(rows[0].customer, 'Fake One');
});

test('14 occupancy splitter reference variants are one splitter/port', () => {
  assert.equal(so.normalizeSplitterOccupancyList([
    E({ splitter: 'Splitter #12' }),
    E({ id: 'SO-2', splitter: 'SPLITTER-12', status: 'occupied', customer: 'Fake Two' }),
  ]).length, 1);
  assert.equal(so.splitterPortsForSplitter([E({ splitter: 'Splitter #12' })], 'splitter 012').length, 1);
});

test('15 swap box reference variants still match the dead lock', () => {
  const lock = [{ boxId: 'BOX-12', port: 3, lockedAt: '2026-11-01T00:00:00.000Z', note: 'dead' }];
  assert.equal(sw.isPortDead('Box #12', 3, lock), true);
  assert.equal(sw.isPortDead('box 012', 3, lock), true);
  assert.equal(sw.isPortDead('BOX-13', 3, lock), false);
});

test('16 swap placeholder punctuation box is refused', () => {
  assert.equal(sw.sanitizeDeadPorts([{ boxId: 'unknown..', port: 3 }, { boxId: 'TBD!', port: 4 }]).length, 0);
});

test('17 swap fullwidth box letters match the lock', () => {
  const lock = [{ boxId: 'BOX-12', port: 3, lockedAt: '', note: '' }];
  assert.equal(sw.isPortDead('ＢＯＸ-１２', 3, lock), true);
});

test('18 swap getter-throw dead entry/customer does not crash', () => {
  const bad = {};
  Object.defineProperty(bad, 'boxId', { get() { throw new Error('x'); } });
  const badC = {};
  Object.defineProperty(badC, 'id', { get() { throw new Error('x'); } });
  assert.equal(sw.sanitizeDeadPorts([bad, { boxId: 'BOX-1', port: 3 }]).length, 1);
  assert.equal(sw.validatePortSwap([badC], 'C1', 4, []).code, 'customer-not-found');
});

test('19 swap lockedAt impossible date cleared, fullwidth kept', () => {
  assert.equal(sw.sanitizeDeadPorts([{ boxId: 'BOX-1', port: 3, lockedAt: '2026-02-30' }])[0].lockedAt, '');
  assert.notEqual(sw.sanitizeDeadPorts([{ boxId: 'BOX-1', port: 3, lockedAt: '２０２６-１１-０１' }])[0].lockedAt, '');
});

test('20 swap customer id leading-zero variant validates', () => {
  const customers = [{ id: '001', name: 'Fake One', splitterBoxId: 'BOX-1', splitterPort: 1 }];
  assert.equal(sw.validatePortSwap(customers, '1', 2, []).ok, true);
});
