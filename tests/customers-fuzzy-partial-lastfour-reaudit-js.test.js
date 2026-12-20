// Customers list search re-audit: fuzzy alias, partial phone and
// last-four helpers. Pattern-fake records only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeFatherOrReferenceName, sanitizeSearchAliases, fuzzyCustomerNameMatches,
} from '../fuzzy-alias-search.js';
import {
  partialPhoneMatches, findCustomersByPartialPhone, partialPhoneSearchSummaryText,
} from '../partial-phone-search.js';
import {
  findCustomersByLastFourDigits, lastFourDigitsMohalla, lastFourDigitsHtml,
} from '../last-four-digits-search.js';

test('placeholder father name is not stored as a name', () => {
  assert.equal(sanitizeFatherOrReferenceName('N/A'), '');
  assert.equal(sanitizeFatherOrReferenceName('unknown'), '');
});
test('placeholder aliases are dropped, real ones kept', () => {
  assert.deepEqual(sanitizeSearchAliases(['N/A', '-', 'Haji Sahab']), ['Haji Sahab']);
});
test('Arabic comma separates aliases like a plain comma', () => {
  assert.equal(sanitizeSearchAliases('Haji Sahab\u060C Corner Store').length, 2);
  assert.equal(sanitizeSearchAliases('Haji Sahab\uFF0C Corner Store').length, 2);
});
test('alias duplicate differing only by punctuation is one alias', () => {
  assert.deepEqual(sanitizeSearchAliases(['Haji Sahab.', 'Haji Sahab']), ['Haji Sahab.']);
});
test('Urdu query ending with the Urdu full stop still finds the name', () => {
  assert.equal(fuzzyCustomerNameMatches(
    { name: 'Ahmad Raza', nameUrdu: '\u0627\u062D\u0645\u062F \u0631\u0636\u0627' },
    '\u0627\u062D\u0645\u062F\u06D4',
  ), true);
});
test('Urdu-digit query folds to the ASCII digits in an alias', () => {
  assert.equal(fuzzyCustomerNameMatches(
    { name: 'Ahmad', searchAliases: ['\u062F\u06A9\u0627\u0646 123'] },
    '\u062F\u06A9\u0627\u0646 \u06F1\u06F2\u06F3',
  ), true);
});
test('bidi override in a father name is stripped', () => {
  assert.equal(sanitizeFatherOrReferenceName('Aslam\u202Eevil').includes('\u202E'), false);
});
test('archived false with trailing full stop is a live record (partial)', () => {
  assert.equal(findCustomersByPartialPhone(
    [{ id: '1', name: 'A One', phone: '03001234567', archived: 'false.' }], '4567',
  ).length, 1);
});
test('archived fullwidth false is a live record (partial)', () => {
  assert.equal(findCustomersByPartialPhone(
    [{ id: '1', name: 'A One', phone: '03001234567', archived: '\uFF46\uFF41\uFF4C\uFF53\uFF45' }], '4567',
  ).length, 1);
});
test('placeholder-name record is never listed (partial)', () => {
  assert.equal(findCustomersByPartialPhone(
    [{ id: '1', name: 'N/A', phone: '03001234567' }], '4567',
  ).length, 0);
});
test('hash-prefixed zero-padded id dedupes with the plain id (partial)', () => {
  assert.equal(findCustomersByPartialPhone([
    { id: '#001', name: 'A One', phone: '03001234567' },
    { id: '1', name: 'A One', phone: '03001234567' },
  ], '4567').length, 1);
});
test('array customer forge never matches (partial)', () => {
  const forged = [];
  forged.phone = '03001234567';
  assert.equal(partialPhoneMatches(forged, '4567'), false);
});
test('summary counts only usable matches (partial)', () => {
  assert.match(partialPhoneSearchSummaryText([null, {}], '4567'), /^No customer/);
});
test('archived false with trailing full stop is a live record (last four)', () => {
  assert.equal(findCustomersByLastFourDigits(
    [{ id: '1', name: 'A One', phone: '03001234567', archived: 'false.' }], '4567',
  ).length, 1);
});
test('placeholder mohalla falls back to the area', () => {
  assert.equal(lastFourDigitsMohalla({ mohalla: 'N/A', area: 'Mohalla Old' }), 'Mohalla Old');
});
test('signed customer number is the same number', () => {
  assert.equal(findCustomersByLastFourDigits(
    [{ id: '1', name: 'A One', phone: '03001234567', customerNumber: '+5' }], '4567',
  )[0].customerNumber, 5);
});
test('duplicate hash-zero rows render once', () => {
  const html = lastFourDigitsHtml([
    { id: '#001', name: 'A One', mohalla: 'Mohalla Bani' },
    { id: '1', name: 'A One', mohalla: 'Mohalla Bani' },
  ], '4567');
  assert.equal((html.match(/lfd-row/g) || []).length, 1);
});
test('whitespace-only dues text renders no empty span', () => {
  const html = lastFourDigitsHtml(
    [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }], '4567', { 1: '   ' },
  );
  assert.equal(html.includes('\u00B7'), false);
});
test('status label punctuation and hyphen variants still colour the row', () => {
  assert.match(lastFourDigitsHtml(
    [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }], '4567',
    { 1: 'Dues 100' }, { 1: ['overdue.'] },
  ), /qc-dues-overdue/);
  assert.match(lastFourDigitsHtml(
    [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }], '4567',
    null, { 1: ['paid-up'] },
  ), /qc-name-paid-up/);
});
test('numeric map key finds a hash-prefixed zero-padded row id', () => {
  assert.match(lastFourDigitsHtml(
    [{ id: '#001', name: 'A One', mohalla: 'Mohalla Bani' }], '4567',
    new Map([[1, 'Dues 100']]),
  ), /Dues 100/);
});
