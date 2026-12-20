import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../anniversary-milestone.js';
import * as L from '../loyalty-recognition.js';
import * as R from '../referral-tracking.js';

// Slot 7 Customers re-audit 2026-12-20 18:36 PKT: anniversary-milestone
// + loyalty-recognition + referral-tracking, 20 counted fixes.
// Pattern-fake only; stored customer ids are never rewritten.
function boom(keys) {
  const o = {};
  for (const k of keys) Object.defineProperty(o, k, { get() { throw new Error('boom'); } });
  return o;
}
const anniv = { id: 'AM-01', customer: 'C-01', yearsReached: 2, dateReached: '2026-01-05', acknowledged: true };

test('1 anniversary fullwidth date folds in validator and record', () => {
  assert.equal(A.validAnniversaryMilestoneDate('２０２６-０１-０５'), true);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, dateReached: '２０２６-０１-０５' }])[0].dateReached, '2026-01-05');
});
test('2 anniversary disguised placeholder id/customer refused', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, customer: 'un\u0640known' }]).length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, id: 'ｎ/ａ' }]).length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, customer: 'unknown' }]).length, 0);
});
test('3 anniversary absurd/tiny year refused in date and follow-up', () => {
  assert.equal(A.validAnniversaryMilestoneDate('9999-01-05'), false);
  assert.equal(A.validAnniversaryMilestoneDate('0001-01-05'), false);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, followups: [{ date: '9999-01-06', note: 'Pattern Fake note' }] }])[0].followups.length, 0);
});
test('4 anniversary absurd years refused, placeholder note/follow-up cleared', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, yearsReached: 9999 }]).length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, note: 'un\u0640known' }])[0].note, '');
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, followups: [{ date: '2026-01-06', note: 'n/a' }] }])[0].followups.length, 0);
});
test('5 anniversary canonical id/customer match, stored id unchanged', () => {
  assert.equal(A.findAnniversaryMilestone([anniv], 'am 1').id, 'AM-01');
  assert.equal(A.removeAnniversaryMilestone([anniv], 'AM1').length, 0);
  assert.equal(A.normalizeAnniversaryMilestoneList([anniv, { ...anniv, id: 'AM-2', customer: 'c 1' }]).length, 1);
  assert.equal(A.milestonesForCustomer([anniv], 'c-1').length, 1);
});
test('6 anniversary throwing-getter row skipped', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([boom(['id', 'customer']), anniv]).length, 1);
});
test('7 anniversary disguised acknowledged honoured', () => {
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, acknowledged: 'ہاـں' }])[0].acknowledged, true);
  assert.equal(A.normalizeAnniversaryMilestoneList([{ ...anniv, acknowledged: 'n\u00ado' }])[0].acknowledged, false);
});

const cust = [{ id: 'C-01', name: 'Pattern Fake', mohalla: 'BANII', activationDate: '2024-01-05' }];

