// Customers duty-roster/oncall-rota/seasonal-risk JS batch pin (20 counted guard fixes).
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validDutyRosterWeek, normalizeDutyRosterEntry, normalizeDutyRosterEntryList,
  dutyRosterEntriesForWeek, findDutyRosterEntryForWeekDay, dutyRosterCsv,
} from '../duty-roster.js';
import {
  normalizeOnCallEntry, normalizeOnCallList, onCallForDate, onCallSummaryText,
  onCallLookupHtml, onCallCsv,
} from '../oncall-rota.js';
import {
  normalizeSeasonalRisk, normalizeSeasonalRiskList, upsertSeasonalRisk, seasonRisks,
  seasonalRiskSeasonHtml, seasonalRiskCsv,
} from '../seasonal-risk.js';

const dr = (o = {}) => ({ id: 'DR-1', week: '2026-11-09', day: 'Monday', staff: 'Staff A', duty: 'Shop cover', postedBy: 'Owner A', ...o });
const oc = (o = {}) => ({ id: 'R-1', person: 'Staff A', startDate: '2026-11-02', endDate: '2026-11-08', coverage: 'night', contactNote: 'Call first', ...o });
const sr = (o = {}) => ({ id: 'SR-1', season: 'monsoon', risk: 'Cable sags', area: 'Mohalla A', action: 'Tighten slack', ...o });

