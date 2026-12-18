import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validBillingAddressDate,
  normalizeBillingAddress,
  normalizeBillingAddressList,
  recordBillingAddress,
  removeBillingAddress,
  findBillingAddress,
  billingAddressesSorted,
  billingAddressesForCustomer,
  deliveryAddressFor,
  billingAddressDiffers,
  billingAddressSideBySideText,
  billingAddressText,
  billingAddressHtml,
  billingAddressCsv,
} from '../billing-address.js';
import {
  normalizeBusinessContact,
  normalizeBusinessContactList,
  findBusinessContact,
  recordBusinessContact,
  businessContactsSorted,
  businessContactsByOrganisation,
  businessContactsByRole,
  businessContactsBySearch,
  businessContactSummaryText,
  businessContactHtml,
  businessContactCsv,
} from '../business-contact.js';

// Pattern-fake data only.
const a1 = { id: 'BA-1', customer: 'Ahmed Raza', billingAddress: 'Shop 4, Main Bazaar', dateEffective: '2026-01-01', note: '' };
const c1 = { id: 'BC-1', organisation: 'Fibre Ltd', contactName: 'Ayesha Khan', role: 'Sales', phoneOrAddress: '0300-1111111', note: 'Main supplier' };

test('fix1: whitespace, tabs, newlines and NBSP collapse in address/contact text', () => {
  const clean = normalizeBillingAddress({ ...a1, customer: '  Ahmed\t\n Raza ', billingAddress: 'Shop 4,\n  Main   Bazaar' });
  assert.equal(clean.customer, 'Ahmed Raza');
  assert.equal(clean.billingAddress, 'Shop 4, Main Bazaar');
  assert.equal(normalizeBusinessContact({ ...c1, organisation: 'Fibre\n  Ltd' }).organisation, 'Fibre Ltd');
});

test('fix2: bidi/control characters stripped, zero-width-only value is empty', () => {
  assert.equal(normalizeBillingAddress({ ...a1, customer: 'Ahmed\u202E\u0007Raza' }).customer, 'AhmedRaza');
  assert.equal(normalizeBillingAddress({ ...a1, billingAddress: '\u200B\u200C' }), null);
  assert.equal(normalizeBusinessContact({ ...c1, organisation: '\u200B' }), null);
});

test('fix3: finite numeric id/customer/phone values are kept as text, not dropped', () => {
  assert.equal(normalizeBillingAddress({ ...a1, id: 123, customer: 456 }).id, '123');
  assert.equal(normalizeBusinessContact({ ...c1, phoneOrAddress: 3001111111 }).phoneOrAddress, '3001111111');
  assert.equal(normalizeBusinessContact({ ...c1, phoneOrAddress: Number.NaN }).phoneOrAddress, '');
});

test('fix4: Urdu/Arabic-digit effective date accepted and stored as ASCII', () => {
  assert.equal(validBillingAddressDate('۲۰۲۶-۰۱-۰۱'), true);
  assert.equal(validBillingAddressDate(' ٢٠٢٦-٠١-٠١ '), true);
  assert.equal(recordBillingAddress([], { ...a1, dateEffective: '۲۰۲۶-۰۱-۰۱' })[0].dateEffective, '2026-01-01');
});

test('fix5: year 0000 effective date refused', () => {
  assert.equal(validBillingAddressDate('0000-01-01'), false);
  assert.equal(recordBillingAddress([], { ...a1, dateEffective: '0000-01-01' }), null);
});

test('fix6: duplicate customer across Urdu variant, Urdu digits and extra spaces refused', () => {
  assert.equal(recordBillingAddress([{ ...a1, customer: 'علی ۱۲' }], { ...a1, id: 'BA-2', customer: 'علي 12' }), null);
  assert.equal(recordBillingAddress([a1], { ...a1, id: 'BA-2', customer: 'Ahmed  Raza' }), null);
  assert.equal(normalizeBillingAddressList([a1, { ...a1, id: 'BA-2', customer: 'AHMED RAZA' }]).length, 1);
});

test('fix7: duplicate id differing only by case refused; remove/find honour id case fold', () => {
  assert.equal(recordBillingAddress([a1], { ...a1, id: 'ba-1', customer: 'Other Person' }), null);
  assert.equal(removeBillingAddress([a1], 'ba-1').length, 0);
  assert.equal(findBusinessContact([c1], 'bc-1').id, 'BC-1');
  assert.equal(recordBusinessContact([c1], { ...c1, id: 'bc-1', contactName: 'Other' }).length, 1);
});

test('fix8: find/delivery match customer across Urdu letter variants', () => {
  const list = [{ ...a1, customer: 'علی' }];
  assert.equal(findBillingAddress(list, 'علي').id, 'BA-1');
  assert.equal(deliveryAddressFor(list, 'علي', 'Service 1'), 'Shop 4, Main Bazaar');
});

