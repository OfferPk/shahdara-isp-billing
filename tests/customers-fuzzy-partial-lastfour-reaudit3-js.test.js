// Customers fuzzy/partial/last-four re-audit 3: variation-selector,
// compound-placeholder, zero-id, label/fullwidth-id and getter
// guards. Pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeFatherOrReferenceName, sanitizeSearchAliases, romanUrduNameKey,
  fuzzyCustomerNameMatches,
} from '../fuzzy-alias-search.js';
import {
  findCustomersByPartialPhone, partialPhoneSearchSummaryText,
} from '../partial-phone-search.js';
import {
  findCustomersByLastFourDigits, lastFourDigitsMohalla, lastFourDigitsHtml,
} from '../last-four-digits-search.js';

const cust = (o = {}) => ({ id: '1', name: 'A One', phone: '03001234567', ...o });
const row = [{ id: '1', name: 'A One', mohalla: 'Mohalla Bani' }];

test('1 variation-selector and joining marks never split a father/alias name', () => {
  assert.equal(sanitizeFatherOrReferenceName('As\uFE0Flam Raza'), 'Aslam Raza');
  assert.equal(sanitizeFatherOrReferenceName('As\u200Dlam Ra\u200Cza'), 'Aslam Raza');
  assert.deepEqual(sanitizeSearchAliases(['Haji\uFE0F Sahab', 'Haji Sahab']), ['Haji Sahab']);
  assert.equal(romanUrduNameKey('Wase\uFE0Fem'), romanUrduNameKey('Wasim'));
});
test('2 compound placeholder father/alias is not a name, real compound stays', () => {
  assert.equal(sanitizeFatherOrReferenceName('unknown / n/a'), '');
  assert.equal(sanitizeFatherOrReferenceName('نامعلوم / unknown'), '');
  assert.deepEqual(sanitizeSearchAliases(['none - unknown', 'Haji Sahab']), ['Haji Sahab']);
  assert.equal(sanitizeFatherOrReferenceName('Aslam / Raza'), 'Aslam / Raza');
});
test('3 bracketed and variation-selector placeholder alias is dropped', () => {
  assert.deepEqual(sanitizeSearchAliases(['(unknown)', '[n/a]', 'Haji Sahab']), ['Haji Sahab']);
  assert.equal(sanitizeFatherOrReferenceName('unknown\uFE0F'), '');
});
test('4 Urdu query carrying a variation selector still finds the name', () => {
  assert.equal(fuzzyCustomerNameMatches(
    { name: 'Ahmad', nameUrdu: 'احمد' }, 'احم\uFE0F\u062F'), true);
});
test('5 fullwidth pipe and semicolon separate aliases like a comma', () => {
  assert.equal(sanitizeSearchAliases('Haji Sahab｜Corner Store').length, 2);
  assert.equal(sanitizeSearchAliases('Haji Sahab；Corner Store').length, 2);
});
test('6 throwing alias entry is skipped, real aliases kept', () => {
  const aliases = ['Haji Sahab'];
  Object.defineProperty(aliases, '1', { get() { throw new Error('x'); } });
  aliases.length = 2;
  assert.deepEqual(sanitizeSearchAliases(aliases), ['Haji Sahab']);
});
test('7 partial compound/bracket/Urdu placeholder name is never listed', () => {
  assert.equal(findCustomersByPartialPhone([cust({ name: 'unknown / n/a' })], '4567').length, 0);
  assert.equal(findCustomersByPartialPhone([cust({ name: '(unknown)' })], '4567').length, 0);
  assert.equal(findCustomersByPartialPhone([cust({ name: 'نامعلوم' })], '4567').length, 0);
});
test('8 partial zero-id row is never listed or counted', () => {
  assert.equal(findCustomersByPartialPhone([cust({ id: '000' })], '4567').length, 0);
  assert.match(partialPhoneSearchSummaryText([cust({ id: '0' })], '4567'), /^No customer/);
});
test('9 partial label and fullwidth ids dedupe (stored id unchanged)', () => {
  for (const id of ['ID: 001', 'No. 001', '＃001', '００１']) {
    assert.equal(findCustomersByPartialPhone([cust({ id }), cust()], '4567').length, 1, id);
  }
});
test('10 partial archived false with comma/variation-selector/brackets is live', () => {
  for (const archived of ['false,', 'false\uFE0F', '(false)']) {
    assert.equal(findCustomersByPartialPhone([cust({ archived })], '4567').length, 1, archived);
  }
});
test('11 partial compound live archived mark is a live record', () => {
  assert.equal(findCustomersByPartialPhone([cust({ archived: 'false / no' })], '4567').length, 1);
});
test('12 partial summary compound placeholder row is not counted', () => {
  assert.match(partialPhoneSearchSummaryText([cust({ name: 'unknown / n/a' })], '4567'),
    /^No customer/);
});
test('13 last-four compound/bracket placeholder name is neither listed nor rendered', () => {
  assert.equal(findCustomersByLastFourDigits([cust({ name: 'unknown / n/a' })], '4567').length, 0);
  assert.equal(lastFourDigitsHtml(
    [{ id: '1', name: '(unknown)', mohalla: 'Mohalla Bani' }], '4567').includes('lfd-row'), false);
});
test('14 last-four zero-id row is neither listed nor rendered', () => {
  assert.equal(findCustomersByLastFourDigits([cust({ id: '000' })], '4567').length, 0);
  assert.equal(lastFourDigitsHtml(
    [{ id: '0', name: 'A One', mohalla: 'Mohalla Bani' }], '4567').includes('lfd-row'), false);
});
test('15 last-four label/fullwidth ids dedupe and label keys find the row', () => {
  assert.equal(findCustomersByLastFourDigits([cust({ id: 'ID: 001' }), cust()], '4567').length, 1);
  assert.equal(findCustomersByLastFourDigits([cust({ id: '＃001' }), cust()], '4567').length, 1);
  assert.match(lastFourDigitsHtml(row, '4567', { 'ID: 001': 'Dues 100' }), /Dues 100/);
});
test('16 last-four archived false with comma/variation-selector is live', () => {
  assert.equal(findCustomersByLastFourDigits([cust({ archived: 'false,' })], '4567').length, 1);
  assert.equal(findCustomersByLastFourDigits([cust({ archived: 'false\uFE0F' })], '4567').length, 1);
});
test('17 last-four compound/Urdu placeholder mohalla and dues fall back', () => {
  assert.equal(lastFourDigitsMohalla({ mohalla: 'unknown / n/a', area: 'Mohalla Old' }), 'Mohalla Old');
  assert.equal(lastFourDigitsMohalla({ mohalla: 'نامعلوم', area: 'Mohalla Old' }), 'Mohalla Old');
  assert.equal(lastFourDigitsHtml(row, '4567', { 1: 'unknown / n/a' }).includes('unknown'), false);
});
test('18 last-four customer number label form is the same number', () => {
  assert.equal(findCustomersByLastFourDigits(
    [cust({ customerNumber: 'No. 5' })], '4567')[0].customerNumber, 5);
  assert.equal(findCustomersByLastFourDigits(
    [cust({ customerNumber: 'ID: 5' })], '4567')[0].customerNumber, 5);
});
test('19 last-four bracketed/variation-selector status labels still colour the row', () => {
  assert.match(lastFourDigitsHtml(row, '4567', { 1: 'Dues 100' }, { 1: ['(overdue)'] }),
    /qc-dues-overdue/);
  assert.match(lastFourDigitsHtml(row, '4567', null, { 1: ['paid-up\uFE0F'] }),
    /qc-name-paid-up/);
});
test('20 last-four throwing dues getter still renders the row', () => {
  const dues = {};
  Object.defineProperty(dues, '1', { get() { throw new Error('x'); } });
  assert.match(lastFourDigitsHtml(row, '4567', dues), /lfd-row/);
});
