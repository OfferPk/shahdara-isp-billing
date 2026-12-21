import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  normalizeCommunityMeeting, normalizeCommunityMeetingList, findCommunityMeeting,
  removeCommunityMeeting, validCommunityMeetingDate, communityMeetingCsv,
} from '../community-meeting.js';
import {
  normalizeDecision, normalizeDecisionList, findDecision, removeDecision,
  isStrictDate, decisionCsv, decisionsForDecider,
} from '../decision-log.js';
import {
  normalizePriceReviewWorksheet, normalizePriceReviewList, findPriceReviewWorksheet,
  removePriceReviewWorksheet, validPriceReviewDate, priceReviewCsv, priceReviewsForPackage,
} from '../price-review.js';

const meet = (o = {}) => ({ id: 'CM-1', mohalla: 'Bani', date: '2026-11-02', topics: ['Speed'], agreedActions: ['Check line'], note: 'ok', ...o });
const dec = (o = {}) => ({ id: 'OD-1', topic: 'New mohalla', decision: 'Start', date: '2026-11-01', reason: 'full', options: ['Wait'], decidedBy: 'Owner', reviewDate: '2026-12-01', ...o });
const price = (o = {}) => ({ id: 'PR-1', package: '5 Mbps', currentPrice: 1500, comparedFigure: 1600, costNote: 'ok', reviewDate: '2026-11-01', reviewer: 'Pattern Fake', conclusion: 'keep', ...o });
const evil = (o, k) => Object.defineProperty({ ...o }, k, { enumerable: true, get() { throw new Error('boom'); } });

