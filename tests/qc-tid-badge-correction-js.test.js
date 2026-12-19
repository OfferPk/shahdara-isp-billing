// Quick Collect JS batch: TID prefix autofill, offline saved badge and
// same-day correction note hardening. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tidPrefixForMethod, lastTidForMethod } from '../tid-prefix.js';
import {
  offlineSavedBadgeTime,
  offlineSavedBadgeLatestTime,
  offlineSavedBadgeLineText,
  offlineSavedBadgeHtml,
} from '../offline-saved-badge.js';
import {
  normalizeSameDayCorrectionNote,
  sameDayCorrectionNoteLineText,
} from '../same-day-correction-note.js';

const stateOf = (payments) => ({
  customers: [{ id: 'seed-001', bills: [{ month: '2026-12', payments }] }],
});
const pay = (overrides) => ({
  method: 'Easypaisa', transactionId: '12345678901', receiptSequence: 1,
  recordedAt: '2026-12-05T10:00:00', ...overrides,
});

test('tid: a damaged receiptSequence never poses as sequence 0 or 1', () => {
  for (const damaged of ['', true, null, [], -3, '  ']) {
    const state = stateOf([
      pay({ transactionId: '11111111111', receiptSequence: damaged, recordedAt: '2026-12-01T10:00:00' }),
      pay({ transactionId: '22222222222', receiptSequence: undefined, recordedAt: '2026-12-05T10:00:00' }),
    ]);
    assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '2222222', `sequence ${JSON.stringify(damaged)}`);
  }
  const numericString = stateOf([
    pay({ transactionId: '11111111111', receiptSequence: '5', recordedAt: '2026-12-01T10:00:00' }),
    pay({ transactionId: '22222222222', receiptSequence: 3, recordedAt: '2026-12-05T10:00:00' }),
  ]);
  assert.equal(tidPrefixForMethod(numericString, 'Easypaisa'), '1111111');
});

test('tid: equal sequences tie-break on recordedAt, never iteration order', () => {
  const forward = stateOf([
    pay({ transactionId: '11111111111', receiptSequence: 5, recordedAt: '2026-12-01T10:00:00' }),
    pay({ transactionId: '22222222222', receiptSequence: 5, recordedAt: '2026-12-05T10:00:00' }),
  ]);
  const reversed = stateOf([...forward.customers[0].bills[0].payments].reverse());
  assert.equal(tidPrefixForMethod(forward, 'Easypaisa'), '2222222');
  assert.equal(tidPrefixForMethod(reversed, 'Easypaisa'), '2222222');
});

test('tid: non-array bills/payments are skipped, never a crash', () => {
  const state = {
    customers: [
      { bills: { month: '2026-12' } },
      { bills: [{ payments: { a: 1 } }] },
      { bills: [{ payments: [pay({})] }] },
    ],
  };
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '1234567');
});

test('tid: a blank transactionId falls back to the reference', () => {
  const state = stateOf([pay({ transactionId: '   ', reference: '98765432109' })]);
  assert.equal(lastTidForMethod(state, 'Easypaisa'), '98765432109');
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '9876543');
});

test('tid: method match ignores case and stray spaces on both sides', () => {
  assert.equal(tidPrefixForMethod(stateOf([pay({ method: ' easypaisa ' })]), 'Easypaisa'), '1234567');
  assert.equal(tidPrefixForMethod(stateOf([pay({})]), 'easypaisa'), '1234567');
  assert.equal(tidPrefixForMethod(stateOf([pay({ method: 'JazzCash' })]), 'Easypaisa'), '');
});

test('tid: voided spellings exclude, a written "false" does not', () => {
  for (const voided of [true, 'true', 1, 'yes']) {
    const state = stateOf([
      pay({ transactionId: '11111111111', receiptSequence: 1 }),
      pay({ transactionId: '22222222222', receiptSequence: 2, voided }),
    ]);
    assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '1111111', `voided ${JSON.stringify(voided)}`);
  }
  const live = stateOf([
    pay({ transactionId: '11111111111', receiptSequence: 1 }),
    pay({ transactionId: '22222222222', receiptSequence: 2, voided: 'false' }),
  ]);
  assert.equal(tidPrefixForMethod(live, 'Easypaisa'), '2222222');
});

