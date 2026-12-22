// Dues balance-reply / bill-reminder-tracker / history-running-balance
// JS batch — 20 fixes. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBalanceReply, validBalanceReplyDate, logBalanceReplySent, balanceReplySentText, balanceReplySummaryText, balanceReplyHtml } from '../balance-reply.js';
import { sanitizeBillReminders, recordBillReminderSent, nextBillReminderStage, billReminderButtonMarkup, billReminderStatusPillHtml } from '../bill-reminder-tracker.js';
import { historyRunningBalanceExpectedDelta, historyRunningBalanceFinal, historyRunningBalanceLineText, historyRunningBalanceMatchesDues } from '../history-running-balance.js';

test('1 balance money strict, Urdu digits read', () => {
  assert.equal(buildBalanceReply({ customerId: 'C-1', outstanding: [1500] }), null);
  assert.equal(buildBalanceReply({ customerId: 'C-1', outstanding: '0x5dc' }), null);
  assert.equal(buildBalanceReply({ customerId: 'C-1', outstanding: '1.5e3' }), null);
  assert.equal(buildBalanceReply({ customerId: 'C-1', outstanding: '۱۵۰۰' }).balance, 1500);
});
test('2 sub-paisa refused, paisa kept', () => {
  assert.equal(buildBalanceReply({ customerId: 'C-1', outstanding: 1500.555 }), null);
  assert.equal(buildBalanceReply({ customerId: 'C-1', outstanding: '1500.50' }).balance, 1500.5);
});
test('3 numeric id, invisible name falls back to id', () => {
  const r = buildBalanceReply({ customerId: 123, customerName: '\u200b', outstanding: 100 });
  assert.equal(r.customerId, '123'); assert.match(r.text, /123/);
});
test('4 control/zero-width name cleaned', () => {
  assert.equal(buildBalanceReply({ customerId: 'C-1', customerName: 'Ali\u0007\u200b Khan', outstanding: 100 }).customerName, 'Ali Khan');
});
test('5 date garbage suffix refused, datetime kept', () => {
  assert.equal(validBalanceReplyDate('2026-03-01garbage'), null);
  assert.equal(validBalanceReplyDate('2026-03-01T10:00:00.000Z'), '2026-03-01');
  assert.equal(validBalanceReplyDate('2026-02-30'), null);
});
test('6 duplicate dispute id counted once', () => {
  const r = buildBalanceReply({ customerId: 'C-1', outstanding: 1000, openDisputes: [{ id: 'D-1', disputedAmount: 300 }, { id: 'D-1', disputedAmount: 300 }] });
  assert.equal(r.disputedAmount, 300); assert.equal(r.openDisputeCount, 1);
});
test('7 zero dispute is not an open dispute', () => {
  const r = buildBalanceReply({ customerId: 'C-1', outstanding: 1000, openDisputes: [{ id: 'D-1', disputedAmount: 0 }] });
  assert.equal(r.hasOpenDispute, false); assert.equal(r.balance, 1000); assert.equal(r.unusableDisputes, 1);
});
test('8 send log strict time, double-tap dedupe, channel cleaned', () => {
  let log = logBalanceReplySent([], { customerId: 'C-1', sentAt: 'hello' });
  log = logBalanceReplySent(log, { customerId: 'C-1', sentAt: '2026-11-04T10:00:00', channel: 'whats\u0007app' });
  log = logBalanceReplySent(log, { customerId: 'C-1', sentAt: '2026-11-04T10:00:00', channel: 'whatsapp' });
  assert.equal(log.length, 1); assert.equal(log[0].channel, 'whatsapp');
});
test('9 sent text never shows a garbage date', () => {
  assert.doesNotMatch(balanceReplySentText([{ customerId: 'C-1', sentAt: 'garbage!!' }]), /garbage/);
});
test('10 summary/html spoof prints no undefined/null', () => {
  assert.doesNotMatch(balanceReplySummaryText({ balanceKind: 'due' }), /undefined|null/);
  assert.doesNotMatch(balanceReplyHtml({ balanceKind: 'due', customerName: 'A' }), /undefined|null/);
});
test('11 tracker sanitize strict money/date/stamp/note', () => {
  const s = sanitizeBillReminders({ '2026-03': { count: 2, stage: '2', customAmount: '0x5dc', note: 'hi\u0007 there', lastWaada: '2026-02-31', lastSentAt: 'garbage' } });
  assert.equal(s['2026-03'].customAmount, undefined);
  assert.equal(s['2026-03'].lastWaada, undefined);
  assert.equal(s['2026-03'].lastSentAt, '');
  assert.doesNotMatch(s['2026-03'].note, /[\u0000-\u001f]/);
});
test('12 record with invalid month/now is safe', () => {
  const r = recordBillReminderSent({ id: 'C-1' }, { month: '2026-13', now: new Date('junk') });
  assert.ok(Object.keys(r.billReminders).every((k) => /^\d{4}-(0[1-9]|1[0-2])$/.test(k)));
});
test('13 next stage spoofs', () => {
  assert.equal(nextBillReminderStage('2'), 3);
  assert.equal(nextBillReminderStage(NaN), 1);
  assert.equal(nextBillReminderStage(1.9), 2);
  assert.equal(nextBillReminderStage(-5), 1);
});
test('14 reminder button guards', () => {
  assert.equal(billReminderButtonMarkup({ id: '' }), '');
  assert.equal(billReminderButtonMarkup({ id: 'C-1', archived: 'true' }), '');
  assert.match(billReminderButtonMarkup({ id: 123 }), /data-bill-reminder="123"/);
  assert.doesNotMatch(billReminderButtonMarkup({ id: 'C-1' }, 'x\u0007y', 2, 'Go\u0007'), /[\u0000-\u001f]/);
});
test('15 pill last stage and count cap', () => {
  assert.match(billReminderStatusPillHtml({ billReminders: { '2026-03': { count: 1, stage: 3 } } }, '2026-03'), /reminder-count-badge--one[^>]*>1<\/span>/);
  assert.equal(sanitizeBillReminders({ '2026-03': { count: 99999 } })['2026-03'].count, 99999);
});
test('16 history cents strict, Urdu digits read', () => {
  assert.equal(historyRunningBalanceExpectedDelta({ type: 'charge', amountCents: [1000] }), 0);
  assert.equal(historyRunningBalanceExpectedDelta({ type: 'charge', amountCents: '0x3e8' }), 0);
  assert.equal(historyRunningBalanceExpectedDelta({ type: 'charge', amountCents: '۱۰۰۰' }), 1000);
});
test('17 voided spellings and type cleaned', () => {
  assert.equal(historyRunningBalanceExpectedDelta({ type: 'payment', amountCents: 1000, voided: 'true' }), 0);
  assert.equal(historyRunningBalanceExpectedDelta({ type: ' charge\u200b ', amountCents: 1000 }), 1000);
});
test('18 negative amount never flips sign', () => {
  assert.equal(historyRunningBalanceExpectedDelta({ type: 'charge', amountCents: -1000 }), 0);
  assert.equal(historyRunningBalanceExpectedDelta({ type: 'payment', amountCents: -1000 }), 0);
});
test('19 final falls back to last recorded balance', () => {
  assert.equal(historyRunningBalanceFinal([
    { type: 'charge', amountCents: 100000, runningBalanceCents: 100000 },
    { type: 'info', amountCents: 500 },
  ]), 100000);
});
test('20 line cleaned, negative dues invalid', () => {
  assert.doesNotMatch(historyRunningBalanceLineText({ date: '2026-03-01\u0007', label: 'Pay\u200bment', amountCents: 100, previousBalanceCents: 0, balanceAfterCents: 100 }), /[\u0000-\u001f\u200b]/);
  assert.equal(historyRunningBalanceMatchesDues([{ type: 'charge', amountCents: 100, runningBalanceCents: 100 }], -100).duesCents, null);
});
