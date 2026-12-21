// Add Customer trial/promo/reactivation re-audit 2 — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../service-trial.js';
import * as P from '../promo-offers.js';
import * as R from '../reactivation-note.js';
const trial = (o = {}) => ({ id: 'ST-1', customer: 'Pattern Fake', package: '10 Mbps', startDate: '2026-11-01', endDate: '2026-11-07', outcome: 'kept', note: 'ok', ...o });
const promo = (o = {}) => ({ id: 'PR-1', name: 'Pattern offer', packages: ['10 Mbps'], benefit: 'First month half', startDate: '2026-11-01', endDate: '2026-11-30', mohallas: ['Bani'], ...o });
const app = (o = {}) => ({ id: 'PA-1', promotionId: 'PR-1', customer: 'C-9', customerName: 'Pattern Fake', concessionRef: 'CON-1', date: '2026-11-10', ...o });
const note = (o = {}) => ({ id: 'RN-1', customer: 'Pattern Fake', returnDate: '2026-11-08', reason: 'Came back', packageResumed: '10 Mbps', ...o });
const getterArr = (good) => { const a = [good, 'x']; Object.defineProperty(a, '1', { get() { throw new Error('x'); } }); return a; };
const checks = [
 ['1 punctuated placeholder all modules', () =>
   T.normalizeServiceTrial(trial({ customer: '(Not set)' })) === null
   && P.normalizePromo(promo({ name: '[unknown]' })) === null
   && R.normalizeReactivationNoteList([note({ reason: '(Not set)' })]).length === 0
   && P.normalizePromoApplication(app({ concessionRef: '(unknown)' })) === null
   && T.normalizeServiceTrial(trial({ customer: '(Pattern Fake)' })) !== null],
 ['2 compound/star placeholder all modules', () =>
   T.normalizeServiceTrial(trial({ customer: 'not set yet' })) === null
   && P.normalizePromo(promo({ benefit: 'not available' })) === null
   && R.normalizeReactivationNoteList([note({ customer: 'no name' })]).length === 0
   && T.normalizeServiceTrial(trial({ package: '***' })) === null
   && T.normalizeServiceTrial(trial({ note: 'no record' })).note === ''],
 ['3 shy/alm clean all modules', () =>
   T.normalizeServiceTrial(trial({ customer: 'unk\u00adnown' })) === null
   && !T.normalizeServiceTrial(trial({ customer: '\u061cPattern Fake' })).customer.includes('\u061c')
   && P.canonicalPromoMohalla('Ba\u00adni')?.stored === 'BANII'
   && R.normalizeReactivationNoteList([note({ packageResumed: '\u061c' })])[0].packageResumed === ''],
 ['4 canonical id hash/decimal/comma all modules', () =>
   T.findServiceTrial([trial({ id: 12 })], '# 12')?.id === '12'
   && P.findPromo([promo({ id: 1 })], '1.0')?.id === '1'
   && R.findReactivationNote([note({ id: 1000 })], '1,000')?.id === '1000'
   && T.normalizeServiceTrialList([trial({ id: '#1' }), trial({ id: 1 })]).length === 1],
 ['5 gone both-fields all modules', () =>
   ['state', 'isDeleted', 'deletedAt', 'archivedAt'].every((k) => {
     const t = trial(); const p = promo(); const n = note();
     for (const r of [t, p, n]) r[k] = k === 'state' ? 'archived' : (k === 'isDeleted' ? true : '2026-01-01');
     return T.normalizeServiceTrial(t) === null && P.normalizePromo(p) === null
       && R.normalizeReactivationNoteList([n]).length === 0;
   })],
 ['6 gone punctuated status/flag all modules', () =>
   T.normalizeServiceTrial(trial({ status: '(archived)' })) === null
   && P.normalizePromo(promo({ deleted: '[true]' })) === null
   && R.normalizeReactivationNoteList([note({ archived: '(yes)' })]).length === 0],
 ['7 trial outcome punctuated/shy', () =>
   T.foldTrialOutcome('(kept)') === 'kept' && T.foldTrialOutcome('[declined]') === 'declined'
   && T.foldTrialOutcome('ke\u00adpt') === 'kept' && T.foldTrialOutcome('(yes)') === 'kept'],
 ['8 date shapes all validators', () =>
   T.validServiceTrialDate('2026\u221211\u221201') === true
   && P.validPromoDate('(2026-11-01)') === '2026-11-01'
   && R.validReactivationNoteDate('2026 - 11 - 08') === true
   && P.promoFilename('2026-11-01.') === 'promo-offers-2026-11-01.csv'
   && T.validServiceTrialDate('2026-02-30') === false],
 ['9 identity accent/shy fold', () =>
   T.serviceTrialsForCustomer([trial()], 'Patter\u0301n Fake').length === 1
   && R.reactivationNotesForCustomer([note()], 'Pattern\u00ad Fake').length === 1
   && P.filterPromos([promo()], { package: '10 Mbp\u0301s' }, '2026-11-10').length === 1],
 ['10 record list getter element', () =>
   T.normalizeServiceTrialList(getterArr(trial())).length === 1
   && P.normalizePromoList(getterArr(promo())).length === 1
   && R.normalizeReactivationNoteList(getterArr(note())).length === 1],
 ['11 promo status punctuated label/filter', () =>
   P.promoStatusLabel('(active)') === 'Active'
   && P.filterPromos([promo()], { status: '[active]' }, '2026-11-10').length === 1],
 ['12 promo mohalla punctuated/colon prefix', () =>
   P.canonicalPromoMohalla('(Bani)')?.stored === 'BANII'
   && P.canonicalPromoMohalla('Mohalla: Bani')?.stored === 'BANII'
   && P.canonicalPromoMohalla('(unknown)') === null],
 ['13 promo filter getter safe', () => {
   const f = {}; Object.defineProperty(f, 'status', { get() { throw new Error('x'); } });
   return P.filterPromos([promo()], f, '2026-11-10').length === 1;
 }],
 ['14 reactivation single followup object', () =>
   R.normalizeReactivationNoteList([note({ followups: { date: '2026-11-09', note: 'ok' } })])[0].followups.length === 1],
 ['15 still-dormant placeholder shapes', () =>
   R.stillDormantCustomers([], ['(unknown)', 'no data', '***', 'Other Fake']).join() === 'Other Fake'
   && R.stillDormantCustomers([note({ customer: '9' })], ['#9', '9.0', 'Other Fake']).join() === 'Other Fake'],
 ['16 csv pipe formula guard', () =>
   T.serviceTrialCsv([trial({ customer: '|Pattern' })]).includes('"\'|Pattern"')
   && P.promoCsv([promo({ name: '|Pattern' })]).includes("'|Pattern")
   && R.reactivationNoteCsv([note({ reason: '|Pattern' })]).includes('"\'|Pattern"')],
 ['17 nested getter element', () =>
   P.normalizePromo(promo({ packages: getterArr('10 Mbps') }))?.packages.length === 1
   && R.normalizeReactivationNoteList([note({ followups: getterArr({ date: '2026-11-09', note: 'ok' }) })])[0].followups.length === 1
   && R.stillDormantCustomers([], getterArr('Other Fake')).join() === 'Other Fake'],
 ['18 followup punctuated dedupe', () =>
   R.normalizeReactivationNoteList([note({ followups: [
     { date: '2026-11-09', note: 'ok' }, { date: '2026-11-09', note: '(ok)' }] })])[0].followups.length === 1],
 ['19 application canonical promotionId record path', () =>
   P.recordPromoApplication([promo({ id: 1 })], [], app({ promotionId: '#1' })).length === 1
   && P.applicationsForPromo([app({ promotionId: '#1' })], '1.0').length === 1],
 ['20 overlap identity/canonical self', () =>
   T.overlappingServiceTrials([
     trial({ id: 1, customer: 'Pattern Fake' }),
     trial({ id: 2, customer: 'Patter\u0301n Fake', startDate: '2026-11-05', endDate: '2026-11-09' }),
   ]).length === 2
   && T.serviceTrialHasOverlap([trial({ id: 1 })], trial({ id: '#1' })) === false],
];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(!!fn(), true); });
}
