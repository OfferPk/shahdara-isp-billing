// Slot 3 Quick Collect re-audit pin (2026-12-20 23:51 PKT cycle):
// receipt-sequence + receipt-series + receipt-gap-audit, the oldest
// untouched QC receipt-numbering trio. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatReceiptDisplayNumber, maxReceiptSequence, nextReceiptSequence,
  backfillReceiptSequences, readReceiptSequenceCounter,
} from '../receipt-sequence.js';
import {
  validSeriesDate, normalizeReceiptSeries, normalizeReceiptSeriesList,
  seriesForCollector, normalizeReissue,
  normalizeReissueList, returnedSeriesBreakdown,
} from '../receipt-series.js';
import {
  isReceiptNumber, receiptNumberFromReference, parseReceiptReference,
  normalizeReceiptEntry, normalizeVoidEntry, normalizeExplanation,
  buildGapAudit, filterGaps, removeExplanation, receiptDeliveryStatusLabel,
} from '../receipt-gap-audit.js';

const series = (o = {}) => ({
  id: 'B1', collector: 'Collector One', startNumber: 101, endNumber: 110,
  dateIssued: '2026-11-01', ...o,
});

test('1 fullwidth/Urdu sequence digits and fullwidth backfill date', () => {
  assert.equal(formatReceiptDisplayNumber('１２'), '#0012');
  assert.equal(formatReceiptDisplayNumber({ receiptSequence: '۱۲' }), '#0012');
  const state = { customers: [{ bills: [{ payments: [
    { date: '2026-11-03' }, { date: '２０２６－１１－０２' },
  ] }] }] };
  backfillReceiptSequences(state);
  assert.equal(state.customers[0].bills[0].payments[1].receiptSequence, 1);
});

test('2 placeholder stored number falls through to permanent', () => {
  const permanent = 'REC-2611-0012-0007';
  assert.equal(formatReceiptDisplayNumber({ receiptNumber: 'N/A', permanentReceiptNumber: permanent }), permanent);
  assert.equal(formatReceiptDisplayNumber({ receiptNumber: 'Nـ/A', permanentReceiptNumber: permanent }), permanent);
});

test('3 digit-string sequence counts in the counter floor', () => {
  assert.equal(maxReceiptSequence({ customers: [{ bills: [{ payments: [{ receiptSequence: '5' }] }] }] }), 5);
});

test('4 throwing getters never hide the number or crash the floor', () => {
  const row = { receiptNumber: 'REC-2611-0012-0007' };
  Object.defineProperty(row, 'receiptSequence', { get() { throw new Error('damaged'); } });
  assert.equal(formatReceiptDisplayNumber(row), 'REC-2611-0012-0007');
  const state = { receiptSequenceNext: 9 };
  Object.defineProperty(state, 'customers', { get() { throw new Error('damaged'); } });
  assert.equal(nextReceiptSequence(state), 9);
});

test('5 absurd receipt numbers over 100000000 refused across the trio', () => {
  assert.equal(formatReceiptDisplayNumber(999999999), '');
  assert.equal(readReceiptSequenceCounter({ getItem: () => '999999999' }), null);
  assert.equal(normalizeReceiptSeries(series({ startNumber: 999999999, endNumber: 1000000000 })), null);
  assert.equal(isReceiptNumber(999999999), false);
  assert.equal(receiptNumberFromReference('999999999'), null);
});

test('6 series digit-string range and reissue number', () => {
  assert.equal(normalizeReceiptSeries(series({ startNumber: '101', endNumber: '１１０' })).endNumber, 110);
  assert.equal(normalizeReissue({ id: 'x', number: '１０５', fromSeriesId: 'B1', toCollector: 'Collector Two', reason: 'book damaged', date: '2026-11-05' }).number, 105);
});

test('7 series fullwidth date canonical', () => {
  assert.equal(validSeriesDate('２０２６－１１－０２'), '2026-11-02');
});

