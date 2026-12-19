// Customers history month/year JS batch pins. Pattern-fake data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  historyMonthlyGroupingMonthOf, historyMonthlyGroupingDelta,
  historyMonthlyGroupingGroups, historyMonthlyGroupingTotals,
  historyMonthlyGroupingGroupText, historyMonthlyGroupingSummaryText,
  historyMonthlyGroupingHtml, formatMonthlyGroupingAmount,
} from '../history-monthly-grouping.js';
import {
  historyMonthComparisonMonthOf, historyMonthComparisonDelta,
  historyMonthComparisonPaidCents, historyMonthComparisonDirection,
  historyMonthComparisonPreviousMonth, historyMonthComparison,
} from '../history-month-comparison.js';
import {
  historyYearlySummaryYearOf, historyYearlySummaryDelta,
  historyYearlySummaryTotals, historyYearlySummaryText,
  historyYearlySummarySummaryText, historyYearlySummaryHtml,
} from '../history-yearly-summary.js';

const E = (o = {}) => ({ type: 'payment', date: '2026-09-15', amountCents: 150000, runningBalanceCents: 0, ...o });

test('1 calendar-impossible dates belong to no month/year in all three modules', () => {
  assert.equal(historyMonthlyGroupingMonthOf(E({ date: '2026-02-31' })), '');
  assert.equal(historyMonthComparisonMonthOf(E({ date: '2026-04-31' })), '');
  assert.equal(historyYearlySummaryYearOf(E({ date: '2025-02-29' })), '');
  assert.equal(historyMonthlyGroupingMonthOf(E({ date: '2024-02-29' })), '2024-02');
});

test('2 negative amountCents never flips sides', () => {
  assert.equal(historyMonthlyGroupingDelta(E({ type: 'charge', amountCents: -50000 })), 0);
  assert.equal(historyMonthlyGroupingDelta(E({ amountCents: -50000 })), 0);
  assert.equal(historyMonthComparisonDelta(E({ amountCents: -50000 })), 0);
  assert.equal(historyYearlySummaryDelta(E({ type: 'charge', amountCents: -50000 })), 0);
  assert.equal(historyMonthComparisonPaidCents([E({ amountCents: -50000 })], '2026-09'), 0);
});

test('3 voided spellings true/1/yes all move nothing and never count as payment', () => {
  assert.equal(historyMonthlyGroupingDelta(E({ voided: 'true' })), 0);
  assert.equal(historyMonthComparisonDelta(E({ voided: 'yes' })), 0);
  const totals = historyYearlySummaryTotals([E({ voided: 1 })]);
  assert.equal(totals.paidCents, 0);
  assert.equal(totals.paymentCount, 0);
});

test('4 type/source invisible and fullwidth spellings fold', () => {
  assert.equal(historyMonthlyGroupingDelta(E({ type: 'pay\u200bment' })), -150000);
  assert.equal(historyMonthlyGroupingDelta(E({ type: 'ｐayment' })), -150000);
  assert.equal(historyMonthlyGroupingDelta(E({ type: 'credit', source: 'adjust\u200bment' })), -150000);
});

test('5 amount strings: hex/exponent refused, Urdu digits accepted', () => {
  assert.equal(historyMonthlyGroupingDelta(E({ amountCents: '0x10' })), 0);
  assert.equal(historyMonthlyGroupingDelta(E({ amountCents: '1e5' })), 0);
  assert.equal(historyMonthlyGroupingDelta(E({ amountCents: '۱۵۰۰۰۰' })), -150000);
  assert.equal(historyMonthlyGroupingDelta(E({ amountCents: '150000' })), -150000);
});

test('6 yearly credit year reads Credit, never Still owed -PKR (text, summary, html)', () => {
  const entries = [E({ type: 'charge', amountCents: 100000 }), E({ amountCents: 200000 })];
  assert.match(historyYearlySummaryText({ year: '2026', billedCents: 100000, paidCents: 200000, stillOwedCents: -100000, paymentCount: 1 }), /Credit PKR 1,000/);
  assert.match(historyYearlySummarySummaryText(entries, entries), /Credit PKR 1,000/);
  const html = historyYearlySummaryHtml(entries, entries);
  assert.ok(html.includes('Credit PKR 1,000'));
  assert.equal(html.includes('-PKR'), false);
});

