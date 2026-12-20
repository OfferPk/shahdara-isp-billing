// Add Customer trial/promo/reactivation re-audit JS batch — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  foldTrialOutcome, normalizeServiceTrial, normalizeServiceTrialList, findServiceTrial,
} from '../service-trial.js';
import {
  normalizePromo, normalizePromoList, findPromo, filterPromos, promoStatusLabel,
  normalizePromoApplication, normalizePromoApplicationList,
} from '../promo-offers.js';
import {
  normalizeReactivationNoteList, findReactivationNote, stillDormantCustomers,
} from '../reactivation-note.js';

const trial = (over = {}) => ({
  id: 'ST-1', customer: 'Pattern Fake', package: '10 Mbps',
  startDate: '2026-11-01', endDate: '2026-11-07', outcome: 'kept', note: 'ok', ...over,
});
const promo = (over = {}) => ({
  id: 'PR-1', name: 'Pattern offer', packages: ['10 Mbps'], benefit: 'First month half',
  startDate: '2026-11-01', endDate: '2026-11-30', mohallas: ['Bani'], ...over,
});
const application = (over = {}) => ({
  id: 'PA-1', promotionId: 'PR-1', customer: 'C-9', customerName: 'Pattern Fake',
  concessionRef: 'CON-1', date: '2026-11-10', ...over,
});
const note = (over = {}) => ({
  id: 'RN-1', customer: 'Pattern Fake', returnDate: '2026-11-08',
  reason: 'Came back', packageResumed: '10 Mbps', ...over,
});
const getterRow = () => Object.defineProperty({}, 'id', { get() { throw new Error('boom'); } });

test('1 trial getter-throw row refused, others survive', () => {
  assert.equal(normalizeServiceTrialList([trial(), getterRow(), trial({ id: 'ST-2' })]).length, 2);
});
test('2 trial placeholder id refused', () => {
  assert.equal(normalizeServiceTrial(trial({ id: 'unknown' })), null);
  assert.equal(normalizeServiceTrial(trial({ id: '-' })), null);
});
test('3 trial widened placeholders refused or dropped', () => {
  assert.equal(normalizeServiceTrial(trial({ customer: 'ｕｎｋｎｏｗｎ' })), null);
  assert.equal(normalizeServiceTrial(trial({ customer: 'نامعلوم' })), null);
  assert.equal(normalizeServiceTrial(trial({ package: 'unknown.' })), null);
  assert.equal(normalizeServiceTrial(trial({ note: 'not_set' })).note, '');
  assert.equal(normalizeServiceTrial(trial({ customer: '—' })), null);
});
test('4 trial control characters stripped', () => {
  const clean = normalizeServiceTrial(trial({ customer: 'Pattern\u0007Fake', note: 'ok\u001b[31m fine' }));
  assert.equal(clean.customer, 'Pattern Fake');
  assert.equal(clean.note, 'ok fine');
});
test('5 trial id spellings are one id', () => {
  assert.equal(normalizeServiceTrialList([trial(), trial({ id: 'ST-０１', note: 'x' }), trial({ id: 'ST 1', note: 'y' })]).length, 1);
  assert.equal(findServiceTrial([trial({ id: '12' })], '+12').id, '12');
  assert.equal(findServiceTrial([trial()], 'ST-۰۱').id, 'ST-1');
});
test('6 trial gone variants dropped', () => {
  assert.equal(normalizeServiceTrial(trial({ archived: 'on' })), null);
  assert.equal(normalizeServiceTrial(trial({ status: 'archived.' })), null);
});
test('7 trial outcome spellings fold', () => {
  assert.equal(foldTrialOutcome('ｙｅｓ'), 'kept');
  assert.equal(foldTrialOutcome('kept.'), 'kept');
  assert.equal(foldTrialOutcome('01'), 'kept');
  assert.equal(foldTrialOutcome('00'), 'declined');
});
test('8 promo getter-throw rows refused', () => {
  assert.equal(normalizePromoList([promo(), getterRow()]).length, 1);
  assert.equal(normalizePromoApplicationList([application(), getterRow()]).length, 1);
});
test('9 promo placeholder id and promotionId refused', () => {
  assert.equal(normalizePromo(promo({ id: '-' })), null);
  assert.equal(normalizePromoApplication(application({ promotionId: 'unknown' })), null);
});
test('10 promo widened placeholders refused', () => {
  assert.equal(normalizePromo(promo({ name: 'not_set' })), null);
  assert.equal(normalizePromo(promo({ packages: ['نامعلوم'] })), null);
  assert.equal(normalizePromo(promo({ mohallas: ['—'] })), null);
  assert.equal(normalizePromo(promo({ benefit: 'unknown.' })), null);
});
test('11 promo id spellings are one id', () => {
  assert.equal(normalizePromoList([promo(), promo({ id: 'PR_۰۱', name: 'x' })]).length, 1);
  assert.equal(findPromo([promo()], 'pr 1').id, 'PR-1');
});
test('12 promo gone variants dropped', () => {
  assert.equal(normalizePromo(promo({ deleted: 'on' })), null);
  assert.equal(normalizePromo(promo({ status: 'deleted!' })), null);
  assert.equal(normalizePromoApplication(application({ archived: 'on' })), null);
});
test('13 promo status spelling folds', () => {
  assert.equal(filterPromos([promo()], { status: 'Active' }, '2026-11-10').length, 1);
  assert.equal(promoStatusLabel('Ａｃｔｉｖｅ'), 'Active');
});
test('14 promo package semicolon list and fullwidth dedupe', () => {
  assert.deepEqual(
    normalizePromo(promo({ packages: '10 Mbps; 20 Mbps; １０ Mbps' })).packages,
    ['10 Mbps', '20 Mbps'],
  );
});
test('15 reactivation getter-throw note and follow-up refused', () => {
  const list = normalizeReactivationNoteList([
    note({ followups: [getterRow(), { date: '2026-11-09', note: 'ok' }] }), getterRow(),
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].followups.length, 1);
});
test('16 reactivation placeholder id refused', () => {
  assert.equal(normalizeReactivationNoteList([note({ id: 'n/a' })]).length, 0);
});
test('17 reactivation widened placeholders refused or dropped', () => {
  assert.equal(normalizeReactivationNoteList([note({ customer: 'نامعلوم' })]).length, 0);
  assert.equal(normalizeReactivationNoteList([note({ packageResumed: 'not_set' })])[0].packageResumed, '');
  assert.equal(normalizeReactivationNoteList([note({ followups: [{ date: '2026-11-09', note: 'unknown.' }] })])[0].followups.length, 0);
});
test('18 reactivation id spellings are one id', () => {
  assert.equal(normalizeReactivationNoteList([note(), note({ id: 'RN ０１', reason: 'x' })]).length, 1);
  assert.equal(findReactivationNote([note()], 'rn_1').id, 'RN-1');
});
test('19 reactivation gone variants dropped', () => {
  assert.equal(normalizeReactivationNoteList([note({ archived: 'on' })]).length, 0);
  assert.equal(normalizeReactivationNoteList([note({ status: 'archived.' })]).length, 0);
});
test('20 still-dormant numeric references fold', () => {
  assert.deepEqual(
    stillDormantCustomers([note({ customer: '9' })], [9, '09', '+9', 'نامعلوم', 'Other Fake']),
    ['Other Fake'],
  );
});
