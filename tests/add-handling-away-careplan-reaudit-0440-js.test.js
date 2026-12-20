import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeHandlingNote, normalizeHandlingNoteList } from '../handling-note.js';
import {
  normalizeTemporarilyAwayFlag, normalizeTemporarilyAwayFlagList,
  isTemporarilyAwayFlagActive, loadTemporarilyAwayFlagList,
} from '../temporarily-away-flag.js';
import { normalizeCarePlanList, carePlanCsv } from '../care-plan.js';

const note = (over = {}) => ({
  id: 'HN-1', customerId: 'CUST-1', text: 'Collect from father only',
  updatedBy: 'Dummy', updatedDate: '2026-10-01', ...over,
});
const flag = (over = {}) => ({
  id: 'AW-1', customerId: 'CUST-1', awayFrom: '2026-10-01',
  returnDate: '2026-10-20', note: 'Harvest', ...over,
});
const plan = (over = {}) => ({
  id: 'CP-1', customer: 'Dummy Customer', actions: ['Visit weekly'],
  reviewDate: '2026-11-01', note: 'Care note', lastReviewedDate: '', followups: [], ...over,
});
const evil = (good) => {
  const e = {};
  Object.defineProperty(e, 'id', { get() { throw new Error('boom'); } });
  return [e, good];
};

// Handling note (7)
test('H1 zero/negative id or customer refused, old id never rewritten', () => {
  assert.equal(normalizeHandlingNote(note({ id: 0 })), null);
  assert.equal(normalizeHandlingNote(note({ id: '-2' })), null);
  assert.equal(normalizeHandlingNote(note({ customerId: '0' })), null);
  assert.equal(normalizeHandlingNote(note()).id, 'HN-1');
});
test('H2 slash/dot updatedDate canonicalised', () => {
  assert.equal(normalizeHandlingNote(note({ updatedDate: '2026/10/01' })).updatedDate, '2026-10-01');
  assert.equal(normalizeHandlingNote(note({ updatedDate: '2026.10.02' })).updatedDate, '2026-10-02');
});
test('H3 throwing-getter record dropped, rest kept', () => {
  assert.equal(normalizeHandlingNoteList(evil(note())).length, 1);
});
test('H4 deleted/archived handling note dropped', () => {
  assert.equal(normalizeHandlingNote(note({ deleted: true })), null);
  assert.equal(normalizeHandlingNote(note({ status: 'archived' })), null);
});
test('H5 control characters stripped from text', () => {
  assert.equal(normalizeHandlingNote(note({ text: 'Collect\u0000 from\u007f father' })).text, 'Collect from father');
});
test('H6 punctuated placeholder text refused, byline emptied', () => {
  assert.equal(normalizeHandlingNote(note({ text: '(none)' })), null);
  assert.equal(normalizeHandlingNote(note({ updatedBy: 'N/A.' })).updatedBy, '');
});
test('H7 non-integer numeric id refused', () => {
  assert.equal(normalizeHandlingNote(note({ id: 1.5 })), null);
  assert.equal(normalizeHandlingNote(note({ customerId: 2.5 })), null);
});

// Temporarily-away flag (7)
test('A8 zero/negative id or customer refused', () => {
  assert.equal(normalizeTemporarilyAwayFlag(flag({ id: 0 })), null);
  assert.equal(normalizeTemporarilyAwayFlag(flag({ customerId: '-1' })), null);
});
test('A9 slash/dot away/return/today dates canonicalised', () => {
  const f = normalizeTemporarilyAwayFlag(flag({ awayFrom: '2026/10/01', returnDate: '2026.10.20' }));
  assert.equal(f.awayFrom, '2026-10-01');
  assert.equal(f.returnDate, '2026-10-20');
  assert.equal(isTemporarilyAwayFlagActive(f, '2026/10/10'), true);
});
test('A10 throwing-getter flag dropped, rest kept', () => {
  assert.equal(normalizeTemporarilyAwayFlagList(evil(flag())).length, 1);
});
test('A11 deleted/archived flag dropped', () => {
  assert.equal(normalizeTemporarilyAwayFlag(flag({ deleted: true })), null);
  assert.equal(normalizeTemporarilyAwayFlag(flag({ status: 'archived' })), null);
});
test('A12 control characters stripped from note', () => {
  assert.equal(normalizeTemporarilyAwayFlag(flag({ note: 'Har\u0000vest\u007f' })).note, 'Harvest');
});
test('A13 punctuated placeholder return date and note mean empty', () => {
  const f = normalizeTemporarilyAwayFlag(flag({ returnDate: '(none)', note: 'N/A.' }));
  assert.notEqual(f, null);
  assert.equal(f.returnDate, '');
  assert.equal(f.note, '');
});
test('A14 BOM-prefixed storage JSON loads', () => {
  const storage = { getItem: () => '\ufeff' + JSON.stringify([flag()]) };
  assert.equal(loadTemporarilyAwayFlagList(storage).length, 1);
});

// Care plan (6)
test('C15 zero/negative care plan id refused', () => {
  assert.equal(normalizeCarePlanList([plan({ id: 0 })]).length, 0);
  assert.equal(normalizeCarePlanList([plan({ id: '-3' })]).length, 0);
});
test('C16 slash/dot review/reviewed/follow-up dates canonicalised', () => {
  const p = normalizeCarePlanList([plan({
    reviewDate: '2026/11/01', lastReviewedDate: '2026.10.15',
    followups: [{ date: '2026/10/10', note: 'Seen' }],
  })])[0];
  assert.equal(p.reviewDate, '2026-11-01');
  assert.equal(p.lastReviewedDate, '2026-10-15');
  assert.equal(p.followups[0].date, '2026-10-10');
});
test('C17 throwing-getter plan dropped, rest kept', () => {
  assert.equal(normalizeCarePlanList(evil(plan())).length, 1);
});
test('C18 deleted/archived care plan dropped', () => {
  assert.equal(normalizeCarePlanList([plan({ deleted: true })]).length, 0);
  assert.equal(normalizeCarePlanList([plan({ status: 'archived' })]).length, 0);
});
test('C19 csv pipe/percent formula guard', () => {
  const csv = carePlanCsv([plan({ customer: '|cmd', note: '%cmd' })]);
  assert.ok(csv.includes("'|cmd"));
  assert.ok(csv.includes("'%cmd"));
});
test('C20 punctuated placeholder customer/action/follow-up refused or dropped', () => {
  assert.equal(normalizeCarePlanList([plan({ customer: '(none)' })]).length, 0);
  assert.equal(normalizeCarePlanList([plan({ actions: ['N/A.', 'Visit weekly'] })])[0].actions.length, 1);
  assert.equal(normalizeCarePlanList([plan({ followups: [{ date: '2026-10-10', note: '(none)' }] })])[0].followups.length, 0);
});
