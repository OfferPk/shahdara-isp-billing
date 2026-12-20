// Add Customer duplication/zone/greeting re-audit JS batch — pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDuplicationPair, normalizeDuplicationPairList, normalizeDuplicationCheck,
  normalizeDuplicationCheckList, findDuplicationCheck, decideDuplicationPair,
  findSuspectedDuplicatePairs, foldDuplicationCheckRecordType,
} from '../duplication-check.js';
import { zonesUnderArea } from '../zone-suggestions.js';
import {
  normalizeGreetingDate, normalizeGreetingDateList, findGreetingDate,
  removeGreetingDate, greetingForCustomer, greetingCustomers, greetingDraft,
} from '../greeting-date.js';

const pair = (over = {}) => ({
  id: 'DP-1', recordA: 'C-1', recordB: 'C-2', matchingFields: ['phone'], decision: 'open', ...over,
});
const check = (over = {}) => ({
  id: 'DC-1', dateChecked: '2026-11-01', checkedBy: 'Pattern Fake',
  recordType: 'customer', pairs: [pair()], ...over,
});
const cust = (over = {}) => ({ zone: 'Side 1', mohalla: 'Bani', ...over });
const greet = (over = {}) => ({
  id: 'GD-1', customer: 'Pattern Fake', kind: 'birthday', date: '2020-11-05', ...over,
});
const getterRow = (key = 'id') => Object.defineProperty({}, key, { get() { throw new Error('boom'); } });

