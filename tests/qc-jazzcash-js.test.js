import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJazzCashText, parseJazzCashTexts, findDateInText } from '../jazzcash-parser.js';
import { normalizeCollectionNote, normalizeCollectionPlace, collectionNoteLineText } from '../collection-place-note.js';
import {
  normalizePreferredCollectionDay, recordPreferredCollectionDay,
  preferredCollectionDayOrdinal, preferredCollectionDayText,
  preferredCollectionDaySectionHtml,
} from '../preferred-collection-day.js';

// Pattern-fake data only: 03011234567-family phones, TID 123456789.
const sms = (amount, tid = '123456789') =>
  `JazzCash: Rs ${amount} received from 03011234567. Trx ID: ${tid}.`;
const kv = (extra) => `JazzCash\nTrx ID: 123456789\n${extra}\nFrom: 03011234567`;
const note = { id: 'n1', customerId: 'c1', kind: 'weekday', weekday: 6, reason: 'salary' };

test('1 Urdu digits fold for amount, phone and TID; rawText untouched', () => {
  const raw = 'JazzCash: Rs ۳٬۰۰۰ received from ۰۳۰۱۱۲۳۴۵۶۷. Trx ID: ۱۲۳۴۵۶۷۸۹.';
  const r = parseJazzCashText(raw);
  assert.equal(r.parsed, true);
  assert.equal(r.amount, 3000);
  assert.equal(r.senderNumber, '03011234567');
  assert.equal(r.txnId, '123456789');
  assert.equal(r.rawText, raw);
  assert.equal(parseJazzCashText(kv('Amount: ۳۰۰۰')).amount, 3000);
});

test('2 malformed grouping, sub-cent, hex and trailing junk are not amounts', () => {
  assert.equal(parseJazzCashText(sms('1,00,000')).amount, 100000);
  assert.equal(parseJazzCashText(sms('3,,000')).parsed, false);
  assert.equal(parseJazzCashText(sms('3,000.999')).parsed, false);
  assert.equal(parseJazzCashText(kv('Amount: 3000abc')).parsed, false);
  assert.equal(parseJazzCashText(kv('Amount: 0x100')).parsed, false);
});

test('3 zero amount and negative fee refuse the receipt', () => {
  assert.equal(parseJazzCashText(sms('0')).parsed, false);
  assert.equal(parseJazzCashText('JazzCash: Rs -500 received from 03011234567. Trx ID: 123456789.').parsed, false);
  assert.equal(parseJazzCashText(kv('Amount: 3000\nFee: -50')).parsed, false);
});

test('4 over-long TID is refused, never truncated; trailing hyphen drops', () => {
  assert.equal(parseJazzCashText(sms('3,000', '123456789012345678901234567890123456')).parsed, false);
  assert.equal(parseJazzCashText(sms('3,000', '123456789-')).txnId, '123456789');
});

test('5 a 12-digit run is not truncated into a phone', () => {
  const r = parseJazzCashText('JazzCash: Rs 3,000 received from 030112345678. Trx ID: 123456789.');
  assert.equal(r.senderNumber, '');
  assert.equal(r.receiverNumber, '');
});

test('6 a balance figure is not the transfer amount', () => {
  const r = parseJazzCashText('JazzCash balance Rs 50,000. Rs 3,000 received from 03011234567. Trx ID: 123456789.');
  assert.equal(r.amount, 3000);
});

test('7 null options survive; non-string rawText reads empty', () => {
  assert.equal(parseJazzCashText(sms('3,000'), null).parsed, true);
  assert.equal(parseJazzCashText(12345).rawText, '');
});

test('8 impossible dates and clock times are not receipt dates', () => {
  assert.equal(findDateInText('on 31-02-2026').date, '');
  assert.equal(findDateInText('on 13-Xyz-2026').date, '');
  assert.equal(findDateInText('on 13-10-2026 25:99').date, '');
  assert.equal(findDateInText('on 13-Oct-2026').date, '2026-10-13');
});

test('9 key-value total mismatch is flagged; first duplicate label wins', () => {
  const r = parseJazzCashText(kv('Amount: 3000\nFee: 50\nTotal: 2000'));
  assert.equal(r.totalMismatch, true);
  assert.equal(parseJazzCashText(kv('Amount: 3000\nAmount: 9999')).amount, 3000);
});

