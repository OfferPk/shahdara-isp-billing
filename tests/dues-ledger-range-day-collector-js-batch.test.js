// Dues ledger amount-range / single-day / collector JS batch.
// Pattern-fake fixtures only; plan453/plan454/plan462 pins kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLedgerRupees, formatLedgerPkrTotal, normalizeLedgerAmount,
  ledgerAmountRangeMatches, searchLedgerByAmountRange, ledgerAmountRangeSummary,
} from '../ledger-amount-range.js';
import {
  formatLedgerDayPkrTotal, normalizeLedgerDay, ledgerDayMatches,
  searchLedgerByDay, ledgerDaySummary,
} from '../ledger-single-day.js';
import {
  formatLedgerCollectorPkrTotal, normalizeLedgerCollectorFilter,
  ledgerCollectorMatches, ledgerCollectors, ledgerCollectorSummary,
  ledgerCollectorSummaryText, ledgerCollectorEmptyText,
} from '../ledger-collector.js';

test('A1 Urdu/Arabic/fullwidth digit bounds parse', () => {
  assert.equal(normalizeLedgerAmount('۱۰۰۰'), 1000);
  assert.equal(normalizeLedgerAmount('١٠٠٠'), 1000);
  assert.equal(normalizeLedgerAmount('１０００'), 1000);
});
test('A2 damaged entry amount never matches, grouped string does', () => {
  for (const a of [null, '', '  ', false, true, '0x7d0', '1e3', [1500], {}]) {
    assert.equal(ledgerAmountRangeMatches({ amount: a }, '', 2000), false);
  }
  assert.equal(ledgerAmountRangeMatches({ amount: '1,500' }, 1000, 2000), true);
  assert.equal(ledgerAmountRangeMatches({ amount: '1500' }, 1000, 2000), true);
});
test('A3 summary: voided spellings skipped, damaged amount adds nothing', () => {
  assert.deepEqual(
    ledgerAmountRangeSummary([{ amount: 1000, voided: 'true' }, { amount: 500, voided: 1 }, { amount: true }, { amount: '0x3e8' }, { amount: 700 }]),
    { count: 3, total: 700 });
  assert.deepEqual(ledgerAmountRangeSummary([{ amount: 100, voided: 'false' }]), { count: 1, total: 100 });
});
test('A4 invalid calendar date sorts with undated, last', () => {
  const rows = [{ id: 'x', amount: 1500, date: '2026-02-31' }, { id: 'y', amount: 1500, date: '2026-03-01' }, { id: 'z', amount: 1500, date: '2026-13-01' }];
  assert.deepEqual(searchLedgerByAmountRange(rows, 1000, 2000).map((e) => e.id), ['y', 'x', 'z']);
});
test('A5 money format never prints infinity', () => {
  assert.equal(formatLedgerRupees(Infinity), 'Rs 0');
  assert.equal(formatLedgerPkrTotal('1e999'), 'PKR 0');
});
test('A6 duplicate paymentId counted once, id-less rows kept', () => {
  assert.deepEqual(
    ledgerAmountRangeSummary([{ paymentId: 'p1', amount: 1000 }, { paymentId: 'p1', amount: 1000 }, { amount: 500 }, { amount: 500 }]),
    { count: 3, total: 2000 });
});
test('D1 Urdu-digit day parses', () => {
  assert.equal(normalizeLedgerDay('۲۰۲۶-۱۱-۰۵'), '2026-11-05');
});
test('D2 entry date with spaces still belongs to the day', () => {
  assert.equal(ledgerDayMatches({ date: ' 2026-11-05 ' }, '2026-11-05'), true);
  assert.equal(ledgerDayMatches({ date: '2026-11-06' }, '2026-11-05'), false);
});
test('D3 impossible recordedAt time is unstamped', () => {
  const rows = [
    { id: 'a', date: '2026-11-05', customerName: 'A', recordedAt: '2026-11-05T00:99' },
    { id: 'b', date: '2026-11-05', customerName: 'B', recordedAt: '2026-11-05T09:00' },
  ];
  assert.deepEqual(searchLedgerByDay(rows, '2026-11-05').map((e) => e.id), ['b', 'a']);
});
test('D4 day summary: voided spelling skipped, damaged amount adds nothing', () => {
  assert.deepEqual(ledgerDaySummary([{ amount: 1000, voided: 'true' }, { amount: true }, { amount: 700 }]), { count: 2, total: 700 });
});
test('D5 tie-break: numeric payment id 9 before 10', () => {
  const rows = [
    { id: '10', paymentId: '10', date: '2026-11-05', customerName: 'Customer A', recordedAt: '2026-11-05T09:00' },
    { id: '9', paymentId: '9', date: '2026-11-05', customerName: 'Customer A', recordedAt: '2026-11-05T09:00' },
  ];
  assert.deepEqual(searchLedgerByDay(rows, '2026-11-05').map((e) => e.id), ['9', '10']);
});
test('D6 day total format never prints infinity', () => {
  assert.equal(formatLedgerDayPkrTotal(Infinity), 'PKR 0');
});
test('D7 duplicate paymentId counted once in day summary', () => {
  assert.deepEqual(ledgerDaySummary([{ paymentId: 'p1', amount: 1000 }, { paymentId: 'p1', amount: 1000 }]), { count: 1, total: 1000 });
});
test('C1 placeholder is not a collector', () => {
  assert.equal(normalizeLedgerCollectorFilter('N/A'), '');
  assert.deepEqual(ledgerCollectors([{ collectedBy: 'Not set' }, { collectedBy: '-' }, { collectedBy: 'Adeel Raza' }]), ['Adeel Raza']);
  assert.equal(ledgerCollectorMatches({ collectedBy: 'N/A' }, 'N/A'), true);
});
test('C2 whitespace variants are one collector', () => {
  assert.equal(ledgerCollectorMatches({ collectedBy: 'Adeel  Raza' }, 'Adeel Raza'), true);
  assert.equal(ledgerCollectors([{ collectedBy: 'Adeel  Raza' }, { collectedBy: 'adeel raza' }]).length, 1);
});
test('C3 newline forge stripped from collector text', () => {
  assert.equal(ledgerCollectorSummaryText([{ amount: 100 }], 'Adeel\nFake: 99 entries').includes('\n'), false);
  assert.equal(ledgerCollectorEmptyText('Adeel\r\nFake').includes('\n'), false);
});
test('C4 collector summary: voided spelling skipped, damaged amount adds nothing', () => {
  assert.deepEqual(ledgerCollectorSummary([{ amount: 1000, voided: 'true' }, { amount: '0x3e8' }, { amount: 700 }]), { count: 2, total: 700 });
});
test('C5 duplicate paymentId counted once in collector summary', () => {
  assert.deepEqual(ledgerCollectorSummary([{ paymentId: 'p1', amount: 1000 }, { paymentId: 'p1', amount: 1000 }]), { count: 1, total: 1000 });
});
test('C6 collector total format never prints infinity', () => {
  assert.equal(formatLedgerCollectorPkrTotal(Infinity), 'PKR 0');
});
