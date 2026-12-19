// Dues bill-rounding JS batch: 20 verified fixes, pattern-fake data only.
// 1 mode case/padding canonical + frozen mode list (push tamper band)
// 2 tag amount plain-decimal: Urdu/grouped andar, bool/hex/exp/array/blank bahar
// 3 tag exactness: rounded mode se computed ho, exact mismatch/non-multiple/
//   wrong-direction/negative band
// 4 unsafe amount + -0 band (helper)
// 5 roundedAmountFor null/non-object options crash band
// 6 unknown-mode error message newline/bidi forge band
// 7 month/date Urdu digits + canonical stored, year 0000 band
// 8 daysInMonthFor year guard
// 9 formatRoundingRs unsafe/exponential band
// 10 roundingCents sub-cent band (exact paisa only)
// 11 roundingCents corrupt cents par rupees fallback band + unsafe band
// 12 roundBillTotalCents unsafe/-0/final-overflow band
// 13 numeric id/customerId zinda, bool/object band, text newline/bidi forge band
// 14 duplicate id case/spacing/ZWSP fold (list + upsert)
// 15 status canonical: written-off spelling zinda, archived/cancelled/unknown
//    open mein resurrect band
// 16 write-off date issue se pehle band + Urdu date canonical
// 17 lookup fold: find/forCustomer/totals numeric/case/padding, bool band
// 18 adjustment/final Urdu/grouped integer string andar, bool/hex band
// 19 CSV formula + CR band
// 20 HTML bidi strip + corrupt line sign band
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUNDING_MODES, isRoundingMode, roundToNearest50, roundedAmountFor,
  roundingTagFor, sanitizeRoundingTag,
} from '../bill-rounding-helper.js';
import {
  daysInMonthFor, validRoundingMonth, validRoundingDate, formatRoundingRs,
  roundingCents, roundBillTotalCents, normalizeRoundingRecord,
  normalizeRoundingRecordList, findRoundingRecord, upsertRoundingRecord,
  writeOffRoundingRecord, roundingRecordsForCustomer, roundingRemainderTotals,
  roundingRecordLineText, roundingRecordHtml, roundingRecordCsv,
} from '../bill-total-rounding.js';

const rec = (o = {}) => ({
  id: 'BR-1', customerId: 'C-76', customerName: 'Fake Customer',
  billMonth: '2026-11', issueDate: '2026-11-01', unroundedCents: 200049, ...o,
});

test('1 mode canonical + frozen list', () => {
  assert.equal(roundToNearest50(2419, ' Nearest '), 2400);
  assert.equal(isRoundingMode('DOWN'), true);
  assert.equal(isRoundingMode('up'), false);
  assert.throws(() => { ROUNDING_MODES.push('up'); }, TypeError);
  assert.throws(() => roundToNearest50(2419, 'up'), /Unknown rounding mode/);
  assert.deepEqual(roundingTagFor(2419, 2400, 'NEAREST'), { rawAmount: 2419, roundedAmount: 2400, mode: 'nearest' });
});

test('2 tag amount parser', () => {
  assert.deepEqual(roundingTagFor('۲۴۱۹', '۲,۴۰۰', 'nearest'), { rawAmount: 2419, roundedAmount: 2400, mode: 'nearest' });
  assert.equal(roundingTagFor(true, 50, 'nearest'), null);
  assert.equal(roundingTagFor('0x971', 2400, 'nearest'), null);
  assert.equal(roundingTagFor('2.419e3', 2400, 'nearest'), null);
  assert.equal(roundingTagFor([2419], 2400, 'nearest'), null);
  assert.equal(roundingTagFor('', 50, 'nearest'), null);
  assert.equal(sanitizeRoundingTag([{ rawAmount: 2419 }]), null);
});

test('3 tag exactness', () => {
  assert.equal(roundingTagFor(2419, 2400, 'exact'), null);
  assert.equal(roundingTagFor(2419, 2418, 'nearest'), null);
  assert.equal(roundingTagFor(2419, 2450, 'nearest'), null);
  assert.equal(roundingTagFor(2419, 2450, 'down'), null);
  assert.equal(roundingTagFor(-100, -50, 'nearest'), null);
  assert.deepEqual(roundingTagFor(2425, 2450, 'nearest'), { rawAmount: 2425, roundedAmount: 2450, mode: 'nearest' });
});

