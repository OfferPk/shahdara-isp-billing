// Customers complaint ack/followup/reopen JS batch pins (pattern-fake only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeComplaintAck, normalizeComplaintAckList, findComplaintAck, acknowledgementsForCustomer, complaintAckDraftText, complaintAckAllHtml, complaintAckCsv } from '../complaint-ack.js';
import { normalizeComplaintFollowupList, recordComplaintFollowup, addComplaintFollowupNote, completeComplaintFollowup, complaintFollowupDue, complaintFollowupCsv } from '../complaint-followup.js';
import { normalizeComplaintReopenList, addComplaintReopenNote, reopenNotesForComplaint, complaintReopenText, complaintReopenCsv } from '../complaint-reopen.js';

const A = (o = {}) => ({ id: 'ACK-1', customerId: 'CUST-1', dateReceived: '2026-12-01', complaint: 'Net slow in evening', nextStep: 'next-working-day', ...o });
const F = (o = {}) => ({ id: 'CF-1', complaintRef: 'CMP-1', dueDate: '2026-12-05', stillSatisfied: null, note: 'Check again', followups: [], ...o });
const R = (o = {}) => ({ id: 'RO-1', complaintRef: 'CMP-1', reopenDate: '2026-12-06', reason: 'Fault came back', previousOutcome: 'Was fixed', followups: [], ...o });

