// Slot 6 Installation re-audit pin (2026-12-21 01:58 PKT cycle):
// kit-power + outage-type + outage-grouping, the trio suggested by
// PR #3231. 20 counted guards: fullwidth, tatweel/ZW, placeholder,
// retired/cancelled, numeric-id, notice-flag, absurd-year and
// CSV-formula. Placeholder/archived rows never become a record,
// link or draft, so no job/dispatch can be built from them.
// Pattern-fake dummy data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeKitPowerList, kitPowerStale, kitPowerCsv,
} from '../kit-power.js';
import {
  normalizeOutageType, validOutageTypeDate, outageTypeCounts,
  findOutageType, isMissingNotice, outageTypeCsv,
} from '../outage-type.js';
import {
  normalizeOutage, createOutage, openOutageList, linkTicketToOutage,
  resolveOutage, ticketsForOutage, buildOutageStatusDraft, outageCsv,
} from '../outage-grouping.js';

const kit = (o = {}) => ({ id: 'KP-1', item: 'Power Bank A', kit: 'Kit 1', dateCharged: '2026-12-01', visit: 'Visit 12', condition: 'ok', ...o });
const ot = (o = {}) => ({ id: 'OT-1', type: 'planned', mohallas: ['Fake A'], startDate: '2026-12-18', noticeGiven: true, noticeNote: 'Announced.', ...o });
const og = (o = {}) => ({ id: 'OG-1', area: 'Fake A', segment: 'Seg 1', startTime: '2026-12-18 10:00', causeNote: 'Cable cut', status: 'open', ticketIds: ['T-1'], ...o });

