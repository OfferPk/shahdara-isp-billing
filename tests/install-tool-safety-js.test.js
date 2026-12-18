import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeFieldTools, buildToolFields, nextToolId, assignFieldTool, logToolUsage, toolNeedsMaintenance } from '../tool-custody-register.js';
import { validToolKitDate, normalizeToolKitRecord, normalizeToolKitList, findToolKitRecord, upsertToolKitIssue, returnToolKitIssue, outstandingToolKitList, toolKitSummaryText, toolKitCsv, toolKitOutstandingHtml } from '../tool-kit-log.js';
import { normalizeSafetyNote, normalizeSafetyNoteList, findSafetyNote, removeSafetyNote, notesForLocation, safetyNoteLocations, safetyNoteCsv, safetyNoteAllHtml } from '../safety-note.js';

const kit = (o = {}) => ({ id: 'KIT-1', tool: 'Fusion splicer', issuedTo: 'Lineman A', issueDate: '2026-11-01', ...o });
const note = (o = {}) => ({ id: 'S-1', location: 'Mohalla A', hazard: 'Loose pole', dateNoted: '2026-11-01', precaution: 'Stay clear', ...o });

// Custody 1-7
test('1 custody toolId canonical Urdu/lower/leading-zero, duplicate collapses, huge dropped', () => {
  const rows = sanitizeFieldTools([
    { toolId: 'tool-0101', type: 'otdr' }, { toolId: 'TOOL-۱۰۱', type: 'vfl' },
    { toolId: 'TOOL-999999999', type: 'ladder' }]);
  assert.deepEqual(rows.map((r) => r.toolId), ['TOOL-101', 'TOOL-102']);
  assert.equal(nextToolId([{ toolId: 'TOOL-999999999' }]), 'TOOL-101');
});
test('2 custody type/condition punctuation variants canonical', () => {
  assert.equal(buildToolFields({ type: 'Fusion_Splicer' }).type, 'fusion-splicer');
  assert.equal(buildToolFields({ type: ' OTDR. ' }).type, 'otdr');
  assert.equal(buildToolFields({ type: 'ladder', condition: 'Needs Maintenance' }).condition, 'needs-maintenance');
  assert.equal(buildToolFields({ type: 'ladder', condition: 'GOOD.' }).condition, 'good');
});
test('3 custody counter Urdu/grouped in, bool/hex out', () => {
  assert.equal(buildToolFields({ type: 'fusion-splicer', spliceCount: '۱,۰۰۰' }).spliceCount, 1000);
  assert.equal(buildToolFields({ type: 'fusion-splicer', spliceCount: true }).spliceCount, 0);
  assert.equal(buildToolFields({ type: 'fusion-splicer', spliceCount: '0x10' }).spliceCount, 0);
  assert.equal(toolNeedsMaintenance({ type: 'fusion-splicer', spliceCount: '۱۰۰۰' }), true);
});
test('4 custody forge collapsed, placeholder serial/lineman blanked', () => {
  const [r] = sanitizeFieldTools([{ type: 'otdr', name: 'OTDR\nFake\u202eName', serial: '-', assignedToLineman: 'N/A' }]);
  assert.equal(r.name, 'OTDR Fake Name'); assert.equal(r.serial, ''); assert.equal(r.assignedToLineman, '');
});
test('5 custody history action/date canonical, garbage at blanked, forge collapsed', () => {
  const [r] = sanitizeFieldTools([{ type: 'otdr', history: [{ action: 'Assigned', lineman: 'A\nB', date: '۲۰۲۶-۱۱-۰۱', detail: 'x\u200by', at: 'garbage' }] }]);
  assert.deepEqual(r.history[0], { action: 'assigned', lineman: 'A B', date: '2026-11-01', detail: 'xy', at: '' });
});
test('6 custody createdAt/updatedAt garbage blanked, ISO kept', () => {
  const [r] = sanitizeFieldTools([{ type: 'otdr', createdAt: 'not-a-date', updatedAt: '2026-11-01T00:00:00.000Z' }]);
  assert.equal(r.createdAt, ''); assert.equal(r.updatedAt, '2026-11-01T00:00:00.000Z');
});
test('7 custody usage Urdu delta in, bool/hex refused; assign placeholder refused, id variant finds', () => {
  const tools = sanitizeFieldTools([{ toolId: 'TOOL-101', type: 'fusion-splicer', spliceCount: 950 }]);
  assert.equal(logToolUsage(tools, 'tool-0101', { splices: '۶۰' })[0].spliceCount, 1010);
  assert.throws(() => logToolUsage(tools, 'TOOL-101', { splices: true }));
  assert.throws(() => logToolUsage(tools, 'TOOL-101', { splices: '0x10' }));
  assert.throws(() => assignFieldTool(tools, 'TOOL-101', { lineman: '-' }));
});

