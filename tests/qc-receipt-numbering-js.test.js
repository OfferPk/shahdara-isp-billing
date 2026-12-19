// Quick Collect receipt-numbering JS batch pins (20 fixes).
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECEIPT_SEQUENCE_KEY,
  allReceiptSequences,
  backfillReceiptSequences,
  ensureReceiptSequences,
  formatReceiptDisplayNumber,
  readReceiptSequenceCounter,
  writeReceiptSequenceCounter,
} from '../receipt-sequence.js';
import {
  findReceiptSeries,
  normalizeReceiptSeries,
  normalizeReceiptSeriesList,
  receiptSeriesCsv,
  receiptSeriesHtml,
  reissueUnusedNumber,
  returnedSeriesBreakdown,
  seriesOverlap,
} from '../receipt-series.js';
import {
  buildGapAudit,
  filterGaps,
  gapAuditCsv,
  gapAuditHtml,
  gapSummaryText,
  normalizeExplanations,
  normalizeReceiptEntry,
  normalizeVoidEntry,
  parseReceiptReference,
  receiptDeliveryStatusLabel,
  removeExplanation,
} from '../receipt-gap-audit.js';

const store = (value) => {
  const map = new Map(value === undefined ? [] : [[RECEIPT_SEQUENCE_KEY, value]]);
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
};
const series = { id: 'book-a', collector: 'Collector A', startNumber: 1, endNumber: 9, dateIssued: '2026-01-01', dateReturned: '2026-02-01' };

test('1 format: getter-throwing and boolean/array sequences never throw or invent', () => {
  const bad = Object.defineProperty({}, 'receiptSequence', { get() { throw new Error('x'); } });
  assert.equal(formatReceiptDisplayNumber(bad), '');
  assert.equal(formatReceiptDisplayNumber({ receiptSequence: true }), '');
  assert.equal(formatReceiptDisplayNumber({ receiptSequence: [7] }), '');
  assert.equal(formatReceiptDisplayNumber({ receiptSequence: 7 }), '#0007');
});

test('2 format: whitespace-only stored number falls through; marks are cleaned', () => {
  assert.equal(
    formatReceiptDisplayNumber({ receiptNumber: '   ', permanentReceiptNumber: 'REC-2611-0041-ABCD' }),
    'REC-2611-0041-ABCD',
  );
  assert.equal(formatReceiptDisplayNumber({ receiptNumber: 'RCPT\u202e-41\u0007' }), 'RCPT-41');
});

test('3 counter read: hex/scientific/signed/decimal/boolean/array values are corrupt', () => {
  for (const value of ['0x10', '1e3', '+12', '12.0', true, [12]]) {
    assert.equal(readReceiptSequenceCounter(store(value)), null);
  }
  assert.equal(readReceiptSequenceCounter(store(' 12 ')), 12);
});

test('4 counter write: only a plain counter value is written, never rewound', () => {
  const storage = store();
  assert.equal(writeReceiptSequenceCounter(storage, '0x10'), null);
  assert.equal(writeReceiptSequenceCounter(storage, true), null);
  assert.equal(writeReceiptSequenceCounter(storage, '15'), 15);
  assert.equal(writeReceiptSequenceCounter(storage, 3), 15);
});

test('5 all sequences: non-array shapes and getter rows are skipped', () => {
  assert.deepEqual(allReceiptSequences({ customers: {} }), []);
  const bad = Object.defineProperty({}, 'receiptSequence', { get() { throw new Error('x'); } });
  const state = { customers: [{ bills: 'x' }, { bills: [{ payments: [{ receiptSequence: 3 }, bad] }] }] };
  assert.deepEqual(allReceiptSequences(state), [3]);
});

test('6 backfill: impossible date sorts last, frozen row skipped, duplicate renumbered', () => {
  const a = { date: '2026-02-30' };
  const b = { date: '2026-03-01' };
  backfillReceiptSequences({ customers: [{ bills: [{ payments: [a, b] }] }] });
  assert.equal(b.receiptSequence, 1);
  assert.equal(a.receiptSequence, 2);
  const frozen = Object.freeze({ date: '2026-01-01' });
  const live = { date: '2026-01-02' };
  assert.equal(backfillReceiptSequences({ customers: [{ bills: [{ payments: [frozen, live] }] }] }), 1);
  const first = { receiptSequence: 5, date: '2026-01-01' };
  const dup = { receiptSequence: 5, date: '2026-01-02' };
  backfillReceiptSequences({ customers: [{ bills: [{ payments: [first, dup] }] }] });
  assert.equal(first.receiptSequence, 5);
  assert.equal(dup.receiptSequence, 6);
});

test('7 ensure: a frozen state still gets its counter mirror written', () => {
  const storage = store();
  ensureReceiptSequences(Object.freeze({ customers: [] }), storage);
  assert.equal(readReceiptSequenceCounter(storage), 1);
});