test('1 duplication getter-throw check/pair/record refused, others survive', () => {
  assert.equal(normalizeDuplicationCheckList([check(), getterRow(), check({ id: 'DC-2' })]).length, 2);
  assert.equal(normalizeDuplicationPairList([pair(), getterRow()]).length, 1);
  assert.equal(findSuspectedDuplicatePairs([
    { id: 'C-1', phone: '03001234567' }, getterRow(), { id: 'C-2', phone: '03001234567' },
  ]).length, 1);
});
test('2 duplication widened placeholders refused', () => {
  assert.equal(normalizeDuplicationCheck(check({ checkedBy: 'ｕｎｋｎｏｗｎ' })), null);
  assert.equal(normalizeDuplicationCheck(check({ checkedBy: 'نامعلوم' })), null);
  assert.equal(normalizeDuplicationPair(pair({ recordA: 'unknown.' })), null);
  assert.equal(normalizeDuplicationPair(pair({ matchingFields: ['not_set'] })), null);
  assert.equal(normalizeDuplicationPair(pair({ decision: 'dismissed', reason: '—' })), null);
});
test('3 duplication control and ANSI characters stripped', () => {
  const clean = normalizeDuplicationCheck(check({
    checkedBy: 'Pattern\u0007Fake',
    pairs: [pair({ decision: 'dismissed', reason: 'ok\u001b[31m fine', decidedBy: 'A\u0001B' })],
  }));
  assert.equal(clean.checkedBy, 'Pattern Fake');
  assert.equal(clean.pairs[0].reason, 'ok fine');
  assert.equal(clean.pairs[0].decidedBy, 'A B');
});
test('4 duplication id spellings are one id', () => {
  assert.equal(normalizeDuplicationCheckList([check(), check({ id: 'DC ０１', checkedBy: 'X' })]).length, 1);
  assert.equal(findDuplicationCheck([check()], 'dc_1')?.id, 'DC-1');
  assert.equal(normalizeDuplicationPair(pair({ recordA: 'C-01', recordB: 'C 1' })), null);
});
test('5 duplication gone variants are never suspected', () => {
  const base = { id: 'C-1', phone: '03001234567' };
  const other = { id: 'C-2', phone: '03001234567' };
  assert.equal(findSuspectedDuplicatePairs([{ ...base, archived: 'on' }, other]).length, 0);
  assert.equal(findSuspectedDuplicatePairs([{ ...base, status: 'archived.' }, other]).length, 0);
  assert.equal(findSuspectedDuplicatePairs([{ ...base, deleted: 'yes.' }, other]).length, 0);
});
test('6 duplication type and decision spellings fold', () => {
  assert.equal(foldDuplicationCheckRecordType('Ｃｕｓｔｏｍｅｒ.'), 'customer');
  assert.equal(normalizeDuplicationPair(pair({ decision: 'Dismissed.', reason: 'same house' }))?.decision, 'dismissed');
  assert.equal(decideDuplicationPair([check()], 'DC-1', 'DP-1', 'DISMISSED.', 'same house', 'Pattern')[0].pairs[0].decision, 'dismissed');
});
test('7 duplication field list spellings', () => {
  assert.deepEqual(normalizeDuplicationPair(pair({ matchingFields: ['phone; name'] })).matchingFields, ['name', 'phone']);
  assert.equal(findSuspectedDuplicatePairs([
    { id: 'C-1', phone: '０３００１２３４５６７' }, { id: 'C-2', phone: '03001234567' },
  ], ['Phone.']).length, 1);
});
test('8 zone getter-throw row skipped, others survive', () => {
  assert.deepEqual(
    zonesUnderArea([cust(), getterRow('zone'), cust({ zone: 'Side 2' })], 'Bani'),
    ['Side 1', 'Side 2'],
  );
});
test('9 zone widened placeholders excluded', () => {
  assert.deepEqual(zonesUnderArea([
    cust({ zone: 'ｕｎｋｎｏｗｎ' }), cust({ zone: 'نامعلوم' }), cust({ zone: 'not_set' }),
    cust({ zone: '—' }), cust({ zone: 'unknown.' }), cust(),
  ], 'Bani'), ['Side 1']);
});
test('10 zone control and ANSI characters stripped', () => {
  assert.deepEqual(
    zonesUnderArea([cust({ zone: 'Side\u00071' }), cust({ zone: 'Side\u001b[31m 2' })], 'Bani'),
    ['Side 1', 'Side 2'],
  );
});
test('11 zone spelling variants collapse to the first spelling', () => {
  assert.deepEqual(zonesUnderArea([
    cust({ zone: 'Side-01' }), cust({ zone: 'SIDE 1' }),
    cust({ zone: 'side_۰۱' }), cust({ zone: 'Ｓｉｄｅ ２' }),
  ], 'Bani'), ['Side-01', 'Side 2']);
});
test('12 zone gone variants excluded', () => {
  assert.deepEqual(zonesUnderArea([
    cust({ zone: 'Side 9', archived: 'on' }), cust({ zone: 'Side 8', status: 'archived.' }),
    cust({ zone: 'Side 7', deleted: 'yes.' }), cust(),
  ], 'Bani'), ['Side 1']);
});
test('13 zone suggestions sort numeric-aware', () => {
  assert.deepEqual(
    zonesUnderArea([cust({ zone: 'Side 10' }), cust({ zone: 'Side 2' }), cust({ zone: 'Side 1' })], 'Bani'),
    ['Side 1', 'Side 2', 'Side 10'],
  );
});
test('14 greeting getter-throw row refused, others survive', () => {
  assert.equal(normalizeGreetingDateList([greet(), getterRow(), greet({ id: 'GD-2', customer: 'Other Fake' })]).length, 2);
});
test('15 greeting widened placeholders refused', () => {
  assert.equal(normalizeGreetingDate(greet({ customer: 'نامعلوم' })), null);
  assert.equal(normalizeGreetingDate(greet({ customer: 'ｕｎｋｎｏｗｎ' })), null);
  assert.equal(normalizeGreetingDate(greet({ id: '—' })), null);
  assert.equal(normalizeGreetingDate(greet({ customer: 'unknown.' })), null);
});
test('16 greeting control and ANSI characters stripped', () => {
  const clean = normalizeGreetingDate(greet({ customer: 'Pattern\u0007Fake', draft: 'ok\u001b[31m fine' }));
  assert.equal(clean.customer, 'Pattern Fake');
  assert.equal(clean.draft, 'ok fine');
});
test('17 greeting id spellings are one id', () => {
  assert.equal(normalizeGreetingDateList([greet(), greet({ id: 'GD ０１', customer: 'Other Fake' })]).length, 1);
  assert.equal(findGreetingDate([greet()], 'gd_1')?.id, 'GD-1');
  assert.equal(removeGreetingDate([greet()], 'GD 01').length, 0);
});
test('18 greeting customer identity variants are one customer', () => {
  assert.equal(normalizeGreetingDateList([greet(), greet({ id: 'GD-2', customer: 'Pattern-Fake' })]).length, 1);
  assert.equal(greetingForCustomer([greet()], 'pattern  fake.').length, 1);
  assert.deepEqual(
    greetingCustomers([greet(), greet({ id: 'GD-2', customer: 'PATTERN FAKE', kind: 'anniversary' })]),
    ['Pattern Fake'],
  );
});
test('19 greeting kind and language spellings fold', () => {
  assert.equal(normalizeGreetingDate(greet({ kind: 'Ｂｉｒｔｈｄａｙ.' }))?.kind, 'birthday');
  assert.match(greetingDraft(greet(), 'Urdu.'), /سالگرہ/);
});
test('20 greeting fullwidth date and sentYear fold, placeholder sent fields dropped', () => {
  const clean = normalizeGreetingDate(greet({
    date: '２０２０-１１-０５', sentYear: '２０２６', sentDate: 'unknown', draft: 'not_set',
  }));
  assert.equal(clean.date, '2020-11-05');
  assert.equal(clean.sentYear, 2026);
  assert.equal(clean.sentDate, '');
  assert.equal(clean.draft, '');
});
