// Batch24 Customers slot (2026-12-30): same-name ZWNJ badge,
// display-name Urdu sort with the ur-PK collator, and the shared
// Urdu-fold search on the Customers list (QC/Due parity).
// Pattern-fake only — no real customer data, no export passwords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeCustomerNameKey, buildSameNameIndex, sameNameBadgeHtml,
} from '../name-disambiguator.js';
import {
  customerMatchesSearchField, searchFieldsMatchQuery,
  filterCustomersBySearchField,
} from '../customer-search-filter.js';
import { sortCustomerRoster } from '../form-validation.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ZWNJ = '\u200c';
const ZWJ = '\u200d';

// ---------- 1. Same-name ZWNJ badge ----------
test('Batch24 CUST1: ZWNJ spelling badges against joined and spaced spellings', () => {
  const zwnj = `علی${ZWNJ}رضا`;
  // The primary key is the joined form: ZWNJ is intra-word glue.
  assert.equal(normalizeCustomerNameKey(zwnj), normalizeCustomerNameKey('علیرضا'));
  assert.equal(normalizeCustomerNameKey(`Ali${ZWNJ}Khan`), 'alikhan');
  assert.equal(normalizeCustomerNameKey(`Ali${ZWJ}Khan`), 'alikhan');
  // ZWSP stays a word boundary (existing forge-mark rule).
  assert.equal(normalizeCustomerNameKey('Ali\u200bKhan'), 'ali khan');

  const pair = (a, b) => buildSameNameIndex([
    { id: 'a', customerNumber: 1, name: a },
    { id: 'b', customerNumber: 2, name: b },
  ]);
  // Money risk closed: the ZWNJ record is a namesake of BOTH
  // the joined and the spaced spelling, in Urdu and Roman.
  assert.deepEqual([...pair(zwnj, 'علیرضا').keys()].sort(), ['a', 'b']);
  assert.deepEqual([...pair(zwnj, 'علی رضا').keys()].sort(), ['a', 'b']);
  assert.deepEqual([...pair(`Ali${ZWNJ}Khan`, 'AliKhan').keys()].sort(), ['a', 'b']);
  assert.deepEqual([...pair(`Ali${ZWNJ}Khan`, 'Ali Khan').keys()].sort(), ['a', 'b']);
  // No new collision invented between the plain spellings.
  assert.equal(pair('علیرضا', 'علی رضا').size, 0);
  assert.equal(pair('AliKhan', 'Ali Khan').size, 0);
  // A unique ZWNJ name still renders no badge.
  assert.equal(pair(zwnj, 'بلال احمد').size, 0);

  // Three spellings of one name: the ZWNJ record shares with
  // both others; each plain spelling shares only with it.
  const trio = buildSameNameIndex([
    { id: 'a', customerNumber: 1, name: zwnj },
    { id: 'b', customerNumber: 2, name: 'علیرضا' },
    { id: 'c', customerNumber: 3, name: 'علی رضا' },
  ]);
  assert.equal(trio.get('a').sharedWith, 2);
  assert.equal(trio.get('b').sharedWith, 1);
  assert.equal(trio.get('c').sharedWith, 1);

  // The badge itself renders on both records (existing label,
  // zone and #ID segments unchanged).
  const state = {
    customers: [
      { id: 'a', customerNumber: 1, name: zwnj, mohalla: 'Bani' },
      { id: 'b', customerNumber: 2, name: 'علیرضا', mohalla: 'Bani' },
    ],
  };
  assert.match(sameNameBadgeHtml(state, state.customers[0]), /same-name-badge/);
  assert.match(sameNameBadgeHtml(state, state.customers[0]), /#1/);
  assert.match(sameNameBadgeHtml(state, state.customers[1]), /#2/);
});

// ---------- 2. Display-name Urdu sort (ur-PK collator) ----------
test('Batch24 CUST2: Urdu mode sorts by the shown Urdu name, ur-PK order', () => {
  // Roman names run opposite to the Urdu display names, so a
  // Roman-key sort (the old behaviour) gives the reverse order.
  const rows = [
    { id: 'a', customerNumber: 1, name: 'Zahid', nameUrdu: 'احمد' },
    { id: 'b', customerNumber: 2, name: 'Ahmad', nameUrdu: 'زاہد' },
    { id: 'c', customerNumber: 3, name: 'Bilal', nameUrdu: 'بلال' },
  ];
  assert.deepEqual(
    sortCustomerRoster(rows, { sortBy: 'name-asc', lang: 'ur' }).map((r) => r.customerNumber),
    [1, 3, 2], 'احمد، بلال، زاہد — display order, not Roman');
  assert.deepEqual(
    sortCustomerRoster(rows, { sortBy: 'name-desc', lang: 'ur-PK' }).map((r) => r.customerNumber),
    [2, 3, 1]);
  // English mode keeps the Roman order exactly as before.
  assert.deepEqual(
    sortCustomerRoster(rows, { sortBy: 'name-asc', lang: 'en' }).map((r) => r.customerNumber),
    [2, 3, 1], 'Ahmad, Bilal, Zahid');
  // No nameUrdu override: Urdu mode sorts by the transliterated
  // display name the card shows.
  const plain = [
    { id: 'a', customerNumber: 1, name: 'Zahid' },
    { id: 'b', customerNumber: 2, name: 'Ahmad' },
    { id: 'c', customerNumber: 3, name: 'Bilal' },
  ];
  assert.deepEqual(
    sortCustomerRoster(plain, { sortBy: 'name-asc', lang: 'ur' }).map((r) => r.customerNumber),
    [2, 3, 1], 'احمد، بلال، زاہد via transliteration');
  // Hum-naam tie-break stays customer-number ascending in both
  // directions (Batch17), and numbered names read naturally.
  const ties = [
    { id: 'b', customerNumber: 105, name: 'Same Name', nameUrdu: 'ایک نام' },
    { id: 'a', customerNumber: 103, name: 'Same Name', nameUrdu: 'ایک نام' },
  ];
  assert.deepEqual(
    sortCustomerRoster(ties, { sortBy: 'name-asc', lang: 'ur' }).map((r) => r.customerNumber),
    [103, 105]);
  assert.deepEqual(
    sortCustomerRoster(ties, { sortBy: 'name-desc', lang: 'ur' }).map((r) => r.customerNumber),
    [103, 105]);
  assert.deepEqual(
    sortCustomerRoster(
      [{ id: 'x', customerNumber: 10, name: 'Ali 10' },
        { id: 'y', customerNumber: 2, name: 'Ali 2' }],
      { sortBy: 'name-asc', lang: 'en' }).map((r) => r.customerNumber),
    [2, 10]);
  // A damaged (non-string) name sorts as blank, never crashes
  // and never stringifies into "[object Object]".
  assert.deepEqual(
    sortCustomerRoster(
      [{ id: 'd', customerNumber: 5, name: { x: 1 } },
        { id: 'e', customerNumber: 6, name: 'Ali' }],
      { sortBy: 'name-asc', lang: 'ur' }).map((r) => r.customerNumber),
    [5, 6]);
  // Source pin: display name + explicit ur-PK collator.
  const formValidation = read('form-validation.js');
  assert.ok(formValidation.includes("new Intl.Collator(urduSort ? 'ur-PK' : 'en'"),
    'ur-PK collator in the roster name sort');
  assert.ok(formValidation.includes('displayCustomerName(customer, sortLang)'),
    'sort key is the display name');
});

// ---------- 3. Shared Urdu-fold search (QC/Due parity) ----------
test('Batch24 CUST3: Customers name search folds Urdu like QC/Due', () => {
  const asif = { id: 'c1', customerNumber: 1, name: 'Asifullah', nameUrdu: 'آصف اللہ' };
  // Alef-variant + Arabic-heh query finds the Urdu record —
  // the shared fold now matches the same-name badge fold.
  for (const q of ['اصف الله', 'اصف', 'الله', 'آصف اللہ']) {
    assert.equal(customerMatchesSearchField(asif, 'name', q), true, q);
    assert.equal(searchFieldsMatchQuery([asif.name, asif.nameUrdu], q), true, `shared ${q}`);
  }
  // Alef maksura (ى) and Urdu yeh (ی) are one letter here too.
  const mustafa = { id: 'c2', customerNumber: 2, nameUrdu: 'مصطفى رضا' };
  assert.equal(customerMatchesSearchField(mustafa, 'name', 'مصطفی'), true);
  // Transliteration parity: an Urdu query finds a Roman-only
  // record, and a Roman query finds an Urdu-only record —
  // exactly what searchFieldsMatchQuery already did on QC/Due.
  const fatima = { id: 'c3', customerNumber: 3, name: 'Fatima Zahra' };
  assert.equal(customerMatchesSearchField(fatima, 'name', 'فاطمہ'), true);
  assert.equal(customerMatchesSearchField(fatima, 'name', 'فاطمة'), true);
  const urduOnly = { id: 'c4', customerNumber: 4, nameUrdu: 'علی رضا' };
  assert.equal(customerMatchesSearchField(urduOnly, 'name', 'ali raza'), true);
  // The landlord/guarantor name folds the same way (SISP-143).
  const tenant = { id: 'c5', customerNumber: 5, name: 'Pattern Tenant', landlordOrGuarantorName: 'آصف' };
  assert.equal(customerMatchesSearchField(tenant, 'name', 'اصف'), true);
  // List filter reads the same rule; no false positives, and a
  // placeholder query still matches nobody.
  assert.deepEqual(
    filterCustomersBySearchField([asif, fatima, urduOnly], 'name', 'اصف').map((c) => c.id),
    ['c1']);
  assert.equal(customerMatchesSearchField(fatima, 'name', 'zainab'), false);
  assert.equal(customerMatchesSearchField(fatima, 'name', 'unknown'), false);
  // Other fields are untouched by the name-branch widening.
  assert.equal(customerMatchesSearchField(fatima, 'mobile', 'فاطمہ'), false);
  assert.equal(customerMatchesSearchField(
    { ...fatima, phone: '03000000000' }, 'mobile', '03000000000'), true);
  assert.equal(customerMatchesSearchField(fatima, 'userid', '#3'), true);
  assert.equal(customerMatchesSearchField(fatima, 'userid', '#4'), false);
});
