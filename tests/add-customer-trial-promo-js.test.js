// Add Customer trial/promo/reactivation JS batch — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validServiceTrialDate, foldTrialOutcome, normalizeServiceTrial,
  normalizeServiceTrialList, findServiceTrial, recordServiceTrial,
  removeServiceTrial, serviceTrialsForCustomer, serviceTrialCustomers,
  overlappingServiceTrials, serviceTrialCsv,
} from '../service-trial.js';
import {
  validPromoDate, normalizePromo, normalizePromoList, upsertPromo,
  findPromo, removePromo, filterPromos, normalizePromoApplication,
  normalizePromoApplicationList, recordPromoApplication, promoCsv,
  promoApplicationCsv, promoFilename,
} from '../promo-offers.js';
import {
  validReactivationNoteDate, normalizeReactivationNoteList,
  recordReactivationNote, removeReactivationNote, findReactivationNote,
  addReactivationNoteFollowup, stillDormantCustomers,
  reactivationNoteSummaryText, reactivationNoteCsv,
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

// 1 — trial: Urdu/fullwidth dates fold in, year 0000 refused.
test('1 trial Urdu/fullwidth date fold, year0000 refused', () => {
  assert.equal(validServiceTrialDate('۲۰۲۶-۱۱-۰۱'), true);
  assert.equal(normalizeServiceTrial(trial({ startDate: '۲۰۲۶-۱۱-۰۱', endDate: '２０２６-１１-０７' })).startDate, '2026-11-01');
  assert.equal(normalizeServiceTrial(trial({ startDate: '0000-11-01' })), null);
});

// 2 — trial: numeric id canonical, bool/array id refused.
test('2 trial numeric id canonical find/remove, junk id refused', () => {
  const list = recordServiceTrial([], trial({ id: 7 }));
  assert.equal(list[0].id, '7');
  assert.equal(findServiceTrial(list, '07').id, '7');
  assert.deepEqual(removeServiceTrial(list, 7), []);
  assert.equal(normalizeServiceTrial(trial({ id: true })), null);
  assert.equal(normalizeServiceTrial(trial({ id: ['ST-1'] })), null);
});

// 3 — trial: duplicate id variant (case/leading-zero) first wins.
test('3 trial duplicate id variant never rewrites', () => {
  const list = normalizeServiceTrialList([trial(), trial({ id: 'st-01', note: 'changed' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].note, 'ok');
  assert.equal(recordServiceTrial(list, trial({ id: 'ST-001', note: 'x' })).length, 1);
  assert.equal(findServiceTrial(list, 'st-1').id, 'ST-1');
});

// 4 — trial: placeholder/invisible customer+package refused, forge stripped, outcome variants fold.
test('4 trial placeholder/forge/outcome variants', () => {
  assert.equal(normalizeServiceTrial(trial({ customer: 'Not set' })), null);
  assert.equal(normalizeServiceTrial(trial({ customer: '\u200b\ufeff' })), null);
  assert.equal(normalizeServiceTrial(trial({ package: 'n/a' })), null);
  const clean = normalizeServiceTrial(trial({ customer: 'Pattern\u202e Fake', note: 'ok\u2066x' }));
  assert.equal(clean.customer.includes('\u202e'), false);
  assert.equal(clean.note.includes('\u2066'), false);
  assert.equal(foldTrialOutcome(' ہاں '), 'kept');
  assert.equal(foldTrialOutcome('نہیں'), 'declined');
  assert.equal(foldTrialOutcome('KEPT'), 'kept');
});

// 5 — trial: deleted/archived variants dropped everywhere.
test('5 trial deleted/archived dropped', () => {
  assert.equal(normalizeServiceTrial(trial({ deleted: true })), null);
  assert.equal(normalizeServiceTrial(trial({ archived: 'yes' })), null);
  assert.equal(normalizeServiceTrial(trial({ status: 'Deleted' })), null);
  const list = normalizeServiceTrialList([trial(), trial({ id: 'ST-2', deleted: 1 })]);
  assert.equal(list.length, 1);
  assert.equal(overlappingServiceTrials([trial(), trial({ id: 'ST-2', archived: 'true' })]).length, 0);
});

// 6 — trial: customer identity folds double-space/ZWSP/Arabic-yeh.
test('6 trial customer identity fold', () => {
  const list = [
    trial(),
    trial({ id: 'ST-2', customer: 'Pattern\u200bFake', startDate: '2026-11-05', endDate: '2026-11-11' }),
    trial({ id: 'ST-3', customer: 'Pattern  Fake', startDate: '2026-12-01', endDate: '2026-12-07' }),
  ];
  assert.equal(serviceTrialsForCustomer(list, 'pattern fake').length, 3);
  assert.equal(serviceTrialCustomers(list).length, 1);
  assert.equal(overlappingServiceTrials(list).length, 2);
});

// 7 — trial: CSV formula/CR neutralised.
test('7 trial CSV formula and CR neutralised', () => {
  const csv = serviceTrialCsv([trial({ note: '=2+5', customer: '@Pattern' })]);
  assert.equal(csv.includes('"=2+5"'), false);
  assert.match(csv, /"'=2\+5"/);
  assert.match(csv, /"'@Pattern"/);
  const cr = serviceTrialCsv([trial({ note: 'a\rb' })]);
  assert.equal(cr.includes('\r'), false);
});

// 8 — promo: Urdu date fold, year0000 refused.
test('8 promo Urdu date fold, year0000 refused', () => {
  assert.equal(validPromoDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(validPromoDate('0000-11-01'), null);
  assert.equal(normalizePromo(promo({ startDate: '۲۰۲۶-۱۱-۰۱' })).startDate, '2026-11-01');
});

// 9 — promo: duplicate id variant first wins, upsert variant replaces.
test('9 promo duplicate/upsert id variant', () => {
  const list = normalizePromoList([promo(), promo({ id: 'pr-01', name: 'changed' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Pattern offer');
  const up = upsertPromo(list, promo({ id: 'PR-001', name: 'Renamed' }));
  assert.equal(up.length, 1);
  assert.equal(up[0].name, 'Renamed');
  assert.equal(findPromo(list, 'pr-1').id, 'PR-1');
  assert.deepEqual(removePromo(list, 'pr-01'), []);
  const apps = normalizePromoApplicationList([application(), application({ id: 'pa-01' })]);
  assert.equal(apps.length, 1);
});

// 10 — promo: placeholder name/benefit/package/mohalla refused or dropped.
test('10 promo placeholder fields refused', () => {
  assert.equal(normalizePromo(promo({ name: 'Not set' })), null);
  assert.equal(normalizePromo(promo({ benefit: '\u200b' })), null);
  assert.equal(normalizePromo(promo({ packages: ['n/a'] })), null);
  assert.equal(normalizePromo(promo({ mohallas: ['unknown'] })), null);
  assert.deepEqual(normalizePromo(promo({ packages: ['10 Mbps', 'Not set'] })).packages, ['10 Mbps']);
});

// 11 — promo: deleted/archived promo+application dropped, application to deleted promo refused.
test('11 promo deleted/archived dropped', () => {
  assert.equal(normalizePromo(promo({ deleted: true })), null);
  assert.equal(normalizePromo(promo({ archived: 'yes' })), null);
  assert.equal(normalizePromoApplication(application({ deleted: 1 })), null);
  assert.deepEqual(recordPromoApplication([promo({ deleted: true })], [], application()), []);
});

// 12 — promo: package/mohalla identity dedupe + filter fold.
test('12 promo package/mohalla identity fold', () => {
  const item = normalizePromo(promo({
    packages: ['10  Mbps', '10 Mbps', '10\u200bMbps'],
    mohallas: ['Bani', 'Mohalla Bani', 'bani'],
  }));
  assert.deepEqual(item.packages, ['10 Mbps']);
  assert.equal(item.mohallas.length, 1);
  assert.equal(filterPromos([promo()], { package: '10  mbps' }, '2026-11-10').length, 1);
});

// 13 — promo application: numeric ids canonical, placeholder concession refused, promo id variant matches.
test('13 promo application numeric/placeholder/variant', () => {
  const app = normalizePromoApplication(application({ customer: 9, promotionId: 'pr-01' }));
  assert.equal(app.customer, '9');
  assert.equal(normalizePromoApplication(application({ concessionRef: 'Not set' })), null);
  assert.equal(normalizePromoApplication(application({ customer: true })), null);
  assert.equal(recordPromoApplication([promo()], [], application({ promotionId: 'pr-001' })).length, 1);
});

// 14 — promo: CSV formula/CR neutralised, Urdu filename date folds.
test('14 promo CSV formula/CR, filename Urdu date', () => {
  const csv = promoCsv([promo({ benefit: '=SUM(1,2)', name: 'a\rb' })]);
  assert.match(csv, /"'=SUM/);
  assert.equal(csv.includes('\r'), false);
  assert.match(promoApplicationCsv([application({ customerName: '+Pattern' })]), /'\+Pattern/);
  assert.equal(promoFilename('۲۰۲۶-۱۱-۱۰'), 'promo-offers-2026-11-10.csv');
});

// 15 — reactivation: Urdu date fold, year0000 refused, backdated follow-up refused.
test('15 reactivation Urdu date, year0000, backdated follow-up', () => {
  assert.equal(validReactivationNoteDate('۲۰۲۶-۱۱-۰۸'), true);
  assert.equal(normalizeReactivationNoteList([note({ returnDate: '0000-11-08' })]).length, 0);
  const list = recordReactivationNote([], note({ returnDate: '۲۰۲۶-۱۱-۰۸' }));
  assert.equal(list[0].returnDate, '2026-11-08');
  assert.equal(addReactivationNoteFollowup(list, 'RN-1', '2026-11-01', 'too early')[0].followups.length, 0);
  assert.equal(addReactivationNoteFollowup(list, 'RN-1', '۲۰۲۶-۱۱-۰۹', 'checked')[0].followups[0].date, '2026-11-09');
});

// 16 — reactivation: numeric id + duplicate variant.
test('16 reactivation numeric/duplicate id variant', () => {
  const list = normalizeReactivationNoteList([note(), note({ id: 'rn-01', reason: 'changed' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].reason, 'Came back');
  assert.equal(findReactivationNote(list, 'RN-001').id, 'RN-1');
  assert.deepEqual(removeReactivationNote(list, 'rn-1'), []);
  assert.equal(recordReactivationNote([], note({ id: 5 }))[0].id, '5');
});

// 17 — reactivation: placeholder customer/reason refused, placeholder package counts as none, forge stripped.
test('17 reactivation placeholder/forge', () => {
  assert.equal(normalizeReactivationNoteList([note({ customer: 'Not set' })]).length, 0);
  assert.equal(normalizeReactivationNoteList([note({ reason: '\u200b' })]).length, 0);
  const list = normalizeReactivationNoteList([note({ packageResumed: 'n/a', customer: 'Pattern\u202e Fake' })]);
  assert.equal(list[0].packageResumed, '');
  assert.equal(list[0].customer.includes('\u202e'), false);
  assert.match(reactivationNoteSummaryText(list), /0 with a package resumed/);
});

// 18 — reactivation: deleted dropped; still-dormant identity fold + placeholder refs dropped.
test('18 reactivation deleted + still-dormant fold', () => {
  assert.equal(normalizeReactivationNoteList([note({ archived: 'yes' })]).length, 0);
  const list = [note()];
  assert.deepEqual(
    stillDormantCustomers(list, ['Pattern\u200bFake', 'Other Fake', 'Not set', 'other  fake']),
    ['Other Fake'],
  );
});

// 19 — reactivation: duplicate follow-up (date+note fold) deduped.
test('19 reactivation duplicate follow-up deduped', () => {
  const list = normalizeReactivationNoteList([note({
    followups: [
      { date: '2026-11-09', note: 'Checked line' },
      { date: '۲۰۲۶-۱۱-۰۹', note: 'checked  line' },
    ],
  })]);
  assert.equal(list[0].followups.length, 1);
  const added = addReactivationNoteFollowup(list, 'RN-1', '2026-11-09', 'Checked line');
  assert.equal(added[0].followups.length, 1);
});

// 20 — reactivation: CSV formula/CR neutralised.
test('20 reactivation CSV formula and CR neutralised', () => {
  const csv = reactivationNoteCsv([note({ reason: '=2+5', customer: 'a\rb' })]);
  assert.match(csv, /"'=2\+5"/);
  assert.equal(csv.includes('\r'), false);
});