test('4 unsafe + -0 helper', () => {
  assert.throws(() => roundToNearest50(Number.MAX_SAFE_INTEGER + 2, 'nearest'), RangeError);
  assert.equal(roundingTagFor(Number.MAX_SAFE_INTEGER + 2, 50, 'nearest'), null);
  assert.equal(Object.is(roundToNearest50(-0, 'exact'), -0), false);
  assert.equal(roundToNearest50(-0, 'nearest'), 0);
});

test('5 roundedAmountFor null options', () => {
  assert.deepEqual(roundedAmountFor(2419, null), { amount: 2419, rounding: null });
  assert.deepEqual(roundedAmountFor(2419, 'yes'), { amount: 2419, rounding: null });
  assert.deepEqual(roundedAmountFor(2419, { enabled: true, mode: ' Down ' }).amount, 2400);
});

test('6 mode message forge band', () => {
  let msg = '';
  try { roundToNearest50(100, 'x\nFAKE\u202E'); } catch (e) { msg = e.message; }
  assert.equal(msg.includes('\n'), false);
  assert.equal(msg.includes('\u202E'), false);
});

test('7 month/date Urdu + canonical + year0000', () => {
  assert.equal(validRoundingMonth('۲۰۲۶-۱۱'), true);
  assert.equal(validRoundingMonth('0000-11'), false);
  assert.equal(validRoundingDate('۲۰۲۶-۱۱-۰۱'), true);
  const r = normalizeRoundingRecord(rec({ billMonth: '۲۰۲۶-۱۱', issueDate: '۲۰۲۶-۱۱-۰۱' }));
  assert.equal(r.billMonth, '2026-11');
  assert.equal(r.issueDate, '2026-11-01');
});

test('8 daysInMonth year guard', () => {
  assert.equal(daysInMonthFor(0, 2), null);
  assert.equal(daysInMonthFor(10000, 1), null);
  assert.equal(daysInMonthFor(true, 1), null);
  assert.equal(daysInMonthFor(2024, 2), 29);
});

test('9 formatRs unsafe band', () => {
  assert.equal(formatRoundingRs(1e23), 'unrecorded');
  assert.equal(formatRoundingRs(Number.MAX_SAFE_INTEGER + 2), 'unrecorded');
  assert.equal(formatRoundingRs(-49), '-Rs. 0.49');
  assert.equal(formatRoundingRs(true), 'unrecorded');
});

test('10 sub-cent band', () => {
  assert.equal(roundingCents({ unrounded: 2000.499 }), null);
  assert.equal(roundingCents({ unrounded: 1.005 }), null);
  assert.equal(roundingCents({ unrounded: 2000.49 }), 200049);
});

test('11 corrupt cents fallback + unsafe band', () => {
  assert.equal(roundingCents({ unroundedCents: -5, unrounded: 10 }), null);
  assert.equal(roundingCents({ unroundedCents: 100.5, unrounded: 10 }), null);
  assert.equal(roundingCents({ unroundedCents: true, unrounded: 10 }), null);
  assert.equal(roundingCents({ unroundedCents: Number.MAX_SAFE_INTEGER + 2 }), null);
  assert.equal(roundingCents({ unrounded: 1e20 }), null);
  assert.equal(roundingCents({ unroundedCents: 200049, unrounded: 1 }), 200049);
});

test('12 roundBillTotal unsafe/-0', () => {
  assert.equal(roundBillTotalCents(Number.MAX_SAFE_INTEGER + 2), null);
  assert.equal(roundBillTotalCents(Number.MAX_SAFE_INTEGER), null);
  const z = roundBillTotalCents(-0);
  assert.equal(Object.is(z.unroundedCents, -0), false);
  assert.deepEqual(roundBillTotalCents(200050), { unroundedCents: 200050, adjustmentCents: 50, finalCents: 200100 });
});

test('13 numeric id + forge clean', () => {
  const r = normalizeRoundingRecord(rec({ id: 123, customerId: 76, customerName: 'A\nFAKE\u202E B', note: 'x\r\ny' }));
  assert.equal(r.id, '123');
  assert.equal(r.customerId, '76');
  assert.equal(r.customerName.includes('\n'), false);
  assert.equal(r.customerName.includes('\u202E'), false);
  assert.equal(r.note.includes('\r'), false);
  assert.equal(normalizeRoundingRecord(rec({ id: true })), null);
  assert.equal(normalizeRoundingRecord(rec({ customerId: { x: 1 } })), null);
});

