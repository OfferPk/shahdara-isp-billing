// Customers history amount-search / CSV-export / share-summary JS
// batch: digit and invisible folds, strict money, forge, calendar,
// formula-injection and deleted guards. Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHistoryAmountSearch,
  searchHistoryEntriesByAmount,
  historyAmountSearchSubtotalCents,
  historyAmountSearchSummaryText,
} from '../history-amount-search.js';
import {
  formatHistoryCsvAmount,
  historyCsvExportTypeLabel,
  historyCsvExportRow,
  historyCsvExportText,
  historyCsvEscapeCell,
  historyCsvExportFilename,
} from '../history-csv-export.js';
import {
  historyShareSummaryTotals,
  historyShareSummaryLastFive,
  historyShareSummaryEntryLineText,
  historyShareSummaryText,
  historyShareSummaryDraftHtml,
} from '../history-share-summary.js';

test('1: Urdu, Arabic-Indic and fullwidth digits fold in amount search', () => {
  assert.equal(normalizeHistoryAmountSearch('۲۰۰۰'), 2000);
  assert.equal(normalizeHistoryAmountSearch('٢٠٠٠'), 2000);
  assert.equal(normalizeHistoryAmountSearch('２０００'), 2000);
  assert.equal(normalizeHistoryAmountSearch('Rs ۲,۰۰۰'), 2000);
});

test('2: invisible marks pasted with the amount fold away', () => {
  assert.equal(normalizeHistoryAmountSearch('2\u200b000'), 2000);
  assert.equal(normalizeHistoryAmountSearch('\uFEFFRs\u200d 2,000'), 2000);
});

test('3: summary type/method forge keys print no label', () => {
  const text = historyAmountSearchSummaryText([], [], 2000, '', '', 'constructor', 'toString');
  assert.equal(text, '0 of 0 entries · PKR 2,000 only · Subtotal PKR 0');
  assert.ok(!text.includes('function'));
});

test('4: a reversed summary date range reads chronologically', () => {
  const text = historyAmountSearchSummaryText([{}], [{}, {}], 2000, '2026-09-30', '2026-09-01', 'all', 'all');
  assert.ok(text.includes('in 2026-09-01 – 2026-09-30'));
});

test('5: subtotal counts only real numeric figures', () => {
  assert.equal(historyAmountSearchSubtotalCents([
    { amountCents: true }, { amountCents: null },
    { amountCents: '200000' }, { amountCents: 200000 },
  ]), 200000);
});

test('6: amount search matches only numeric figures and skips deleted, keeps voided', () => {
  const found = searchHistoryEntriesByAmount([
    { amountCents: '200000', ref: 'PAY-1' },
    { amountCents: 200000, ref: 'PAY-2' },
    { amountCents: 200000, deleted: true, ref: 'PAY-3' },
    { amountCents: 200000, voided: true, ref: 'PAY-4' },
  ], 2000);
  assert.deepEqual(found.map((row) => row.ref), ['PAY-2', 'PAY-4']);
});

test('7: CSV filename date is a real calendar date', () => {
  assert.equal(historyCsvExportFilename({ name: 'Customer One' }, '2026-02-31'), 'history-customer-one-undated.csv');
  assert.equal(historyCsvExportFilename({ name: 'Customer One' }, '2026-04-31'), 'history-customer-one-undated.csv');
  assert.equal(historyCsvExportFilename({ name: 'Customer One' }, '2024-02-29'), 'history-customer-one-2024-02-29.csv');
  assert.equal(historyCsvExportFilename({ name: 'Customer One' }, '2026-02-29'), 'history-customer-one-undated.csv');
});

test('8: CSV type forge keys fall back to Payment, never undefined', () => {
  assert.equal(historyCsvExportTypeLabel('constructor', false), 'Payment');
  assert.equal(historyCsvExportTypeLabel('__proto__', true), 'Payment (voided)');
});

test('9: CSV row date validates, month-only kept as recorded', () => {
  assert.equal(historyCsvExportRow({ date: 'not-a-date', type: 'payment', amountCents: 100 })[0], 'date not recorded');
  assert.equal(historyCsvExportRow({ date: '2026-02-31', type: 'payment', amountCents: 100 })[0], 'date not recorded');
  assert.equal(historyCsvExportRow({ date: {}, type: 'payment', amountCents: 100 })[0], 'date not recorded');
  assert.equal(historyCsvExportRow({ date: '2026-09', type: 'charge', amountCents: 100 })[0], '2026-09');
});

test('10: CSV method/reference non-text stays blank, plain number kept', () => {
  const row = historyCsvExportRow({ date: '2026-09-01', type: 'payment', amountCents: 100, method: {}, ref: true, runningBalanceCents: 0 });
  assert.deepEqual(row, ['2026-09-01', 'Payment', '1', '', '', '0']);
  assert.equal(historyCsvExportRow({ date: '2026-09-01', type: 'payment', amountCents: 100, method: 'Cash', ref: 42 })[4], '42');
});