test('fix9: differs check ignores punctuation, case and Urdu digits', () => {
  assert.equal(billingAddressDiffers('House ۱۲, Street 3', 'house 12 street 3'), false);
  assert.equal(billingAddressDiffers('House 12, Street 3', 'House 12 Street 3'), false);
  assert.equal(billingAddressDiffers('Shop 4', 'House 1'), true);
});

test('fix10: record text/side-by-side never crash or print undefined on null/partial', () => {
  assert.equal(billingAddressText(null), '');
  assert.equal(billingAddressText({ customer: 'X' }), '');
  assert.match(billingAddressSideBySideText('H1', { billingAddress: 'S1' }), /none set/);
  assert.doesNotMatch(billingAddressSideBySideText('H1', null), /undefined/);
});

test('fix11: HTML escaping covers single quote as well as angle brackets', () => {
  const html = billingAddressHtml([{ ...a1, customer: "O'Brien <b>" }]);
  assert.match(html, /O&#39;Brien &lt;b&gt;/);
  assert.match(businessContactHtml({ ...c1, note: "it's <x>" }), /it&#39;s &lt;x&gt;/);
});

test('fix12: billing-address CSV neutralises spreadsheet formulas', () => {
  const csv = billingAddressCsv([{ ...a1, customer: '=2+5', note: '@SUM(A1)' }]);
  assert.match(csv, /,'=2\+5,/);
  assert.match(csv, /,'@SUM\(A1\)/);
});

test('fix13: business-contact CSV neutralises formulas incl. tab-prefixed', () => {
  const csv = businessContactCsv([{ ...c1, organisation: '@SUM(A1)', contactName: '+cmd', role: '-x', note: '\t=evil' }]);
  assert.match(csv, /,'@SUM\(A1\),'\+cmd,'-x,/);
  assert.match(csv, /,'=evil/);
});

test('fix14: customer filter is multiword any-order and folded', () => {
  assert.equal(billingAddressesForCustomer([a1], 'Raza Ahmed').length, 1);
  assert.equal(billingAddressesForCustomer([{ ...a1, customer: 'علی رضا' }], 'رضا علي').length, 1);
  assert.equal(billingAddressesForCustomer([a1], 'Raza Noor').length, 0);
});

test('fix15: contact search reaches phone and note, phone-format insensitive', () => {
  assert.equal(businessContactsBySearch([c1], '1111111').length, 1);
  assert.equal(businessContactsBySearch([c1], '+92 300 1111111').length, 1);
  assert.equal(businessContactsBySearch([c1], 'supplier').length, 1);
  assert.equal(businessContactsBySearch([c1], '۰۳۰۰۱۱۱۱۱۱۱').length, 1);
});

test('fix16: contact search is multiword any-order across fields', () => {
  assert.equal(businessContactsBySearch([c1], 'Khan Ayesha').length, 1);
  assert.equal(businessContactsBySearch([c1], 'Sales Fibre').length, 1);
  assert.equal(businessContactsBySearch([c1], 'Khan Noor').length, 0);
});

test('fix17: duplicate business contact (same org+name, +92 vs 0 phone) refused', () => {
  assert.equal(recordBusinessContact([c1], { ...c1, id: 'BC-2', phoneOrAddress: '+92 300 1111111' }).length, 1);
  assert.equal(normalizeBusinessContactList([c1, { ...c1, id: 'BC-2' }]).length, 1);
  assert.equal(recordBusinessContact([c1], { ...c1, id: 'BC-2', contactName: 'Other Person' }).length, 2);
});

test('fix18: summary organisation count folds spacing/case variants', () => {
  const list = [c1, { ...c1, id: 'BC-2', contactName: 'Other Person', organisation: 'Fibre  Ltd', phoneOrAddress: '0300-2222222' }];
  assert.equal(businessContactSummaryText(list), '2 business contacts across 1 organisation.');
});

test('fix19: sorting is natural-numeric (House 2 before House 10)', () => {
  const sorted = billingAddressesSorted([
    { ...a1, id: 'BA-10', customer: 'House 10' },
    { ...a1, id: 'BA-2', customer: 'House 2' },
  ]);
  assert.deepEqual(sorted.map((x) => x.customer), ['House 2', 'House 10']);
  const contacts = businessContactsSorted([
    { ...c1, id: 'BC-10', organisation: 'Shop 10' },
    { ...c1, id: 'BC-2', organisation: 'Shop 2', contactName: 'Other' },
  ]);
  assert.deepEqual(contacts.map((x) => x.organisation), ['Shop 2', 'Shop 10']);
});

test('fix20: organisation/role filters fold Urdu variants and multiword', () => {
  const list = [{ ...c1, organisation: 'علی فائبر', role: 'سیلز ٹیم' }];
  assert.equal(businessContactsByOrganisation(list, 'علي').length, 1);
  assert.equal(businessContactsByOrganisation(list, 'فائبر علی').length, 1);
  assert.equal(businessContactsByRole(list, 'ٹیم سیلز').length, 1);
});
