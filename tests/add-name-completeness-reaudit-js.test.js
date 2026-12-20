import test from 'node:test';
import assert from 'node:assert/strict';
import { missingProfileFields, missingFieldsChecklistHtml, isProfileFieldMissing } from '../missing-fields-checklist.js';
import { normalizeCustomerNameKey, buildSameNameIndex, sameNameBadgeHtml } from '../name-disambiguator.js';
import { transliterateRomanToUrdu, displayCustomerName, urduNameFor, bilingualCustomerName, currentAppLanguage } from '../urdu-names.js';

// Add Customer naam/completeness re-audit JS batch — pattern-fake only.
const REF = new Date('2026-10-29T12:00:00+05:00');

test('1 missing: fullwidth and widened counter placeholders are missing', () => {
  assert.equal(isProfileFieldMissing('Ｎ／Ａ'), true);
  assert.equal(isProfileFieldMissing('Ｎｏｔ ｓｅｔ'), true);
  assert.equal(isProfileFieldMissing('unknown'), true);
  assert.equal(isProfileFieldMissing('tbd'), true);
  assert.equal(isProfileFieldMissing('نامعلوم'), true);
  assert.equal(isProfileFieldMissing('Pattern'), false);
});

test('2 missing: getter-throw record, field and labels never crash', () => {
  const record = { cnic: '' };
  Object.defineProperty(record, 'phone', { get() { throw new Error('x'); } });
  const badField = {};
  Object.defineProperty(badField, 'controlId', { get() { throw new Error('y'); } });
  const out = missingProfileFields(record, [
    { controlId: 'a', fieldKey: 'phone' }, badField, { controlId: 'b', fieldKey: 'cnic' },
  ]);
  assert.equal(out.length, 2);
  const labels = {};
  Object.defineProperty(labels, 'b', { get() { throw new Error('z'); } });
  assert.ok(missingFieldsChecklistHtml([{ controlId: 'b', fieldKey: 'cnic' }], labels, {}).includes('cnic'));
});

test('3 missing: cyclic array value never overflows', () => {
  const empty = []; empty.push(empty);
  const filled = ['Pattern']; filled.push(filled);
  assert.equal(isProfileFieldMissing(empty), true);
  assert.equal(isProfileFieldMissing(filled), false);
});

test('4 missing: percent folds fullwidth and Urdu percent signs', () => {
  assert.ok(missingFieldsChecklistHtml([], {}, { percent: '５０％' }).includes('aria-valuenow="50"'));
  assert.ok(missingFieldsChecklistHtml([], {}, { percent: '۵۰٪' }).includes('aria-valuenow="50"'));
});

test('5 missing: placeholder title, show label and all-filled fall back', () => {
  const html = missingFieldsChecklistHtml(
    [{ controlId: 'a', fieldKey: 'phone' }], { a: 'Phone' }, { title: 'Not set', showMissing: 'N/A' });
  assert.ok(html.includes('Profile Details'));
  assert.ok(!html.includes('N/A ▾'));
  assert.ok(missingFieldsChecklistHtml([], {}, { title: 'Unknown', allFilled: 'Not set' })
    .includes('All fields filled'));
});

test('6 missing: spaced or placeholder control id is no jump row', () => {
  const out = missingProfileFields({ phone: '', cnic: '' }, [
    { controlId: 'phone input', fieldKey: 'phone' },
    { controlId: 'Not set', fieldKey: 'cnic' },
    { controlId: 'okInput', fieldKey: 'phone' },
  ]);
  assert.deepEqual(out, [{ controlId: 'okInput', fieldKey: 'phone' }]);
});