test('11: CSV formula cells are quoted as text, negative amounts stay numeric', () => {
  assert.equal(historyCsvEscapeCell('=2+2'), "'=2+2");
  assert.equal(historyCsvEscapeCell('+2+2'), "'+2+2");
  assert.equal(historyCsvEscapeCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(historyCsvEscapeCell('\t=2+2'), "'\t=2+2");
  assert.equal(historyCsvEscapeCell('-500'), '-500');
  const text = historyCsvExportText([{ date: '2026-09-01', type: 'payment', amountCents: 100, method: 'Cash', ref: '=2+2', runningBalanceCents: -50000 }]);
  assert.ok(text.includes("Cash,'=2+2,-500"));
});

test('12: CSV filename slug ignores object/boolean names and falls through', () => {
  assert.equal(historyCsvExportFilename({ name: {}, customerNumber: true, id: [] }, '2026-11-07'), 'history-customer-2026-11-07.csv');
  assert.equal(historyCsvExportFilename({ name: {}, customerNumber: '36' }, '2026-11-07'), 'history-36-2026-11-07.csv');
});

test('13: CSV filename slug is length-capped', () => {
  const name = historyCsvExportFilename({ name: 'A'.repeat(300) }, '2026-11-07');
  assert.ok(name.length <= 83, name);
  assert.ok(name.endsWith('-2026-11-07.csv'));
});

test('14: CSV amount exports only real numeric figures', () => {
  assert.equal(formatHistoryCsvAmount('200000'), '');
  assert.equal(formatHistoryCsvAmount('0x30D40'), '');
  assert.equal(formatHistoryCsvAmount('2e5'), '');
  assert.equal(formatHistoryCsvAmount(200000), '2000');
});

test('15: share entry type forge keys fall back to Payment', () => {
  const line = historyShareSummaryEntryLineText({ date: '2026-11-05', type: 'constructor', amountCents: 100000, runningBalanceCents: 100000 });
  assert.equal(line, '2026-11-05 · Payment · PKR 1,000 · Still owed PKR 1,000');
});

test('16: share VOID mark only for a real voided flag', () => {
  const line = historyShareSummaryEntryLineText({ date: '2026-11-05', type: 'payment', amountCents: 100000, runningBalanceCents: 0, voided: 'false' });
  assert.ok(!line.includes('VOID'));
  const voided = historyShareSummaryEntryLineText({ date: '2026-11-05', type: 'payment', amountCents: 100000, runningBalanceCents: 0, voided: true });
  assert.ok(voided.includes('· VOID ·'));
});

test('17: share entry date validates, month-only kept as recorded', () => {
  assert.ok(historyShareSummaryEntryLineText({ date: {}, type: 'payment', amountCents: 100, runningBalanceCents: 100 }).startsWith('date not recorded ·'));
  assert.ok(historyShareSummaryEntryLineText({ date: '2026-02-31', type: 'payment', amountCents: 100, runningBalanceCents: 100 }).startsWith('date not recorded ·'));
  assert.ok(historyShareSummaryEntryLineText({ date: '2026-09', type: 'charge', amountCents: 100, runningBalanceCents: 100 }).startsWith('2026-09 ·'));
});

test('18: share strict money — no invented PKR 0, Settled or string-figure totals', () => {
  const line = historyShareSummaryEntryLineText({ date: '2026-11-05', type: 'payment', amountCents: null, runningBalanceCents: null });
  assert.equal(line, '2026-11-05 · Payment · — · Balance not recorded');
  assert.deepEqual(historyShareSummaryTotals([
    { type: 'charge', amountCents: '100000' },
    { type: 'charge', amountCents: '0x186A0' },
  ]), { billedCents: 0, paidCents: 0, stillOwedCents: 0 });
});

test('19: share totals and last-five skip deleted and invalid rows', () => {
  assert.deepEqual(historyShareSummaryTotals([
    { type: 'charge', amountCents: 100000, deleted: true },
    { type: 'payment', amountCents: 50000, deleted: true },
  ]), { billedCents: 0, paidCents: 0, stillOwedCents: 0 });
  assert.deepEqual(
    historyShareSummaryLastFive([null, { ref: 'PAY-1' }, 'x', { ref: 'PAY-2', deleted: true }, { ref: 'PAY-3' }]).map((row) => row.ref),
    ['PAY-1', 'PAY-3'],
  );
});

test('20: share text input guards — null input, all-invalid, name and draft types', () => {
  assert.equal(historyShareSummaryText(null), '');
  assert.equal(historyShareSummaryText({ customerName: 'Customer One', entries: [null, 'x', 42] }), '');
  const text = historyShareSummaryText({ customerName: {}, entries: [{ date: '2026-11-05', type: 'charge', amountCents: 100, runningBalanceCents: 100 }] });
  assert.ok(text.startsWith('History — Customer\n'));
  assert.equal(historyShareSummaryDraftHtml({}), '');
  assert.equal(historyShareSummaryDraftHtml(null), '');
});
