import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../missing-fields-checklist.js';
import * as N from '../name-disambiguator.js';
import * as U from '../urdu-names.js';

// Add Customer naam/completeness re-audit 2 JS batch — pattern-fake only.
const REF = new Date('2026-10-29T12:00:00+05:00');
const badge = (cust) => N.sameNameBadgeHtml({ customers: [cust, { id: 'b', name: 'Ali Khan', customerNumber: 2 }] }, cust, REF);
const checks = [
 ['1 missing punctuated placeholder', () =>
   M.isProfileFieldMissing('(Not set)') && M.isProfileFieldMissing('[N/A]')
   && M.isProfileFieldMissing('unknown!') && M.isProfileFieldMissing('***')
   && !M.isProfileFieldMissing('(Pattern)')],
 ['2 missing tatweel/shy/alm', () =>
   M.isProfileFieldMissing('n\u0640/a') && M.isProfileFieldMissing('unk\u00adnown')
   && M.isProfileFieldMissing('\u0640\u0640') && M.isProfileFieldMissing('\u061c')],
 ['3 missing compound/none placeholder', () =>
   M.isProfileFieldMissing('not set yet') && M.isProfileFieldMissing('no data')
   && M.isProfileFieldMissing('none') && M.isProfileFieldMissing('nil')],
 ['4 missing percent shapes', () =>
   M.missingFieldsChecklistHtml([], {}, { percent: '+50' }).includes('aria-valuenow="50"')
   && M.missingFieldsChecklistHtml([], {}, { percent: '(50)' }).includes('aria-valuenow="50"')
   && M.missingFieldsChecklistHtml([], {}, { percent: '٥٠٫٥' }).includes('aria-valuenow="51"')],
 ['5 missing punctuated title/label/fieldKey fallback', () => {
   const h = M.missingFieldsChecklistHtml([{ controlId: 'a', fieldKey: 'phone' }],
     { a: '(Not set)' }, { title: '[unknown]', showMissing: '(N/A)' });
   const h2 = M.missingFieldsChecklistHtml([{ controlId: 'a', fieldKey: '(unknown)' }], {}, {});
   return h.includes('Profile Details') && !h.includes('(Not set)') && !h.includes('(N/A)')
     && !h2.includes('(unknown)') && h2.includes('>a<');
 }],
 ['6 missing selector-ish controlId dead row', () =>
   M.missingProfileFields({ phone: '' }, [
     { controlId: '#phoneInput', fieldKey: 'phone' },
     { controlId: '.phoneInput', fieldKey: 'phone' },
   ]).length === 0
   && !M.missingFieldsChecklistHtml([{ controlId: '#a', fieldKey: 'phone' }], {}, {}).includes('mfc-jump')],
 ['7 missing array getter element', () => {
   const a = ['x']; Object.defineProperty(a, '0', { get() { throw new Error('x'); } });
   return M.isProfileFieldMissing(a) === true;
 }],
 ['8 name punctuated/compound placeholder', () =>
   N.normalizeCustomerNameKey('(unknown)') === '' && N.normalizeCustomerNameKey('[N/A]') === ''
   && N.normalizeCustomerNameKey('not set yet') === '' && N.normalizeCustomerNameKey('no name') === ''],
 ['9 name shy/alm/combining-accent fold', () =>
   (N.normalizeCustomerNameKey('Ali\u00adKhan') === 'alikhan')
   && N.normalizeCustomerNameKey('\u061cAli Khan') === 'ali khan'
   && N.normalizeCustomerNameKey('Ali\u0301 Khan') === N.normalizeCustomerNameKey('Ali Khan')],
 ['10 name gone both-fields variants', () =>
   ['state', 'isDeleted', 'deletedAt', 'archivedAt'].every((k) => {
     const b = { id: 'b', name: 'Ali Khan' };
     b[k] = k === 'state' ? 'archived' : (k === 'isDeleted' ? true : '2026-01-01');
     return N.buildSameNameIndex([{ id: 'a', name: 'Ali Khan' }, b]).size === 0;
   })],
 ['11 name canonical id shapes, zero refused', () =>
   N.buildSameNameIndex([{ id: '#12', name: 'Ali Khan' }, { id: 12, name: 'Ali Khan' }]).size === 0
   && N.buildSameNameIndex([{ id: '12.0', name: 'Ali Khan' }, { id: 12, name: 'Ali Khan' }]).size === 0
   && N.buildSameNameIndex([{ id: 0, name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan' }]).size === 0],
 ['12 badge number shapes', () =>
   badge({ id: 'a', name: 'Ali Khan', customerNumber: '#12' }).includes('#12')
   && badge({ id: 'a', name: 'Ali Khan', customerNumber: '+12.0' }).includes('#12')
   && badge({ id: 'a', name: 'Ali Khan', customerNumber: '1,000' }).includes('#1000')],
 ['13 badge zone punctuated placeholder', () =>
   !badge({ id: 'a', name: 'Ali Khan', customerNumber: 1, mohalla: '(unknown)' }).toLowerCase().includes('unknown')],
 ['14 name archived punctuated spellings', () =>
   N.buildSameNameIndex([{ id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', status: '(archived)' }]).size === 0
   && N.buildSameNameIndex([{ id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', archived: '(yes)' }]).size === 0],
 ['15 urdu punctuated placeholder override/name', () =>
   U.displayCustomerName({ name: 'Ali Khan', nameUrdu: '(Not set)' }, 'ur') === 'علی خان'
   && U.bilingualCustomerName({ name: '[unknown]' }) === ''],
 ['16 urdu tatweel/shy/alm display', () =>
   U.displayCustomerName({ name: 'Ali Khan', nameUrdu: '\u0640\u0640' }, 'ur') === 'علی خان'
   && !U.displayCustomerName({ name: 'Ali\u00adKhan' }, 'en').includes('\u00ad')
   && U.urduNameFor({ name: 'Ali', nameUrdu: 'عل\u0640ی' }) === 'علی'
   && !U.displayCustomerName({ name: '\u061cAli Khan' }, 'en').includes('\u061c')],
 ['17 urdu customerName alias', () =>
   U.displayCustomerName({ customerName: 'Ali Khan' }, 'ur') === 'علی خان'
   && U.bilingualCustomerName({ customerName: 'Ali Khan' }).includes('Ali Khan')
   && U.urduNameFor({ customerName: 'Ali Khan' }) === 'علی خان'],
 ['18 urdu language shapes', () =>
   U.displayCustomerName({ name: 'Ali Khan' }, 'Urdu (Pakistan)') === 'علی خان'
   && U.displayCustomerName({ name: 'Ali Khan' }, 'ur.') === 'علی خان'],
 ['19 urdu controller getter fallback', () =>
   U.currentAppLanguage({ languageController: {
     getCurrentLanguage() { throw new Error('x'); }, getLanguage: () => 'ur' } }) === 'ur'
   && U.currentAppLanguage({ languageController: {
     getCurrentLanguage() { throw new Error('x'); } },
     document: { documentElement: { lang: 'ur' } } }) === 'ur'],
 ['20 urdu compound placeholder', () =>
   U.displayCustomerName({ name: 'no name' }, 'en') === ''
   && U.urduNameFor({ name: 'Ali Khan', nameUrdu: 'no data' }) === 'علی خان'],
];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(fn(), true); });
}