test('7 yearly paymentCount counts only real positive payments', () => {
  const totals = historyYearlySummaryTotals([E({ amountCents: 0 }), E({ amountCents: undefined }), E({ amountCents: -500 }), E({})]);
  assert.equal(totals.paymentCount, 1);
});

test('8 group text re-derives label and sanitises count/owed', () => {
  const forged = historyMonthlyGroupingGroupText({ label: 'Fake\nBilled PKR 9', entryCount: -3, billedCents: 0, paidCents: 0, stillOwedCents: 99900 });
  assert.equal(forged.includes('Fake'), false);
  assert.match(forged, /Month not recorded · No transactions/);
  assert.match(historyMonthlyGroupingGroupText({ month: '2026-09', entryCount: 1.5, billedCents: 0, paidCents: 0 }), /1 entry/);
});

test('9 full-history line follows totals, not list length (monthly + yearly)', () => {
  const shown = [E({})];
  const all = [E({ type: 'charge', amountCents: 999900 })];
  assert.match(historyMonthlyGroupingSummaryText(shown, all), /Full history: Billed PKR 9,999/);
  assert.match(historyYearlySummarySummaryText(shown, all), /Full history: Billed PKR 9,999/);
  assert.ok(historyMonthlyGroupingHtml(shown, all).includes('<strong>Full history</strong>'));
  assert.ok(historyYearlySummaryHtml(shown, all).includes('<strong>Full history</strong>'));
});

test('10 previous month of 0000-01 is none, never -1-12', () => {
  assert.equal(historyMonthComparisonPreviousMonth('0000-01'), '');
  assert.equal(historyMonthComparisonPreviousMonth('2026-01'), '2025-12');
});

test('11 direction clamps forged/negative paid figures to zero', () => {
  assert.equal(historyMonthComparisonDirection('x', 100), 'same');
  assert.equal(historyMonthComparisonDirection(-500, 100), 'less');
  assert.equal(historyMonthComparisonDirection(200, 100), 'more');
});

test('12 damaged far-future month cannot mint tens of thousands of empty groups', () => {
  const groups = historyMonthlyGroupingGroups([E({ date: '2026-01-01' }), E({ date: '9999-12-01' })]);
  assert.equal(groups.length, 2);
  const gap = historyMonthlyGroupingGroups([E({ date: '2026-09-01' }), E({ date: '2026-12-01' })]);
  assert.equal(gap.length, 4);
});

test('13 totals final balance falls back to still-owed when last entry has none', () => {
  const totals = historyMonthlyGroupingTotals([
    E({ type: 'charge', amountCents: 100000, runningBalanceCents: 100000 }),
    E({ amountCents: 40000, runningBalanceCents: undefined }),
  ]);
  assert.equal(totals.finalBalanceCents, 60000);
});

test('14 yearly text clamps forged paymentCount and recomputes owed', () => {
  const text = historyYearlySummaryText({ year: '2026', billedCents: 100000, paidCents: 40000, stillOwedCents: 999900, paymentCount: -2 });
  assert.match(text, /Still owed PKR 600 · 0 payments/);
});

test('15 array entries and array types are refused', () => {
  assert.equal(historyMonthlyGroupingDelta(['payment']), 0);
  assert.equal(historyMonthlyGroupingDelta(E({ type: ['payment'] })), 0);
  assert.equal(historyMonthlyGroupingMonthOf(['2026-09']), '');
});

test('16 Urdu-digit month/date fold in all three modules', () => {
  assert.equal(historyMonthlyGroupingMonthOf(E({ month: '۲۰۲۶-۰۹', date: '' })), '2026-09');
  assert.equal(historyMonthComparisonMonthOf(E({ date: '۲۰۲۶-۰۹-۱۵' })), '2026-09');
  assert.equal(historyYearlySummaryYearOf(E({ month: '۲۰۲۶-۰۹', date: '' })), '2026');
});

test('17 absurd magnitudes never print as money', () => {
  assert.equal(formatMonthlyGroupingAmount('1e21'), 'PKR 0');
  assert.equal(formatMonthlyGroupingAmount(123456789012345680000), 'PKR 0');
  assert.equal(formatMonthlyGroupingAmount(150000), 'PKR 1,500');
});

test('18 Urdu-digit reference month drives the comparison', () => {
  const cmp = historyMonthComparison('۲۰۲۶-۰۹', [E({}), E({ date: '2026-08-15', amountCents: 100000 })]);
  assert.equal(cmp.thisMonth, '2026-09');
  assert.equal(cmp.direction, 'more');
});
