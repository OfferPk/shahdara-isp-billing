import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../anniversary-milestone.js';
import * as L from '../loyalty-recognition.js';
import * as R from '../referral-tracking.js';

// Slot 7 Customers re-audit 2 (2026-12-21): anniversary-milestone +
// loyalty-recognition + referral-tracking, 20 counted fixes.
// Pattern-fake only; stored ids/names are never rewritten, canonical
// shapes are for matching/reading only, strict validators unchanged.
function boom(keys) {
  const o = {};
  for (const k of keys) Object.defineProperty(o, k, { get() { throw new Error('boom'); } });
  return o;
}
const anniv = { id: 'AM-01', customer: 'C-01', yearsReached: 2, dateReached: '2026-01-05', acknowledged: true };
const cust = { id: 'C-01', name: 'Pattern Fake', mohalla: 'BANII', activationDate: '2024-01-05' };
const ref = { referredCustomerId: 'C-2', referrerCustomerId: 'C-1', date: '2026-01-05' };

test('1 anniversary compound placeholder id/customer refused, real compound kept', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, customer: 'Unknown / N/A' }]).length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, id: 'unknown - none' }]).length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, customer: 'Pattern Fake / North' }]).length, 1);
});
test('2 anniversary compound placeholder note/follow-up cleared', () => {
  const e = A.normalizeAnniversaryMilestoneList([{ ...anniv, note: 'Unknown / N/A', followups: [{ date: '2026-01-06', note: 'none - unknown' }] }])[0];
  assert.equal(e.note, '');
  assert.equal(e.followups.length, 0);
});
test('3 anniversary slash/dot dates canonicalise, impossible refused, validator strict', () => {
  const e = A.normalizeAnniversaryMilestoneList([{ ...anniv, dateReached: '2026/01/05', followups: [{ date: '2026.01.06', note: 'Fake note' }] }])[0];
  assert.equal(e.dateReached, '2026-01-05');
  assert.equal(e.followups[0].date, '2026-01-06');
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, dateReached: '2026/02/30' }]).length, 0);
  assert.equal(A.validAnniversaryMilestoneDate('2026/01/05'), false);
});
test('4 anniversary datetime date keeps its date part', () => {
  const e = A.normalizeAnniversaryMilestoneList([{ ...anniv, dateReached: '2026-01-05T10:30:00', followups: [{ date: '2026-01-06 09:15', note: 'Fake note' }] }])[0];
  assert.equal(e.dateReached, '2026-01-05');
  assert.equal(e.followups[0].date, '2026-01-06');
});
test('5 anniversary punctuated/synonym acknowledged honoured', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, acknowledged: 'yes.' }])[0].acknowledged, true);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, acknowledged: 'acknowledged' }])[0].acknowledged, true);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, acknowledged: 'not acknowledged' }])[0].acknowledged, false);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, acknowledged: 'no!' }])[0].acknowledged, false);
});
test('6 anniversary zero id/customer refused', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, id: 0 }]).length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, customer: '00' }]).length, 0);
  assert.equal(A.findAnniversaryMilestone([anniv], '0'), null);
});
test('7 anniversary csv pipe/percent formula defused', () => {
  const csv = A.anniversaryMilestoneCsv([{ ...anniv, customer: '|Fake', note: '%Fake' }]);
  assert.equal(csv.includes('"\'|Fake"'), true);
  assert.equal(csv.includes('"\'%Fake"'), true);
});