test('8 series: unsafe integers and absurd spans are refused', () => {
  assert.equal(normalizeReceiptSeries({ ...series, endNumber: 200000 }), null);
  assert.equal(normalizeReceiptSeries({ ...series, startNumber: 2 ** 60, endNumber: 2 ** 60 + 10 }), null);
  assert.ok(normalizeReceiptSeries(series));
});

test('9 series: id and collector marks are cleaned', () => {
  const row = normalizeReceiptSeries({ ...series, id: ' book-a\u202e ', collector: 'Collector\u0007 A' });
  assert.equal(row.id, 'book-a');
  assert.equal(row.collector, 'Collector A');
});

test('10 series list: a later overlapping range is dropped, first wins', () => {
  const list = normalizeReceiptSeriesList([
    { id: 'a', collector: 'A', startNumber: 1, endNumber: 50, dateIssued: '2026-01-01' },
    { id: 'b', collector: 'B', startNumber: 50, endNumber: 90, dateIssued: '2026-01-01' },
  ]);
  assert.deepEqual(list.map((row) => row.id), ['a']);
});

test('11 series: forged overlap inputs never throw; find trims the id', () => {
  assert.equal(seriesOverlap(null, series), false);
  assert.equal(findReceiptSeries([series], ' book-a ')?.id, 'book-a');
  assert.equal(findReceiptSeries([series], {}), null);
});

test('12 reissue: not before the return date; digit-string used numbers block', () => {
  const raw = { id: 'r1', number: 3, fromSeriesId: 'book-a', toCollector: 'Collector B', reason: 'unused page', date: '2026-01-15' };
  assert.equal(reissueUnusedNumber([series], [], [], [], raw).length, 0);
  assert.equal(reissueUnusedNumber([series], [], ['3'], [], { ...raw, date: '2026-02-02' }).length, 0);
  assert.equal(reissueUnusedNumber([series], [], [], [], { ...raw, date: '2026-02-02' }).length, 1);
});

test('13 breakdown: forged series refused; digit-string used numbers count', () => {
  assert.equal(returnedSeriesBreakdown({ ...series, startNumber: 9, endNumber: 1, dateReturned: 'garbage' }, [], []), null);
  assert.deepEqual(returnedSeriesBreakdown(series, ['2'], []).used, [2]);
});

test('14 series html/csv: forged item is empty; formula collector stays text', () => {
  assert.equal(receiptSeriesHtml(null), '');
  const csv = receiptSeriesCsv([{ ...series, collector: '=cmd', dateReturned: null }]);
  assert.ok(csv.includes("'=cmd"));
});

test('15 gap parse: impossible month refused; 0000 tail is never gap-checked', () => {
  assert.equal(parseReceiptReference('REC-2699-0041-1001'), null);
  assert.equal(parseReceiptReference('REC-2600-0041-1001'), null);
  assert.equal(parseReceiptReference('REC-2611-0041-0000').tailNumber, null);
  assert.equal(parseReceiptReference('REC-2611-0041-1001').tailNumber, 1001);
});

test('16 gap delivery: case and spacing canonicalise', () => {
  assert.equal(normalizeReceiptEntry({ number: 5, deliveryStatus: ' Sent ' }).deliveryStatus, 'sent');
  assert.equal(receiptDeliveryStatusLabel(' SENT '), 'Sent');
  assert.equal(receiptDeliveryStatusLabel('unknown'), 'Not recorded');
});

test('17 gap rows: marks cleaned, impossible date dropped, timestamp keeps its date', () => {
  const entry = normalizeReceiptEntry({ number: 5, customer: 'Test\u202e A', date: '2026-02-30' });
  assert.equal(entry.customer, 'Test A');
  assert.equal(entry.date, '');
  assert.equal(normalizeVoidEntry({ number: 6, reason: 'bad\u0007', date: '2026-01-02T10:00:00Z' }).date, '2026-01-02');
});

test('18 gap audit: forged input, filter, and summary never throw', () => {
  assert.equal(buildGapAudit(null).summary.total, 0);
  assert.equal(filterGaps([{ number: 1, status: ' Voided ' }, null], 'voided').length, 1);
  assert.equal(typeof gapSummaryText({ range: { from: 1, to: 3 } }), 'string');
});

test('19 gap html/csv: forged rows never throw or print object shapes', () => {
  assert.equal(typeof gapAuditHtml({ range: { from: 1, to: 3 } }), 'string');
  const csv = gapAuditCsv({ gaps: [{ number: {}, status: '=x' }] });
  assert.ok(!csv.includes('[object'));
  assert.ok(csv.includes('unexplained'));
});

test('20 explanations: typed digit string removes; later note wins', () => {
  assert.equal(removeExplanation([{ number: 102, note: 'x' }], '102').length, 0);
  const list = normalizeExplanations([
    { number: 102, note: 'old note' },
    { number: 102, note: 'new note' },
  ]);
  assert.deepEqual(list.map((row) => row.note), ['new note']);
});
