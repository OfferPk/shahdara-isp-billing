import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSpokenLanguageNote, normalizeSpokenLanguageNoteList, spokenLanguageNoteForCustomer, spokenLanguageNoteSectionHtml } from '../spoken-language-note.js';
import { normalizeDataEntryError, normalizeDataEntryErrorList, foldDataEntryErrorType, dataEntryErrorCountsByType, dataEntryErrorCsv } from '../data-entry-error-log.js';
import { normalizeDataQualityReview, normalizeDataQualityReviewList, recordDataQualityReview, dataQualityReviewCounts, dataQualityReviewCsv } from '../data-quality-review.js';

const note = (o = {}) => ({ id: 'sln-1', customerId: 'C-9', language: 'Punjabi', notedBy: 'Saad', notedDate: '2026-12-01', ...o });
const err = (o = {}) => ({ id: 'dee-1', recordAffected: 'Customer C-9 bill', errorType: 'wrong amount', dateFound: '2026-12-01', correctionRef: 'COR-1', foundBy: 'Saad', note: 'fixed', ...o });
const round = (o = {}) => ({ id: 'dqr-1', roundDate: '2026-12-01', reviewer: 'Aqib', areasChecked: ['names', 'phones'], issuesFound: [{ reference: 'ISS-1', description: 'missing phone' }], issuesCleared: [], ...o });

test('1 sln placeholder spellings language refused', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ language: 'N.A.' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ language: '—' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ language: 'not-set' })), null);
});
test('2 sln zero id/customer refused', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ customerId: '00' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ id: 0 })), null);
});
test('3 sln canonical 09/9 one customer, stored id unchanged', () => {
  const list = normalizeSpokenLanguageNoteList([note({ id: '09', customerId: '09' }), note({ id: '10', customerId: '9', language: 'Urdu' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].customerId, '09');
  assert.equal(spokenLanguageNoteForCustomer(list, '9').customerId, '09');
});
test('4 sln slash/datetime notedDate normalized', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ notedDate: '2026/12/01' })).notedDate, '2026-12-01');
  assert.equal(normalizeSpokenLanguageNote(note({ notedDate: '2026-12-02T10:30:00' })).notedDate, '2026-12-02');
});
test('5 sln absurd year notedDate refused', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ notedDate: '9999-12-31' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ notedDate: '1899-01-01' })), null);
});
test('6 sln tatweel placeholder refused/dropped', () => {
  assert.equal(normalizeSpokenLanguageNote(note({ language: 'unkـnown' })), null);
  assert.equal(normalizeSpokenLanguageNote(note({ notedBy: 'nـ/a' })).notedBy, '');
});
test('7 sln throwing getter safe', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const labels = {}; Object.defineProperty(labels, 'heading', { get() { throw new Error('x'); } });
  assert.equal(normalizeSpokenLanguageNote(bad), null);
  assert.equal(typeof spokenLanguageNoteSectionHtml({ id: 'C-9' }, [note()], labels), 'string');
});
test('8 deel placeholder variants refused', () => {
  assert.equal(normalizeDataEntryError(err({ recordAffected: 'not-set' })), null);
  assert.equal(normalizeDataEntryError(err({ correctionRef: '—' })), null);
});
test('9 deel zero id refused, canonical 09/9 dedupe', () => {
  assert.equal(normalizeDataEntryError(err({ id: '0' })), null);
  assert.equal(normalizeDataEntryErrorList([err({ id: '09' }), err({ id: '9' })]).length, 1);
});
test('10 deel slash/datetime dateFound and period', () => {
  assert.equal(normalizeDataEntryError(err({ dateFound: '2026/12/01' })).dateFound, '2026-12-01');
  assert.equal(dataEntryErrorCountsByType([err()], '2026/12/01', '2026-12-31T00:00')[0].count, 1);
});
test('11 deel absurd year refused', () => {
  assert.equal(normalizeDataEntryError(err({ dateFound: '9999-01-01' })), null);
  assert.equal(normalizeDataEntryError(err({ dateFound: '1899-01-01' })), null);
});
test('12 deel errorType punctuation folds', () => {
  assert.equal(foldDataEntryErrorType('Wrong Amount.'), 'wrong amount');
  assert.equal(foldDataEntryErrorType('wrong_customer!'), 'wrong customer');
});
test('13 deel throwing getter safe', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeDataEntryError(bad), null);
  assert.equal(normalizeDataEntryErrorList([bad, err()]).length, 1);
});
test('14 deel csv formula space/tab/pipe escaped', () => {
  const csv = dataEntryErrorCsv([err({ note: ' =2+2' }), err({ id: 'dee-2', note: '\t=2+2' }), err({ id: 'dee-3', note: '|calc' })]);
  assert.ok(!/(^|,)[ \t]?[=|]/m.test(csv.split('\n').slice(1).join('\n')));
  assert.ok(csv.includes("'"));
});
test('15 dqr placeholder variants reviewer/area', () => {
  assert.equal(normalizeDataQualityReview(round({ reviewer: 'N.A.' })), null);
  assert.equal(normalizeDataQualityReview(round({ areasChecked: ['—', 'phones'] })).areasChecked.length, 1);
});
test('16 dqr zero id refused, canonical issue 09 cleared by 9', () => {
  assert.equal(normalizeDataQualityReview(round({ id: '00' })), null);
  assert.equal(dataQualityReviewCounts(round({ issuesFound: [{ reference: '09' }], issuesCleared: ['9'] })).cleared, 1);
});
test('17 dqr slash/datetime roundDate, absurd refused', () => {
  assert.equal(normalizeDataQualityReview(round({ roundDate: '2026/12/01' })).roundDate, '2026-12-01');
  assert.equal(normalizeDataQualityReview(round({ roundDate: '9999-12-31' })), null);
});
test('18 dqr record dup/invalid returns normalized list', () => {
  const list = recordDataQualityReview([round(), { junk: 1 }], round());
  assert.equal(list.length, 1);
  assert.equal(recordDataQualityReview([{ junk: 1 }], { bad: 1 }).length, 0);
});
test('19 dqr throwing getter safe', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeDataQualityReview(bad), null);
  assert.equal(normalizeDataQualityReviewList([bad, round()]).length, 1);
});
test('20 dqr areas semicolon/newline split, desc placeholder, csv formula', () => {
  const clean = normalizeDataQualityReview(round({ areasChecked: 'names; phones\nareas', issuesFound: [{ reference: 'ISS-1', description: 'unknown.' }] }));
  assert.equal(clean.areasChecked.length, 3);
  assert.equal(clean.issuesFound[0].description, '');
  assert.ok(!dataQualityReviewCsv([round({ reviewer: ' =2+2' })]).includes(', ='));
});
