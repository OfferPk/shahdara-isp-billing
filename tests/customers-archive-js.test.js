import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeArchiveEntry, normalizeArchiveList, findArchiveEntry,
  removeArchiveEntry, archiveByYear, archiveByKind, archiveText,
  archiveHtml, archiveCsv, validArchiveDate,
} from '../archive-index.js';
import {
  normalizeArchiveRetrieval, normalizeArchiveRetrievalList,
  findArchiveRetrieval, removeArchiveRetrieval, returnArchiveItem,
  archiveRetrievalDaysOut, archiveRetrievalsForRef,
  archiveRetrievalEntryText, archiveRetrievalCsv,
} from '../archive-retrieval.js';

// Pattern-fake data only; no real customer data.
const e1 = { id: 'AI-1', year: 2025, packKind: 'Year-end pack', packReference: 'Pack 2025-A', location: 'Shop shelf', dateArchived: '2026-01-10', note: '' };
const r1 = { id: 'AR-1', archiveRef: 'ARCH-2024-014', retrievedBy: 'Saad', dateOut: '2026-10-20', dateReturned: '', reason: 'Customer asked about an old balance' };

test('1 index numeric id kept, bool id refused', () => {
  assert.equal(normalizeArchiveEntry({ ...e1, id: 101 }).id, '101');
  assert.equal(findArchiveEntry([{ ...e1, id: 101 }], 101).id, '101');
  assert.equal(normalizeArchiveEntry({ ...e1, id: true }), null);
});
test('2 index duplicate id case/ZWSP variant collapses, find/remove fold', () => {
  assert.equal(normalizeArchiveList([e1, { ...e1, id: ' ai-1 ', packReference: 'Other' }]).length, 1);
  assert.equal(findArchiveEntry([e1], 'AI\u200b-1').id, 'AI-1');
  assert.equal(removeArchiveEntry([e1], 'ai-1').length, 0);
});
test('3 index Urdu-digit year and date canonical', () => {
  const e = normalizeArchiveEntry({ ...e1, year: '۲۰۲۵', dateArchived: '۲۰۲۶-۰۱-۱۰' });
  assert.equal(e.year, 2025);
  assert.equal(e.dateArchived, '2026-01-10');
  assert.equal(archiveByYear([e1], '۲۰۲۵').length, 1);
});
test('4 index year-0000 and bad-time refused, valid datetime date kept', () => {
  assert.equal(normalizeArchiveEntry({ ...e1, dateArchived: '0000-01-10' }), null);
  assert.equal(normalizeArchiveEntry({ ...e1, dateArchived: '2026-01-10T25:99' }), null);
  assert.equal(normalizeArchiveEntry({ ...e1, dateArchived: '2026-01-10T09:30:00' }).dateArchived, '2026-01-10');
  assert.equal(validArchiveDate('2026-02-30'), false);
});
test('5 index duplicate pack one entry, missing packs not merged', () => {
  assert.equal(normalizeArchiveList([e1, { ...e1, id: 'AI-9', packReference: ' pack  2025-a ' }]).length, 1);
  assert.equal(normalizeArchiveList([{ ...e1, packReference: '' }, { ...e1, id: 'AI-8', packReference: '' }]).length, 2);
});
test('6 index kind spacing/ZWSP fold', () => {
  assert.equal(archiveByKind([{ ...e1, packKind: 'Year-end  pack' }], 'year-end pack').length, 1);
  assert.equal(normalizeArchiveEntry({ ...e1, packKind: 'Year-end\u200b pack' }).packKind, 'Year-end pack');
});
test('7 index newline/bidi forge stripped', () => {
  const e = normalizeArchiveEntry({ ...e1, packReference: 'Pack\n2024 fake', location: 'Shelf\u202eX', note: 'ok\r\n2023 forged' });
  assert.doesNotMatch(e.packReference + e.location + e.note, /[\n\r\u202e]/);
  assert.doesNotMatch(archiveText({ ...e1, note: 'ok\n2023 forged' }), /\n/);
});
test('8 index CSV formula neutralised, no raw CR row break', () => {
  const csv = archiveCsv([{ ...e1, packReference: '=HYPERLINK("x")', location: '+cmd', note: 'a\rb' }]);
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes("'+cmd"));
  assert.equal(csv.includes('\r'), false);
  assert.equal(csv.split('\n').length, 2);
});
test('9 index HTML single-quote escaped', () => {
  assert.ok(archiveHtml({ ...e1, note: "it's <b>" }).includes('&#39;'));
  assert.equal(archiveHtml({ ...e1, note: "it's" }).includes("it's"), false);
});
test('10 index deleted/cancelled/opt-out out, archived stays', () => {
  assert.equal(normalizeArchiveEntry({ ...e1, status: 'deleted' }), null);
  assert.equal(normalizeArchiveEntry({ ...e1, status: 'Opt-Out' }), null);
  assert.equal(normalizeArchiveEntry({ ...e1, status: 'cancelled' }), null);
  assert.equal(normalizeArchiveEntry({ ...e1, deleted: true }), null);
  assert.notEqual(normalizeArchiveEntry({ ...e1, status: 'archived' }), null);
});
test('11 retrieval numeric id/ref kept, bool id refused', () => {
  const r = normalizeArchiveRetrieval({ ...r1, id: 77, archiveRef: 14014 });
  assert.equal(r.id, '77');
  assert.equal(r.archiveRef, '14014');
  assert.equal(normalizeArchiveRetrieval({ ...r1, id: true }), null);
  assert.equal(findArchiveRetrieval([{ ...r1, id: 77 }], 77).id, '77');
});
test('12 retrieval duplicate id variant collapses, return/remove fold', () => {
  assert.equal(normalizeArchiveRetrievalList([r1, { ...r1, id: ' ar-1 ', reason: 'second' }]).length, 1);
  assert.equal(returnArchiveItem([r1], 'AR\u200b-1', '2026-11-05')[0].dateReturned, '2026-11-05');
  assert.equal(removeArchiveRetrieval([r1], 'ar-1').length, 0);
});
test('13 retrieval Urdu-digit dates canonical', () => {
  assert.equal(normalizeArchiveRetrieval({ ...r1, dateOut: '۲۰۲۶-۱۰-۲۰' }).dateOut, '2026-10-20');
  assert.equal(archiveRetrievalDaysOut(r1, '۲۰۲۶-۱۱-۰۵'), 16);
  assert.equal(returnArchiveItem([r1], 'AR-1', '۲۰۲۶-۱۱-۰۵')[0].dateReturned, '2026-11-05');
});
test('14 retrieval year-0000/bad-time refused, valid datetime kept', () => {
  assert.equal(normalizeArchiveRetrieval({ ...r1, dateOut: '0000-10-20' }), null);
  assert.equal(normalizeArchiveRetrieval({ ...r1, dateOut: '2026-10-20T99:99' }), null);
  assert.equal(normalizeArchiveRetrieval({ ...r1, dateOut: '2026-10-20T09:30' }).dateOut, '2026-10-20');
});
test('15 retrieval exact duplicate one, different return date kept', () => {
  assert.equal(normalizeArchiveRetrievalList([r1, { ...r1, id: 'AR-9', archiveRef: ' arch-2024-014 ', retrievedBy: ' saad ' }]).length, 1);
  assert.equal(normalizeArchiveRetrievalList([
    { ...r1, dateReturned: '2026-11-01' },
    { ...r1, id: 'AR-8', dateReturned: '2026-11-02' },
  ]).length, 2);
});
test('16 retrieval ref lookup spacing/ZWSP/case fold', () => {
  assert.equal(archiveRetrievalsForRef([{ ...r1, archiveRef: 'ARCH 2024 014' }], 'arch  2024\u200b 014').length, 1);
});
test('17 retrieval newline/bidi forge stripped', () => {
  const r = normalizeArchiveRetrieval({ ...r1, retrievedBy: 'Saad\nOwner', reason: 'ok\u202e forged\r\nline' });
  assert.doesNotMatch(r.retrievedBy + r.reason, /[\n\r\u202e]/);
  assert.doesNotMatch(archiveRetrievalEntryText({ ...r1, reason: 'ok\nforged' }), /\n/);
});
test('18 retrieval CSV formula neutralised, no raw CR row break', () => {
  const csv = archiveRetrievalCsv([{ ...r1, archiveRef: '=HYPERLINK("x")', retrievedBy: '@cmd', reason: 'a\rb' }]);
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes("'@cmd"));
  assert.equal(csv.includes('\r'), false);
  assert.equal(csv.split('\n').length, 2);
});
test('19 retrieval deleted/cancelled/opt-out out, archived stays', () => {
  assert.equal(normalizeArchiveRetrieval({ ...r1, status: 'deleted' }), null);
  assert.equal(normalizeArchiveRetrieval({ ...r1, status: 'cancelled' }), null);
  assert.equal(normalizeArchiveRetrieval({ ...r1, optOut: true }), null);
  assert.notEqual(normalizeArchiveRetrieval({ ...r1, status: 'archived' }), null);
});
test('20 retrieval placeholder refused, Urdu words accepted', () => {
  assert.equal(normalizeArchiveRetrieval({ ...r1, retrievedBy: '---' }), null);
  assert.equal(normalizeArchiveRetrieval({ ...r1, reason: '...' }), null);
  assert.equal(normalizeArchiveRetrieval({ ...r1, archiveRef: '---' }), null);
  assert.notEqual(normalizeArchiveRetrieval({ ...r1, retrievedBy: 'سعد', reason: 'پرانا بل' }), null);
});