test('8 loyalty fullwidth date folds in validator and tenure', () => {
  assert.equal(L.validLoyaltyDate('２０２６-０１-０５'), '2026-01-05');
  assert.equal(L.tenureFor({ id: 'C-1', activationDate: '２０２４-０１-０５' }, '2026-01-05').fullYears, 2);
});
test('9 loyalty absurd/tiny year refused', () => {
  assert.equal(L.validLoyaltyDate('9999-01-05'), null);
  assert.equal(L.validLoyaltyDate('0001-01-05'), null);
});
test('10 loyalty placeholder id/customer refused', () => {
  assert.equal(L.tenureFor({ id: 'unknown', activationDate: '2024-01-05' }, '2026-01-05'), null);
  assert.equal(L.normalizeThankYouSend({ id: 'S-1', customer: 'n/a', date: '2026-01-05', channel: 'whatsapp' }), null);
  assert.equal(L.normalizeRestart({ customer: 'un\u0640known', restartDate: '2026-01-05' }), null);
});
test('11 loyalty canonical id match for dedupe/standing/send/restart/html', () => {
  assert.equal(L.buildRecognitionList([...cust, { id: 'c 1', name: 'Pattern Fake Two', activationDate: '2024-01-05' }], { asOf: '2026-01-05' }).length, 1);
  assert.equal(L.buildRecognitionList(cust, { asOf: '2026-01-05', standings: [{ customerId: 'c 1', billsCount: 2, paidInFullCount: 2, outstandingCount: 0 }] })[0].standing, 'All bills paid in full');
  assert.equal(L.sendsForCustomer([{ id: 'S-1', customer: 'C-01', date: '2026-01-05', channel: 'whatsapp' }], 'c 1').length, 1);
  assert.equal(L.restartDateFor([{ customer: 'C-01', restartDate: '2025-06-01' }], 'c-1'), '2025-06-01');
  assert.equal(L.recognitionHtml(L.buildRecognitionList(cust, { asOf: '2026-01-05' }), [{ id: 'S-1', customer: 'c 1', date: '2026-01-05', channel: 'whatsapp' }]).includes('Thank-you sent 1 time'), true);
});
test('12 loyalty throwing-getter rows skipped', () => {
  assert.equal(L.buildRecognitionList([boom(['id', 'name', 'periods']), ...cust], { asOf: '2026-01-05' }).length, 1);
  assert.equal(L.buildRecognitionList(cust, { asOf: '2026-01-05', standings: [boom(['customerId'])] }).length, 1);
  assert.equal(L.normalizeThankYouSendList([boom(['id', 'customer']), { id: 'S-1', customer: 'C-1', date: '2026-01-05', channel: 'whatsapp' }]).length, 1);
});
test('13 loyalty disguised archived flag/status ends tenure', () => {
  assert.equal(L.tenureFor({ id: 'C-1', activationDate: '2024-01-05', status: 'ａｒｃｈｉｖｅｄ' }, '2026-01-05').status, 'ended');
  assert.equal(L.tenureFor({ id: 'C-1', activationDate: '2024-01-05', status: 'arch\u0640ived' }, '2026-01-05').status, 'ended');
  assert.equal(L.tenureFor({ id: 'C-1', activationDate: '2024-01-05', archived: 'ｙｅｓ' }, '2026-01-05').status, 'ended');
});
test('14 loyalty disguised mohalla alias resolves, milestone folds and caps', () => {
  assert.equal(L.canonicalRecognitionMohalla('ba\u0640ni'), 'BANII');
  assert.equal(L.canonicalRecognitionMohalla('mohalla ba\u00adni'), 'BANII');
  assert.equal(L.normalizeMilestoneYears('５'), 5);
  assert.equal(L.normalizeMilestoneYears(9999), 1);
});

test('15 referral fullwidth id/status/date fold', () => {
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', status: 'ａｃｔｉｖａｔｅｄ' }).status, 'activated');
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', date: '２０２６-０１-０５' }).date, '2026-01-05');
  assert.equal(R.findReferral([{ referredCustomerId: 'Ｃ-２', referrerCustomerId: 'C-1' }], 'C-2').referrerCustomerId, 'C-1');
  assert.equal(R.deriveReferralStatuses([{ referredCustomerId: 'C-2', referrerCustomerId: 'C-1' }], ['ｃ-２'])[0].status, 'activated');
});
test('16 referral placeholder pair refused', () => {
  assert.equal(R.normalizeReferral({ referredCustomerId: 'unknown', referrerCustomerId: 'C-1' }), null);
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'n/a' }), null);
  assert.equal(R.normalizeReferral({ referredCustomerId: 'un\u0640known', referrerCustomerId: 'C-1' }), null);
});
test('17 referral throwing-getter row skipped', () => {
  assert.equal(R.normalizeReferrals([boom(['referredCustomerId', 'referrerCustomerId', 'archived', 'status']), { referredCustomerId: 'C-2', referrerCustomerId: 'C-1' }]).length, 1);
});
test('18 referral disguised dropped record refused', () => {
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', status: 'ａｒｃｈｉｖｅｄ' }), null);
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', status: 'canc\u0640elled' }), null);
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', archived: 'ｙｅｓ' }), null);
});
test('19 referral tatweel Urdu status recognised', () => {
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', status: 'فعاـل' }).status, 'activated');
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', status: 'نااـہل' }).status, 'not_eligible');
});
test('20 referral placeholder note cleared, report names fall back to id', () => {
  assert.equal(R.normalizeReferral({ referredCustomerId: 'C-2', referrerCustomerId: 'C-1', note: 'unknown' }).note, null);
  const report = R.buildReferralReport([{ referredCustomerId: 'C-2', referrerCustomerId: 'C-1' }], { names: { 'C-1': 'unknown', 'C-2': 'n/a' } });
  assert.equal(report[0].referrerName, 'C-1');
  assert.equal(report[0].referrals[0].referredName, 'C-2');
});
