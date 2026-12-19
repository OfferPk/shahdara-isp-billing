import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validDuplicationCheckDay,
  normalizeDuplicationPair,
  normalizeDuplicationPairList,
  normalizeDuplicationCheck,
  normalizeDuplicationCheckList,
  findDuplicationCheck,
  decideDuplicationPair,
  findSuspectedDuplicatePairs,
  duplicationCheckCsv,
} from '../duplication-check.js';
import {
  normalizeGreetingDate,
  normalizeGreetingDateList,
  findGreetingDate,
  removeGreetingDate,
  greetingAllHtml,
  greetingCsv,
} from '../greeting-date.js';
import { zonesUnderArea } from '../zone-suggestions.js';

// Add Customer duplication/zone/greeting JS batch — pattern-fake data only.
const ZW = '\u200B';
const RLO = '\u202E';
const check = (over = {}) => ({
  id: 'CHK-1', dateChecked: '2026-12-01', checkedBy: 'Operator A', recordType: 'customer', pairs: [], ...over,
});
const greet = (over = {}) => ({
  id: 'G1', customer: 'Ahmed Raza', kind: 'birthday', date: '1990-05-01', ...over,
});

test('1 duplication: year 0000 / pre-1900 check date refused', () => {
  assert.equal(validDuplicationCheckDay('0000-01-01'), false);
  assert.equal(normalizeDuplicationCheck(check({ dateChecked: '1899-12-31' })), null);
});

test('2 duplication: Urdu-digit check date folds to ASCII canonical', () => {
  assert.equal(validDuplicationCheckDay('۲۰۲۶-۱۲-۱۹'), true);
  assert.equal(normalizeDuplicationCheck(check({ dateChecked: '۲۰۲۶-۱۲-۱۹' })).dateChecked, '2026-12-19');
});

test('3 duplication: check/pair ids dedupe and look up case/ZW-insensitively', () => {
  assert.equal(normalizeDuplicationCheckList([check(), check({ id: 'chk-1' + ZW })]).length, 1);
  assert.equal(normalizeDuplicationPairList([
    { id: 'P1', recordA: 'A', recordB: 'B', matchingFields: ['phone'] },
    { id: 'p1', recordA: 'A', recordB: 'C', matchingFields: ['phone'] },
  ]).length, 1);
  assert.equal(findDuplicationCheck([check()], ' chk-1 ').id, 'CHK-1');
});

test('4 duplication: pair of the same record under a case variant refused', () => {
  assert.equal(normalizeDuplicationPair({ id: 'P1', recordA: 'C-1', recordB: 'c-1', matchingFields: ['phone'] }), null);
});

test('5 duplication: placeholder id/checker/record/matching-field refused', () => {
  assert.equal(normalizeDuplicationCheck(check({ id: 'Not set' })), null);
  assert.equal(normalizeDuplicationCheck(check({ checkedBy: 'Not set' })), null);
  assert.equal(normalizeDuplicationPair({ id: 'P1', recordA: 'Not set', recordB: 'B', matchingFields: ['phone'] }), null);
  assert.equal(normalizeDuplicationPair({ id: 'P1', recordA: 'A', recordB: 'B', matchingFields: ['not set'] }), null);
});

test('6 duplication: unknown decision leaves the pair exactly as it was', () => {
  const list = [check({ pairs: [{ id: 'P1', recordA: 'A', recordB: 'B', matchingFields: ['phone'], decision: 'confirmed', reason: 'same', decidedBy: 'Operator A' }] })];
  const out = decideDuplicationPair(list, 'CHK-1', 'P1', 'bogus', '', '');
  assert.equal(out[0].pairs[0].decision, 'confirmed');
  assert.equal(out[0].pairs[0].reason, 'same');
});

test('7 duplication: bidi/ZW stripped from stored text', () => {
  const clean = normalizeDuplicationCheck(check({ checkedBy: 'Operator' + RLO + ' A' + ZW }));
  assert.equal(clean.checkedBy, 'Operator A');
});

test('8 duplication: +92 and 03 phone spellings suspect the same pair', () => {
  const found = findSuspectedDuplicatePairs([
    { id: 'A', name: 'Ahmed Raza', phone: '0300-1112223' },
    { id: 'B', name: 'Bilal Khan', phone: '+92 300 1112223' },
  ]);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].matchingFields, ['phone']);
});

test('9 duplication: Urdu-digit phone matches its ASCII spelling', () => {
  const found = findSuspectedDuplicatePairs([
    { id: 'A', name: 'Ahmed Raza', phone: '۰۳۰۰۱۱۱۲۲۲۳' },
    { id: 'B', name: 'Bilal Khan', phone: '03001112223' },
  ]);
  assert.equal(found.length, 1);
});

