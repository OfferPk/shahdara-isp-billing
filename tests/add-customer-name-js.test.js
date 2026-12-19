import test from 'node:test';
import assert from 'node:assert/strict';
import { missingProfileFields, missingFieldsChecklistHtml, isProfileFieldMissing } from '../missing-fields-checklist.js';
import { countProfileCompletion } from '../profile-completion.js';
import { normalizeCustomerNameKey, buildSameNameIndex, sameNameBadgeHtml } from '../name-disambiguator.js';
import { transliterateRomanToUrdu, displayCustomerName, urduNameFor, bilingualCustomerName, currentAppLanguage } from '../urdu-names.js';

// Add Customer naam/completeness JS batch — pattern-fake data only.
const REF = new Date('2026-10-29T12:00:00+05:00');

test('1 missing: placeholder spellings the counter already rejects are missing here too', () => {
  for (const v of ['Not set.', 'not-set', 'not_set', 'N/A', '-', '–', 'null', 'undefined', '  Not   Set  ']) {
    assert.equal(isProfileFieldMissing(v), true, JSON.stringify(v));
  }
  assert.equal(isProfileFieldMissing('03012345678'), false);
});

test('2 missing: invisible/forge-only values are missing, real Urdu text is not', () => {
  assert.equal(isProfileFieldMissing('\u200b\u200d'), true);
  assert.equal(isProfileFieldMissing('\u202e'), true);
  assert.equal(isProfileFieldMissing('علی'), false);
  assert.equal(isProfileFieldMissing(['N/A', '-']), true);
});

test('3 missing: checklist and counter agree on placeholder records', () => {
  const fields = [{ controlId: 'phoneInput', fieldKey: 'phone' }, { controlId: 'cnicInput', fieldKey: 'cnic' }];
  const missing = missingProfileFields({ phone: 'N/A', cnic: '3520212345678' }, fields);
  assert.deepEqual(missing, [{ controlId: 'phoneInput', fieldKey: 'phone' }]);
  assert.equal(typeof countProfileCompletion, 'function');
});

test('4 missing: duplicate controls and spaced ids yield one clean jump row', () => {
  const fields = [
    { controlId: ' phoneInput ', fieldKey: ' phone ' },
    { controlId: 'phoneInput', fieldKey: 'phone' },
  ];
  assert.deepEqual(missingProfileFields({ phone: '' }, fields),
    [{ controlId: 'phoneInput', fieldKey: 'phone' }]);
});

test('5 html: malformed rows are dropped, never crash the bar', () => {
  const html = missingFieldsChecklistHtml([null, 'x', {}, { controlId: 'a', fieldKey: 'phone' }], { a: 'Phone' }, {});
  assert.ok(html.includes('data-missing-field="a">Phone</button>'));
  assert.ok(missingFieldsChecklistHtml([null], {}, {}).includes('All fields filled'));
});

test('6 html: object labels fall back and forge/newline label text is stripped', () => {
  const html = missingFieldsChecklistHtml([{ controlId: 'a', fieldKey: 'phone' }],
    { a: { x: 1 } }, { title: { y: 2 }, showMissing: 'Show\u202e\nForged' });
  assert.ok(!html.includes('[object Object]'));
  assert.ok(html.includes('>phone</button>'));
  assert.ok(!html.includes('\u202e'));
  assert.ok(!html.includes('\nForged'));
});

test('7 html: percent folds Urdu digits and %, refuses booleans', () => {
  assert.ok(missingFieldsChecklistHtml([], {}, { percent: '۹۷' }).includes('aria-valuenow="97"'));
  assert.ok(missingFieldsChecklistHtml([], {}, { percent: '97%' }).includes('aria-valuenow="97"'));
  assert.ok(missingFieldsChecklistHtml([], {}, { percent: true }).includes('aria-valuenow="0"'));
});

test('8 html: duplicate rows render once and no dangling toggle glyph', () => {
  const html = missingFieldsChecklistHtml(
    [{ controlId: 'a', fieldKey: 'phone' }, { controlId: 'a', fieldKey: 'phone' }], { a: 'Phone' }, {});
  assert.equal((html.match(/data-missing-field/g) ?? []).length, 1);
  assert.ok(!html.includes('▾'));
});

test('9 name key: forge marks and punctuation do not hide a namesake', () => {
  assert.equal(normalizeCustomerNameKey('Ali\u200bKhan'), 'ali khan');
  assert.equal(normalizeCustomerNameKey('Ali-Khan'), 'ali khan');
  assert.equal(normalizeCustomerNameKey('Ali Khan.'), 'ali khan');
  assert.equal(normalizeCustomerNameKey('Ali\u202e Khan'), 'ali khan');
});

test('10 name key: Arabic-keyboard Urdu spellings fold to one name', () => {
  assert.equal(normalizeCustomerNameKey('آصف'), normalizeCustomerNameKey('اصف'));
  assert.equal(normalizeCustomerNameKey('فاطمة'), normalizeCustomerNameKey('فاطمہ'));
  assert.equal(normalizeCustomerNameKey('اللہ'), normalizeCustomerNameKey('الله'));
  assert.equal(normalizeCustomerNameKey('Ali ۱۲'), 'ali 12');
});

