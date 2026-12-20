// Customers archive trio re-audit JS batch — 20 counted fixes.
// Fixtures are pattern-fake only: invented refs and seed numbers;
// never a real customer.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as idx from '../archive-index.js';
import * as ina from '../inactive-record-archive.js';
import * as ret from '../archive-retrieval.js';

const E = { id: 'AI-1', year: 2025, packKind: 'Year-end pack', packReference: 'Pack 2025-A', location: 'Shop shelf', dateArchived: '2026-01-10', note: '' };
const N = { id: 'IRA-1', recordRef: 'CUST-9', reasonInactive: 'Customer moved away', archiveDate: '2026-11-01', archiver: 'Owner', retrievalRef: 'ARCH-2026-11-001' };
const R = { id: 'AR-1', archiveRef: 'ARCH-2024-014', retrievedBy: 'Saad', dateOut: '2026-10-20', dateReturned: '', reason: 'Customer asked about an old balance' };
const evil = (base, key) => { const o = { ...base }; Object.defineProperty(o, key, { enumerable: true, get() { throw new Error('boom'); } }); return o; };


test('1 idx1 placeholder id/kind refused', () => {
  assert.equal(idx.normalizeArchiveEntry({ ...E, id: 'unknown' }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, id: '(n/a)' }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, packKind: 'N/A.' }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, packKind: 'نامعلوم' }), null);
  
});

test('2 idx2 placeholder optional fields blank, missing flagged', () => {
  const e = idx.normalizeArchiveEntry({ ...E, packReference: 'Unknown.', location: '(n/a)', note: 'نامعلوم' });
  assert.equal(e.packReference, ''); assert.equal(e.location, ''); assert.equal(e.note, '');
  assert.equal(idx.archiveMissing([{ ...E, packReference: 'unknown' }]).length, 1);
  
});

test('3 idx3 hash-zero id dedupe/find/remove', () => {
  const list = idx.normalizeArchiveList([{ ...E, id: '#007' }, { ...E, id: '7', packReference: 'Other pack' }]);
  assert.equal(list.length, 1);
  assert.equal(idx.findArchiveEntry([{ ...E, id: '#007' }], '007').id, '#007');
  assert.equal(idx.removeArchiveEntry([{ ...E, id: '#007' }], '#7').length, 0);
  
});

test('4 idx4 gone variants out, negation kept', () => {
  assert.equal(idx.normalizeArchiveEntry({ ...E, status: 'Voided.' }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, deleted: 'on' }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, status: '(deleted)' }), null);
  assert.ok(idx.normalizeArchiveEntry({ ...E, status: 'not deleted' }));
  
});

test('5 idx5 getter-throw entry dropped, list survives', () => {
  const list = idx.normalizeArchiveList([evil(E, 'note'), { ...E, id: 'AI-2', packReference: 'Pack B' }]);
  assert.deepEqual(list.map((e) => e.id), ['AI-2']);
  
});

test('6 idx6 fullwidth year/date folded', () => {
  const e = idx.normalizeArchiveEntry({ ...E, year: '２０２５', dateArchived: '２０２６-０１-１０' });
  assert.equal(e.year, 2025); assert.equal(e.dateArchived, '2026-01-10');
  assert.equal(idx.validArchiveDate('２０２６-０１-１０'), true);
  
});

test('7 idx7 pack punct/tatweel twin dedupe + kind filter', () => {
  const list = idx.normalizeArchiveList([E, { ...E, id: 'AI-2', packKind: 'Year-end pack.', packReference: 'Pack 2025-A.' }]);
  assert.equal(list.length, 1);
  assert.equal(idx.archiveByKind([E], 'year-end pack.').length, 1);
  assert.equal(idx.normalizeArchiveList([E, { ...E, id: 'AI-3', packKind: 'Year-end\u0640 pack' }]).length, 1);
  
});

test('8 ina8 placeholder refused/blank', () => {
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, recordRef: 'unknown.' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, reasonInactive: 'نامعلوم' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, archiver: '(unknown)' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, retrievalRef: 'N/A.' }).retrievalRef, '');
  
});

test('9 ina9 canonical id/ref dedupe', () => {
  assert.equal(ina.normalizeInactiveRecordArchiveList([{ ...N, id: '#007' }, { ...N, id: '7', recordRef: 'CUST-10' }]).length, 1);
  assert.equal(ina.normalizeInactiveRecordArchiveList([N, { ...N, id: 'IRA-2', recordRef: 'cust-009' }]).length, 1);
  assert.equal(ina.recordInactiveRecordArchive([N], { ...N, id: 'IRA-2', recordRef: '#CUST-009' }).length, 1);
  
});