test('8 loyalty compound placeholder id refused, name/mohalla blanked, send/restart refused', () => {
  assert.equal(L.tenureFor({ ...cust, id: 'Unknown / N/A' }, '2026-01-05'), null);
  const t = L.tenureFor({ ...cust, name: 'unknown - none', mohalla: 'N/A / unknown' }, '2026-01-05');
  assert.equal(t.customerName, '');
  assert.equal(t.mohalla, '');
  assert.equal(L.normalizeThankYouSend({ id: 'S-1', customer: 'Unknown / N/A', date: '2026-01-05', channel: 'whatsapp' }), null);
  assert.equal(L.normalizeRestart({ customer: 'unknown - none', restartDate: '2026-01-05' }), null);
});
test('9 loyalty slash/dot dates canonicalise, impossible refused, validator strict', () => {
  assert.equal(L.tenureFor({ ...cust, activationDate: '2024/01/05' }, '2026-01-05').fullYears, 2);
  assert.equal(L.buildRecognitionList([cust], { asOf: '2026.01.05' }).length, 1);
  assert.equal(L.normalizeThankYouSend({ id: 'S-1', customer: 'C-1', date: '2026.01.05', channel: 'whatsapp' }).date, '2026-01-05');
  assert.equal(L.normalizeRestart({ customer: 'C-1', restartDate: '2025/06/01' }).restartDate, '2025-06-01');
  assert.equal(L.tenureFor({ ...cust, activationDate: '2024/02/30' }, '2026-01-05').status, 'no-date');
  assert.equal(L.validLoyaltyDate('2026/01/05'), null);
});
test('10 loyalty datetime activation/send date keeps its date part', () => {
  assert.equal(L.tenureFor({ ...cust, activationDate: '2024-01-05T10:30:00' }, '2026-01-05').fullYears, 2);
  assert.equal(L.normalizeThankYouSend({ id: 'S-1', customer: 'C-1', date: '2026-01-05 09:15', channel: 'whatsapp' }).date, '2026-01-05');
});
test('11 loyalty decorated channel/variant send recognised', () => {
  const s = L.normalizeThankYouSend({ id: 'S-1', customer: 'C-1', date: '2026-01-05', channel: 'Whats App', variant: 'Urdu script' });
  assert.equal(s.channel, 'whatsapp');
  assert.equal(s.variant, 'urdu');
  assert.equal(L.normalizeThankYouSend({ id: 'S-1', customer: 'C-1', date: '2026-01-05', channel: 'whatsapp!', variant: 'roman.' }).variant, 'roman');
});
test('12 loyalty punctuated mohalla alias and decorated milestone', () => {
  assert.equal(L.canonicalRecognitionMohalla('Bani.'), 'BANII');
  assert.equal(L.canonicalRecognitionMohalla('Mohalla Bani,'), 'BANII');
  assert.equal(L.normalizeMilestoneYears('5 years'), 5);
  assert.equal(L.normalizeMilestoneYears('5.'), 5);
  assert.equal(L.normalizeMilestoneYears('0x5'), 1);
});
test('13 loyalty zero id/customer refused', () => {
  assert.equal(L.tenureFor({ ...cust, id: 0 }, '2026-01-05'), null);
  assert.equal(L.normalizeThankYouSend({ id: 'S-1', customer: '00', date: '2026-01-05', channel: 'whatsapp' }), null);
  assert.equal(L.normalizeRestart({ customer: '0', restartDate: '2026-01-05' }), null);
});
test('14 loyalty summary/html/csv throwing-getter row guarded, forged flag not counted', () => {
  const rows = L.buildRecognitionList([cust], { asOf: '2026-01-05' });
  const bad = boom(['customerName', 'customerId', 'mohalla', 'start', 'fullYears', 'fullMonths', 'standing', 'nextAnniversary', 'isAnniversaryToday']);
  assert.equal(L.recognitionSummaryText([bad, ...rows], 1).includes('1 loyal'), true);
  assert.equal(L.recognitionHtml([bad, ...rows]).includes('Pattern Fake'), true);
  assert.equal(L.recognitionCsv([bad, ...rows]).includes('Pattern Fake'), true);
  assert.equal(L.recognitionSummaryText([{ customerId: 'C-1', isAnniversaryToday: 'false' }], 1).includes('anniversary today'), false);
});
test('15 loyalty decorated draft variant and standing counts', () => {
  assert.equal(L.thankYouDraft({ customerName: 'Pattern Fake', fullYears: 2 }, 'Urdu script').includes('شکریہ'), true);
  assert.equal(L.standingLabel({ billsCount: '2 bills', paidInFullCount: '2 paid', outstandingCount: '0 outstanding' }), 'All bills paid in full');
});

test('16 referral compound placeholder pair refused, note/names cleared', () => {
  assert.equal(R.normalizeReferral({ ...ref, referredCustomerId: 'Unknown / N/A' }), null);
  assert.equal(R.normalizeReferral({ ...ref, note: 'unknown - none' }).note, null);
  const report = R.buildReferralReport([ref], { names: { 'C-1': 'Unknown / N/A', 'C-2': 'none - unknown' } });
  assert.equal(report[0].referrerName, 'C-1');
  assert.equal(report[0].referrals[0].referredName, 'C-2');
});
test('17 referral dot/Z/month-name dates canonicalise, impossible refused', () => {
  assert.equal(R.normalizeReferral({ ...ref, date: '2026.01.05' }).date, '2026-01-05');
  assert.equal(R.normalizeReferral({ ...ref, date: '2026-01-05T10:30:00Z' }).date, '2026-01-05');
  assert.equal(R.normalizeReferral({ ...ref, date: '5 Jan. 2026' }).date, '2026-01-05');
  assert.equal(R.normalizeReferral({ ...ref, date: '2026.02.30' }).date, null);
  assert.equal(R.normalizeReferral({ ...ref, date: '2026-01-05T10:30:00+99:99' }).date, null);
});
test('18 referral zero referred/referrer refused', () => {
  assert.equal(R.normalizeReferral({ ...ref, referredCustomerId: 0 }), null);
  assert.equal(R.normalizeReferral({ ...ref, referrerCustomerId: '00' }), null);
  assert.equal(R.findReferral([ref], '0'), null);
});
test('19 referral report html/csv throwing-getter group guarded', () => {
  const bad = boom(['referrals', 'referrerCustomerId', 'referrerName']);
  const good = R.buildReferralReport([ref]);
  assert.equal(R.referralReportHtml([bad, ...good]).includes('C-2'), true);
  assert.equal(R.referralReportCsv([bad, ...good]).includes('C-2'), true);
});
test('20 referral compound placeholder group names fall back to id in html/csv', () => {
  const group = [{ referrerCustomerId: 'C-1', referrerName: 'Unknown / N/A', referrals: [{ referredCustomerId: 'C-2', referredName: 'none - unknown', date: '2026-01-05', status: 'pending' }] }];
  assert.equal(R.referralReportHtml(group).includes('Unknown'), false);
  assert.equal(R.referralReportHtml(group).includes('C-1'), true);
  assert.equal(R.referralReportCsv(group).includes('Unknown'), false);
  assert.equal(R.referralReportCsv(group).includes('C-2'), true);
});