test('14 duplicate id fold', () => {
  const list = normalizeRoundingRecordList([rec(), rec({ id: ' br-1 ', unroundedCents: 100000 }), rec({ id: 'B\u200BR-1', unroundedCents: 50000 })]);
  assert.equal(list.length, 1);
  assert.equal(upsertRoundingRecord(list, rec({ id: 'BR-1', unroundedCents: 100000 })), null);
  assert.equal(upsertRoundingRecord(list, rec({ id: 'br-1' })), null);
});

test('15 status canonical + archived band', () => {
  const off = normalizeRoundingRecord(rec({ status: 'Written_Off', writtenOffReason: 'Agreed', writtenOffDate: '2026-11-05' }));
  assert.equal(off.status, 'written-off');
  assert.equal(normalizeRoundingRecord(rec({ status: 'archived' })), null);
  assert.equal(normalizeRoundingRecord(rec({ status: 'cancelled' })), null);
  assert.equal(normalizeRoundingRecord(rec({ archived: true })), null);
  assert.equal(normalizeRoundingRecord(rec({ status: 'paid' })), null);
  assert.equal(normalizeRoundingRecord(rec({ status: true })), null);
  assert.equal(normalizeRoundingRecord(rec()).status, 'open');
});

test('16 write-off date order + Urdu', () => {
  assert.equal(normalizeRoundingRecord(rec({ status: 'written-off', writtenOffReason: 'x', writtenOffDate: '2026-10-01' })), null);
  const list = normalizeRoundingRecordList([rec()]);
  assert.equal(writeOffRoundingRecord(list, 'BR-1', 'Agreed', '2026-10-01'), null);
  const off = writeOffRoundingRecord(list, 'BR-1', 'Agreed', '۲۰۲۶-۱۱-۰۵');
  assert.equal(off[0].writtenOffDate, '2026-11-05');
});

test('17 lookup fold', () => {
  const list = normalizeRoundingRecordList([rec(), rec({ id: 'BR-2', customerId: '76', unroundedCents: 100000 })]);
  assert.equal(findRoundingRecord(list, ' br-1 ').id, 'BR-1');
  assert.equal(findRoundingRecord(list, true), null);
  assert.equal(roundingRecordsForCustomer(list, ' c-76 ').length, 1);
  assert.equal(roundingRemainderTotals(list, 76).count, 1);
  assert.equal(roundingRemainderTotals(list, true).count, 0);
});

test('18 adjustment/final Urdu int string', () => {
  const r = normalizeRoundingRecord(rec({ adjustmentCents: '-۴۹', finalCents: '۲۰۰,۰۰۰' }));
  assert.equal(r.adjustmentCents, -49);
  assert.equal(r.finalCents, 200000);
  assert.equal(normalizeRoundingRecord(rec({ adjustmentCents: true })), null);
  assert.equal(normalizeRoundingRecord(rec({ adjustmentCents: '0x-31' })), null);
  assert.equal(normalizeRoundingRecord(rec({ finalCents: '2e5' })), null);
});

test('19 CSV formula + CR band', () => {
  const csv = roundingRecordCsv([rec({ customerName: '=2+2', note: '+cmd\rFAKE' })]);
  assert.equal(csv.includes('"=2+2"'), false);
  assert.equal(csv.includes('\r'), false);
  assert.match(csv, /"'=2\+2"/);
  assert.match(csv, /"-49"/);
});

test('20 HTML bidi + corrupt line', () => {
  const list = normalizeRoundingRecordList([rec()]);
  const html = roundingRecordHtml({ ...list[0], customerName: 'A\u202EFAKE', note: 'x\u2066y' });
  assert.equal(html.includes('\u202E'), false);
  assert.equal(html.includes('\u2066'), false);
  assert.equal(roundingRecordLineText({ unroundedCents: 'x', adjustmentCents: '5', finalCents: null }).includes('+unrecorded'), false);
  assert.equal(roundingRecordHtml(null), '');
});
