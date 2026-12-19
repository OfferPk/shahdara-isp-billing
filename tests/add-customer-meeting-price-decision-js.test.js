import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCommunityMeeting, validCommunityMeetingDate,
  communityMeetingCsv, communityMeetingsForMohalla,
} from '../community-meeting.js';
import {
  normalizePriceReviewWorksheet, validPriceReviewDate,
  priceReviewCsv, priceReviewsForPackage,
} from '../price-review.js';
import {
  normalizeDecision, isStrictDate, decisionCsv, decisionHtml,
} from '../decision-log.js';

const M = { id: 'CM-1', mohalla: 'Bani', date: '2026-11-02', topics: ['Speed'], agreedActions: ['Check line'], note: 'ok' };
const P = { id: 'PR-1', package: '5 Mbps', currentPrice: 1500, comparedFigure: 1600, costNote: 'ok', reviewDate: '2026-11-01', reviewer: 'Aqib', conclusion: 'keep' };
const D = { id: 'OD-1', topic: 'New mohalla', decision: 'Start', date: '2026-11-01', reason: 'full', options: ['Wait'], decidedBy: 'Owner', reviewDate: '2026-12-01' };

test('1 meeting placeholder id/mohalla refused, placeholder note/lines dropped', () => {
  assert.equal(normalizeCommunityMeeting({ ...M, mohalla: 'not set' }), null);
  assert.equal(normalizeCommunityMeeting({ ...M, id: 'n/a' }), null);
  const e = normalizeCommunityMeeting({ ...M, note: 'unknown', topics: ['-', 'Speed'], agreedActions: ['not recorded'] });
  assert.equal(e.note, ''); assert.deepEqual(e.topics, ['Speed']); assert.deepEqual(e.agreedActions, []);
});
test('2 meeting Urdu/Arabic digit date folded to ISO', () => {
  assert.equal(normalizeCommunityMeeting({ ...M, date: '۲۰۲۶-۱۱-۰۲' }).date, '2026-11-02');
  assert.equal(validCommunityMeetingDate('٢٠٢٦-١١-٠٢'), true);
});
test('3 meeting year 0000 refused', () => {
  assert.equal(validCommunityMeetingDate('0000-01-01'), false);
  assert.equal(normalizeCommunityMeeting({ ...M, date: '0000-01-01' }), null);
});
test('4 meeting bidi/ZW forge stripped', () => {
  const e = normalizeCommunityMeeting({ ...M, mohalla: 'Ba\u202Eni\u200B', note: 'a\u2060b' });
  assert.equal(e.mohalla, 'Bani'); assert.equal(e.note, 'ab');
});
test('5 meeting duplicate topics/actions deduped case-insensitive', () => {
  const e = normalizeCommunityMeeting({ ...M, topics: ['Speed', 'speed', ' Speed '], agreedActions: ['Check', 'CHECK'] });
  assert.deepEqual(e.topics, ['Speed']); assert.deepEqual(e.agreedActions, ['Check']);
});
test('6 meeting CSV formula guard', () => {
  assert.equal(communityMeetingCsv([{ ...M, mohalla: '=SUM(A1)', note: '@cmd' }]).includes('"\'=SUM'), true);
});
test('7 price placeholder package/reviewer refused, placeholder notes empty', () => {
  assert.equal(normalizePriceReviewWorksheet({ ...P, package: 'unknown' }), null);
  assert.equal(normalizePriceReviewWorksheet({ ...P, reviewer: 'not set' }), null);
  const e = normalizePriceReviewWorksheet({ ...P, costNote: 'n/a', conclusion: '-' });
  assert.equal(e.costNote, ''); assert.equal(e.conclusion, '');
});
test('8 price Urdu/fullwidth digit price and date folded', () => {
  const e = normalizePriceReviewWorksheet({ ...P, currentPrice: '۱۵۰۰', comparedFigure: '１６００', reviewDate: '۲۰۲۶-۱۱-۰۱' });
  assert.equal(e.currentPrice, 1500); assert.equal(e.comparedFigure, 1600); assert.equal(e.reviewDate, '2026-11-01');
});
test('9 price year 0000 refused', () => {
  assert.equal(validPriceReviewDate('0000-01-01'), false);
});
test('10 unsafe/huge price refused, never imprecise', () => {
  assert.equal(normalizePriceReviewWorksheet({ ...P, currentPrice: '99999999999999999999' }), null);
  assert.equal(normalizePriceReviewWorksheet({ ...P, currentPrice: 1e21 }), null);
});
test('11 price bidi/ZW forge stripped', () => {
  const e = normalizePriceReviewWorksheet({ ...P, package: '5\u202E Mbps', reviewer: 'Aq\u200Bib' });
  assert.equal(e.reviewer, 'Aqib');
});
test('12 price CSV formula guard', () => {
  assert.equal(priceReviewCsv([{ ...P, package: '=1+1', conclusion: '+cmd' }]).includes('"\'=1+1'), true);
});
test('13 decision placeholder topic/decision refused, placeholder optionals empty', () => {
  assert.equal(normalizeDecision({ ...D, topic: 'not set' }), null);
  assert.equal(normalizeDecision({ ...D, decision: 'unknown' }), null);
  const e = normalizeDecision({ ...D, reason: 'n/a', decidedBy: '-', reviewDate: 'not set' });
  assert.equal(e.reason, ''); assert.equal(e.decidedBy, ''); assert.equal(e.reviewDate, '');
});
test('14 decision Urdu digit dates folded', () => {
  const e = normalizeDecision({ ...D, date: '۲۰۲۶-۱۱-۰۱', reviewDate: '۲۰۲۶-۱۲-۰۱' });
  assert.equal(e.date, '2026-11-01'); assert.equal(e.reviewDate, '2026-12-01');
});
test('15 decision year 0000 refused', () => {
  assert.equal(normalizeDecision({ ...D, date: '0000-01-01' }), null);
  assert.equal(isStrictDate('0000-06-01'), false);
});
test('16 decision bidi stripped, options deduped and placeholder dropped', () => {
  const e = normalizeDecision({ ...D, topic: 'New\u202E mohalla', options: ['Wait', 'wait', '-', 'Start'] });
  assert.equal(e.topic, 'New mohalla'); assert.deepEqual(e.options, ['Wait', 'Start']);
});
test('17 decision CSV formula guard and HTML single-quote escape', () => {
  assert.equal(decisionCsv([{ ...D, topic: '=SUM(A1)' }]).includes('"\'=SUM'), true);
  assert.equal(decisionHtml({ ...D, decision: "it's" }).includes('&#39;'), true);
});
test('18 internal whitespace collapsed so lookups match', () => {
  assert.equal(normalizeCommunityMeeting({ ...M, mohalla: 'Shahdara  Kalan' }).mohalla, 'Shahdara Kalan');
  assert.equal(communityMeetingsForMohalla([{ ...M, mohalla: 'Shahdara  Kalan' }], 'Shahdara Kalan').length, 1);
  assert.equal(priceReviewsForPackage([{ ...P, package: '5  Mbps' }], '5 Mbps').length, 1);
});