test('A1 urdu-digit date and numeric ids stored canonical', () => {
  const x = normalizeComplaintAck(A({ id: 123, customerId: 456, dateReceived: '۲۰۲۶-۱۲-۰۱' }));
  assert.equal(x.id, '123'); assert.equal(x.customerId, '456'); assert.equal(x.dateReceived, '2026-12-01');
});
test('A2 placeholder id/customer/complaint refused', () => {
  assert.equal(normalizeComplaintAck(A({ id: 'N/A' })), null);
  assert.equal(normalizeComplaintAck(A({ customerId: 'not set' })), null);
  assert.equal(normalizeComplaintAck(A({ complaint: '-' })), null);
  assert.equal(normalizeComplaintAck(A({ complaint: '\u200b\u202e' })), null);
});
test('A3 alias duplicate id deduped, lookups fold', () => {
  assert.equal(normalizeComplaintAckList([A(), A({ id: ' ACK-1\u202e ' })]).length, 1);
  assert.ok(findComplaintAck([A({ id: 'ACK 1' })], 'ACK\u200b 1'));
  assert.equal(acknowledgementsForCustomer([A({ customerId: 'CUST  1' })], 'cust 1').length, 1);
});
test('A4 nextStep spelling variants canonical, free-form refused', () => {
  assert.equal(normalizeComplaintAck(A({ nextStep: 'Next Working Day' })).nextStep, 'next-working-day');
  assert.equal(normalizeComplaintAck(A({ nextStep: 'within_two_days' })).nextStep, 'within-two-days');
  assert.equal(normalizeComplaintAck(A({ nextStep: 'fix by Friday' })), null);
});
test('A5 complaint newline forge collapsed', () => {
  const x = normalizeComplaintAck(A({ complaint: 'Slow net\nPaid in full' }));
  assert.ok(!x.complaint.includes('\n'));
  assert.ok(!complaintAckDraftText(x).includes('\nPaid'));
});
test('A6 ack CSV formula cells guarded', () => {
  const csv = complaintAckCsv([A({ complaint: '=2+2' }), A({ id: 'ACK-2', complaint: '@SUM(A1)' })]);
  assert.ok(csv.includes("'=2+2")); assert.ok(csv.includes("'@SUM"));
});
test('A7 ack HTML single quote escaped', () => {
  assert.ok(complaintAckAllHtml([A({ complaint: "it's <b>" })]).includes('&#39;'));
});
test('F1 urdu-digit dates and numeric id/ref canonical', () => {
  const l = normalizeComplaintFollowupList([F({ id: 11, complaintRef: 22, dueDate: '۲۰۲۶-۱۲-۰۵', followups: [{ date: '۲۰۲۶-۱۲-۰۶', note: 'Called' }] })]);
  assert.equal(l[0].id, '11'); assert.equal(l[0].complaintRef, '22');
  assert.equal(l[0].dueDate, '2026-12-05'); assert.equal(l[0].followups[0].date, '2026-12-06');
});
test('F2 placeholder id/ref/note refused', () => {
  assert.equal(normalizeComplaintFollowupList([F({ id: 'N/A' })]).length, 0);
  assert.equal(normalizeComplaintFollowupList([F({ complaintRef: 'not set' })]).length, 0);
  assert.equal(normalizeComplaintFollowupList([F({ note: '-' })]).length, 0);
});
test('F3 stillSatisfied true/false spelling honoured', () => {
  assert.equal(normalizeComplaintFollowupList([F({ stillSatisfied: 'false' })])[0].stillSatisfied, false);
  assert.equal(normalizeComplaintFollowupList([F({ stillSatisfied: 'true' })])[0].stillSatisfied, true);
  assert.equal(completeComplaintFollowup([F()], 'CF-1', 'false', '2026-12-07', 'Still bad')[0].stillSatisfied, false);
});
test('F4 open alias ref is one, due lookup folds', () => {
  assert.equal(normalizeComplaintFollowupList([F({ complaintRef: 'CMP  1' }), F({ id: 'CF-2', complaintRef: 'cmp\u202e 1' })]).length, 1);
  assert.ok(complaintFollowupDue([F({ complaintRef: 'CMP  1' })], 'cmp 1'));
});
test('F5 completed history recorded beside open, second open refused', () => {
  assert.equal(recordComplaintFollowup([F()], F({ id: 'CF-2', stillSatisfied: false })).length, 2);
  assert.equal(recordComplaintFollowup([F()], F({ id: 'CF-3' })).length, 1);
});
test('F6 duplicate followup annotation stored once', () => {
  let l = addComplaintFollowupNote([F()], 'CF-1', '2026-12-07', 'Called');
  l = addComplaintFollowupNote(l, 'CF-1', '2026-12-07', 'Called');
  assert.equal(l[0].followups.length, 1);
  assert.equal(normalizeComplaintFollowupList([F({ followups: [{ date: '2026-12-07', note: 'Called' }, { date: '2026-12-07', note: 'Called' }] })])[0].followups.length, 1);
});
test('F7 followup CSV formula cells guarded', () => {
  assert.ok(complaintFollowupCsv([F({ note: '=2+2' })]).includes("'=2+2"));
});
test('R1 urdu-digit dates and numeric id/ref canonical', () => {
  const l = normalizeComplaintReopenList([R({ id: 31, complaintRef: 42, reopenDate: '۲۰۲۶-۱۲-۰۶', followups: [{ date: '۲۰۲۶-۱۲-۰۷', note: 'Visited' }] })]);
  assert.equal(l[0].id, '31'); assert.equal(l[0].complaintRef, '42'); assert.equal(l[0].reopenDate, '2026-12-06');
});
test('R2 placeholder refused, placeholder previous outcome omitted', () => {
  assert.equal(normalizeComplaintReopenList([R({ id: 'N/A' })]).length, 0);
  assert.equal(normalizeComplaintReopenList([R({ complaintRef: 'not set' })]).length, 0);
  assert.equal(normalizeComplaintReopenList([R({ reason: '-' })]).length, 0);
  assert.ok(!complaintReopenText(R({ previousOutcome: 'N/A' })).includes('N/A'));
});
test('R3 alias duplicate id deduped, ref lookup folds', () => {
  assert.equal(normalizeComplaintReopenList([R({ id: 'RO 1' }), R({ id: 'RO\u200b 1' })]).length, 1);
  assert.equal(reopenNotesForComplaint([R({ complaintRef: 'CMP  1' })], 'cmp 1').length, 1);
});
test('R4 duplicate reopen annotation stored once', () => {
  let l = addComplaintReopenNote([R()], 'RO-1', '2026-12-07', 'Visited');
  l = addComplaintReopenNote(l, 'RO-1', '2026-12-07', 'Visited');
  assert.equal(l[0].followups.length, 1);
});
test('R5 reopen CSV formula cells guarded', () => {
  assert.ok(complaintReopenCsv([R({ reason: '=2+2' })]).includes("'=2+2"));
});
test('R6 reason and previous outcome newline collapsed', () => {
  const x = normalizeComplaintReopenList([R({ reason: 'Back\nPaid', previousOutcome: 'Fixed\nFree' })])[0];
  assert.ok(!x.reason.includes('\n')); assert.ok(!x.previousOutcome.includes('\n'));
});
