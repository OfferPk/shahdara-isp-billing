import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStrictMohallaChangeDate, normalizeMohallaChangeEntry, normalizeMohallaChangeList,
  recordMohallaChangeEntry, mohallaChangesForCustomer,
} from '../mohalla-change-record.js';
import {
  isStrictMoveHistoryDate, normalizeMoveHistoryEntry, normalizeMoveHistoryList,
  recordMoveHistoryEntry, moveHistoryForCustomer,
} from '../move-house-history.js';
import {
  isStrictGateAccessInstructionDate, normalizeGateAccessInstruction,
  normalizeGateAccessInstructionList,
} from '../gate-access-instruction.js';

// Pattern-fake fixtures only, never a real customer.
const mBase = { id: 'm1', customerId: 'C-101', oldMohalla: 'Mohalla A', newMohalla: 'Mohalla B', changeDate: '2026-12-01', recordedBy: 'Saad' };
const vBase = { id: 'v1', customerId: 'C-101', oldMohalla: 'Mohalla A', oldAddress: 'House 1', newMohalla: 'Mohalla B', newAddress: 'House 2', moveDate: '2026-12-01' };
const gBase = { id: 'g1', customerId: 'C-101', instruction: 'Call first', notedBy: 'Saad', notedDate: '2026-12-01' };
const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

test('1 mohalla: numeric id and customerId are kept', () => {
  assert.ok(normalizeMohallaChangeEntry({ ...mBase, id: 7, customerId: 101 }));
});
test('2 move: numeric id and customerId are kept', () => {
  assert.ok(normalizeMoveHistoryEntry({ ...vBase, id: 7, customerId: 101 }));
});
test('3 mohalla: fullwidth placeholder refused, fullwidth date folded', () => {
  assert.equal(normalizeMohallaChangeEntry({ ...mBase, newMohalla: 'ｎ／ａ' }), null);
  assert.equal(isStrictMohallaChangeDate('２０２６-１２-０１'), true);
});
test('4 move: fullwidth placeholder refused, fullwidth date folded', () => {
  assert.equal(normalizeMoveHistoryEntry({ ...vBase, oldMohalla: '', oldAddress: '', newMohalla: 'ｎ／ａ', newAddress: '' }), null);
  assert.equal(isStrictMoveHistoryDate('２０２６-１２-０１'), true);
});
test('5 mohalla: tatweel and isolate disguised placeholder refused', () => {
  assert.equal(normalizeMohallaChangeEntry({ ...mBase, newMohalla: 'n\u0640/a' }), null);
  assert.equal(normalizeMohallaChangeEntry({ ...mBase, newMohalla: '\u2066unknown\u2069' }), null);
});
test('6 move: tatweel disguised placeholder refused', () => {
  assert.equal(normalizeMoveHistoryEntry({ ...vBase, oldMohalla: '', oldAddress: '', newMohalla: 'n\u0640/a', newAddress: '' }), null);
});
test('7 gate: tatweel, ZWNJ and soft-hyphen disguised placeholder refused', () => {
  assert.equal(normalizeGateAccessInstruction({ ...gBase, instruction: 'n\u0640/a' }), null);
  assert.equal(normalizeGateAccessInstruction({ ...gBase, instruction: 'unk\u200Cnown' }), null);
  assert.equal(normalizeGateAccessInstruction({ ...gBase, instruction: 'unk\u00ADnown' }), null);
});
test('8 mohalla: zero-width space becomes a word space, never joins words', () => {
  assert.equal(normalizeMohallaChangeEntry({ ...mBase, recordedBy: 'call\u200Bfirst' }).recordedBy, 'call first');
});
test('9 move: zero-width space becomes a word space', () => {
  assert.equal(normalizeMoveHistoryEntry({ ...vBase, newAddress: 'House\u200B2' }).newAddress, 'House 2');
});
test('10 mohalla: length cap never splits a surrogate pair', () => {
  const out = normalizeMohallaChangeEntry({ ...mBase, newMohalla: 'A'.repeat(59) + '\u{1F600}xyz' });
  assert.ok(out && !loneSurrogate.test(out.newMohalla));
});
test('11 move: length cap never splits a surrogate pair', () => {
  const out = normalizeMoveHistoryEntry({ ...vBase, newMohalla: 'A'.repeat(59) + '\u{1F600}xyz' });
  assert.ok(out && !loneSurrogate.test(out.newMohalla));
});
test('12 mohalla: year 0000 and absurd year refused', () => {
  assert.equal(isStrictMohallaChangeDate('0000-01-01'), false);
  assert.equal(normalizeMohallaChangeEntry({ ...mBase, changeDate: '9999-12-31' }), null);
});
test('13 move: year 0000 and absurd year refused', () => {
  assert.equal(isStrictMoveHistoryDate('0000-01-01'), false);
  assert.equal(normalizeMoveHistoryEntry({ ...vBase, moveDate: '9999-12-31' }), null);
});
test('14 gate: absurd year refused', () => {
  assert.equal(isStrictGateAccessInstructionDate('9999-12-31'), false);
  assert.equal(normalizeGateAccessInstruction({ ...gBase, notedDate: '9999-12-31' }), null);
});
test('15 mohalla: a throwing getter row is skipped, the list survives', () => {
  const evil = { ...mBase };
  Object.defineProperty(evil, 'newMohalla', { get() { throw new Error('x'); } });
  assert.equal(normalizeMohallaChangeList([evil, mBase]).length, 1);
});
test('16 move: a throwing getter row is skipped', () => {
  const evil = { ...vBase };
  Object.defineProperty(evil, 'newAddress', { get() { throw new Error('x'); } });
  assert.equal(normalizeMoveHistoryList([evil, vBase]).length, 1);
});
test('17 gate: a throwing getter row is skipped', () => {
  const evil = { ...gBase };
  Object.defineProperty(evil, 'instruction', { get() { throw new Error('x'); } });
  assert.equal(normalizeGateAccessInstructionList([evil, gBase]).length, 1);
});
test('18 mohalla: recording the same change twice is refused', () => {
  assert.equal(recordMohallaChangeEntry([mBase], { ...mBase, id: 'm2' }).length, 1);
});
test('19 move: recording the same move twice is refused', () => {
  assert.equal(recordMoveHistoryEntry([vBase], { ...vBase, id: 'v2' }).length, 1);
});
test('20 canonical customer id lookup: spaces and leading zeros match, stored id unchanged', () => {
  assert.equal(mohallaChangesForCustomer([{ ...mBase, customerId: 'C 0101' }], 'c101').length, 1);
  assert.equal(moveHistoryForCustomer([{ ...vBase, customerId: '0101' }], '101').length, 1);
  assert.equal(mohallaChangesForCustomer([{ ...mBase, customerId: 'C 0101' }], 'c101')[0].customerId, 'C 0101');
});