test('1 duty: Urdu-digit week folds to canonical date', () => {
  assert.equal(validDutyRosterWeek('۲۰۲۶-۱۱-۰۹'), true);
  assert.equal(normalizeDutyRosterEntry(dr({ week: '۲۰۲۶-۱۱-۰۹' })).week, '2026-11-09');
});
test('2 duty: year 0000 week refused', () => {
  assert.equal(validDutyRosterWeek('0000-01-01'), false);
  assert.equal(normalizeDutyRosterEntry(dr({ week: '0000-11-09' })), null);
});
test('3 duty: placeholder id/staff/postedBy refused', () => {
  assert.equal(normalizeDutyRosterEntry(dr({ staff: 'N/A' })), null);
  assert.equal(normalizeDutyRosterEntry(dr({ id: 'unknown' })), null);
  assert.equal(normalizeDutyRosterEntry(dr({ postedBy: '-' })), null);
});
test('4 duty: duplicate week+day in a damaged list keeps the first', () => {
  assert.equal(normalizeDutyRosterEntryList([dr(), dr({ id: 'DR-2', staff: 'Staff B' })]).length, 1);
});
test('5 duty: bidi/control characters stripped, bidi-only staff refused', () => {
  assert.equal(normalizeDutyRosterEntry(dr({ staff: '\u202EStaff A\u0007' })).staff, 'Staff A');
  assert.equal(normalizeDutyRosterEntry(dr({ staff: '\u202E' })), null);
});
test('6 duty: CSV formula cells neutralised and quoted', () => {
  assert.ok(dutyRosterCsv([dr({ duty: '=SUM(A1:A2)' })]).includes("'=SUM"));
  assert.ok(dutyRosterCsv([dr({ duty: '=SUM(A1,A2)' })]).includes('"\'=SUM(A1,A2)"'));
});
test('7 duty: week queries fold Urdu digits, invalid week matches nothing', () => {
  assert.equal(dutyRosterEntriesForWeek([dr()], '۲۰۲۶-۱۱-۰۹').length, 1);
  assert.equal(dutyRosterEntriesForWeek([dr()], '0000-11-09').length, 0);
  assert.equal(findDutyRosterEntryForWeekDay([dr()], '۲۰۲۶-۱۱-۰۹', 'mon').id, 'DR-1');
});
test('8 oncall: Urdu-digit dates fold, lookup accepts them', () => {
  assert.equal(normalizeOnCallEntry(oc({ startDate: '۲۰۲۶-۱۱-۰۲', endDate: '۲۰۲۶-۱۱-۰۸' })).startDate, '2026-11-02');
  assert.equal(onCallForDate([oc()], '۲۰۲۶-۱۱-۰۵').length, 1);
});
test('9 oncall: year 0000 date refused', () => {
  assert.equal(normalizeOnCallEntry(oc({ startDate: '0000-11-02' })), null);
});
test('10 oncall: placeholder person refused, placeholder note cleared', () => {
  assert.equal(normalizeOnCallEntry(oc({ person: 'TBD' })), null);
  assert.equal(normalizeOnCallEntry(oc({ contactNote: 'N/A' })).contactNote, '');
});
test('11 oncall: duplicate id in a damaged list keeps the first, summary counts once', () => {
  assert.equal(normalizeOnCallList([oc(), oc({ person: 'Staff B' })]).length, 1);
  assert.ok(onCallSummaryText([oc(), oc()]).startsWith('1 rota entry'));
});
test('12 oncall: blank coverage query means all, coverage aliases fold', () => {
  assert.equal(onCallForDate([oc()], '2026-11-05', '   ').length, 1);
  assert.equal(normalizeOnCallEntry(oc({ coverage: 'week-end' })).coverage, 'weekend');
  assert.equal(onCallForDate([oc()], '2026-11-05', 'nights').length, 1);
});
test('13 oncall: CSV formula cells neutralised and quoted', () => {
  assert.ok(onCallCsv([oc({ contactNote: '@SUM(A1)' })]).includes("'@SUM"));
  assert.ok(onCallCsv([oc({ contactNote: '@SUM(A1,A2)' })]).includes('"\'@SUM(A1,A2)"'));
});
test('14 oncall: lookup HTML shows canonical date/coverage and escapes quotes', () => {
  assert.ok(onCallLookupHtml([oc()], '۲۰۲۶-۱۱-۰۵', 'NIGHT').includes('2026-11-05 (night)'));
  assert.ok(onCallLookupHtml([oc({ person: "Staff O'A" })], '2026-11-05').includes('O&#39;A'));
});
test('15 seasonal: placeholder fields refused, placeholder action cleared', () => {
  assert.equal(normalizeSeasonalRisk(sr({ area: 'unknown' })), null);
  assert.equal(normalizeSeasonalRisk(sr({ season: '-' })), null);
  assert.equal(normalizeSeasonalRisk(sr({ action: 'N/A' })).action, '');
});
test('16 seasonal: duplicate id in a damaged list keeps the first', () => {
  assert.equal(normalizeSeasonalRiskList([sr(), sr({ risk: 'Other risk' })]).length, 1);
});
test('17 seasonal: exact duplicate note under a new id refused on record', () => {
  assert.equal(upsertSeasonalRisk([sr()], sr({ id: 'SR-2', season: 'Monsoon', area: 'mohalla a' })).length, 1);
  assert.equal(upsertSeasonalRisk([sr()], sr({ id: 'SR-2', risk: 'Other risk' })).length, 2);
});
test('18 seasonal: bidi stripped, bidi season query matches, placeholder query empty', () => {
  assert.equal(normalizeSeasonalRisk(sr({ area: '\u2066Mohalla A\u2069' })).area, 'Mohalla A');
  assert.equal(seasonRisks([sr()], '\u202Emonsoon').length, 1);
  assert.equal(seasonRisks([sr()], 'unknown').length, 0);
});
test('19 seasonal: CSV formula cells neutralised and quoted', () => {
  assert.ok(seasonalRiskCsv([sr({ risk: '+SUM(A1)' })]).includes("'+SUM"));
  assert.ok(seasonalRiskCsv([sr({ risk: '+SUM(A1,A2)' })]).includes('"\'+SUM(A1,A2)"'));
});
test('20 seasonal: season HTML cleans the season label and escapes quotes', () => {
  assert.ok(seasonalRiskSeasonHtml([sr()], '  monsoon  ').includes('Risks for monsoon,'));
  assert.ok(seasonalRiskSeasonHtml([sr({ risk: "Cable O'A" })], 'monsoon').includes('O&#39;A'));
  assert.ok(!seasonalRiskSeasonHtml([sr()], { toString: () => 'monsoon' }).includes('[object'));
});
