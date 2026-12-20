import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSafetyNote, normalizeSafetyNoteList, safetyNoteCsv, upsertSafetyNote,
} from '../safety-note.js';
import {
  normalizeToolKitRecord, normalizeToolKitList, isToolKitOutstanding, toolKitAgeDays,
} from '../tool-kit-log.js';
import {
  sanitizeFieldTools, logToolUsage, buildToolFields,
} from '../tool-custody-register.js';

const note = (over = {}) => ({
  id: 'S-1', location: 'Mohalla A', hazard: 'Risky pole',
  dateNoted: '2026-10-01', precaution: 'Do not climb', ...over,
});
const kit = (over = {}) => ({
  id: 'K-1', tool: 'Crimp Tool', issuedTo: 'Dummy Holder',
  issueDate: '2026-10-01', returnDate: '', note: '', ...over,
});
const tool = (over = {}) => ({
  toolId: 'TOOL-101', type: 'fusion-splicer', name: 'Dummy Splicer',
  serial: 'SN-DUMMY-1', assignedToLineman: '', condition: 'good',
  spliceCount: 950, bladeCleavesCount: 0, history: [], createdAt: '', updatedAt: '', ...over,
});
const evil = (good) => {
  const e = {};
  Object.defineProperty(e, 'id', { get() { throw new Error('boom'); } });
  return [e, good];
};

test('S1 zero/negative safety id refused', () => {
  assert.equal(normalizeSafetyNote(note({ id: 0 })), null);
  assert.equal(normalizeSafetyNote(note({ id: -3 })), null);
  assert.equal(normalizeSafetyNote(note({ id: '0' })), null);
});
test('S2 precaution placeholder becomes empty', () => {
  assert.equal(normalizeSafetyNote(note({ precaution: 'N/A' })).precaution, '');
  assert.equal(normalizeSafetyNote(note({ precaution: '-' })).precaution, '');
});
test('S3 slash/dot safety date canonicalised', () => {
  assert.equal(normalizeSafetyNote(note({ dateNoted: '2026/10/01' })).dateNoted, '2026-10-01');
  assert.equal(normalizeSafetyNote(note({ dateNoted: '2026.10.02' })).dateNoted, '2026-10-02');
});
test('S4 exact duplicate safety content deduped, first id kept', () => {
  const list = normalizeSafetyNoteList([note(), note({ id: 'S-2' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'S-1');
  assert.equal(upsertSafetyNote([note()], note({ id: 'S-9' })).length, 1);
});
test('S5 CSV pipe/percent formula guard', () => {
  const csv = safetyNoteCsv([note({ hazard: '|cmd', precaution: '%cmd' })]);
  assert.ok(csv.includes("'|cmd"));
  assert.ok(csv.includes("'%cmd"));
});
test('S6 throwing getter safety record dropped, rest kept', () => {
  assert.equal(normalizeSafetyNoteList(evil(note())).length, 1);
});
test('S7 control characters stripped from safety text', () => {
  assert.equal(normalizeSafetyNote(note({ hazard: 'Risky\u0000 pole\u007f' })).hazard, 'Risky pole');
});
test('K8 zero/negative kit id refused', () => {
  assert.equal(normalizeToolKitRecord(kit({ id: 0 })), null);
  assert.equal(normalizeToolKitRecord(kit({ id: '-2' })), null);
});
test('K9 kit note placeholder becomes empty', () => {
  assert.equal(normalizeToolKitRecord(kit({ note: 'none' })).note, '');
});
test('K10 placeholder return date means outstanding', () => {
  assert.equal(normalizeToolKitRecord(kit({ returnDate: 'N/A' })).returnDate, '');
});
test('K11 second outstanding issue for same tool dropped on normalize', () => {
  assert.equal(normalizeToolKitList([kit(), kit({ id: 'K-2', tool: 'crimp  tool' })]).length, 1);
});
test('K12 isToolKitOutstanding is junk-safe', () => {
  assert.equal(isToolKitOutstanding(null), false);
  assert.equal(isToolKitOutstanding({}), false);
  assert.equal(isToolKitOutstanding({ returnDate: 'N/A' }), true);
  assert.equal(isToolKitOutstanding({ returnDate: '2026-10-02' }), false);
});
test('K13 slash/dot kit dates canonicalised', () => {
  assert.equal(normalizeToolKitRecord(kit({ issueDate: '2026/10/01', returnDate: '2026.10.03' })).returnDate, '2026-10-03');
  assert.equal(toolKitAgeDays('2026/10/01', '2026.10.04'), 3);
});
test('K14 throwing getter kit record dropped, rest kept', () => {
  assert.equal(normalizeToolKitList(evil(kit())).length, 1);
});
test('C15 deleted/archived custody row dropped', () => {
  assert.equal(sanitizeFieldTools([tool({ deleted: true })]).length, 0);
  assert.equal(sanitizeFieldTools([tool({ status: 'archived' })]).length, 0);
});
test('C16 wrong-counter junk delta throws', () => {
  assert.throws(() => logToolUsage([tool()], 'TOOL-101', { splices: 5, cleaves: 'abc' }));
});
test('C17 usage total capped at 1e9', () => {
  assert.equal(logToolUsage([tool({ spliceCount: 999999999 })], 'TOOL-101', { splices: 5000 })[0].spliceCount, 1000000000);
});
test('C18 placeholder condition treated as empty', () => {
  assert.equal(buildToolFields({ type: 'otdr', condition: 'N/A' }).condition, 'good');
});
test('C19 exact duplicate history entry deduped', () => {
  const h = { action: 'assigned', lineman: 'Dummy', date: '2026-10-01', detail: 'x', at: '' };
  assert.equal(sanitizeFieldTools([tool({ history: [h, { ...h }] })])[0].history.length, 1);
});
test('C20 impossible stamp date refused', () => {
  assert.equal(sanitizeFieldTools([tool({ createdAt: '2026-02-30T00:00:00Z' })])[0].createdAt, '');
});
