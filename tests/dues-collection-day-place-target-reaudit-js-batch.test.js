// Dues preferred-collection-day/collection-place-note/mohalla-collection-target
// re-audit JS batch — 20 counted fixes. Pattern-fake data only.
import * as P from '../preferred-collection-day.js';
import * as C from '../collection-place-note.js';
import * as M from '../mohalla-collection-target.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const note = { id: 'PCD-1', customerId: 'CUST-1', kind: 'weekday', weekday: 6, reason: 'Salary day', notedBy: 'Collector One', notedDate: '2026-10-06' };
const base = { id: 'MCT-1', mohalla: 'Shahdara', month: '2026-10', targetCents: 100000, actualCents: 90000 };
const getter = (obj, key) => Object.defineProperty({ ...obj }, key, { get() { throw new Error('boom'); } });

test('1 preferred placeholder id/customer refused', () => {
  assert.equal(P.normalizePreferredCollectionDay({ ...note, id: 'undefined' }), null);
  assert.equal(P.normalizePreferredCollectionDay({ ...note, customerId: 'N/A' }), null);
  assert.equal(P.normalizePreferredCollectionDay({ ...note, customerId: '-' }), null);
});
test('2 preferred placeholder reason refused, notedBy dropped', () => {
  assert.equal(P.normalizePreferredCollectionDay({ ...note, reason: 'unknown' }), null);
  assert.equal(P.normalizePreferredCollectionDay({ ...note, notedBy: 'null' }).notedBy, '');
});
test('3 preferred fullwidth weekday and noted date fold', () => {
  const got = P.normalizePreferredCollectionDay({ ...note, weekday: '６', notedDate: '２０２６-１０-０６' });
  assert.equal(got.weekday, 6);
  assert.equal(got.notedDate, '2026-10-06');
});
test('4 preferred year 0000 date refused', () => {
  assert.equal(P.isStrictPreferredCollectionDayDate('0000-02-29'), false);
  assert.equal(P.normalizePreferredCollectionDay({ ...note, notedDate: '0000-01-01' }), null);
});
test('5 preferred getter-safe normalize and list', () => {
  assert.equal(P.normalizePreferredCollectionDay(getter(note, 'reason')), null);
  assert.equal(P.normalizePreferredCollectionDayList([getter(note, 'reason'), note]).length, 1);
});
test('6 preferred canonical customer dup replace lookup', () => {
  assert.equal(P.normalizePreferredCollectionDayList([note, { ...note, id: 'PCD-2', customerId: 'cust 1' }]).length, 1);
  assert.equal(P.recordPreferredCollectionDay([note], { ...note, id: 'PCD-2', customerId: 'CUST_1', reason: 'Pension day' }).length, 1);
  assert.equal(P.preferredCollectionDayForCustomer([note], 'cust-1').id, 'PCD-1');
});
test('7 preferred tatweel bidi strip and weekday name clean', () => {
  assert.equal(P.normalizePreferredCollectionDay({ ...note, reason: 'Sal\u0640\u0640ary\u202E day' }).reason, 'Salary day');
  assert.equal(P.preferredCollectionDayText(note, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', '  Satur\u0640day\u202E  ']), 'Every Saturday — Salary day');
});
test('8 collection proto constructor place is no place', () => {
  assert.equal(C.normalizeCollectionPlace('__proto__'), '');
  assert.equal(C.normalizeCollectionPlace('constructor'), '');
  assert.equal(C.normalizeCollectionNote({ place: '__proto__' }), null);
});
test('9 collection place separator fullwidth tatweel fold, unknown still dropped', () => {
  assert.equal(C.normalizeCollectionPlace('shop-counter'), 'shop');
  assert.equal(C.normalizeCollectionPlace('field_visit'), 'field');
  assert.equal(C.normalizeCollectionPlace('ｓｈｏｐ'), 'shop');
  assert.equal(C.normalizeCollectionPlace('دک\u0640\u0640ان'), 'shop');
  assert.equal(C.normalizeCollectionPlace('counter'), '');
  assert.equal(C.normalizeCollectionPlace('home'), '');
});
test('10 collection placeholder collector mohalla dropped', () => {
  assert.equal(C.normalizeCollectionNote({ collectedBy: 'undefined', mohalla: 'N/A' }), null);
  assert.deepEqual(C.normalizeCollectionNote({ collectedBy: '-', place: 'shop', mohalla: 'unknown' }), { place: 'shop' });
});
test('11 collection damaged primary falls back to stored fields', () => {
  assert.deepEqual(
    C.normalizeCollectionNote({ collectedBy: 'Collector One', place: 'office', collectionPlace: 'field', mohalla: '', collectionMohalla: 'Mohalla A' }),
    { collectedBy: 'Collector One', place: 'field', mohalla: 'Mohalla A' });
});
test('12 collection getter-safe note and labels', () => {
  assert.deepEqual(C.normalizeCollectionNote(getter({ place: 'shop' }, 'collectedBy')), { place: 'shop' });
  assert.equal(C.collectionNoteLineText({ collectedBy: 'Collector One', place: 'shop' }, getter({}, 'shop')), 'Collected by Collector One · Shop');
});
test('13 collection labels cleaned placeholder fallback name never lost', () => {
  assert.equal(C.collectionNoteLineText({ collectedBy: 'Collector One', place: 'shop' }, { collectedBy: 'Collector:', shop: 'undefined' }), 'Collector: Collector One · Shop');
  assert.equal(C.collectionNoteLineText({ place: 'field' }, { field: 'Fie\u0640ld\u202E' }), 'Field');
});
test('14 mohalla placeholder id mohalla refused, missing skips placeholder', () => {
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, id: 'undefined' }]).length, 0);
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, mohalla: 'N/A' }]).length, 0);
  assert.deepEqual(M.missingTargetMohallas(['undefined', 'Ziarat'], [base], '2026-10'), ['Ziarat']);
});
test('15 mohalla canonical dup and ledger match', () => {
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, mohalla: 'Gali-1' }, { ...base, id: 'MCT-2', mohalla: 'gali 1' }]).length, 1);
  assert.equal(M.checkActualAgainstLedger([{ ...base, mohalla: 'Gali-1' }], [{ mohalla: 'gali_1', month: '2026-10', amountCents: 90000 }], '2026-10').matched.length, 1);
});
test('16 mohalla sub-paisa refused, exact paisa kept', () => {
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, targetCents: undefined, target: '10.005' }]).length, 0);
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, actualCents: undefined, actual: 10.999 }]).length, 0);
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, targetCents: undefined, target: '10.50' }])[0].targetCents, 1050);
});
test('17 mohalla paisa display never rounds to rupees', () => {
  assert.ok(M.mohallaCollectionTargetText({ ...base, targetCents: 1050, actualCents: 1050 }).includes('Rs. 10.50'));
});
test('18 mohalla getter-safe list and ledger', () => {
  assert.equal(M.normalizeMohallaCollectionTargetList([getter(base, 'mohalla'), base]).length, 1);
  assert.equal(M.checkActualAgainstLedger([base], [getter(base, 'mohalla')], '2026-10').matched.length, 0);
});
test('19 mohalla canonical id dup find remove', () => {
  assert.equal(M.normalizeMohallaCollectionTargetList([base, { ...base, id: 'mct 1', mohalla: 'Ziarat' }]).length, 1);
  assert.equal(M.findMohallaCollectionTarget([base], 'mct-1').id, 'MCT-1');
  assert.equal(M.removeMohallaCollectionTarget([base], 'MCT_1').length, 0);
});
test('20 mohalla bidi tatweel clean and csv formula guard', () => {
  assert.equal(M.normalizeMohallaCollectionTargetList([{ ...base, mohalla: 'Gali\u202E  1' }])[0].mohalla, 'Gali 1');
  assert.ok(M.mohallaCollectionTargetCsv([{ ...base, id: '\t=cmd' }]).includes("'=cmd"));
});