test('7 name index: id spellings are one customer, placeholder id stays out', () => {
  assert.equal(buildSameNameIndex([{ id: '012', name: 'Ali Khan' }, { id: 12, name: 'Ali Khan' }]).size, 0);
  assert.equal(buildSameNameIndex([{ id: '１２', name: 'Ali Khan' }, { id: '۱۲', name: 'Ali Khan' }]).size, 0);
  assert.equal(buildSameNameIndex([{ id: 'Not set', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan' }]).size, 0);
});

test('8 name index: getter-throw row refused, others still index', () => {
  const bad = { id: 'x' };
  Object.defineProperty(bad, 'name', { get() { throw new Error('x'); } });
  const index = buildSameNameIndex([bad, { id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan' }]);
  assert.equal(index.size, 2);
});

test('9 name index: archived 1/on and punctuated status archive', () => {
  assert.equal(buildSameNameIndex([{ id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', archived: '1' }]).size, 0);
  assert.equal(buildSameNameIndex([{ id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', status: 'Archived.' }]).size, 0);
  assert.equal(buildSameNameIndex([{ id: 'a', name: 'Ali Khan' }, { id: 'b', name: 'Ali Khan', deleted: 'on' }]).size, 0);
});

test('10 name key: slash, brackets and colon punctuation fold', () => {
  assert.equal(normalizeCustomerNameKey('Ali/Khan'), 'ali khan');
  assert.equal(normalizeCustomerNameKey('(Ali) Khan'), 'ali khan');
  assert.equal(normalizeCustomerNameKey('Ali: Khan'), 'ali khan');
});

test('11 badge: unsafe or absurd customer number drops out', () => {
  const state = { customers: [
    { id: 'a', name: 'Ali Khan', customerNumber: '9999999999999999999' },
    { id: 'b', name: 'Ali Khan', customerNumber: 2 },
  ] };
  const badge = sameNameBadgeHtml(state, state.customers[0], REF);
  assert.ok(badge.includes('same-name-badge'));
  assert.ok(!badge.includes('#'));
});

test('12 badge: malformed index, forged sharedWith and sub-rupee rate stay sane', () => {
  const customer = { id: 'a', name: 'Ali Khan', customerNumber: 1, monthlySellingAmount: 0.001 };
  const state = { customers: [customer, { id: 'b', name: 'Ali Khan', customerNumber: 2 }] };
  assert.ok(sameNameBadgeHtml(state, customer, REF, {}).includes('same-name-badge'));
  assert.equal(sameNameBadgeHtml(state, customer, REF, new Map([['a', { sharedWith: 'x' }]])), '');
  assert.ok(!sameNameBadgeHtml(state, customer, REF).includes('Rs. 0'));
});

test('13 badge: placeholder zone variant drops, control marks stripped', () => {
  const state = { customers: [
    { id: 'a', name: 'Ali Khan', customerNumber: 1, mohalla: 'unknown' },
    { id: 'b', name: 'Ali Khan', customerNumber: 2 },
  ] };
  assert.ok(!sameNameBadgeHtml(state, state.customers[0], REF).toLowerCase().includes('unknown'));
  const marked = { customers: [
    { id: 'a', name: 'Ali Khan', customerNumber: 1, mohalla: 'Barrian\u0007 Town' },
    { id: 'b', name: 'Ali Khan', customerNumber: 2 },
  ] };
  assert.ok(!sameNameBadgeHtml(marked, marked.customers[0], REF).includes('\u0007'));
});

test('14 urdu: placeholder override and placeholder name never show', () => {
  assert.equal(displayCustomerName({ name: 'Ali Khan', nameUrdu: 'Not set' }, 'ur'), 'علی خان');
  assert.equal(urduNameFor({ name: 'Not set' }), '');
  assert.equal(bilingualCustomerName({ name: 'Not set' }), '');
});

test('15 urdu: fullwidth Roman name folds and transliterates', () => {
  assert.equal(transliterateRomanToUrdu('ＡＬＩ ＫＨＡＮ'), 'علی خان');
  assert.equal(displayCustomerName({ name: 'ＡＬＩ ＫＨＡＮ' }, 'en'), 'ALI KHAN');
});

test('16 urdu: getter-throw customer never crashes display', () => {
  const customer = { name: 'Ali Khan' };
  Object.defineProperty(customer, 'nameUrdu', { get() { throw new Error('x'); } });
  assert.equal(displayCustomerName(customer, 'ur'), 'علی خان');
  assert.ok(bilingualCustomerName(customer).includes('Ali Khan'));
});

test('17 urdu: digits or punctuation override falls back to transliteration', () => {
  assert.equal(displayCustomerName({ name: 'Ali Khan', nameUrdu: '123' }, 'ur'), 'علی خان');
  assert.equal(urduNameFor({ name: 'Ali Khan', nameUrdu: '---' }), 'علی خان');
});

test('18 urdu: control characters never ride into a name', () => {
  assert.equal(displayCustomerName({ name: 'Ali\u0007Khan' }, 'en'), 'Ali Khan');
  assert.ok(!urduNameFor({ name: 'Ali', nameUrdu: 'علی\u0007خان' }).includes('\u0007'));
});

test('19 urdu: urdu-pk and fullwidth language spellings mean Urdu', () => {
  assert.equal(displayCustomerName({ name: 'Ali Khan' }, 'urdu-pk'), 'علی خان');
  assert.equal(displayCustomerName({ name: 'Ali Khan' }, 'ｕｒ'), 'علی خان');
  assert.equal(currentAppLanguage({ document: { documentElement: { lang: 'urdu-pk' } } }), 'ur');
});

test('20 urdu: accented Roman spelling transliterates as plain letters', () => {
  assert.equal(transliterateRomanToUrdu('Alí Khán'), 'علی خان');
});
