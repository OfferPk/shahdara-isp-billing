// Customers history-filter JS batch: type/method/date-range filters
// over pattern-fake entries only. Twenty verified fixes: entry and
// choice folds (case, spaces, invisible marks, fullwidth), unknown
// types reachable, forge/duplicate rows dropped, spaced wallet
// names, strict money, Urdu-digit and datetime dates, placeholder
// dates, and a plain reversed-range line.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHistoryTypeFilter,
  filterHistoryEntriesByType,
  historyTypeCounts,
  historyTypeFilterSummaryText,
} from '../history-type-filter.js';
import {
  historyMethodGroup,
  normalizeHistoryMethodFilter,
  filterHistoryEntriesByMethod,
  historyMethodCounts,
  historyMethodSubtotalCents,
  formatMethodAmount,
  historyMethodFilterSummaryText,
} from '../history-method-filter.js';
import {
  normalizeHistoryDateRange,
  filterHistoryEntriesByDateRange,
  historyDateRangeSubtotalCents,
  formatDateRangeAmount,
  historyDateRangeEmptyText,
  historyDateRangeSummaryText,
} from '../history-date-range-filter.js';

const e = (over = {}) => ({ type: 'payment', method: 'Cash', date: '2026-09-15', amountCents: 150000, ref: 'PAY-1', ...over });

// 1. Entry type case/space folds in filter and counts.
test('fix 1: entry type folds case and spaces', () => {
  const rows = [e({ type: ' Payment ' }), e({ type: 'REFUND', ref: 'RF-1' })];
  assert.deepEqual(filterHistoryEntriesByType(rows, 'payment').map((r) => r.ref), ['PAY-1']);
  const counts = historyTypeCounts(rows);
  assert.equal(counts.payment, 1);
  assert.equal(counts.refund, 1);
});

// 2. Filter choice folds invisible marks and fullwidth letters.
test('fix 2: type choice folds invisible and fullwidth', () => {
  assert.equal(normalizeHistoryTypeFilter('pay\u200Bment'), 'payment');
  assert.equal(normalizeHistoryTypeFilter('ＰＡＹＭＥＮＴ'), 'payment');
  assert.equal(normalizeHistoryTypeFilter('\uFEFF refund \u00AD'), 'refund');
});

// 3. Unknown/missing entry type reads as info, so counts sum and
// every entry stays reachable through one option.
test('fix 3: unknown entry type is reachable as info', () => {
  const rows = [e({ type: 'mystery' }), e({ type: undefined, ref: 'X-1' }), e({ ref: 'PAY-2' })];
  const counts = historyTypeCounts(rows);
  assert.equal(counts.info, 2);
  assert.equal(counts.total, 3);
  assert.deepEqual(filterHistoryEntriesByType(rows, 'info').map((r) => r.ref), ['PAY-1', 'X-1']);
});

// 4. Null/non-object/array forge rows never show or count (type).
test('fix 4: forge rows dropped from type filter and counts', () => {
  const rows = [null, 'payment', 42, ['payment'], e()];
  assert.deepEqual(filterHistoryEntriesByType(rows, 'all').map((r) => r.ref), ['PAY-1']);
  assert.equal(historyTypeCounts(rows).total, 1);
});

// 5. The same entry object twice shows/counts once (type).
test('fix 5: duplicate entry object counted once by type', () => {
  const row = e();
  assert.equal(filterHistoryEntriesByType([row, row], 'all').length, 1);
  assert.equal(historyTypeCounts([row, row]).total, 1);
});

// 6. Summary never claims more shown than the full list.
test('fix 6: type summary denominator never below shown', () => {
  const shown = [e(), e({ ref: 'PAY-2' }), e({ ref: 'PAY-3' })];
  assert.equal(historyTypeFilterSummaryText(shown, [e()], 'payment'), '3 entries of 3 · Payment only');
});

// 7. Spaced wallet names fold to mobile wallet.
test('fix 7: spaced wallet names group as mobile wallet', () => {
  for (const label of ['Jazz Cash', 'Easy Paisa', 'Naya Pay', 'jazz-cash']) {
    assert.equal(historyMethodGroup(label), 'mobile_wallet', label);
  }
});

// 8. Method label folds underscores, invisible, fullwidth, trailing
// punctuation; cash-at-shop with underscores stays cash.
test('fix 8: method label folds marks and punctuation', () => {
  assert.equal(historyMethodGroup('cash_at_main_shop'), 'cash');
  assert.equal(historyMethodGroup('jazz\u200Bcash'), 'mobile_wallet');
  assert.equal(historyMethodGroup('ＪａｚｚＣａｓｈ'), 'mobile_wallet');
  assert.equal(historyMethodGroup('Cash.'), 'cash');
  assert.equal(historyMethodGroup('Raast!'), 'bank_transfer');
});

// 9. Method choice accepts spaced/hyphenated/invisible spellings.
test('fix 9: method choice folds spaced spellings', () => {
  assert.equal(normalizeHistoryMethodFilter('mobile wallet'), 'mobile_wallet');
  assert.equal(normalizeHistoryMethodFilter('bank-transfer'), 'bank_transfer');
  assert.equal(normalizeHistoryMethodFilter('ca\u200Bsh'), 'cash');
});

// 10. Method subtotal is strict money: only safe-integer cents.
test('fix 10: method subtotal ignores forged amounts', () => {
  const rows = [
    e({ amountCents: 10000 }),
    e({ amountCents: '50000', ref: 'A' }),
    e({ amountCents: true, ref: 'B' }),
    e({ amountCents: 100.5, ref: 'C' }),
    e({ amountCents: Number.MAX_SAFE_INTEGER + 1, ref: 'D' }),
  ];
  assert.equal(historyMethodSubtotalCents(rows), 10000);
});