test('10 sent-to/from anchors sender and receiver in order', () => {
  const r = parseJazzCashText('JazzCash: Rs 3,000 sent to 03019876543 from 03011234567. Trx ID: 123456789.');
  assert.equal(r.receiverNumber, '03019876543');
  assert.equal(r.senderNumber, '03011234567');
  assert.equal(r.date, '');
});

test('11 the same TID twice is one transaction', () => {
  assert.equal(parseJazzCashTexts([sms('3,000'), sms('3,000')]).length, 1);
});

test('12 dollar patterns in a collector name stay literal; every {name} fills', () => {
  assert.equal(
    collectionNoteLineText({ collectedBy: 'A$&B $$', place: 'shop' }),
    'Collected by A$&B $$ · Shop');
  assert.equal(
    collectionNoteLineText({ collectedBy: 'Fake' }, { collectedBy: '{name} / {name}' }),
    'Fake / Fake');
});

test('13 null labels survive the collection line', () => {
  assert.equal(collectionNoteLineText({ place: 'shop' }, null), 'Shop');
});

test('14 control/bidi characters strip; array notes are refused', () => {
  assert.deepEqual(
    normalizeCollectionNote({ collectedBy: 'Fake\u202Eevil', mohalla: 'A\t B\u0007' }),
    { collectedBy: 'Fake evil', mohalla: 'A B' });
  const arr = []; arr.collectedBy = 'Fake';
  assert.equal(normalizeCollectionNote(arr), null);
});

test('15 Urdu and counter place words fold; slice never splits a surrogate', () => {
  assert.equal(normalizeCollectionPlace('دکان'), 'shop');
  assert.equal(normalizeCollectionPlace('shop counter'), 'shop');
  assert.equal(normalizeCollectionPlace('فیلڈ'), 'field');
  const long = normalizeCollectionNote({ collectedBy: 'x'.repeat(99) + '😀y' });
  assert.equal(long.collectedBy.length, 99);
});

test('16 weekday/day figures are strict; kind folds case', () => {
  assert.equal(normalizePreferredCollectionDay({ ...note, weekday: true }), null);
  assert.equal(normalizePreferredCollectionDay({ ...note, weekday: '6.0' }), null);
  assert.equal(normalizePreferredCollectionDay(
    { id: 'n1', customerId: 'c1', kind: 'dayOfMonth', dayOfMonth: '0x7', reason: 'r' }), null);
  assert.equal(normalizePreferredCollectionDay({ ...note, kind: 'Weekday' }).kind, 'weekday');
  assert.equal(normalizePreferredCollectionDay({ ...note, weekday: '۶' }).weekday, 6);
});

test('17 array notes refused; reason controls collapse; slice is surrogate-safe', () => {
  const arr = []; Object.assign(arr, note);
  assert.equal(normalizePreferredCollectionDay(arr), null);
  assert.equal(normalizePreferredCollectionDay({ ...note, reason: 'a\nb\u202E c' }).reason, 'a b c');
  assert.equal(normalizePreferredCollectionDay(
    { ...note, reason: 'x'.repeat(119) + '😀y' }).reason.length, 119);
});

test('18 an id held by another customer is refused, not silently dropped later', () => {
  const out = recordPreferredCollectionDay([note],
    { id: 'n1', customerId: 'c2', kind: 'weekday', weekday: 1, reason: 'x' });
  assert.equal(out.length, 1);
  assert.equal(out[0].customerId, 'c1');
});

test('19 null labels and non-string weekday names fall back', () => {
  assert.ok(preferredCollectionDaySectionHtml({ id: 'c1' }, [note], null).includes('Preferred collection day'));
  assert.equal(preferredCollectionDayText(note, [1, 2, 3, 4, 5, 6, 7]), 'Every Saturday — salary');
});

test('20 ordinal refuses booleans; Urdu-digit notedDate folds and validates', () => {
  assert.equal(preferredCollectionDayOrdinal(true), '');
  assert.equal(preferredCollectionDayOrdinal('7'), '7th');
  assert.equal(normalizePreferredCollectionDay({ ...note, notedDate: '۲۰۲۶-۱۲-۱۸' }).notedDate, '2026-12-18');
});