test('8 series placeholder identity, reason, and return date', () => {
  assert.equal(normalizeReceiptSeries(series({ collector: 'N/A' })), null);
  assert.equal(normalizeReceiptSeries(series({ id: '-' })), null);
  assert.equal(normalizeReissue({
    id: 'x', number: 105, fromSeriesId: 'B1', toCollector: 'Collector Two',
    reason: 'N/A', date: '2026-11-05',
  }), null);
  assert.equal(normalizeReceiptSeries(series({ dateReturned: 'N/A' })).dateReturned, null);
});

test('9 tatweel collector match and tatweel id dedupe', () => {
  assert.equal(seriesForCollector([series({ collector: 'Saad' })], 'Saـad').length, 1);
  assert.equal(normalizeReceiptSeriesList([
    series(), series({ id: 'Bـ1', startNumber: 201, endNumber: 210 }),
  ]).length, 1);
});

test('10 throwing series row skipped, good series kept', () => {
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('damaged'); } });
  assert.equal(normalizeReceiptSeriesList([bad, series()]).length, 1);
});

test('11 deleted series does not block the range', () => {
  const list = normalizeReceiptSeriesList([series({ status: 'deleted' }), series({ id: 'B2' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'B2');
});

test('12 fullwidth used-number list counts in the breakdown', () => {
  const breakdown = returnedSeriesBreakdown(series({ dateReturned: '2026-11-10' }), ['１０５'], []);
  assert.ok(breakdown.used.includes(105));
});

test('13 duplicate reissue number in a restored list deduped', () => {
  const list = normalizeReissueList([
    { id: 'a', number: 105, fromSeriesId: 'B1', toCollector: 'Collector Two', reason: 'book damaged', date: '2026-11-05' },
    { id: 'b', number: 105, fromSeriesId: 'B1', toCollector: 'Collector Three', reason: 'book damaged', date: '2026-11-06' },
  ]);
  assert.equal(list.length, 1);
});

test('14 gap digit-string receipt number counts as issued', () => {
  assert.equal(normalizeReceiptEntry({ number: '１０５' }).number, 105);
});

test('15 REC reference canonical: fullwidth, tatweel, customer zeros', () => {
  assert.equal(parseReceiptReference('REC－２６１１－００１２－０００７').ref, 'REC-2611-0012-0007');
  assert.equal(parseReceiptReference('REـC-2611-0012-0007').ref, 'REC-2611-0012-0007');
  assert.equal(parseReceiptReference('REC-2611-00012-0007').runKey, '2611-0012');
});

test('16 gap placeholder void reason, note, and customer dropped', () => {
  assert.equal(normalizeVoidEntry({ number: 105, reason: 'N/A' }), null);
  assert.equal(normalizeExplanation({ number: 105, note: '-' }), null);
  assert.equal(normalizeReceiptEntry({ number: 5, customer: 'N/A' }).customer, '');
});

test('17 throwing gap row skipped, good receipts kept', () => {
  const bad = {};
  Object.defineProperty(bad, 'number', { get() { throw new Error('damaged'); } });
  const audit = buildGapAudit({ receipts: [bad, { number: 5 }, { number: 7 }] });
  assert.equal(audit.summary.issued, 2);
  assert.equal(audit.summary.unexplained, 1);
});

test('18 fullwidth/tatweel statuses canonical in label, filter, remove', () => {
  assert.equal(receiptDeliveryStatusLabel('ｓｅｎｔ'), 'Sent');
  assert.equal(normalizeReceiptEntry({ number: 5, deliveryStatus: 'seـnt' }).deliveryStatus, 'sent');
  assert.equal(filterGaps([{ number: 6, status: 'ｖｏｉｄｅｄ' }], 'voided').length, 1);
  assert.equal(removeExplanation([{ number: 6, note: 'checked' }], '６').length, 0);
});

test('19 gap fullwidth date kept canonical', () => {
  assert.equal(normalizeReceiptEntry({ number: 5, date: '２０２６－１１－０２' }).date, '2026-11-02');
});

test('20 deleted receipt is a gap, not an issued receipt', () => {
  const audit = buildGapAudit({ receipts: [
    { number: 5 }, { number: 6, status: 'deleted' }, { number: 7 },
  ] });
  assert.equal(audit.summary.issued, 2);
  assert.ok(audit.gaps.some((gap) => gap.number === 6));
});
