// Installation pending-works / field-attachments / field-expense JS batch.
// Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../pending-works.js';
import * as A from '../field-attachments.js';
import * as E from '../field-expense.js';

const pw = (o = {}) => ({ id: 'PW-1', note: 'Fake OLT lagwani hai', source: 'Fake Source', threshold: 100, status: 'pending', createdAt: '2026-11-01T00:00:00Z', ...o });
const fa = (o = {}) => ({ id: 'FA-1', customer: 'Fake Ahmed', ticket: '', date: '2026-11-01', type: 'photo', description: 'Fake pole photo', fileRef: 'IMG_1.jpg', ...o });
const fe = (o = {}) => ({ id: 'FE-1', visitRef: 'VISIT-101', expense: 'Rickshaw fare', amount: 300, date: '2026-11-01', paidBy: 'Fake Lineman', followups: [], ...o });

test('1 pending threshold Urdu/fullwidth in, bool/hex/scientific/giant out', () => {
  assert.equal(P.parseThreshold('۱۰۰'), 100);
  assert.equal(P.parseThreshold('１００'), 100);
  assert.throws(() => P.parseThreshold(true), /positive whole number/);
  assert.throws(() => P.parseThreshold('0x64'), /positive whole number/);
  assert.throws(() => P.parseThreshold('1e2'), /positive whole number/);
  assert.equal(P.sanitizePendingWorks([pw({ threshold: '۱۰۰' })])[0].threshold, 100);
  assert.equal(P.sanitizePendingWorks([pw({ threshold: true })])[0].threshold, null);
  assert.equal(P.sanitizePendingWorks([pw({ threshold: 1e21 })])[0].threshold, null);
});
test('2 pending invisible/placeholder note dropped, source dropped, newline collapsed', () => {
  assert.equal(P.sanitizePendingWorks([pw({ note: '​⁠' }), pw({ id: 'PW-2', note: 'unknown' })]).length, 0);
  const row = P.sanitizePendingWorks([pw({ note: 'Fake note\nDue: forged', source: '---' })])[0];
  assert.equal(row.note, 'Fake note Due: forged');
  assert.equal(row.source, '');
  assert.throws(() => P.addPendingWork([], { note: 'unknown' }), /needs its text/);
});
test('3 pending deleted/archived variants dropped, status case canonical', () => {
  const rows = P.sanitizePendingWorks([pw({ deleted: true }), pw({ id: 'PW-2', archived: 'true' }), pw({ id: 'PW-3', status: 'DONE' }), pw({ id: 'PW-4', status: ' Done ' })]);
  assert.deepEqual(rows.map((r) => [r.id, r.status]), [['PW-3', 'done'], ['PW-4', 'done']]);
});
test('4 pending dup canonical id first wins, next id folds lower and caps giant', () => {
  assert.equal(P.sanitizePendingWorks([pw(), pw({ id: ' pw-1 ' }), pw({ id: 'ＰＷ-１' })]).length, 1);
  const added = P.addPendingWork([{ id: 'pw-500', note: 'Fake' }, { id: 'PW-999999999999999999', note: 'Fake2' }], { note: 'Fake new' });
  assert.equal(added[2].id, 'PW-501');
});
test('5 pending customer count archived/deleted variants and dup ids excluded', () => {
  assert.equal(P.countActiveCustomers([{ id: 'c1' }, { id: 'C1' }, { id: 'c2', archived: 'true' }, { id: 'c3', archived: 1 }, { id: 'c4', deleted: true }, null, 'x']), 1);
});
test('6 pending progress forged threshold is plain note, Urdu count folds', () => {
  assert.equal(P.progressFor({ threshold: 0 }, 0).due, false);
  assert.equal(P.progressFor({ threshold: -5 }, 0).threshold, null);
  assert.equal(P.progressFor({ threshold: '100' }, '۹۵').remaining, 5);
});
test('7 pending corrupt list/save refused, fullwidth lookup, filter case, bad createdAt last', () => {
  assert.throws(() => P.addPendingWork('corrupt', { note: 'Fake' }), /not readable/);
  assert.throws(() => P.addPendingWork([], null), /needs its text/);
  let stored = 'orig';
  assert.equal(P.savePendingWorks('junk', { getItem: () => stored, setItem: (k, v) => { stored = v; } }), false);
  assert.equal(stored, 'orig');
  assert.equal(P.togglePendingWorkStatus([pw()], 'ＰＷ-１')[0].status, 'done');
  assert.equal(P.filterPendingWorks([pw(), pw({ id: 'PW-2', status: 'done' })], 0, 'DONE').length, 1);
  const sorted = P.sortedPendingWorks([pw({ createdAt: 'garbage' }), pw({ id: 'PW-2', createdAt: '2026-02-31T00:00:00Z' }), pw({ id: 'PW-3', createdAt: '2026-01-01T00:00:00Z' })], 0);
  assert.equal(sorted[0].id, 'PW-3');
  assert.equal(sorted[1].createdAt, '');
});
test('8 attachment Urdu date and fullwidth type canonical, year 0000 refused', () => {
  assert.equal(A.validFieldAttachmentDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(A.validFieldAttachmentDate('0000-01-01'), null);
  assert.equal(A.cleanFieldAttachmentType('ＰＨＯＴＯ'), 'photo');
});
test('9 attachment placeholder/invisible description/link refused, fileRef dropped', () => {
  assert.equal(A.normalizeFieldAttachment(fa({ description: 'unknown' })), null);
  assert.equal(A.normalizeFieldAttachment(fa({ customer: '---', ticket: 'unknown' })), null);
  assert.equal(A.normalizeFieldAttachment(fa({ description: '​' })), null);
  assert.equal(A.normalizeFieldAttachment(fa({ fileRef: 'unknown' })).fileRef, '');
});
test('10 attachment deleted/archived dropped, dup canonical id first wins', () => {
  assert.deepEqual(A.normalizeFieldAttachmentList([fa({ deleted: true }), fa({ id: 'FA-2', archived: 'yes' }), fa({ id: 'FA-3' })]).map((r) => r.id), ['FA-3']);
  assert.equal(A.normalizeFieldAttachmentList([fa(), fa({ id: ' fa-1 ' }), fa({ id: 'ＦＡ-１' })]).length, 1);
});
test('11 attachment newline collapsed, customer variants one, ticket case exact but folded', () => {
  assert.equal(A.normalizeFieldAttachment(fa({ description: 'Fake\nFA-999 done' })).description, 'Fake FA-999 done');
  const list = [fa(), fa({ id: 'FA-2', customer: 'fake  ahmed' })];
  assert.equal(A.fieldAttachmentsForCustomer(list, 'FAKE AHMED').length, 2);
  assert.equal(A.fieldAttachmentCounts(list).customers, 1);
  assert.equal(A.fieldAttachmentsForTicket([fa({ customer: '', ticket: 'T-1' })], 't-1').length, 0);
  assert.equal(A.fieldAttachmentsForTicket([fa({ customer: '', ticket: 'T-1' })], 'Ｔ-１').length, 1);
});
test('12 attachment CSV formula guard', () => {
  const csv = A.fieldAttachmentCsv([fa({ description: '=2+5', customer: '+Fake' })]);
  assert.ok(csv.includes("'+Fake"));
  assert.ok(csv.includes("'=2+5"));
});
test('13 attachment canonical find/remove, corrupt upsert refused', () => {
  assert.equal(A.findFieldAttachment([fa()], 'ＦＡ-１').id, 'FA-1');
  assert.equal(A.removeFieldAttachment([fa()], 'fa-1').length, 0);
  assert.deepEqual(A.upsertFieldAttachment('corrupt', fa()), []);
});
test('14 expense Urdu date canonical, year 0000 refused, Urdu month filter', () => {
  assert.equal(E.validFieldExpenseDate('۲۰۲۶-۱۱-۰۱'), true);
  assert.equal(E.validFieldExpenseDate('0000-01-01'), false);
  assert.equal(E.normalizeFieldExpenseList([fe({ date: '۲۰۲۶-۱۱-۰۱' })])[0].date, '2026-11-01');
  assert.equal(E.fieldExpensesForMonth([fe()], '۲۰۲۶-۱۱').length, 1);
});
test('15 expense amount Urdu/comma in, bool/hex/scientific out, paisa rounding', () => {
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: '۳۰۰' })])[0].amount, 300);
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: '1,500' })])[0].amount, 1500);
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: true })]).length, 0);
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: '0x12c' })]).length, 0);
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: '1e3' })]).length, 0);
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: 300.555 })])[0].amount, 300.56);
  assert.equal(E.normalizeFieldExpenseList([fe({ amount: 0.001 })]).length, 0);
});
test('16 expense placeholder/invisible fields refused, newline collapsed', () => {
  assert.equal(E.normalizeFieldExpenseList([fe({ expense: 'unknown' }), fe({ id: 'FE-2', paidBy: '---' }), fe({ id: 'FE-3', visitRef: '​' })]).length, 0);
  assert.equal(E.fieldExpenseText(fe({ expense: 'Fare\nVisit forged' })).includes('\n'), false);
});
test('17 expense deleted/archived dropped, dup canonical id first wins', () => {
  assert.deepEqual(E.normalizeFieldExpenseList([fe({ deleted: 1 }), fe({ id: 'FE-2', archived: 'true' }), fe({ id: 'FE-3' })]).map((r) => r.id), ['FE-3']);
  assert.equal(E.normalizeFieldExpenseList([fe(), fe({ id: ' fe-1 ' }), fe({ id: 'ＦＥ-１' })]).length, 1);
});
test('18 expense followups deduped, date-sorted, duplicate add is no-op', () => {
  const row = E.normalizeFieldExpenseList([fe({ followups: [{ date: '2026-11-05', note: 'Fake later' }, { date: '2026-11-05', note: 'Fake later' }, { date: '۲۰۲۶-۱۱-۰۳', note: 'Fake earlier' }] })])[0];
  assert.deepEqual(row.followups.map((f) => f.date), ['2026-11-03', '2026-11-05']);
  const once = E.addFieldExpenseFollowup([fe()], 'FE-1', '2026-11-02', 'Fake note');
  assert.equal(E.addFieldExpenseFollowup(once, 'FE-1', '2026-11-02', 'Fake note')[0].followups.length, 1);
});
test('19 expense visit variants one visit, totals paisa-exact', () => {
  const list = [fe({ amount: 100.1 }), fe({ id: 'FE-2', visitRef: 'visit  101', amount: 200.2 })];
  assert.equal(E.fieldExpensesForVisit(list, 'VISIT-101').length, 2);
  assert.deepEqual(E.fieldExpenseVisits(list), ['VISIT-101']);
  assert.equal(E.fieldExpenseTotalForVisit(list, 'VISIT-101'), 300.3);
  assert.equal(E.fieldExpenseMonthTotals(list)[0].total, 300.3);
});
test('20 expense CSV formula guard, canonical find/remove, corrupt record refused', () => {
  assert.ok(E.fieldExpenseCsv([fe({ expense: '=2+5' })]).includes('"\'=2+5"'));
  assert.equal(E.findFieldExpense([fe()], 'ＦＥ-１').id, 'FE-1');
  assert.equal(E.removeFieldExpense([fe()], 'fe-1').length, 0);
  assert.deepEqual(E.recordFieldExpense('corrupt', fe()), []);
});
