// QC loose-change/rounding re-audit pin (Slot 3, 2026-12-21 01:58 PKT):
// 20 counted fixes. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  looseChangeSuggestions, isLooseChangeTender,
  looseChangeCreditCents, looseChangeChipsMarkup,
} from '../loose-change-credit.js';
import {
  roundToNearest50, isRoundingMode, roundingTagFor,
  sanitizeRoundingTag, roundedAmountFor,
} from '../bill-rounding-helper.js';
import {
  validRoundingMonth, validRoundingDate, normalizeRoundingRecord,
  normalizeRoundingRecordList, findRoundingRecord,
  writeOffRoundingRecord, roundingCents, roundingRecordCsv,
} from '../bill-total-rounding.js';

const T = 'ـ'; // tatweel
const rec = (o = {}) => ({
  id: 'R1', customerId: 'C1', customerName: 'Pattern Fake',
  billMonth: '2026-10', issueDate: '2026-10-05', unroundedCents: 200049, ...o,
});

test('1 fullwidth/grouped/Rs owed and tender read canonical', () => {
  assert.equal(looseChangeSuggestions('２,８７０').length, 2);
  assert.equal(looseChangeSuggestions('Rs. 2,870')[0].tendered, 2900);
  assert.equal(isLooseChangeTender('２８７０', '３０００'), true);
});
test('2 Arabic thousands/decimal separators read', () => {
  assert.ok(looseChangeSuggestions('٢٬٨٧٠٫٥٠').length > 0);
  assert.equal(looseChangeSuggestions('۲۸۷۰٫۵۰')[0].tendered, 2900);
});
test('3 absurd owed amount suggests nothing', () => {
  assert.deepEqual(looseChangeSuggestions(999999999), []);
  assert.deepEqual(looseChangeSuggestions('999999999'), []);
});
test('4 ledger fullwidth cents read, absurd cents zero', () => {
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: '１３０００' }), 13000);
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: 99999999999 }), 0);
});
test('5 dead ledger row carries no credit', () => {
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: 13000, deleted: true }), 0);
  assert.equal(looseChangeCreditCents({ unappliedCreditCents: 13000, status: 'voided' }), 0);
});
test('6 throwing label builder / ledger getter never crash', () => {
  assert.equal(looseChangeChipsMarkup(2870, () => { throw new Error('x'); }), '');
  const evil = {};
  Object.defineProperty(evil, 'unappliedCreditCents', { get() { throw new Error('x'); } });
  assert.equal(looseChangeCreditCents(evil), 0);
});
test('7 rounding mode fullwidth/tatweel/Urdu canonical', () => {
  assert.equal(roundToNearest50(2419, 'ｎｅａｒｅｓｔ'), 2400);
  assert.equal(roundToNearest50(2419, `nea${T}rest`), 2400);
  assert.equal(isRoundingMode('قریب ترین'), true);
  assert.equal(roundToNearest50(2499, 'نیچے'), 2450);
});
test('8 tag amount fullwidth/Rs/grouped read canonical', () => {
  assert.deepEqual(
    roundingTagFor('Ｒｓ. ２,４１９', '２,４００', 'nearest'),
    { rawAmount: 2419, roundedAmount: 2400, mode: 'nearest' },
  );
});
test('9 absurd credit refused loudly / tag null', () => {
  assert.throws(() => roundToNearest50(999999999, 'nearest'), RangeError);
  assert.equal(roundingTagFor(999999999, 999999950, 'nearest'), null);
});
test('10 dead or throwing-getter tag is null', () => {
  const evil = { rawAmount: 2419, roundedAmount: 2400 };
  Object.defineProperty(evil, 'mode', { get() { throw new Error('x'); } });
  assert.equal(sanitizeRoundingTag(evil), null);
  assert.equal(sanitizeRoundingTag({ rawAmount: 2419, roundedAmount: 2400, mode: 'nearest', deleted: true }), null);
});
test('11 unreadable toggle is an off toggle', () => {
  const evil = {};
  Object.defineProperty(evil, 'enabled', { get() { throw new Error('x'); } });
  assert.deepEqual(roundedAmountFor(2419, evil), { amount: 2419, rounding: null });
});
test('12 placeholder/absurd/dead tag spellings refused', () => {
  assert.equal(roundingTagFor('N/A', 2400, 'nearest'), null);
  assert.equal(roundingTagFor('999999999', 999999950, 'nearest'), null);
  assert.equal(sanitizeRoundingTag({ rawAmount: 2419, roundedAmount: 2400, mode: 'nearest', status: 'voided' }), null);
});
test('13 month/date fullwidth and tatweel canonical', () => {
  assert.equal(validRoundingMonth('２０２６-１０'), true);
  assert.equal(validRoundingDate(`2026-10-0${T}5`), true);
  assert.equal(normalizeRoundingRecord(rec({ billMonth: '２０２６-１０', issueDate: '２０２６-１０-０５' }))?.issueDate, '2026-10-05');
});
test('14 placeholder/absurd year is not a bill month or date', () => {
  assert.equal(validRoundingMonth('0001-01'), false);
  assert.equal(validRoundingMonth('9999-12'), false);
  assert.equal(validRoundingDate('1970-01-01'), false);
});
test('15 datetime issue/write-off dates read canonical', () => {
  assert.equal(normalizeRoundingRecord(rec({ issueDate: '2026-10-05T09:30:00' }))?.issueDate, '2026-10-05');
  assert.equal(writeOffRoundingRecord([rec()], 'R1', 'Pattern reason', '2026-10-06 10:00')?.[0].writtenOffDate, '2026-10-06');
});
test('16 placeholder id/customer/name/reason refused or blank', () => {
  assert.equal(normalizeRoundingRecord(rec({ id: 'N/A' })), null);
  assert.equal(normalizeRoundingRecord(rec({ customerId: '-' })), null);
  assert.equal(normalizeRoundingRecord(rec({ customerName: 'N/A' }))?.customerName, '');
  assert.equal(writeOffRoundingRecord([rec()], 'R1', 'N/A', '2026-10-06'), null);
});
test('17 dead record refused, status spelling folds', () => {
  assert.equal(normalizeRoundingRecord(rec({ deleted: true })), null);
  assert.equal(normalizeRoundingRecord(rec({ status: 'deleted' })), null);
  assert.equal(normalizeRoundingRecord(rec({ status: 'ｏｐｅｎ' }))?.status, 'open');
  assert.equal(normalizeRoundingRecord(rec({
    status: `written${T}-off`, writtenOffReason: 'Pattern', writtenOffDate: '2026-10-06',
  }))?.status, 'written-off');
});
test('18 duplicate id spellings dedupe and find canonical', () => {
  assert.equal(normalizeRoundingRecordList([rec({ id: 'R1' }), rec({ id: 'Ｒ１' }), rec({ id: `R${T}1` })]).length, 1);
  assert.equal(findRoundingRecord([rec({ id: 'R1' })], 'Ｒ１')?.id, 'R1');
});
test('19 throwing-getter record skipped, good kept', () => {
  const evil = rec({ id: 'R9' });
  Object.defineProperty(evil, 'customerId', { get() { throw new Error('x'); } });
  assert.equal(normalizeRoundingRecordList([rec(), evil]).length, 1);
  const evilCents = {};
  Object.defineProperty(evilCents, 'unroundedCents', { get() { throw new Error('x'); } });
  assert.equal(roundingCents(evilCents), null);
});
test('20 CSV formula guard covers space/tab/fullwidth variants', () => {
  const csv = roundingRecordCsv([
    rec({ customerName: '  =cmd', note: '\t@cmd' }),
    rec({ id: 'R2', customerName: '＝cmd', note: ' +cmd' }),
  ]);
  assert.ok(!csv.includes('"  =cmd"'));
  assert.ok(!csv.includes('"\t@cmd"'));
  assert.ok(!csv.includes('"＝cmd"'));
  assert.ok(!csv.includes('" +cmd"'));
});
