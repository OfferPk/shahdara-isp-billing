import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRetentionReview, normalizeRetentionReviewSections, retentionReviewSections, retentionReviewsForSection, retentionReviewOpenFollowUps, retentionReviewCsv, validRetentionReviewDay, findRetentionReview } from '../retention-review.js';
import { normalizeRetentionRule, normalizeRetentionRuleList, findRuleForKind, overdueRetentionRules, retentionRuleSummaryText, retentionRuleCsv, isStrictDate } from '../retention-policy.js';
import { openSuspensionFor, suspendedWarningLineText, suspendedWarningMarkup } from '../suspended-warning.js';

const review = (o = {}) => ({ id: 'RR-1', reviewDate: '2026-11-01', reviewer: 'Fake Reviewer', sectionsChecked: ['Records'], findings: [], followUpNote: '', nextReviewDate: '2026-12-01', ...o });
const rule = (o = {}) => ({ id: 'RP-1', kind: 'Bills', keepPeriod: '7 years', archiveAction: 'Archive', reviewDate: '2027-01-15', note: 'Owner review', ...o });

test('1 review compound placeholder refused, real compound kept', () => {
  assert.equal(normalizeRetentionReview(review({ reviewer: 'Unknown / N/A' })), null);
  assert.equal(normalizeRetentionReview(review({ sectionsChecked: ['N/A - TBD'] })), null);
  assert.equal(normalizeRetentionReview(review({ followUpNote: 'Unknown / none' })).followUpNote, '');
  assert.notEqual(normalizeRetentionReview(review({ reviewer: 'Not Set Records Team' })), null);
});
test('2 review dot/fullwidth-separator date canonical, impossible refused', () => {
  assert.equal(normalizeRetentionReview(review({ reviewDate: '2026.11.01', nextReviewDate: '2026.12.01' })).reviewDate, '2026-11-01');
  assert.equal(validRetentionReviewDay('２０２６－１１－０１'), true);
  assert.equal(validRetentionReviewDay('2026.02.30'), false);
});
test('3 review zero id refused', () => {
  assert.equal(normalizeRetentionReview(review({ id: 0 })), null);
  assert.equal(normalizeRetentionReview(review({ id: '000' })), null);
  assert.equal(findRetentionReview([review()], '0'), null);
});
test('4 sections pipe/newline and array-item separators split', () => {
  assert.deepEqual(normalizeRetentionReviewSections('Records | Bills\nPayments'), ['Records', 'Bills', 'Payments']);
  assert.deepEqual(normalizeRetentionReviewSections(['Records, Bills', 'Payments; Receipts']), ['Records', 'Bills', 'Payments', 'Receipts']);
});
test('5 sections across log dedupe punctuation variants, first spelling kept', () => {
  assert.deepEqual(retentionReviewSections([review({ sectionsChecked: ['Bill Records'] }), review({ id: 'RR-2', sectionsChecked: ['bill-records.'] })]), ['Bill Records']);
});
test('6 review id sort is numeric-aware', () => {
  assert.deepEqual(retentionReviewsForSection([review({ id: 'RR-10' }), review({ id: 'RR-2' })], 'Records').map((x) => x.id), ['RR-2', 'RR-10']);
  const finding = [{ section: 'Records', finding: 'Check', followUpDate: '2026-11-02' }];
  assert.deepEqual(retentionReviewOpenFollowUps([review({ id: 'RR-10', findings: finding }), review({ id: 'RR-2', findings: finding })], '2026-11-03').map((x) => x.reviewId), ['RR-2', 'RR-10']);
});
test('7 review CSV pipe/percent formula guarded', () => {
  assert.ok(retentionReviewCsv([review({ followUpNote: '|cmd' })]).includes("'|cmd"));
  assert.ok(retentionReviewCsv([review({ followUpNote: '  %cmd' })]).includes("'%cmd"));
});
test('8 policy compound placeholder refused, real compound kept', () => {
  assert.equal(normalizeRetentionRule(rule({ kind: 'Unknown / N/A' })), null);
  assert.equal(normalizeRetentionRule(rule({ note: 'TBD - none' })).note, '');
  assert.notEqual(normalizeRetentionRule(rule({ kind: 'Not Set Records' })), null);
});
test('9 policy dot date canonical, impossible refused', () => {
  assert.equal(normalizeRetentionRule(rule({ reviewDate: '2027.01.15' })).reviewDate, '2027-01-15');
  assert.equal(isStrictDate('2027.02.30'), false);
  assert.equal(overdueRetentionRules([rule()], '2027.01.16').length, 1);
});
test('10 policy zero id refused', () => {
  assert.equal(normalizeRetentionRule(rule({ id: 0 })), null);
  assert.equal(normalizeRetentionRule(rule({ id: '00' })), null);
});
test('11 policy Urdu digits fold for id/kind matching', () => {
  assert.equal(normalizeRetentionRuleList([rule({ id: 'RP-۱', kind: 'Bills ۲۰۲۶' }), rule({ id: 'rp-1', kind: 'Payments' })]).length, 1);
  assert.notEqual(findRuleForKind([rule({ kind: 'Bills ۲۰۲۶' })], 'bills 2026'), null);
});
test('12 policy summary with invalid today claims no overdue verdict', () => {
  assert.equal(retentionRuleSummaryText([rule()], 'not-a-date'), '1 retention rule recorded');
  assert.ok(retentionRuleSummaryText([rule()], '2026-11-05').includes('none overdue'));
});
test('13 policy overdue oldest review date first', () => {
  assert.deepEqual(overdueRetentionRules([rule({ id: 'RP-1', kind: 'Archive', reviewDate: '2026-11-04' }), rule({ id: 'RP-2', kind: 'Bills', reviewDate: '2026-11-01' })], '2026-11-05').map((x) => x.id), ['RP-2', 'RP-1']);
});
test('14 policy CSV pipe/percent formula guarded', () => {
  assert.ok(retentionRuleCsv([rule({ note: '|cmd' })]).includes('"\'|cmd"'));
  assert.ok(retentionRuleCsv([rule({ note: '%cmd' })]).includes('"\'%cmd"'));
});
test('15 suspended compound placeholder id never matches, label falls back', () => {
  assert.equal(openSuspensionFor([{ customerId: 'Unknown / N/A', status: 'open' }], 'Unknown / N/A'), null);
  assert.ok(suspendedWarningLineText({}, { suspended: 'Unknown / N/A' }).startsWith('Service suspended'));
});
test('16 suspended dot date shown canonical, impossible dropped', () => {
  assert.ok(suspendedWarningLineText({ date: '2026.11.01' }).includes('since 2026-11-01'));
  assert.ok(!suspendedWarningLineText({ date: '2026.02.30' }).includes('since'));
});
test('17 suspended zero customer id never warns', () => {
  assert.equal(openSuspensionFor([{ customerId: 0, status: 'open' }], 0), null);
  assert.equal(openSuspensionFor([{ customerId: '000', status: 'open' }], '0'), null);
});
test('18 suspended gone values and fields never warn', () => {
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', deleted: 'removed' }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', voided: true }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', cancelled: 'yes' }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', isDeleted: 1 }], 'C-1'), null);
});
test('19 suspended explicit closed/gone record prints nothing, statusless still prints', () => {
  assert.equal(suspendedWarningLineText({ status: 'closed', date: '2026-11-01' }), '');
  assert.equal(suspendedWarningMarkup({ status: 'open', deleted: true }), '');
  assert.ok(suspendedWarningLineText({}).startsWith('Service suspended'));
  assert.ok(suspendedWarningLineText({ status: 'open' }).startsWith('Service suspended'));
});
test('20 suspended numeric-string gone flag never warns', () => {
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', deleted: '01' }], 'C-1'), null);
  assert.equal(openSuspensionFor([{ customerId: 'C-1', status: 'open', archived: '001' }], 'C-1'), null);
});