test('10 duplication: placeholder/short phones never suspect a pair', () => {
  assert.deepEqual(findSuspectedDuplicatePairs([
    { id: 'A', name: 'Ahmed Raza', phone: '0000000' },
    { id: 'B', name: 'Bilal Khan', phone: '0000000' },
    { id: 'C', name: 'Chaudhry Din', phone: '123' },
    { id: 'E', name: 'Din Muhammad', phone: '123' },
  ]), []);
});

test('11 duplication: archived/deleted records are never suspected', () => {
  assert.deepEqual(findSuspectedDuplicatePairs([
    { id: 'A', name: 'Ahmed Raza', phone: '03001112223', archived: true },
    { id: 'B', name: 'Ahmed Raza', phone: '03001112223' },
    { id: 'C', name: 'Ahmed Raza', phone: '03001112223', deleted: 'yes' },
  ]), []);
});

test('12 duplication: name punctuation/spacing variants match with a second field', () => {
  const found = findSuspectedDuplicatePairs([
    { id: 'A', name: 'Ahmed-Raza', phone: '03001112223', mohalla: 'Bani' },
    { id: 'B', name: 'ahmed  raza', phone: '03009998887', mohalla: 'bani' },
  ], ['name', 'mohalla']);
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].matchingFields, ['name', 'mohalla']);
});

test('13 duplication: CSV formula cells are neutralised', () => {
  const csv = duplicationCheckCsv([check({
    checkedBy: '=cmd',
    pairs: [{ id: 'P1', recordA: 'A', recordB: 'B', matchingFields: ['phone'], decision: 'dismissed', reason: '+cmd', decidedBy: '-op' }],
  })]);
  assert.match(csv, /'=cmd/);
  assert.match(csv, /'\+cmd/);
  assert.match(csv, /'-op/);
});

test('14 greeting: year 0000 refused, Urdu-digit date folds canonical', () => {
  assert.equal(normalizeGreetingDate(greet({ date: '0000-05-01' })), null);
  assert.equal(normalizeGreetingDate(greet({ date: '۱۹۹۰-۰۵-۰۱' })).date, '1990-05-01');
});

test('15 greeting: sentYear only a real 4-digit year (bool/hex/array/0 refused)', () => {
  assert.equal(normalizeGreetingDate(greet({ sentYear: true })), null);
  assert.equal(normalizeGreetingDate(greet({ sentYear: '0x7e9' })), null);
  assert.equal(normalizeGreetingDate(greet({ sentYear: [] })), null);
  assert.equal(normalizeGreetingDate(greet({ sentYear: 0 })), null);
  assert.equal(normalizeGreetingDate(greet({ sentYear: '۲۰۲۶' })).sentYear, 2026);
});

test('16 greeting: id/customer variants dedupe; find/remove trim+case-insensitive', () => {
  assert.equal(normalizeGreetingDateList([greet(), greet({ id: 'g1', customer: 'Bilal Khan' })]).length, 1);
  assert.equal(normalizeGreetingDateList([
    greet({ customer: 'Ahmed  Raza' }),
    greet({ id: 'G2', customer: 'ahmed raza' }),
  ]).length, 1);
  assert.equal(findGreetingDate([greet()], ' g1 ').id, 'G1');
  assert.equal(removeGreetingDate([greet()], 'g1').length, 0);
});

test('17 greeting: placeholder customer refused and bidi stripped', () => {
  assert.equal(normalizeGreetingDate(greet({ customer: 'Not set' + RLO })), null);
  assert.equal(normalizeGreetingDate(greet({ customer: 'Ahmed' + RLO + ' Raza' })).customer, 'Ahmed Raza');
});

test('18 greeting: HTML single-quote escaped and CSV formula neutralised', () => {
  const html = greetingAllHtml([greet({ customer: "O'Brien", draft: "it's <b>" })]);
  assert.match(html, /O&#39;Brien/);
  assert.match(html, /it&#39;s &lt;b&gt;/);
  assert.match(greetingCsv([greet({ customer: '=cmd', draft: '+x' })]), /'=cmd/);
});

test('19 zone: case/spacing variants collapse to the first spelling', () => {
  assert.deepEqual(zonesUnderArea([
    { mohalla: 'BANI', zone: 'Side A' },
    { mohalla: 'BANI', zone: 'side a' },
    { mohalla: 'BANI', zone: 'Side  A' },
    { mohalla: 'BANI', zone: 'East' },
  ], 'BANI'), ['East', 'Side A']);
});

test('20 zone: placeholder/deleted excluded, bidi stripped, case-insensitive sort', () => {
  assert.deepEqual(zonesUnderArea([
    { mohalla: 'BANI', zone: 'Not set' },
    { mohalla: 'BANI', zone: '-' },
    { mohalla: 'BANI', zone: 'Old Zone', deleted: true },
    { mohalla: 'BANI', zone: 'west' },
    { mohalla: 'BANI', zone: 'East' + ZW },
    { mohalla: 'BANI', zone: RLO + 'apple' },
  ], 'BANI'), ['apple', 'East', 'west']);
});