test('10 ina10 canonical lookup + live placeholder dropped', () => {
  assert.equal(ina.inactiveRecordArchiveFor([N], '#cust-009').id, 'IRA-1');
  assert.deepEqual(ina.inactiveRecordArchiveLiveRecords([N], ['#CUST-009', 'CUST-10', 'unknown', '-', 'cust-010']), ['CUST-10']);
  
});

test('11 ina11 getter-throw note/history survives', () => {
  assert.deepEqual(ina.normalizeInactiveRecordArchiveList([evil(N, 'reasonInactive'), { ...N, id: 'IRA-2', recordRef: 'CUST-10' }]).map((n) => n.id), ['IRA-2']);
  const hist = ina.inactiveRecordArchiveHistory(N, [evil({ reference: 'CUST-9', history: [] }, 'history'), { reference: 'CUST-9', history: [{ date: '2026-10-05', text: 'Paid' }] }]);
  assert.equal(hist.history.length, 1);
  
});

test('12 ina12 numeric id/ref accepted, unsafe refused', () => {
  const n = ina.normalizeInactiveRecordArchive({ ...N, id: 7, recordRef: 9, retrievalRef: 11 });
  assert.equal(n.id, '7'); assert.equal(n.recordRef, '9'); assert.equal(n.retrievalRef, '11');
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, id: 7.5 }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, id: 9007199254740993 }), null);
  
});

test('13 ina13 gone variants out, negation/archived kept', () => {
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, status: 'deleted.' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, deleted: 'on' }), null);
  assert.ok(ina.normalizeInactiveRecordArchive({ ...N, status: 'not deleted' }));
  assert.ok(ina.normalizeInactiveRecordArchive({ ...N, status: 'archived' }));
  
});

test('14 ina14 fullwidth date + tatweel/control clean', () => {
  const n = ina.normalizeInactiveRecordArchive({ ...N, archiveDate: '２０２６-１１-０１', reasonInactive: 'moved\u0640 away\u0007  now' });
  assert.equal(n.archiveDate, '2026-11-01'); assert.equal(n.reasonInactive, 'moved away now');
  assert.equal(ina.validInactiveRecordArchiveDay('２０２６-１１-０１'), true);
  
});

test('15 ret15 placeholder refused, placeholder return still out', () => {
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, archiveRef: 'unknown' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, retrievedBy: 'n/a.' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, reason: 'نامعلوم' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, id: '(unknown)' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, dateReturned: 'unknown' }).dateReturned, '');
  
});

test('16 ret16 hash-zero id dedupe/find/return/remove', () => {
  assert.equal(ret.normalizeArchiveRetrievalList([{ ...R, id: '#007' }, { ...R, id: '7', reason: 'Other reason' }]).length, 1);
  assert.equal(ret.findArchiveRetrieval([{ ...R, id: '#007' }], '007').id, '#007');
  assert.equal(ret.returnArchiveItem([{ ...R, id: '#007' }], '#7', '2026-10-25')[0].dateReturned, '2026-10-25');
  assert.equal(ret.removeArchiveRetrieval([{ ...R, id: '#007' }], '7').length, 0);
  
});

test('17 ret17 getter-throw record dropped, list survives', () => {
  assert.deepEqual(ret.normalizeArchiveRetrievalList([evil(R, 'reason'), { ...R, id: 'AR-2' }]).map((r) => r.id), ['AR-2']);
  
});

test('18 ret18 gone variants out, negation kept', () => {
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, status: 'Voided.' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, cancelled: 'on' }), null);
  assert.ok(ret.normalizeArchiveRetrieval({ ...R, status: 'not voided' }));
  
});

test('19 ret19 fullwidth dates folded', () => {
  const r = ret.normalizeArchiveRetrieval({ ...R, dateOut: '２０２６-１０-２０' });
  assert.equal(r.dateOut, '2026-10-20');
  assert.equal(ret.archiveRetrievalDaysOut(R, '２０２６-１０-２５'), 5);
  assert.equal(ret.validArchiveRetrievalDay('２０２６-１０-２０'), true);
  
});

test('20 ret20 exact twin dedupe + canonical ref lookup', () => {
  const twin = { ...R, id: 'AR-2', archiveRef: '#arch-2024-14', retrievedBy: 'Saad.', reason: 'Customer asked about an old balance.' };
  assert.equal(ret.normalizeArchiveRetrievalList([R, twin]).length, 1);
  assert.equal(ret.archiveRetrievalsForRef([R], '#ARCH-2024-14').length, 1);
  assert.deepEqual(ret.archiveRetrievalsForRef([R], 'unknown'), []);
  
});
