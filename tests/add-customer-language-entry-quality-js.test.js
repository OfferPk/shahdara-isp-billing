import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSpokenLanguageNote,
  normalizeSpokenLanguageNoteList,
  recordSpokenLanguageNote,
  removeSpokenLanguageNote,
  spokenLanguageNoteForCustomer,
  spokenLanguageNoteSectionHtml,
} from '../spoken-language-note.js';
import {
  normalizeDataEntryError,
  normalizeDataEntryErrorList,
  recordDataEntryError,
  findDataEntryError,
  removeDataEntryError,
  foldDataEntryErrorType,
  dataEntryErrorCountsByType,
  dataEntryErrorCsv,
} from '../data-entry-error-log.js';
import {
  normalizeDataQualityReview,
  normalizeDataQualityReviewList,
  recordDataQualityReview,
  dataQualityReviewRoundFor,
  dataQualityReviewCounts,
  dataQualityReviewCarriedForward,
  dataQualityReviewText,
  dataQualityReviewRoundHtml,
  dataQualityReviewCsv,
} from '../data-quality-review.js';

// Pattern-fake fixtures only — never a real customer.
const note = (o = {}) => ({ id: 'SLN-1', customerId: 'CUST-1', language: 'Punjabi', notedBy: 'Saad', notedDate: '2026-11-02', ...o });
const err = (o = {}) => ({ id: 'DEE-1', recordAffected: 'Pattern Fake profile', errorType: 'wrong customer', dateFound: '2026-11-02', correctionRef: 'COR-1', foundBy: 'Saad', note: '', ...o });
const round = (o = {}) => ({ id: 'DQR-1', roundDate: '2026-11-02', reviewer: 'Saad', areasChecked: ['profiles'], issuesFound: [{ reference: 'ISS-1', description: 'missing phone' }], issuesCleared: [], ...o });

// --- spoken-language-note.js ---
test('1 placeholder language/id/customerId refused; placeholder notedBy dropped', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ language: 'N/A' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ language: '-' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ id: 'not set' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ customerId: 'unknown' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ notedBy: 'N/A' })).notedBy, '');
});

test('2 fullwidth/ZWSP customerId is the same customer (one note holds)', () => {
  const list = normalizeSpokenLanguageNoteList([note(), note({ id: 'SLN-2', customerId: 'ＣＵＳＴ-1' }), note({ id: 'SLN-3', customerId: 'CUST​-1' })]);
  assert.equal(list.length, 1);
  assert.ok(spokenLanguageNoteForCustomer([note()], 'ＣＵＳＴ-1'));
  assert.equal(removeSpokenLanguageNote([note()], 'CUST​-1').length, 0);
});

test('3 Urdu-digit notedDate folds to ASCII; year 0000 refused', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ notedDate: '۲۰۲۶-۱۱-۰۲' })).notedDate, '2026-11-02');
  assert.equal(normalizeSpokenLanguageNote(note({ notedDate: '0000-11-02' })), null);
});

test('4 newline/extra-space language collapses; bidi stripped', () => {
  const out = normalizeSpokenLanguageNote(note({ language: 'Punjabi\n  Saraiki‮', notedBy: 'Saad‮' }));
  assert.equal(out.language, 'Punjabi Saraiki');
  assert.equal(out.notedBy, 'Saad');
});

test('5 null labels do not crash; numeric ids match, bool id refused', () => {
  assert.ok(spokenLanguageNoteSectionHtml({ id: 'CUST-1' }, [note()], null).includes('Punjabi'));
  assert.ok(spokenLanguageNoteForCustomer([note({ customerId: 7 })], 7));
  assert.equal(normalizeSpokenLanguageNote(note({ id: true })), null);
});

test('6 recording with another customer id never creates duplicate ids', () => {
  const out = recordSpokenLanguageNote([note()], note({ customerId: 'CUST-2', language: 'Urdu' }));
  const ids = out.map((n) => n.id.toLowerCase());
  assert.equal(new Set(ids).size, ids.length);
});

test('7 length cap never splits a surrogate pair', () => {
  const out = normalizeSpokenLanguageNote(note({ language: `${'a'.repeat(59)}😀b` }));
  assert.ok(!/[\uD800-\uDBFF]$/.test(out.language));
  assert.ok(out.language.length <= 60);
});

// --- data-entry-error-log.js ---
test('8 placeholder id/recordAffected/correctionRef refused; placeholder foundBy dropped', () => {
  assert.equal(normalizeDataEntryError(err({ id: 'N/A' })), null);
  assert.equal(normalizeDataEntryError(err({ recordAffected: '-' })), null);
  assert.equal(normalizeDataEntryError(err({ correctionRef: 'not set' })), null);
  assert.equal(normalizeDataEntryError(err({ foundBy: 'unknown' })).foundBy, '');
});

test('9 duplicate id case/fullwidth variant deduped; find/remove canonical', () => {
  assert.equal(normalizeDataEntryErrorList([err(), err({ id: 'dee-1' }), err({ id: 'ＤＥＥ-1' })]).length, 1);
  assert.ok(findDataEntryError([err()], 'ＤＥＥ-1'));
  assert.equal(removeDataEntryError([err()], 'dee​-1').length, 0);
});