test('1 punctuated placeholder refused in all three modules', () => {
  assert.equal(normalizeCommunityMeeting(meet({ mohalla: '(none)' })), null);
  assert.equal(normalizeDecision(dec({ topic: '(none)' })), null);
  assert.equal(normalizePriceReviewWorksheet(price({ package: '(none)' })), null);
});
test('2 fullwidth placeholder refused in all three modules', () => {
  assert.equal(normalizeCommunityMeeting(meet({ mohalla: 'ｎｏｎｅ' })), null);
  assert.equal(normalizeDecision(dec({ topic: 'ｎｏｎｅ' })), null);
  assert.equal(normalizePriceReviewWorksheet(price({ package: 'ｎｏｎｅ' })), null);
});
test('3 punctuated placeholder dropped from lists and optional fields', () => {
  assert.deepEqual(normalizeCommunityMeeting(meet({ topics: ['(tbd)', 'Speed'] })).topics, ['Speed']);
  assert.deepEqual(normalizeDecision(dec({ options: ['(tbd)', 'Wait'] })).options, ['Wait']);
  assert.equal(normalizePriceReviewWorksheet(price({ conclusion: '(tbd)' })).conclusion, '');
});
test('4 control characters stripped from text', () => {
  assert.equal(normalizeCommunityMeeting(meet({ mohalla: 'Ba\u0001ni' })).mohalla, 'Bani');
  assert.equal(normalizeDecision(dec({ topic: 'New\u0001 mohalla' })).topic, 'New mohalla');
  assert.equal(normalizePriceReviewWorksheet(price({ package: '5\u0001 Mbps' })).package, '5 Mbps');
});
test('5 soft hyphen, tatweel and arabic letter mark stripped', () => {
  assert.equal(normalizeCommunityMeeting(meet({ mohalla: 'Ba\u00adni\u0640\u061c' })).mohalla, 'Bani');
  assert.equal(normalizeDecision(dec({ topic: 'New\u00ad mohalla\u0640' })).topic, 'New mohalla');
  assert.equal(normalizePriceReviewWorksheet(price({ package: '5 Mbps\u061c' })).package, '5 Mbps');
});
test('6 throwing getter row skipped, list survives', () => {
  assert.equal(normalizeCommunityMeetingList([evil(meet(), 'mohalla'), meet({ id: 'CM-2' })]).length, 1);
  assert.equal(normalizeDecisionList([evil(dec(), 'topic'), dec({ id: 'OD-2' })]).length, 1);
  assert.equal(normalizePriceReviewList([evil(price(), 'package'), price({ id: 'PR-2' })]).length, 1);
});
test('7 slash date accepted and normalised to ISO', () => {
  assert.equal(normalizeCommunityMeeting(meet({ date: '2026/11/02' })).date, '2026-11-02');
  assert.equal(normalizeDecision(dec({ date: '2026/11/01' })).date, '2026-11-01');
  assert.equal(normalizePriceReviewWorksheet(price({ reviewDate: '2026/11/01' })).reviewDate, '2026-11-01');
});
test('8 dot date accepted and normalised to ISO', () => {
  assert.equal(normalizeCommunityMeeting(meet({ date: '2026.11.02' })).date, '2026-11-02');
  assert.equal(normalizeDecision(dec({ reviewDate: '2026.12.01' })).reviewDate, '2026-12-01');
  assert.equal(normalizePriceReviewWorksheet(price({ reviewDate: '2026.11.01' })).reviewDate, '2026-11-01');
});
test('9 absurd future year refused', () => {
  assert.equal(normalizeCommunityMeeting(meet({ date: '9999-11-02' })), null);
  assert.equal(isStrictDate('9999-11-01'), false);
  assert.equal(validPriceReviewDate('9999-11-01'), false);
});
test('10 absurd past year refused', () => {
  assert.equal(validCommunityMeetingDate('1800-11-02'), false);
  assert.equal(normalizeDecision(dec({ date: '1800-11-01' })), null);
  assert.equal(normalizePriceReviewWorksheet(price({ reviewDate: '1800-11-01' })), null);
});
test('11 deleted rows dropped from lists', () => {
  assert.equal(normalizeCommunityMeetingList([meet({ deleted: true })]).length, 0);
  assert.equal(normalizeDecisionList([dec({ deleted: true })]).length, 0);
  assert.equal(normalizePriceReviewList([price({ deleted: true })]).length, 0);
});
test('12 archived status rows dropped from lists', () => {
  assert.equal(normalizeCommunityMeetingList([meet({ status: '(archived)' })]).length, 0);
  assert.equal(normalizeDecisionList([dec({ status: 'archived' })]).length, 0);
  assert.equal(normalizePriceReviewList([price({ status: '(archived)' })]).length, 0);
});
test('13 canonical duplicate id deduped, stored id shape kept', () => {
  assert.deepEqual(normalizeCommunityMeetingList([meet(), meet({ id: 'cm-01', mohalla: 'Forged' })]).map((x) => x.id), ['CM-1']);
  assert.deepEqual(normalizeDecisionList([dec(), dec({ id: 'od-01', decision: 'Forged' })]).map((x) => x.id), ['OD-1']);
  assert.deepEqual(normalizePriceReviewList([price(), price({ id: 'pr-01', package: 'Forged' })]).map((x) => x.id), ['PR-1']);
});
test('14 canonical id find matches stored id', () => {
  assert.equal(findCommunityMeeting([meet()], 'cm-01').id, 'CM-1');
  assert.equal(findDecision([dec()], 'od-01').id, 'OD-1');
  assert.equal(findPriceReviewWorksheet([price()], 'pr-01').id, 'PR-1');
});
test('15 canonical id remove matches stored id', () => {
  assert.equal(removeCommunityMeeting([meet()], 'cm-01').length, 0);
  assert.equal(removeDecision([dec()], 'od-01').length, 0);
  assert.equal(removePriceReviewWorksheet([price()], 'pr-01').length, 0);
});
test('16 csv pipe and percent formula prefixes escaped', () => {
  assert.match(communityMeetingCsv([meet({ mohalla: '|cmd', note: '%cmd' })]), /"'\|cmd"/);
  assert.match(communityMeetingCsv([meet({ mohalla: '|cmd', note: '%cmd' })]), /"'%cmd"/);
  assert.match(decisionCsv([dec({ topic: '|cmd', reason: '%cmd' })]), /"'\|cmd"/);
  assert.match(priceReviewCsv([price({ package: '|cmd', conclusion: '%cmd' })]), /"'%cmd"/);
});
test('17 price plus sign and thousand commas folded', () => {
  assert.equal(normalizePriceReviewWorksheet(price({ currentPrice: '+1,500' })).currentPrice, 1500);
});
test('18 compared figure commas and trailing dot folded', () => {
  assert.equal(normalizePriceReviewWorksheet(price({ comparedFigure: '1,600.' })).comparedFigure, 1600);
});
test('19 decider query punctuation folded', () => {
  assert.equal(decisionsForDecider([dec()], 'Owner.').length, 1);
});
test('20 package query punctuation folded', () => {
  assert.equal(priceReviewsForPackage([price()], '5 Mbps.').length, 1);
});