// 11. Method amount format is strict money too.
test('fix 11: method format rejects forged amounts', () => {
  assert.equal(formatMethodAmount('150000'), 'PKR 0');
  assert.equal(formatMethodAmount(true), 'PKR 0');
  assert.equal(formatMethodAmount(150050.5), 'PKR 0');
  assert.equal(formatMethodAmount(150050), 'PKR 1,500.5');
});

// 12. Method summary folds the type part and Urdu-digit span, and
// names a reversed span plainly instead of printing it backwards.
test('fix 12: method summary folds type and span', () => {
  const rows = [e()];
  assert.equal(
    historyMethodFilterSummaryText(rows, rows, 'cash', '۲۰۲۶-۰۹-۰۱', '۲۰۲۶-۰۹-۳۰', 'ref\u200Bund'),
    '1 entry of 1 · Cash only in 2026-09-01 – 2026-09-30 · Refund only · Subtotal PKR 1,500',
  );
  assert.ok(historyMethodFilterSummaryText(rows, rows, 'cash', '2026-09-30', '2026-09-01')
    .includes('from date after to date'));
});

// 13. Forge/duplicate rows dropped from method filter, counts and
// subtotal alike.
test('fix 13: forge and duplicate rows dropped by method', () => {
  const row = e();
  const rows = [null, 'Cash', row, row];
  assert.equal(filterHistoryEntriesByMethod(rows, 'all').length, 1);
  assert.equal(historyMethodCounts(rows).total, 1);
  assert.equal(historyMethodSubtotalCents(rows), 150000);
});

// 14. Urdu/Arabic-Indic digit bounds normalize to ISO dates.
test('fix 14: Urdu-digit bounds normalize', () => {
  assert.deepEqual(normalizeHistoryDateRange('۲۰۲۶-۰۹-۰۱', '٢٠٢٦-٠٩-٣٠'),
    { from: '2026-09-01', to: '2026-09-30' });
});

// 15. Spaces/invisible marks around bounds and entry dates fold.
test('fix 15: date marks and spaces fold', () => {
  assert.deepEqual(normalizeHistoryDateRange(' 2026-09-01 ', '\u200B2026-09-30'),
    { from: '2026-09-01', to: '2026-09-30' });
  const rows = [e({ date: ' 2026-09-15 ' })];
  assert.equal(filterHistoryEntriesByDateRange(rows, '2026-09-01', '2026-09-30').length, 1);
});

// 16. Datetime and Urdu-digit entry dates fall in their range;
// month-only Urdu digits count as the first.
test('fix 16: datetime and Urdu entry dates match range', () => {
  const rows = [
    e({ date: '2026-09-15T10:30:00', ref: 'A' }),
    e({ date: '۲۰۲۶-۰۹-۲۰', ref: 'B' }),
    e({ date: '۲۰۲۶-۰۹', ref: 'C' }),
    e({ date: '2026-10-01 09:00', ref: 'D' }),
  ];
  assert.deepEqual(
    filterHistoryEntriesByDateRange(rows, '2026-09-01', '2026-09-30').map((r) => r.ref),
    ['A', 'B', 'C'],
  );
});

// 17. Placeholder epoch/zero-year dates read as no bound/no date.
test('fix 17: placeholder dates read as blank', () => {
  assert.deepEqual(normalizeHistoryDateRange('1970-01-01', '0000-01-01'), { from: '', to: '' });
  const rows = [e({ date: '1970-01-01' }), e({ date: '2026-09-15', ref: 'PAY-2' })];
  assert.deepEqual(
    filterHistoryEntriesByDateRange(rows, '2026-09-01', '2026-09-30').map((r) => r.ref),
    ['PAY-2'],
  );
});

// 18. A reversed range says so plainly in empty and summary lines.
test('fix 18: reversed range line is plain', () => {
  assert.ok(historyDateRangeEmptyText('2026-09-30', '2026-09-01').includes('From date is after to date'));
  assert.ok(historyDateRangeSummaryText([], '2026-09-30', '2026-09-01', 'all')
    .includes('from date after to date'));
  assert.equal(historyDateRangeEmptyText('2026-09-01', '2026-09-30'),
    'No transactions in this date range');
});

// 19. Date-range subtotal/format are strict money.
test('fix 19: date-range money is strict', () => {
  const rows = [e({ amountCents: 10000 }), e({ amountCents: '50000', ref: 'A' }),
    e({ amountCents: false, ref: 'B' }), e({ amountCents: 99.9, ref: 'C' })];
  assert.equal(historyDateRangeSubtotalCents(rows), 10000);
  assert.equal(formatDateRangeAmount('150000'), 'PKR 0');
  assert.equal(formatDateRangeAmount(150000), 'PKR 1,500');
});

// 20. Forge/duplicate rows dropped by date range; summary type
// part folds invisible/fullwidth spellings.
test('fix 20: forge rows dropped, summary type folds', () => {
  const row = e();
  assert.equal(filterHistoryEntriesByDateRange([null, row, row], '', '').length, 1);
  assert.equal(historyDateRangeSubtotalCents([row, row]), 150000);
  assert.ok(historyDateRangeSummaryText([row], '2026-09-01', '2026-09-30', 'ＲＥＦＵＮＤ')
    .includes('Refund only'));
});
