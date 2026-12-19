/**
 * dues-monthclose-preclose-reversal-js.test.js — Dues List JS batch:
 * month-close checklist, pre-close sweep, reversal link.
 * 20 fixes: Urdu-digit fold, placeholder-as-empty, case/spelling
 * folds, measured zero, duplicate dedupe, CSV formula guard,
 * canonical ids, voided reversal, receipt-ref fallback.
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { validCloseMonth, normalizeMonthClose, normalizeMonthCloseList, blankMonthClose, tickCloseStep, waiveCloseStep, monthCloseCsv } from '../month-close.js';
import { buildPrecloseSweep, precloseSweepCsv } from '../preclose-sweep.js';
import { normalizeReversalLink, reversalLinkOf, isReversalEntry, reversalEntryOf, originalEntryOf, reversalReceiptRef, reversalLinkLineText, reversalPairNetCents } from '../reversal-link.js';

const blank = blankMonthClose('2026-12');
test('M1 urdu month/date fold', () => {
  assert.equal(validCloseMonth('۲۰۲۶-۱۲'), true);
  assert.equal(normalizeMonthClose({ month: '۲۰۲۶-۱۲', status: 'open', steps: {} }).month, '2026-12');
  assert.equal(tickCloseStep([blank], { month: '2026-12', stepId: 'bills_raised', date: '۲۰۲۶-۱۲-۱۹', by: 'Aqib' })[0].steps.bills_raised.date, '2026-12-19');
});
test('M2 state/status case fold', () => {
  assert.equal(normalizeMonthClose({ month: '2026-12', status: 'Open', steps: { bills_raised: { state: 'Ticked', date: '2026-12-19', by: 'Aqib' } } }).steps.bills_raised.state, 'ticked');
});
test('M3 placeholder by/reason refused', () => {
  assert.equal(tickCloseStep([blank], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-19', by: '-' })[0].steps.bills_raised.state, 'pending');
  assert.equal(waiveCloseStep([blank], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-19', by: 'Aqib', reason: 'N/A' })[0].steps.bills_raised.state, 'pending');
});
test('M4 csv formula guard and CR quoting', () => {
  const csv = monthCloseCsv([waiveCloseStep([blank], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-19', by: '=2+5', reason: '+cmd\rx' })[0]]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'+cmd"));
  assert.ok(!csv.split('\n').some((l) => l.startsWith('x')));
});
test('M5 closed with pending step reads open', () => {
  const rec = normalizeMonthClose({ month: '2026-12', status: 'closed', closedDate: '2026-12-31', closedBy: 'Aqib', steps: {} });
  assert.equal(rec.status, 'open');
  assert.equal(rec.closedDate, '');
});
test('M6 duplicate month dedupes, last wins', () => {
  const dup = normalizeMonthCloseList([blank, tickCloseStep([blank], { month: '2026-12', stepId: 'bills_raised', date: '2026-12-19', by: 'Aqib' })[0]]);
  assert.equal(dup.length, 1);
  assert.equal(dup[0].steps.bills_raised.state, 'ticked');
});
test('M7 stepId and month fold', () => {
  assert.equal(tickCloseStep([blank], { month: ' 2026-12 ', stepId: ' Bills_Raised ', date: '2026-12-19', by: 'Aqib' })[0].steps.bills_raised.state, 'ticked');
});
test('P1 urdu month/amount/age fold', () => {
  const s = buildPrecloseSweep({ month: '۲۰۲۶-۱۲', suspenseItems: [{ id: 'S1', label: 'Suspense', amount: '۵۰۰', ageDays: '۳۰' }] });
  assert.equal(s.month, '2026-12');
  assert.equal(s.groups[0].amount, 500);
  assert.equal(s.groups[0].items[0].ageDays, 30);
});
test('P2 comma and Rs amounts parse', () => {
  const s = buildPrecloseSweep({ month: '2026-12', suspenseItems: [{ id: 'S1', amount: '1,500' }, { id: 'S2', amount: 'Rs. 1500' }] });
  assert.equal(s.groups[0].amount, 3000);
  assert.equal(s.unusableCount, 0);
});
test('P3 measured zero is usable', () => {
  const s = buildPrecloseSweep({ month: '2026-12', claims: [{ id: 'C1', amount: 0 }] });
  assert.equal(s.groups[2].amount, 0);
  assert.equal(s.unusableCount, 0);
  assert.equal(s.totalAmount, 0);
});
test('P4 wallet bucket case fold', () => {
  const s = buildPrecloseSweep({ month: '2026-12', walletItems: [{ id: 'W1', bucket: 'Unmatched', amount: 100 }, { id: 'W2', bucket: ' DISPUTED ', amount: 50 }] });
  assert.equal(s.groups[1].count, 2);
  assert.equal(s.groups[1].amount, 150);
});
test('P5 closed/handover spellings, false stays live', () => {
  const s = buildPrecloseSweep({ month: '2026-12', claims: [{ id: 'C1', amount: 10, closed: 'true' }, { id: 'C2', amount: 20, closed: 'false' }], handovers: [{ date: '2026-12-01', handoverRecorded: 'yes' }, { date: '2026-12-02', handoverRecorded: 1 }, { date: '2026-12-03', handoverRecorded: 'false' }] });
  assert.equal(s.groups[2].count, 1);
  assert.equal(s.groups[2].items[0].id, 'C2');
  assert.equal(s.groups[3].count, 1);
});
test('P6 duplicate group id dedupes', () => {
  const s = buildPrecloseSweep({ month: '2026-12', suspenseItems: [{ id: 'S1', amount: 100 }, { id: 'S1', amount: 100 }] });
  assert.equal(s.groups[0].count, 1);
  assert.equal(s.groups[0].amount, 100);
});
test('P7 csv formula guard and placeholder label', () => {
  const s = buildPrecloseSweep({ month: '2026-12', suspenseItems: [{ id: 'S1', label: '=cmd', amount: 100 }, { id: 'S2', label: '-', amount: 50 }] });
  assert.ok(precloseSweepCsv(s).includes("'=cmd"));
  assert.equal(s.groups[0].items.find((i) => i.id === 'S2').label, 'S2');
});
const link = { reversesPaymentId: 'P1', date: '2026-12-19', reason: 'ghalat', operator: 'Aqib' };
test('R1 urdu/comma reversal amount', () => {
  assert.equal(isReversalEntry({ id: 'P2', amount: '-۱,۵۰۰', date: '2026-12-19', reversalLink: link }), true);
  assert.equal(reversalPairNetCents({ id: 'P1', amount: '1,500' }, { id: 'P2', amount: '-۱,۵۰۰', date: '2026-12-19', reversalLink: link }), 0);
});
test('R2 canonical numeric id', () => {
  assert.equal(reversalLinkOf({ id: 123, amount: -100, date: '2026-12-19', reversalLink: { reversesPaymentId: '123', date: '2026-12-19' } }), null);
  assert.equal(originalEntryOf({ id: 'P2', amount: -100, date: '2026-12-19', reversalLink: { reversesPaymentId: '123', date: '2026-12-19' } }, [{ id: 123, amount: 100 }]).amount, 100);
});
test('R3 placeholder id/reason/operator', () => {
  assert.equal(normalizeReversalLink({ reversesPaymentId: '-', date: '2026-12-19' }), null);
  const rec = normalizeReversalLink({ reversesPaymentId: 'P1', date: '2026-12-19', reason: '-', operator: 'N/A' });
  assert.equal(rec.reason, undefined);
  assert.equal(rec.operator, undefined);
});
test('R4 receipt ref blank/placeholder fallback', () => {
  assert.equal(reversalReceiptRef({ receiptNumber: '', permanentReceiptNumber: 'RCPT-9' }), 'RCPT-9');
  assert.equal(reversalReceiptRef({ receiptNumber: '-', permanentReceiptNumber: 'RCPT-9' }), 'RCPT-9');
});
test('R5 labels null safe, bidi stripped', () => {
  const line = reversalLinkLineText({ reversesPaymentId: 'P1', date: '2026-12-19', reason: 'abc\u202Edef' }, 'RCPT-1', 'reverses', null);
  assert.ok(line.includes('abcdef'));
  assert.ok(!line.includes('\u202E'));
});
test('R6 voided reversal skipped, false live', () => {
  assert.equal(reversalEntryOf({ id: 'P1', amount: 100 }, [{ id: 'P2', amount: -100, date: '2026-12-19', voided: 'true', reversalLink: link }]), null);
  assert.equal(reversalEntryOf({ id: 'P1', amount: 100 }, [{ id: 'P2', amount: -100, date: '2026-12-19', voided: 'false', reversalLink: link }]).id, 'P2');
});
