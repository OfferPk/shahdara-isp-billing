// Installation drop-cable / drop-cable-history / fiber-drum re-audit JS batch.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanDropCableCondition, validDropCableDate, normalizeDropCableRecord,
  normalizeDropCableList, findDropCableRecord, historyForDropCableCustomer,
  customerLatestDropCableConditions,
} from '../drop-cable.js';
import {
  normalizeDropCableHistoryList, findDropCableReplacement,
  addDropCableHistoryFollowUp, dropCableHistorySorted,
  dropCableReplacementsForCustomer,
} from '../drop-cable-history.js';
import {
  sanitizeFiberDrums, addDrum, recordCut, nextDrumId,
  drumUsedMeters, drumRemainingMeters,
} from '../fiber-drum-tracker.js';

const rec = (o = {}) => ({ id: 'DC-1', customer: 'Fake A', date: '2026-12-01', condition: 'poor', routeNote: 'pole', ...o });
const ent = (o = {}) => ({ id: 'DCH-1', customer: 'Fake A', date: '2026-12-01', reason: 'sag', replacedBy: 'Tech', cableLengthM: 10, followUps: [], ...o });
const drum = (o = {}) => ({ drumId: 'DRUM-101', label: 'Fake drum', initialLength: 100, cuts: [], ...o });