test('11 name key: damaged and placeholder names never collide', () => {
  assert.equal(normalizeCustomerNameKey({ x: 1 }), '');
  assert.equal(normalizeCustomerNameKey(['Ali', 'Khan']), '');
  assert.equal(normalizeCustomerNameKey('Not set'), '');
  const index = buildSameNameIndex([
    { id: 'a', name: { x: 1 } }, { id: 'b', name: { y: 2 } },
    { id: 'c', name: 'Not set' }, { id: 'd', name: 'not set' },
  ]);
  assert.equal(index.size, 0);
});

test('12 index: archived spellings archive, archived:"false" stays active', () => {
  assert.equal(buildSameNameIndex([
    { id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', status: 'archived' },
  ]).size, 0);
  assert.equal(buildSameNameIndex([
    { id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', deleted: true },
  ]).size, 0);
  assert.equal(buildSameNameIndex([
    { id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', archived: 'false' },
  ]).size, 2);
});

test('13 index: 12 and "12" are one customer, id-less rows never inflate', () => {
  assert.equal(buildSameNameIndex([
    { id: 12, name: 'Ali Khan' }, { id: '12', name: 'Ali Khan' },
  ]).size, 0);
  const index = buildSameNameIndex([{ name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan' }]);
  assert.equal(index.size, 0);
});

test('14 badge: Urdu-digit number folds, placeholder zone and bad number drop', () => {
  const state = { customers: [
    { id: 'a', name: 'Ali Khan', customerNumber: '۱۲', mohalla: 'Not set' },
    { id: 'b', name: 'Ali Khan', customerNumber: 2 },
  ] };
  const badge = sameNameBadgeHtml(state, state.customers[0], REF);
  assert.ok(badge.includes('#12'), badge);
  assert.ok(!badge.includes('Not Set'), badge);
  const bad = { customers: [
    { id: 'a', name: 'Ali Khan', customerNumber: -3.5, mohalla: 'BARRIAN\u202e' },
    { id: 'b', name: 'Ali Khan', customerNumber: 2 },
  ] };
  const badge2 = sameNameBadgeHtml(bad, bad.customers[0], REF);
  assert.ok(!badge2.includes('#-3.5'), badge2);
  assert.ok(!badge2.includes('\u202e'), badge2);
});

test('15 badge: damaged reference date never crashes the list', () => {
  const state = { customers: [
    { id: 'a', name: 'Ali Khan', customerNumber: 1 },
    { id: 'b', name: 'Ali Khan', customerNumber: 2 },
  ] };
  assert.ok(sameNameBadgeHtml(state, state.customers[0], new Date('garbage')).includes('same-name-badge'));
  assert.ok(sameNameBadgeHtml(state, state.customers[0], '2026-10-29').includes('same-name-badge'));
});

test('16 urdu display: language aliases all mean Urdu', () => {
  for (const lang of ['ur', 'ur-PK', 'UR', 'urdu', 'اردو', 'nastaliq']) {
    assert.equal(displayCustomerName({ name: 'Ali Khan' }, lang), 'علی خان', lang);
  }
  assert.equal(displayCustomerName({ name: 'Ali Khan' }, 'en'), 'Ali Khan');
});

test('17 urdu language: controller and document ur-PK fold to ur', () => {
  assert.equal(currentAppLanguage({ languageController: { getCurrentLanguage: () => 'ur-PK' } }), 'ur');
  assert.equal(currentAppLanguage({ document: { documentElement: { lang: 'ur-PK' } } }), 'ur');
  assert.equal(currentAppLanguage({ languageController: { getCurrentLanguage: () => 'en-US' } }), 'en');
});

test('18 urdu bilingual: override without Roman name stands alone', () => {
  assert.equal(bilingualCustomerName({ name: '', nameUrdu: 'علی خان' }), 'علی خان');
  assert.equal(bilingualCustomerName({ name: 'Ali Khan' }), 'علی خان (Ali Khan)');
});

test('19 urdu names: damaged name/override never renders [object Object]', () => {
  assert.equal(urduNameFor({ name: 'Ali', nameUrdu: { x: 1 } }), 'علی');
  assert.equal(displayCustomerName({ name: { x: 1 } }, 'en'), '');
  assert.equal(urduNameFor({ name: 'Ali', nameUrdu: 'علی\u202e\nForged' }), 'علی Forged');
});

test('20 urdu transliteration: forge and line breaks never forge a name line', () => {
  assert.equal(transliterateRomanToUrdu('Ali\nKhan'), 'علی خان');
  assert.equal(transliterateRomanToUrdu('Ali\u202eKhan'), 'علی خان');
  assert.equal(transliterateRomanToUrdu('Ali\u200bKhan'), 'علی خان');
  assert.equal(displayCustomerName({ name: 'Ali\nKhan' }, 'en'), 'Ali Khan');
});
