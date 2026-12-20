// Customers fuzzy/partial/last-four re-audit 2: placeholder,
// invisible-mark, canonical-id and getter guards. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeFatherOrReferenceName, sanitizeSearchAliases, romanUrduNameKey,
  fuzzyCustomerNameMatches,
} from '../fuzzy-alias-search.js';
import {
  partialPhoneMatches, findCustomersByPartialPhone,
} from '../partial-phone-search.js';
import {
  findCustomersByLastFourDigits, lastFourDigitsMohalla, lastFourDigitsHtml,
  lastFourDigitsMatches, lastFourDigitsLineText,
} from '../last-four-digits-search.js';

const cust = (o = {}) => ({ id: '1', name: 'A One', phone: '03001234567', ...o });

test('1 punctuated placeholder father/alias is not a name', () => {
  assert.equal(sanitizeFatherOrReferenceName('unknown!'), '');
  assert.equal(sanitizeFatherOrReferenceName('نامعلوم۔'), '');
  assert.deepEqual(sanitizeSearchAliases(['none!', 'Haji Sahab']), ['Haji Sahab']);
});
test('2 punctuation-only father/alias is dropped', () => {
  assert.equal(sanitizeFatherOrReferenceName('!!!'), '');
  assert.deepEqual(sanitizeSearchAliases(['!!!', 'Haji Sahab']), ['Haji Sahab']);
});
test('3 invisible marks never split or hide a name', () => {
  assert.equal(sanitizeFatherOrReferenceName('As\u00ADlam \u061CRaza\u200B'), 'Aslam Raza');
  assert.equal(sanitizeSearchAliases(['Haji\u2060Sahab', 'HajiSahab']).length, 1);
  assert.equal(romanUrduNameKey('Wase\u00ADem'), romanUrduNameKey('Wasim'));
  assert.equal(romanUrduNameKey('Wase\u200Bem'), romanUrduNameKey('Wasim'));
  assert.equal(fuzzyCustomerNameMatches(
    { name: 'Ahmad', nameUrdu: 'اح\u061Cمد' }, 'احمد'), true);
});
test('4 pipe separates aliases like a comma', () => {
  assert.equal(sanitizeSearchAliases('Haji Sahab | Corner Store').length, 2);
});
test('5 fuzzy throwing field getters are guarded', () => {
  const a = { searchAliases: ['Haji Sahab'] };
  Object.defineProperty(a, 'name', { get() { throw new Error('x'); } });
  assert.equal(fuzzyCustomerNameMatches(a, 'Haji'), true);
  const b = { name: 'Ahmad Raza' };
  Object.defineProperty(b, 'searchAliases', { get() { throw new Error('x'); } });
  assert.equal(fuzzyCustomerNameMatches(b, 'Ahmad'), true);
});
test('6 archived zero written 00 or 0.0 is a live record', () => {
  assert.equal(findCustomersByPartialPhone([cust({ archived: '00' })], '4567').length, 1);
  assert.equal(findCustomersByPartialPhone([cust({ archived: '0.0' })], '4567').length, 1);
  assert.equal(findCustomersByLastFourDigits([cust({ archived: '00' })], '4567').length, 1);
});
test('7 partial punctuated placeholder name is never listed', () => {
  assert.equal(findCustomersByPartialPhone([cust({ name: 'unknown!' })], '4567').length, 0);
});
test('8 partial hash-space, trailing-dot and plus ids dedupe (stored id unchanged)', () => {
  for (const id of ['# 001', '001.', '+001']) {
    assert.equal(findCustomersByPartialPhone([cust({ id }), cust()], '4567').length, 1, id);
  }
});
test('9 partial throwing phone getter falls back to the other field', () => {
  const c = cust({ customerPhone: '03001234567' });
  Object.defineProperty(c, 'phone', { get() { throw new Error('x'); } });
  assert.equal(partialPhoneMatches(c, '4567'), true);
});
test('10 space-grouped numeric id dedupes in partial and last-four', () => {
  assert.equal(findCustomersByPartialPhone([cust({ id: '0 01' }), cust()], '4567').length, 1);
  assert.equal(findCustomersByLastFourDigits([cust({ id: '0 01' }), cust()], '4567').length, 1);
});
test('11 partial short cross-format prefix still finds the mobile', () => {
  assert.equal(partialPhoneMatches(cust({ phone: '+92 300 1234567' }), '030'), true);
  assert.equal(partialPhoneMatches(cust(), '+92 30'), true);
});
test('12 last-four placeholder name is neither listed nor rendered', () => {
  assert.equal(findCustomersByLastFourDigits([cust({ name: 'N/A' })], '4567').length, 0);
  assert.equal(lastFourDigitsHtml(
    [{ id: '1', name: 'unknown!', mohalla: 'Mohalla Bani' }], '4567').includes('lfd-row'), false);
});
test('13 last-four placeholder mohalla falls back everywhere', () => {
  assert.equal(lastFourDigitsMohalla({ mohalla: 'unknown!', area: 'Mohalla Old' }), 'Mohalla Old');
  assert.match(lastFourDigitsHtml(
    [{ id: '1', name: 'A One', mohalla: 'N/A' }], '4567'), /Unassigned/);
  assert.equal(lastFourDigitsLineText({ name: 'A One', mohalla: 'unknown!' }), 'A One — Unassigned');
});
test('14 last-four earlier non-matching duplicate does not hide the match', () => {
  assert.equal(findCustomersByLastFourDigits(
    [cust({ phone: '03009998888' }), cust()], '4567').length, 1);
});
test('15 last-four array forge never matches', () => {
  const forged = [];
  forged.phone = '03001234567';
  assert.equal(lastFourDigitsMatches(forged, '4567'), false);
});
test('16 last-four joined status labels still colour the row', () => {
  const row = [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }];
  assert.match(lastFourDigitsHtml(row, '4567', { 1: 'Dues 100' }, { 1: ['over-due'] }), /qc-dues-overdue/);
  assert.match(lastFourDigitsHtml(row, '4567', null, { 1: ['paidup'] }), /qc-name-paid-up/);
});
test('17 last-four placeholder dues text is not rendered', () => {
  assert.equal(lastFourDigitsHtml(
    [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }], '4567', { 1: 'N/A' })
    .includes('N/A'), false);
});
test('18 last-four canonical map and object keys find the row', () => {
  const row = [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }];
  assert.match(lastFourDigitsHtml(row, '4567', new Map([['#001', 'Dues 100']])), /Dues 100/);
  assert.match(lastFourDigitsHtml(row, '4567', { '001': 'Dues 100' }), /Dues 100/);
});
test('19 last-four customer number hash and trailing dot forms', () => {
  assert.equal(findCustomersByLastFourDigits(
    [cust({ customerNumber: '5.' })], '4567')[0].customerNumber, 5);
  assert.equal(findCustomersByLastFourDigits(
    [cust({ customerNumber: '#5' })], '4567')[0].customerNumber, 5);
});
test('20 last-four throwing phone getter falls back to the other field', () => {
  const c = cust({ customerPhone: '03001234567' });
  Object.defineProperty(c, 'phone', { get() { throw new Error('x'); } });
  assert.equal(lastFourDigitsMatches(c, '4567'), true);
});