// Kit 8-14
test('8 kit Urdu/fullwidth date canonical, year 0000 refused', () => {
  assert.equal(validToolKitDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(validToolKitDate('２０２６-１１-０１'), '2026-11-01');
  assert.equal(validToolKitDate('0000-11-01'), null);
});
test('9 kit numeric id in, bool id out, duplicate case variant first wins, find variant', () => {
  assert.equal(normalizeToolKitRecord(kit({ id: 101 })).id, '101');
  assert.equal(normalizeToolKitRecord(kit({ id: true })), null);
  const rows = normalizeToolKitList([kit(), kit({ id: 'kit-1', tool: 'OTDR' })]);
  assert.equal(rows.length, 1); assert.equal(findToolKitRecord(rows, 'KIT-1').tool, 'Fusion splicer');
});
test('10 kit forge collapsed, placeholder tool/holder refused, double-space clash', () => {
  assert.equal(normalizeToolKitRecord(kit({ tool: '-' })), null);
  assert.equal(normalizeToolKitRecord(kit({ issuedTo: 'n/a' })), null);
  const rows = upsertToolKitIssue([kit({ tool: 'Fusion  splicer' })], kit({ id: 'KIT-2', tool: 'fusion splicer' }));
  assert.equal(rows.length, 1);
  assert.equal(normalizeToolKitRecord(kit({ issuedTo: 'A\nB\u202e' })).issuedTo, 'A B');
});
test('11 kit deleted/archived variants excluded', () => {
  assert.equal(normalizeToolKitList([kit(), kit({ id: 'KIT-2', deleted: 'yes' }), kit({ id: 'KIT-3', archived: 1 })]).length, 1);
});
test('12 kit return Urdu date and id variant', () => {
  assert.equal(returnToolKitIssue([kit()], 'kit-1', '۲۰۲۶-۱۱-۰۵')[0].returnDate, '2026-11-05');
});
test('13 kit holder filter/summary double-space fold', () => {
  const rows = [kit({ issuedTo: 'Lineman  A' }), kit({ id: 'KIT-2', tool: 'OTDR', issuedTo: 'lineman a' })];
  assert.equal(outstandingToolKitList(rows, '2026-11-10', 'Lineman A').length, 2);
  assert.match(toolKitSummaryText(rows), /across 1 holder;/);
});
test('14 kit CSV formula defused, CR quoted, html apostrophe escaped', () => {
  const csv = toolKitCsv([kit({ tool: '=cmd', note: 'a\rb' })]);
  assert.ok(csv.includes("'=cmd")); assert.ok(csv.includes('a b'));
  assert.ok(toolKitOutstandingHtml([kit({ tool: "A'B" })], '2026-11-10').includes('A&#39;B'));
});

// Safety 15-20
test('15 safety Urdu date canonical, year 0000 refused', () => {
  assert.equal(normalizeSafetyNote(note({ dateNoted: '۲۰۲۶-۱۱-۰۱' })).dateNoted, '2026-11-01');
  assert.equal(normalizeSafetyNote(note({ dateNoted: '0000-11-01' })), null);
});
test('16 safety numeric id in, duplicate variant collapses, find/remove variant', () => {
  assert.equal(normalizeSafetyNote(note({ id: 7 })).id, '7');
  const rows = normalizeSafetyNoteList([note(), note({ id: 's-1', hazard: 'Other' })]);
  assert.equal(rows.length, 1); assert.equal(findSafetyNote(rows, 'S-1').hazard, 'Loose pole');
  assert.equal(removeSafetyNote(rows, 's-1').length, 0);
});
test('17 safety forge collapsed, placeholder refused, location double-space match', () => {
  assert.equal(normalizeSafetyNote(note({ location: '-' })), null);
  assert.equal(normalizeSafetyNote(note({ hazard: 'n/a' })), null);
  assert.equal(notesForLocation([note({ location: 'Mohalla  A' })], 'mohalla a').length, 1);
  assert.equal(normalizeSafetyNote(note({ hazard: 'Dog\nnear\u202e gate' })).hazard, 'Dog near gate');
});
test('18 safety deleted/archived excluded', () => {
  assert.equal(normalizeSafetyNoteList([note(), note({ id: 'S-2', deleted: true }), note({ id: 'S-3', status: 'Archived' })]).length, 1);
});
test('19 safety locations double-space variant one entry', () => {
  assert.deepEqual(safetyNoteLocations([note(), note({ id: 'S-2', location: 'Mohalla  A' })]), ['Mohalla A']);
});
test('20 safety CSV formula defused, CR quoted, html apostrophe escaped', () => {
  const csv = safetyNoteCsv([note({ hazard: '=cmd', precaution: 'a\rb' })]);
  assert.ok(csv.includes("'=cmd")); assert.ok(csv.includes('a b'));
  assert.ok(safetyNoteAllHtml([note({ hazard: "A'B" })]).includes('A&#39;B'));
});