test('10 Urdu-digit dateFound folds; year 0000 refused; Urdu period counts', () => {
  assert.equal(normalizeDataEntryError(err({ dateFound: '۲۰۲۶-۱۱-۰۲' })).dateFound, '2026-11-02');
  assert.equal(normalizeDataEntryError(err({ dateFound: '0000-11-02' })), null);
  assert.deepEqual(dataEntryErrorCountsByType([err()], '۲۰۲۶-۱۱-۰۱', '۲۰۲۶-۱۱-۳۰'), [{ errorType: 'wrong customer', count: 1 }]);
});

test('11 error type folds across double-space/ZWSP/hyphen/fullwidth variants', () => {
  assert.equal(foldDataEntryErrorType('Wrong  Customer'), 'wrong customer');
  assert.equal(foldDataEntryErrorType('wrong​-customer'), 'wrong customer');
  assert.equal(foldDataEntryErrorType('Ｗｒｏｎｇ ｍｏｈａｌｌａ'), 'wrong mohalla');
});

test('12 CSV formula cells guarded; plain negative untouched', () => {
  const csv = dataEntryErrorCsv([err({ recordAffected: '=2+2', correctionRef: '+COR', note: '@x' }), err({ id: 'DEE-2', correctionRef: '-123' })]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes("'+COR"));
  assert.ok(csv.includes("'@x"));
  assert.ok(csv.includes(',-123,'));
});

test('13 newline/bidi in recordAffected/note collapses to one line', () => {
  const out = normalizeDataEntryError(err({ recordAffected: 'Pattern\nFake‮ profile', note: 'line1\nline2' }));
  assert.equal(out.recordAffected, 'Pattern Fake profile');
  assert.equal(out.note, 'line1 line2');
});

test('14 numeric id folds, bool id refused, exact duplicate not appended twice', () => {
  assert.ok(findDataEntryError([err({ id: 7 })], 7));
  assert.equal(normalizeDataEntryError(err({ id: true })), null);
  assert.equal(recordDataEntryError([err()], err({ id: 'DEE-2' })).length, 1);
});

// --- data-quality-review.js ---
test('15 placeholder id/reviewer/area/issue refused or dropped', () => {
  assert.equal(normalizeDataQualityReview(round({ id: 'N/A' })), null);
  assert.equal(normalizeDataQualityReview(round({ reviewer: 'unknown' })), null);
  assert.equal(normalizeDataQualityReview(round({ areasChecked: ['-'] })), null);
  assert.equal(normalizeDataQualityReview(round({ issuesFound: [{ reference: 'N/A' }] })).issuesFound.length, 0);
});

test('16 duplicate round id variant deduped; record/find canonical', () => {
  assert.equal(normalizeDataQualityReviewList([round(), round({ id: 'dqr-1' }), round({ id: 'ＤＱＲ-1' })]).length, 1);
  assert.ok(dataQualityReviewRoundFor([round()], 'ＤＱＲ-1'));
  assert.equal(recordDataQualityReview([round()], round({ id: 'dqr​-1' })).length, 1);
});

test('17 Urdu-digit roundDate folds; year 0000 refused', () => {
  assert.equal(normalizeDataQualityReview(round({ roundDate: '۲۰۲۶-۱۱-۰۲' })).roundDate, '2026-11-02');
  assert.equal(normalizeDataQualityReview(round({ roundDate: '0000-11-02' })), null);
});

test('18 issue reference variants are one issue; cleared variant clears it', () => {
  const r = round({ issuesFound: [{ reference: 'ISS-1' }, { reference: 'ＩＳＳ-1' }, { reference: 'iss​-1' }], issuesCleared: ['ＩＳＳ-1'] });
  assert.deepEqual(dataQualityReviewCounts(r), { found: 1, cleared: 1, uncleared: 0 });
  assert.equal(dataQualityReviewCarriedForward([r]).length, 0);
});

test('19 CSV formula cells guarded; newline reviewer/area collapses', () => {
  const csv = dataQualityReviewCsv([round({ reviewer: '=Saad', areasChecked: ['profiles\nbilling'] })]);
  assert.ok(csv.includes("'=Saad"));
  assert.equal(normalizeDataQualityReview(round({ reviewer: 'Saad\nAqib' })).reviewer, 'Saad Aqib');
  assert.deepEqual(normalizeDataQualityReview(round({ areasChecked: ['profiles\nbilling'] })).areasChecked, ['profiles billing']);
});

test('20 text/html of invalid round is empty, not a crash; numeric id folds', () => {
  assert.equal(dataQualityReviewText(null), '');
  assert.equal(dataQualityReviewRoundHtml({ id: 'DQR-9' }), '');
  assert.ok(dataQualityReviewRoundFor([round({ id: 7 })], 7));
  assert.equal(normalizeDataQualityReview(round({ id: true })), null);
});
