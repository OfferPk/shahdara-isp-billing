import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRetentionReview, normalizeRetentionReviewSections, normalizeRetentionReviewFindings, normalizeRetentionReviewList, validRetentionReviewDay } from '../retention-review.js';
import { normalizeRetentionRule, normalizeRetentionRuleList, findRetentionRule, findRuleForKind, removeRetentionRule, overdueRetentionRules, retentionRuleCsv } from '../retention-policy.js';
import { openSuspensionFor, suspendedWarningLineText } from '../suspended-warning.js';

const review = (o = {}) => ({ id: 'RR-1', reviewDate: '2026-11-01', reviewer: 'Fake Reviewer', sectionsChecked: ['Records'], findings: [], followUpNote: '', nextReviewDate: '2026-12-01', ...o });
const rule = (o = {}) => ({ id: 'RP-1', kind: 'Bills', keepPeriod: '7 years', archiveAction: 'Archive', reviewDate: '2027-01-15', note: 'Owner review', ...o });

test('1 review placeholder variants (fullwidth/tatweel/punct) are refused', () => {
  assert.equal(normalizeRetentionReview(review({ reviewer: 'Ｎ／Ａ' })), null);
  assert.equal(normalizeRetentionReview(review({ sectionsChecked: ['nـ/a'] })), null);
  assert.equal(normalizeRetentionReview(review({ id: 'unknown.' })), null);
});
test('2 review absurd years are refused', () => {
  assert.equal(validRetentionReviewDay('9999-01-01'), false);
  assert.equal(validRetentionReviewDay('1899-12-31'), false);
  assert.equal(normalizeRetentionReview(review({ reviewDate: '9999-01-01' })), null);
});
test('3 numeric reviewer/section/finding are refused, not read as text', () => {
  assert.equal(normalizeRetentionReview(review({ reviewer: 123 })), null);
  assert.equal(normalizeRetentionReview(review({ sectionsChecked: [123] })), null);
  assert.equal(normalizeRetentionReviewFindings([{ section: 'Records', finding: 123, followUpDate: '2026-11-20' }]).length, 0);
});
test('4 sections split on semicolon/Urdu comma and dedupe punctuation variants', () => {
  assert.deepEqual(normalizeRetentionReviewSections('Records; Bills، records.'), ['Records', 'Bills']);
});
test('5 duplicate finding punctuation/tatweel variants count once', () => {
  assert.equal(normalizeRetentionReviewFindings([
    { section: 'Records', finding: 'Check bills', followUpDate: '2026-11-20' },
    { section: 'records.', finding: 'checkـ bills!', followUpDate: '2026-11-20' },
  ]).length, 1);
});
test('6 review throwing getter row is skipped, good row kept', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeRetentionReviewList([bad, review()]).length, 1);
});
test('7 review float/unsafe numeric id refused, integer id kept', () => {
  assert.equal(normalizeRetentionReview(review({ id: 1.5 })), null);
  assert.equal(normalizeRetentionReview(review({ id: 1e21 })), null);
  assert.equal(normalizeRetentionReview(review({ id: 9 })).id, '9');
});
test('8 policy placeholder variants refused, placeholder note empty', () => {
  assert.equal(normalizeRetentionRule(rule({ kind: 'Ｎ／Ａ' })), null);
  assert.equal(normalizeRetentionRule(rule({ keepPeriod: 'nـ/a' })), null);
  assert.equal(normalizeRetentionRule(rule({ note: 'unknown.' })).note, '');
});
test('9 policy kind canonical duplicate and variant lookup', () => {
  assert.equal(normalizeRetentionRuleList([rule({ kind: 'Bill Records' }), rule({ id: 'RP-2', kind: 'bill-records.' })]).length, 1);
  assert.equal(findRuleForKind([rule({ kind: 'Bill Records' })], 'bill_records').id, 'RP-1');
});
test('10 policy id canonical duplicate/find/remove, stored id unchanged', () => {
  assert.equal(normalizeRetentionRuleList([rule({ id: 'RP-001' }), rule({ id: 'rp 1', kind: 'Payments' })]).length, 1);
  assert.equal(findRetentionRule([rule({ id: 'RP-001' })], 'rp_1').id, 'RP-001');
  assert.equal(removeRetentionRule([rule({ id: 'RP-001' })], 'rp 1').length, 0);
});
test('11 policy numeric id counts, float refused', () => {
  assert.equal(normalizeRetentionRule(rule({ id: 7 })).id, '7');
  assert.equal(normalizeRetentionRule(rule({ id: 1.5 })), null);
  assert.equal(findRetentionRule([rule({ id: 7 })], 7).id, '7');
});
test('12 policy fullwidth/slash review date canonicalises', () => {
  assert.equal(normalizeRetentionRule(rule({ reviewDate: '２０２７／０１／１５' })).reviewDate, '2027-01-15');
  assert.equal(overdueRetentionRules([rule()], '２０２７／０１／１６').length, 1);
});
test('13 policy multiline forge collapses and CSV formula is guarded', () => {
  const r = normalizeRetentionRule(rule({ kind: 'Bills\nForged', note: 'a\r\nb' }));
  assert.equal(r.kind, 'Bills Forged');
  assert.equal(r.note, 'a b');
  assert.ok(retentionRuleCsv([rule({ note: '  =cmd' })]).includes('"\'=cmd"'));
});
test('14 policy throwing getter row is skipped', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeRetentionRuleList([bad, rule()]).length, 1);
});
test('15 suspended status fullwidth/punct variants read open only when open', () => {
  assert.notEqual(openSuspensionFor([{ customerId: 'C-1', status: 'ｏｐｅｎ.' }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'closed.' }], 'C-1'), null);
});
test('16 suspended customer id canonical separator/zero/fullwidth match', () => {
  assert.notEqual(openSuspensionFor([{ customerId: 'C-001', status: 'open' }], 'c 1'), null);
  assert.notEqual(openSuspensionFor([{ customerId: 'C-001', status: 'open' }], 'Ｃ００１'), null);
});
test('17 suspended gone flag variants never warn', () => {
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', deleted: 'on' }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', archived: 'ｙｅｓ.' }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', deleted: '۱' }], 'C-1'), null);
});
test('18 suspended date slash/fullwidth canonical, absurd year dropped', () => {
  assert.ok(suspendedWarningLineText({ date: '２０２６／１１／０１' }).includes('since 2026-11-01'));
  assert.ok(!suspendedWarningLineText({ date: '9999-01-01' }).includes('9999'));
});
test('19 suspended array record refused, placeholder label falls back', () => {
  assert.equal(suspendedWarningLineText([]), '');
  assert.ok(suspendedWarningLineText({}, { suspended: 'Ｎ／Ａ' }).startsWith('Service suspended'));
});
test('20 suspended throwing getters are skipped / fall back', () => {
  const bad = { status: 'open' }; Object.defineProperty(bad, 'customerId', { get() { throw new Error('x'); } });
  const labels = {}; Object.defineProperty(labels, 'suspended', { get() { throw new Error('y'); } });
  assert.notEqual(openSuspensionFor([bad, { customerId: 'C-1', status: 'open' }], 'C-1'), null);
  assert.ok(suspendedWarningLineText({}, labels).startsWith('Service suspended'));
});