test('tid: Urdu-digit TIDs seed the same prefix as ASCII', () => {
  assert.equal(tidPrefixForMethod(stateOf([pay({ transactionId: '۱۲۳۴۵۶۷۸۹۰۱' })]), 'Easypaisa'), '1234567');
  assert.equal(tidPrefixForMethod(stateOf([pay({ transactionId: '١٢٣٤٥٦٧٨٩٠١' })]), 'Easypaisa'), '1234567');
});

test('tid: a non-string recordedAt never outranks a real stamp', () => {
  const state = stateOf([
    pay({ transactionId: '11111111111', receiptSequence: undefined, recordedAt: 9999999999999 }),
    pay({ transactionId: '22222222222', receiptSequence: undefined, recordedAt: '2026-12-05T10:00:00' }),
  ]);
  assert.equal(tidPrefixForMethod(state, 'Easypaisa'), '2222222');
});

test('badge: impossible calendar dates give no badge time', () => {
  for (const bad of ['2026-02-31T08:36:00.000Z', '2026-04-31T08:36:00.000Z', '2026-02-29T08:36:00.000Z']) {
    assert.equal(offlineSavedBadgeTime(bad), '', bad);
  }
  assert.equal(offlineSavedBadgeTime('2024-02-29T08:36:00.000Z'), '1:36 PM');
});

test('badge: a numeric zone offset is honoured, never shifted twice', () => {
  assert.equal(offlineSavedBadgeTime('2026-11-07T13:36:41+05:00'), '1:36 PM');
  assert.equal(offlineSavedBadgeTime('2026-11-07T03:36:41-05:00'), '1:36 PM');
  assert.equal(offlineSavedBadgeTime('2026-11-07T08:36:41.123Z'), '1:36 PM');
});

test('badge: latest compares the instant a stamp means, trimmed', () => {
  assert.equal(
    offlineSavedBadgeLatestTime(['2026-11-07T13:30:00+05:00', '2026-11-07T08:36:00.000Z']),
    '2026-11-07T08:36:00.000Z',
  );
  assert.equal(
    offlineSavedBadgeLatestTime([' 2026-11-07T08:36:41.123Z ']),
    '2026-11-07T08:36:41.123Z',
  );
});

test('badge: null options and a space-only time never crash or render', () => {
  assert.equal(offlineSavedBadgeLineText({ time: '1:36 PM' }, null), '✓ Saved on this device · 1:36 PM');
  assert.equal(offlineSavedBadgeHtml({ time: '1:36 PM' }, null), '<p class="osb-saved-badge">✓ Saved on this device · 1:36 PM</p>');
  assert.equal(offlineSavedBadgeLineText({ time: '   ' }), '');
});

test('badge: trailing junk is a damaged stamp, lowercase t/z is ISO', () => {
  assert.equal(offlineSavedBadgeTime('2026-11-07T08:36XYZ'), '');
  assert.equal(offlineSavedBadgeTime('2026-11-07t08:36:41.123z'), '1:36 PM');
});

const DAY = '2026-11-06';

test('correction: null or blank labels fall back to the defaults', () => {
  const note = { wrong: 'Method was Cash', date: DAY };
  assert.equal(sameDayCorrectionNoteLineText(note, null), 'Correction 2026-11-06: Method was Cash');
  assert.equal(sameDayCorrectionNoteLineText(note, { correction: '  ' }), 'Correction 2026-11-06: Method was Cash');
});

test('correction: placeholder words are empty, not a note', () => {
  assert.equal(normalizeSameDayCorrectionNote({ wrong: '-', shouldBe: 'n/a', date: DAY }, DAY), null);
  assert.deepEqual(
    normalizeSameDayCorrectionNote({ wrong: 'Method was Cash', recordedBy: '—', date: DAY }, DAY),
    { wrong: 'Method was Cash', date: DAY },
  );
});

test('correction: the cap never leaves half an emoji, tabs collapse', () => {
  const capped = normalizeSameDayCorrectionNote(
    { wrong: 'W'.repeat(199) + '😀' + 'x'.repeat(10), date: DAY }, DAY,
  );
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(capped.wrong));
  assert.equal(
    normalizeSameDayCorrectionNote({ wrong: 'Method\t\twas   Cash', date: DAY }, DAY).wrong,
    'Method was Cash',
  );
});

test('correction: a should-be that only echoes the wrong is dropped', () => {
  assert.deepEqual(
    normalizeSameDayCorrectionNote({ wrong: 'Easypaisa', shouldBe: ' easypaisa ', date: DAY }, DAY),
    { wrong: 'Easypaisa', date: DAY },
  );
});
