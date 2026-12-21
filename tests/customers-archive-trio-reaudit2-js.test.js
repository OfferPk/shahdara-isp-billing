// Customers archive trio re-audit 2 JS batch — 20 counted fixes.
// Fixtures are pattern-fake only: invented refs and seed numbers;
// never a real customer. Displayed id shape is never changed;
// canonical keys are for matching only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as idx from '../archive-index.js';
import * as ret from '../archive-retrieval.js';
import * as ina from '../inactive-record-archive.js';

const E = { id: 'AI-1', year: 2025, packKind: 'Year-end pack', packReference: 'Pack 2025-A', location: 'Shop shelf', dateArchived: '2026-01-10', note: '' };
const R = { id: 'AR-1', archiveRef: 'ARCH-2024-014', retrievedBy: 'Saad', dateOut: '2026-10-20', dateReturned: '', reason: 'Customer asked about an old balance' };
const N = { id: 'IRA-1', recordRef: 'CUST-9', reasonInactive: 'Customer moved away', archiveDate: '2026-11-01', archiver: 'Owner', retrievalRef: 'ARCH-2026-11-001' };

test('1 idx compound placeholder refused/blank', () => {
  assert.equal(idx.normalizeArchiveEntry({ ...E, packKind: 'Unknown Pack' }), null);
  const e = idx.normalizeArchiveEntry({ ...E, packReference: 'Unknown Pack', location: 'Unknown Place', note: 'No note' });
  assert.equal(e.packReference, ''); assert.equal(e.location, ''); assert.equal(e.note, '');
  assert.equal(idx.archiveMissing([{ ...E, packReference: 'Untitled' }]).length, 1);
});
test('2 idx extra invisible marks fold', () => {
  assert.equal(idx.normalizeArchiveEntry({ ...E, packReference: 'Pack\u034F 2025-A\uFE0F' }).packReference, 'Pack 2025-A');
  assert.equal(idx.normalizeArchiveList([E, { ...E, id: 'AI-2', packKind: 'Year-end\u115F pack', packReference: 'Pack\u17B4 2025-A' }]).length, 1);
});
test('3 idx slash/dot/tz dates canonical', () => {
  assert.equal(idx.normalizeArchiveEntry({ ...E, dateArchived: '2026/01/10' }).dateArchived, '2026-01-10');
  assert.equal(idx.normalizeArchiveEntry({ ...E, dateArchived: '2026.01.10' }).dateArchived, '2026-01-10');
  assert.equal(idx.normalizeArchiveEntry({ ...E, dateArchived: '2026-01-10T10:30:00+05:00' }).dateArchived, '2026-01-10');
  assert.equal(idx.normalizeArchiveEntry({ ...E, dateArchived: '2026/02/30' }), null);
  assert.equal(idx.validArchiveDate('2026/01/10'), true);
});
test('4 idx canonical plus/paren/bracket id', () => {
  assert.equal(idx.normalizeArchiveList([{ ...E, id: '+007' }, { ...E, id: '(7)', packReference: 'Other' }]).length, 1);
  assert.equal(idx.findArchiveEntry([{ ...E, id: '[AI-007]' }], 'AI-7').id, '[AI-007]');
  assert.equal(idx.removeArchiveEntry([{ ...E, id: 'AI-7' }], '(AI-007)').length, 0);
});
test('5 idx year typed variants', () => {
  assert.equal(idx.normalizeArchiveYear('(2025)'), 2025);
  assert.equal(idx.normalizeArchiveYear('2,025'), 2025);
  assert.equal(idx.normalizeArchiveYear(2025n), 2025);
  assert.equal(idx.normalizeArchiveYear('+2025.'), 2025);
  assert.equal(idx.archiveByYear([E], '[2025]').length, 1);
  assert.equal(idx.normalizeArchiveYear(1899), 1899);
});
test('6 idx pack canonical number + diacritic kind', () => {
  assert.equal(idx.normalizeArchiveList([E, { ...E, id: 'AI-2', packReference: '[Pack 02025-A]' }]).length, 1);
  assert.equal(idx.archiveByKind([{ ...E, packKind: 'Year-end páck' }], 'year-end pack').length, 1);
});
test('7 idx gone variants out, negation kept', () => {
  assert.equal(idx.normalizeArchiveEntry({ ...E, isDeleted: true }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, deletedAt: '2026-01-01' }), null);
  assert.equal(idx.normalizeArchiveEntry({ ...E, status: 'merged-into' }), null);
  assert.ok(idx.normalizeArchiveEntry({ ...E, status: 'not deleted', deletedAt: 'unknown' }));
});
test('8 ret compound placeholder refused', () => {
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, archiveRef: 'Unknown Ref' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, retrievedBy: 'Unknown Person' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, reason: 'No reason' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, id: 'Untitled' }), null);
});
test('9 ret still-out return words stay open', () => {
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, dateReturned: 'Not returned' }).dateReturned, '');
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, dateReturned: 'Still out' }).dateReturned, '');
  assert.equal(ret.archiveRetrievalOpen([{ ...R, dateReturned: 'Pending' }]).length, 1);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, dateReturned: '2026-02-30' }), null);
});
test('10 ret slash/dot/tz dates canonical', () => {
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, dateOut: '2026/10/20', dateReturned: '2026.10.25' }).dateReturned, '2026-10-25');
  assert.equal(ret.returnArchiveItem([R], 'AR-1', '2026/10/25')[0].dateReturned, '2026-10-25');
  assert.equal(ret.archiveRetrievalDaysOut(R, '2026.10.25T09:00:00Z'), 5);
  assert.equal(ret.validArchiveRetrievalDay('2026/10/20'), true);
});
test('11 ret canonical plus/paren/bracket', () => {
  assert.equal(ret.archiveRetrievalsForRef([R], '[ARCH-2024-014]').length, 1);
  assert.equal(ret.findArchiveRetrieval([{ ...R, id: '+007' }], '(7)').id, '+007');
  assert.equal(ret.removeArchiveRetrieval([{ ...R, id: 'AR-7' }], '[AR-007]').length, 0);
});
test('12 ret diacritic/invisible twin dedupe', () => {
  assert.equal(ret.normalizeArchiveRetrievalList([R, { ...R, id: 'AR-2', retrievedBy: 'Saád', reason: 'Customer asked about an old balance\u034F' }]).length, 1);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, retrievedBy: 'Saad\uFE0F' }).retrievedBy, 'Saad');
});
test('13 ret BigInt id/ref', () => {
  const r = ret.normalizeArchiveRetrieval({ ...R, id: 7n, archiveRef: 2024014n });
  assert.equal(r.id, '7'); assert.equal(r.archiveRef, '2024014');
  assert.equal(ret.findArchiveRetrieval([r], '(007)').id, '7');
});
test('14 ret gone variants out, negation kept', () => {
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, isDeleted: 'yes' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, deletedAt: '2026-10-21' }), null);
  assert.equal(ret.normalizeArchiveRetrieval({ ...R, status: 'merged-into' }), null);
  assert.ok(ret.normalizeArchiveRetrieval({ ...R, status: 'not voided', deletedAt: 'unknown' }));
});
test('15 ina compound placeholder refused/blank', () => {
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, recordRef: 'Unknown Record' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, reasonInactive: 'No reason' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, archiver: 'Unknown Person' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, retrievalRef: 'Unknown Ref' }).retrievalRef, '');
});
test('16 ina date parity slash/dot/tz + history', () => {
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, archiveDate: '2026/11/01' }).archiveDate, '2026-11-01');
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, archiveDate: '2026-11-01T10:00:00+05:00' }).archiveDate, '2026-11-01');
  assert.equal(ina.validInactiveRecordArchiveDay('2026.11.01'), true);
  assert.equal(ina.inactiveRecordArchiveHistory(N, [{ reference: 'CUST-9', history: [{ date: '2026/10/05', text: 'Paid' }] }]).history[0].date, '2026-10-05');
});
test('17 ina canonical plus/paren/bracket', () => {
  assert.equal(ina.inactiveRecordArchiveFor([N], '[CUST-9]').id, 'IRA-1');
  assert.equal(ina.recordInactiveRecordArchive([N], { ...N, id: 'IRA-2', recordRef: '+CUST-009' }).length, 1);
  assert.deepEqual(ina.inactiveRecordArchiveLiveRecords([N], ['(CUST-10)', 'CUST-10']), ['(CUST-10)']);
});
test('18 ina BigInt id/ref', () => {
  const n = ina.normalizeInactiveRecordArchive({ ...N, id: 7n, recordRef: 9n, retrievalRef: 11n });
  assert.equal(n.id, '7'); assert.equal(n.recordRef, '9'); assert.equal(n.retrievalRef, '11');
  assert.equal(ina.inactiveRecordArchiveFor([n], '(009)').id, '7');
});
test('19 ina gone/Urdu flag parity, archived kept', () => {
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, isDeleted: true }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, deletedAt: '2026-11-02' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, deleted: 'ہاں' }), null);
  assert.equal(ina.normalizeInactiveRecordArchive({ ...N, status: 'merged-into' }), null);
  assert.ok(ina.normalizeInactiveRecordArchive({ ...N, status: 'archived', deletedAt: 'unknown' }));
});
test('20 ina live refs separators + history twin dedupe', () => {
  assert.deepEqual(ina.inactiveRecordArchiveLiveRecords([N], 'CUST-10; CUST-11\nCUST-9'), ['CUST-10', 'CUST-11']);
  const hist = ina.inactiveRecordArchiveHistory(N, [{ reference: 'CUST-9', history: [
    { date: '2026-10-05', text: 'Paid' },
    { date: '2026/10/05', text: 'Paid\u034F' },
    { date: '2026-10-06', text: 'No note' },
  ] }]);
  assert.equal(hist.history.length, 1);
});
