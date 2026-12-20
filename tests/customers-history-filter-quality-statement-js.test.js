// Customers history connection-filter / data-quality / printed-statement /
// struck-through JS batch: placeholder, bidi, Urdu-digit, prototype-label
// and forged-token guards. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  historyConnectionFilterOptions, historyConnectionFilterCounts,
  filterHistoryEntriesByConnection, historyConnectionFilterSubtotals,
  formatHistoryConnectionFilterAmount,
} from '../history-connection-filter.js';
import {
  historyDataQualityMissing, historyDataQualityMissingText,
  historyDataQualityFlag, historyDataQualityEntryLineText,
} from '../history-data-quality-flags.js';
import {
  historyPrintedStatementTypeLabel, historyPrintedStatementBalanceNote,
  formatPrintedStatementAmount, historyPrintedStatementDelta,
  buildHistoryPrintedStatementHtml,
} from '../history-printed-statement.js';
import {
  historyStruckThroughListHtml, struckReversalLinkOf, struckReceiptRef,
  historyStruckThroughOf, struckCorrectionTextOf,
} from '../history-struck-through.js';

test('1 connection: reserved/proto ids never corrupt counts', () => {
  assert.deepEqual(historyConnectionFilterOptions(['total', '__proto__', 'house']).map((o) => o.id), ['all', 'house']);
  const counts = historyConnectionFilterCounts([{ connection: 'total' }, { connection: 'house' }], ['total', 'house']);
  assert.equal(counts.total, 2); assert.equal(counts.house, 1); assert.equal(counts.other, 1);
});
test('2 connection: placeholder is no connection, entry is untagged', () => {
  assert.deepEqual(historyConnectionFilterOptions(['—', 'n/a', 'null', '-']).map((o) => o.id), ['all']);
  assert.equal(historyConnectionFilterCounts([{ connection: '—' }], ['house']).untagged, 1);
});
test('3 connection: Urdu-digit and bidi-marked id matches plain choice', () => {
  assert.equal(filterHistoryEntriesByConnection([{ connection: 'house ۲\u202E', ref: 'A' }], 'house 2').length, 1);
});
test('4 connection subtotals: type/source case folds, voided "false" still counts', () => {
  assert.deepEqual(historyConnectionFilterSubtotals([
    { type: ' Payment ', amountCents: 100000, voided: 'false' },
    { type: 'CHARGE', amountCents: 200000 },
    { type: 'Credit', source: ' Adjustment ', amountCents: 50000 },
    { type: 'payment', amountCents: 99900, voided: true },
  ]), { count: 4, billedCents: 200000, paidCents: 150000, stillOwedCents: 50000 });
});
test('5 connection: Urdu-digit string amount counts and formats', () => {
  assert.equal(historyConnectionFilterSubtotals([{ type: 'payment', amountCents: '۱۵۰۰۰۰' }]).paidCents, 150000);
  assert.equal(formatHistoryConnectionFilterAmount('۱۵۰۰۰۰'), 'PKR 1,500');
  assert.equal(formatHistoryConnectionFilterAmount(true), 'PKR 0');
});
test('6 quality: type case/space still expects a method', () => {
  assert.deepEqual(historyDataQualityMissing({ type: ' Payment ', method: '', ref: 'R', date: '2026-11-07' }), ['method']);
});
test('7 quality: prototype type label reads Payment, never a function', () => {
  assert.equal(historyDataQualityEntryLineText({ type: 'constructor', date: '2026-11-07', amountCents: 100, missing: ['method'] }),
    '2026-11-07 · Payment · PKR 1 · Missing method');
});
test('8 quality: placeholder method/ref/date are missing', () => {
  assert.deepEqual(historyDataQualityMissing({ type: 'payment', method: '—', ref: 'n/a', date: '-' }),
    ['method', 'reference', 'date']);
});
test('9 quality: impossible date is missing, month-only and Urdu-digit dates count', () => {
  const base = { type: 'payment', method: 'Cash', ref: 'R' };
  assert.deepEqual(historyDataQualityMissing({ ...base, date: '2026-02-30' }), ['date']);
  assert.deepEqual(historyDataQualityMissing({ ...base, date: '2026-11' }), []);
  assert.deepEqual(historyDataQualityMissing({ ...base, date: '۲۰۲۶-۱۱-۰۷' }), []);
});
test('10 quality: missing text dedupes into fixed field order', () => {
  assert.equal(historyDataQualityMissingText(['date', 'method', 'method']), 'Missing method and date');
});
test('11 quality: Urdu-digit string amount is recorded, not missing', () => {
  assert.equal(historyDataQualityFlag({ type: 'payment', method: '', ref: 'R', date: '2026-11-07', amountCents: '۱۰۰۰۰۰' }).amountCents, 100000);
});
test('12 printed: prototype type label reads Payment', () => {
  assert.equal(historyPrintedStatementTypeLabel('constructor', false), 'Payment');
  assert.equal(historyPrintedStatementTypeLabel('toString', true), 'Payment (voided)');
});
test('13 printed: boolean balance settles, Urdu-digit balance reads owed', () => {
  assert.equal(historyPrintedStatementBalanceNote(true), 'Settled');
  assert.equal(historyPrintedStatementBalanceNote('۱۰۰۰۰۰'), 'Still owed PKR 1,000');
});
test('14 printed: Urdu-digit string amount formats and moves totals', () => {
  assert.equal(formatPrintedStatementAmount('۱۵۰۰۰۰'), 'PKR 1,500');
  assert.equal(historyPrintedStatementDelta({ type: 'payment', amountCents: '۱۵۰۰۰۰' }), -150000);
  assert.equal(formatPrintedStatementAmount('—'), '—');
});
test('15 printed: placeholder/bidi identity fields never print as facts', () => {
  const html = buildHistoryPrintedStatementHtml({
    printDate: '2026-11-07', customerName: '—\u202E', customerNumber: 'n/a',
    mohalla: 'Mohalla\u202E A', entries: [{ type: 'payment', date: '2026-11-07', amountCents: 100, runningBalanceCents: 0, method: '-', ref: 'null' }],
  });
  assert.match(html, /Customer:<\/strong> Customer/);
  assert.doesNotMatch(html, /Customer no:/);
  assert.match(html, /Mohalla: Mohalla A/);
  assert.doesNotMatch(html, /\u202E|n\/a/);
});
test('16 struck: prototype type label reads Payment in the list', () => {
  const html = historyStruckThroughListHtml(
    [{ type: 'constructor', date: '2026-11-07', amountCents: 100, runningBalanceCents: 0 }], [], [], 'C1');
  assert.match(html, /Payment · PKR 1/); assert.doesNotMatch(html, /function/);
});
test('17 struck: spaced/bidi self-reversal refused, Urdu-digit negative reversal accepted', () => {
  assert.equal(struckReversalLinkOf({ id: 'PAY-1', amount: -500, date: '2026-11-07',
    reversalLink: { reversesPaymentId: ' PAY-1\u202E', date: '2026-11-07' } }), null);
  assert.equal(struckReversalLinkOf({ id: 'PAY-2', amount: '-۵۰۰', date: '2026-11-07',
    reversalLink: { reversesPaymentId: 'PAY-1', date: '2026-11-07' } })?.reversesPaymentId, 'PAY-1');
});
test('18 struck: placeholder receipt falls back, placeholder void reason is no reason', () => {
  assert.equal(struckReceiptRef({ receiptNumber: '—', permanentReceiptNumber: 'RCPT-9' }), 'RCPT-9');
  assert.equal(historyStruckThroughOf({ type: 'payment', ref: 'PAY-1', voided: true },
    [{ id: 'PAY-1', voidReason: 'n/a\u202E' }]).text, 'Voided: No reason recorded');
});
test('19 struck: Urdu-digit correction figures and date read plainly', () => {
  assert.equal(struckCorrectionTextOf({ correctionHistory: [
    { previousAmount: '۱۰۰۰', newAmount: '۱۵۰۰', correctedAt: '۲۰۲۶-۱۱-۰۷' }] }),
    'Corrected from PKR 1,000 to PKR 1,500 · 2026-11-07');
});
test('20 struck: placeholder disputed ref shows no flag, bidi marks stripped', () => {
  const html = historyStruckThroughListHtml(
    [{ type: 'payment', date: '2026-11-07\u202E', amountCents: 100, runningBalanceCents: 0, method: 'Cash\u202E', disputedCaseRef: ' —\u202E' }], [], [], 'C1');
  assert.doesNotMatch(html, /Disputed|\u202E/);
  assert.match(html, /2026-11-07 · Cash · Settled/);
});