test('1 placeholder drop customer/id refused, placeholder route note cleared', () => {
  assert.equal(normalizeDropCableRecord(rec({ customer: 'N/A' })), null);
  assert.equal(normalizeDropCableRecord(rec({ id: 'unknown' })), null);
  assert.equal(normalizeDropCableRecord(rec({ routeNote: 'TBD' })).routeNote, '');
});
test('2 fullwidth digits fold in drop date', () => {
  assert.equal(validDropCableDate('２０２６-１２-０１'), '2026-12-01');
});
test('3 NFC drop customer is one spelling', () => {
  const r = normalizeDropCableRecord(rec({ customer: 'Cafe\u0301 Fake' }));
  assert.equal(r.customer, 'Café Fake');
  assert.equal(historyForDropCableCustomer([r], 'Café Fake').length, 1);
});
test('4 leading-zero drop id is one record, float id refused, id 0 real', () => {
  assert.equal(normalizeDropCableList([rec({ id: '01' }), rec({ id: '1', date: '2026-12-02' })]).length, 1);
  assert.equal(findDropCableRecord([rec({ id: '01' })], '1').id, '1');
  assert.equal(normalizeDropCableRecord(rec({ id: 0 })).id, '0');
  assert.equal(normalizeDropCableRecord(rec({ id: 1.5 })), null);
});
test('5 punctuated and negated condition folds, poor never hidden as watch', () => {
  assert.equal(cleanDropCableCondition('poor!'), 'poor');
  assert.equal(cleanDropCableCondition('Good.'), 'good');
  assert.equal(cleanDropCableCondition('not good'), 'poor');
  assert.equal(cleanDropCableCondition('not-poor'), 'watch');
});
test('6 stored archived/deleted spellings exclude drop records', () => {
  assert.equal(normalizeDropCableList([rec({ archived: 'true' })]).length, 0);
  assert.equal(normalizeDropCableList([rec({ deleted: 1 })]).length, 0);
  assert.equal(normalizeDropCableList([rec({ archived: 'false' })]).length, 1);
});
test('7 natural drop sort: DC-2 before DC-10, Fake 2 before Fake 10', () => {
  const rows = historyForDropCableCustomer([rec({ id: 'DC-10' }), rec({ id: 'DC-2' })], 'Fake A');
  assert.deepEqual(rows.map((r) => r.id), ['DC-2', 'DC-10']);
  const latest = customerLatestDropCableConditions([rec({ id: 'a', customer: 'Fake 10' }), rec({ id: 'b', customer: 'Fake 2' })]);
  assert.deepEqual(latest.map((r) => r.customer), ['Fake 2', 'Fake 10']);
});
test('8 placeholder history customer/reason/replaced-by refused, placeholder follow-up dropped', () => {
  assert.equal(normalizeDropCableHistoryList([ent({ customer: '-' })]).length, 0);
  assert.equal(normalizeDropCableHistoryList([ent({ reason: 'unknown' })]).length, 0);
  assert.equal(normalizeDropCableHistoryList([ent({ replacedBy: 'N/A' })]).length, 0);
  assert.equal(normalizeDropCableHistoryList([ent({ followUps: [{ date: '2026-12-05', note: 'TBD' }] })])[0].followUps.length, 0);
});
test('9 fullwidth digits fold in history date, length and follow-up date', () => {
  const r = normalizeDropCableHistoryList([ent({ date: '２０２６-１２-０１', cableLengthM: '１２.５', followUps: [{ date: '２０２６-１２-０５', note: 'ok' }] })])[0];
  assert.deepEqual([r.date, r.cableLengthM, r.followUps[0].date], ['2026-12-01', 12.5, '2026-12-05']);
});
test('10 NFC history customer is one spelling', () => {
  const r = normalizeDropCableHistoryList([ent({ customer: 'Cafe\u0301 Fake' })])[0];
  assert.equal(r.customer, 'Café Fake');
  assert.equal(dropCableReplacementsForCustomer([r], 'Café Fake').length, 1);
});
test('11 leading-zero history id is one record, float id refused, id 0 real', () => {
  assert.equal(normalizeDropCableHistoryList([ent({ id: '01' }), ent({ id: '1', date: '2026-12-02' })]).length, 1);
  assert.equal(findDropCableReplacement([ent({ id: '01' })], '1').id, '1');
  assert.equal(normalizeDropCableHistoryList([ent({ id: 0 })])[0].id, '0');
  assert.equal(normalizeDropCableHistoryList([ent({ id: 1.5 })]).length, 0);
});
test('12 stored archived/deleted spellings exclude history entries', () => {
  assert.equal(normalizeDropCableHistoryList([ent({ archived: 'yes' })]).length, 0);
  assert.equal(normalizeDropCableHistoryList([ent({ deleted: 'on' })]).length, 0);
  assert.equal(normalizeDropCableHistoryList([ent({ archived: 0 })]).length, 1);
});
test('13 added follow-up is inserted in date order', () => {
  const base = normalizeDropCableHistoryList([ent({ followUps: [{ date: '2026-12-10', note: 'later' }] })]);
  const out = addDropCableHistoryFollowUp(base, 'DCH-1', { date: '2026-12-05', note: 'earlier' });
  assert.deepEqual(out[0].followUps.map((u) => u.date), ['2026-12-05', '2026-12-10']);
});
test('14 natural history sort: Fake 2 before Fake 10', () => {
  const rows = dropCableHistorySorted([ent({ id: 'DCH-10', customer: 'Fake 10' }), ent({ id: 'DCH-2', customer: 'Fake 2' })]);
  assert.deepEqual(rows.map((r) => r.customer), ['Fake 2', 'Fake 10']);
});
test('15 placeholder drum label refused, placeholder cut note cleared', () => {
  assert.equal(sanitizeFiberDrums([drum({ label: 'N/A' })]).length, 0);
  assert.throws(() => addDrum([], { label: 'unknown', initialLength: 100 }), /label/);
  const c = sanitizeFiberDrums([drum({ cuts: [{ date: '2026-12-01', startMark: 0, endMark: 5, note: 'TBD' }] })]);
  assert.equal(c[0].cuts[0].note, '');
});
test('16 fullwidth drum length and marks, Urdu-digit cut date stored ASCII', () => {
  assert.equal(addDrum([], { label: 'Fake', initialLength: '１００' })[0].initialLength, 100);
  const r = recordCut([drum()], [], { drumId: 'DRUM-101', date: '۲۰۲۶-۱۲-۰۱', startMark: '０', endMark: '５' });
  assert.deepEqual([r.cut.date, r.cut.metersUsed], ['2026-12-01', 5]);
});
test('17 NFC drum label is one spelling', () => {
  assert.equal(sanitizeFiberDrums([drum({ label: 'Cafe\u0301 drum' })])[0].label, 'Café drum');
});
test('18 archived drum and deleted cut never resurrect', () => {
  assert.equal(sanitizeFiberDrums([drum({ archived: 'true' })]).length, 0);
  const c = sanitizeFiberDrums([drum({ cuts: [{ date: '2026-12-01', startMark: 0, endMark: 5, deleted: 1 }] })]);
  assert.equal(c[0].cuts.length, 0);
});
test('19 forged string/boolean meters never counted as drum meters', () => {
  assert.equal(drumUsedMeters({ cuts: [{ metersUsed: '50' }, { metersUsed: true }, { metersUsed: 5 }] }), 5);
  assert.equal(drumRemainingMeters({ initialLength: '100', cuts: [] }), 0);
  assert.equal(drumRemainingMeters({ initialLength: true, cuts: [] }), 0);
});
test('20 drum id canonical: DRUM-0101 is DRUM-101, Urdu-digit lookup, unsafe id ignored', () => {
  const clean = sanitizeFiberDrums([drum({ drumId: 'DRUM-0101' }), drum({ drumId: 'DRUM-101', label: 'Other fake' })]);
  assert.deepEqual(clean.map((d) => d.drumId), ['DRUM-101', 'DRUM-102']);
  const r = recordCut([drum()], [], { drumId: ' drum-۱۰۱ ', date: '2026-12-01', startMark: 0, endMark: 5 });
  assert.equal(r.cut.metersUsed, 5);
  assert.equal(nextDrumId([{ drumId: 'DRUM-999999999999999999' }]), 'DRUM-101');
});