test('1 kit fullwidth date/id/item/kit fold', () => {
  const r = normalizeKitPowerList([kit({ id: 'ＫＰ－１', item: 'Power Bank Ａ', kit: 'Kit １', dateCharged: '２０２６－１２－０１' })])[0];
  assert.equal(r.id, 'KP-1');
  assert.equal(r.dateCharged, '2026-12-01');
  assert.equal(r.kit, 'Kit 1');
});
test('2 kit tatweel/ZW item duplicate merges', () => {
  assert.equal(normalizeKitPowerList([kit(), kit({ id: 'KP-2', item: 'Powerـ Bank\u200b A' })]).length, 1);
});
test('3 kit placeholder item/kit/id refused', () => {
  assert.equal(normalizeKitPowerList([kit({ item: 'Nـ/A' })]).length, 0);
  assert.equal(normalizeKitPowerList([kit({ kit: 'unknown' })]).length, 0);
  assert.equal(normalizeKitPowerList([kit({ id: '—' })]).length, 0);
});
test('4 kit retired/inactive/archived-string refused', () => {
  assert.equal(normalizeKitPowerList([kit({ status: 'retired' })]).length, 0);
  assert.equal(normalizeKitPowerList([kit({ archived: 'archived' })]).length, 0);
  assert.equal(normalizeKitPowerList([kit({ status: 'inactive' })]).length, 0);
});
test('5 kit visit/condition duplicate key folds, stored text kept', () => {
  const list = normalizeKitPowerList([
    kit({ visit: 'Visit ۱۲', condition: 'OKـ fine' }),
    kit({ id: 'KP-2', visit: 'visit 12', condition: 'ok fine' }),
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].visit, 'Visit ۱۲');
});
test('6 kit stale interval fullwidth/grouped reads, misgroup refused', () => {
  assert.equal(kitPowerStale([kit()], '2026-12-20', '７').length, 1);
  assert.equal(kitPowerStale([kit()], '2026-12-20', '1,2').length, 0);
  assert.equal(kitPowerStale([kit({ dateCharged: '2023-01-01' })], '2026-12-20', '1,080').length, 1);
});
test('7 kit CSV zero-width formula defused', () => {
  assert.ok(kitPowerCsv([kit({ condition: '\u200B=2+2' })]).includes("'=2+2"));
  assert.ok(kitPowerCsv([kit({ visit: ' =2+2' })]).includes("'=2+2"));
});
test('8 outage-type fullwidth date/type/id/mohalla fold', () => {
  const r = normalizeOutageType(ot({ id: 'ＯＴ－１', type: 'ｐｌａｎｎｅｄ', mohallas: ['Fake Ａ'], startDate: '２０２６－１２－１８' }));
  assert.equal(r.id, 'OT-1');
  assert.equal(r.type, 'planned');
  assert.equal(r.startDate, '2026-12-18');
  assert.deepEqual(r.mohallas, ['Fake A']);
});
test('9 outage-type tatweel/ZW mohalla dedupe, placeholder refused', () => {
  assert.deepEqual(normalizeOutageType(ot({ mohallas: ['Fakeـ A', 'Fake\u200b A', 'N/A'] })).mohallas, ['Fake A']);
  assert.equal(normalizeOutageType(ot({ mohallas: ['—'] })), null);
  assert.equal(normalizeOutageType(ot({ id: 'unknown' })), null);
});
test('10 outage-type retired/cancelled/archived-string gone', () => {
  assert.equal(normalizeOutageType(ot({ status: 'cancelled' })), null);
  assert.equal(normalizeOutageType(ot({ archived: 'yes' })), null);
  assert.equal(normalizeOutageType(ot({ status: 'retired' })), null);
});
test('11 outage-type numeric id kept as text', () => {
  assert.equal(normalizeOutageType(ot({ id: 123 })).id, '123');
  assert.equal(findOutageType([ot({ id: 123 })], '１２３').id, '123');
});
test('12 outage-type noticeGiven string reads, placeholder note missing', () => {
  assert.equal(normalizeOutageType(ot({ noticeGiven: 'yes' })).noticeGiven, true);
  assert.equal(isMissingNotice(ot({ noticeNote: 'N/A' })), true);
  assert.equal(outageTypeCounts([ot({ noticeNote: '—' })]).missingNotice, 1);
});
test('13 outage-type absurd year refused, CSV zero-width formula defused', () => {
  assert.equal(validOutageTypeDate('9999-01-01'), null);
  assert.equal(validOutageTypeDate('1899-01-01'), null);
  assert.ok(outageTypeCsv([ot({ noticeNote: '\u200B=2+2' })]).includes("'=2+2"));
});
test('14 grouping fullwidth id/area/status/ticket fold', () => {
  const r = normalizeOutage(og({ id: 'ＯＧ－１', area: 'Fake Ａ', status: 'ｒｅｓｏｌｖｅｄ', ticketIds: ['Ｔ－１'] }));
  assert.equal(r.id, 'OG-1');
  assert.equal(r.status, 'resolved');
  assert.deepEqual(r.ticketIds, ['T-1']);
});
test('15 grouping placeholder area/id/ticket never an outage/link', () => {
  assert.equal(createOutage(og({ area: 'N/A' })), null);
  assert.equal(createOutage(og({ id: '—' })), null);
  assert.deepEqual(normalizeOutage(og({ ticketIds: ['—', 'T-2', 'unknown'] })).ticketIds, ['T-2']);
  assert.equal(linkTicketToOutage([og({ ticketIds: [] })], 'OG-1', 'N/A')[0].ticketIds.length, 0);
});
test('16 grouping archived/retired/cancelled gone, no draft/link', () => {
  assert.equal(normalizeOutage(og({ status: 'archived' })), null);
  assert.equal(normalizeOutage(og({ status: 'cancelled' })), null);
  assert.equal(normalizeOutage(og({ archived: 'yes' })), null);
  assert.equal(buildOutageStatusDraft(og({ status: 'archived' })).ready, false);
  assert.equal(openOutageList([og({ status: 'deleted' })]).length, 0);
});
test('17 grouping tatweel/ZW area/ticket dedupe', () => {
  assert.deepEqual(normalizeOutage(og({ ticketIds: ['T-1', 'Tـ-1', 'T\u200b-1'] })).ticketIds, ['T-1']);
  assert.equal(normalizeOutage(og({ area: 'Fakeـ A' })).area, 'Fake A');
});
test('18 grouping numeric id/ticket kept, numeric link works', () => {
  assert.equal(normalizeOutage(og({ id: 77, ticketIds: [88] })).id, '77');
  assert.deepEqual(normalizeOutage(og({ id: 77, ticketIds: [88] })).ticketIds, ['88']);
  assert.equal(linkTicketToOutage([og({ ticketIds: [] })], 'OG-1', 99)[0].ticketIds[0], '99');
});
test('19 grouping archived/placeholder ticket never pending/linked', () => {
  const tickets = [{ id: 'T-1', status: 'open', archived: true }, { id: 'T-2', status: 'open' }];
  const r = resolveOutage([og({ ticketIds: ['T-1', 'T-2'] })], 'OG-1', tickets);
  assert.equal(r.pendingTickets.length, 1);
  assert.equal(r.pendingTickets[0].id, 'T-2');
  assert.equal(ticketsForOutage(og({ ticketIds: ['—'] }), [{ id: '—', status: 'open' }]).length, 0);
});
test('20 grouping draft placeholder name omitted, CSV formula defused', () => {
  assert.ok(!buildOutageStatusDraft(og(), { customerName: 'N/A' }).text.includes('N/A'));
  assert.equal(buildOutageStatusDraft(og({ area: '—' })).ready, false);
  assert.ok(outageCsv([og({ causeNote: '\u200B=2+2' })]).includes("'=2+2"));
});
