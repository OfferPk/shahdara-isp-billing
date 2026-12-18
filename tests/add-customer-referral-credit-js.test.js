// Add Customer referral-credits/eligibility/thanks JS batch pins.
// Pattern-fake data only; no real customer data anywhere below.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReferralApplications, firstValidPayment, planReferralApplications,
  queuedReferralTotalFor, referralRemaining, referralTotalsForReferrer,
  sanitizeReferralCredits,
} from '../referral-credits.js';
import {
  foldEligible, normalizeReferralEligibility, normalizeReferralEligibilityList,
  referralEligibilityCsv, validReferralEligibilityDate,
} from '../referral-eligibility.js';
import {
  hasStoredReferralLink, markReferralThanksSent, normalizeReferralThanks,
  referralThanksCsv, referralThanksHtml,
} from '../referral-thanks.js';

const entry = (overrides = {}) => ({
  referralId: 'REF-101', referrerCustomerId: 'CUST-A', referredCustomerId: 'CUST-B',
  amount: 500, appliedAmount: 0, applications: [], status: 'queued',
  triggerPaymentId: 'PAY-1', triggerMonth: '2026-12',
  queuedAt: '2026-12-01T00:00:00.000Z', cancelledReason: '', ...overrides,
});
const elig = (overrides = {}) => ({
  id: 'E1', referrer: 'Cust A', referralId: 'REF-101', rule: 'first payment paid',
  eligible: true, dateChecked: '2026-12-01', note: '', ...overrides,
});
const thanks = (overrides = {}) => ({
  id: 'T1', referrerId: 'CUST-A', newCustomerId: 'CUST-B',
  message: 'Shukriya, aap ke referral se naya connection laga.',
  language: 'roman', sent: false, sentDate: '', ...overrides,
});

test('fix 1: Urdu-digit and comma credit amounts fold to rupees', () => {
  assert.equal(sanitizeReferralCredits([entry({ amount: '۵۰۰' })])[0].amount, 500);
  assert.equal(sanitizeReferralCredits([entry({ amount: '١٬٠٠٠'.replace('٬', ',') })])[0].amount, 1000);
});

test('fix 2: boolean, hex, sub-cent and huge credit amounts are refused', () => {
  for (const amount of [true, '0x1f4', 500.005, '500.005', 999999999, [500]]) {
    assert.deepEqual(sanitizeReferralCredits([entry({ amount })]), [], String(amount));
  }
});

test('fix 3: duplicate referral id keeps only the first queue entry', () => {
  const out = sanitizeReferralCredits([entry(), entry({ referredCustomerId: 'CUST-C' })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].referredCustomerId, 'CUST-B');
});

test('fix 4: array-shaped entry dropped and garbage queuedAt cleared', () => {
  assert.deepEqual(sanitizeReferralCredits([Object.assign([], entry())]), []);
  assert.equal(sanitizeReferralCredits([entry({ queuedAt: 'garbage' })])[0].queuedAt, '');
});

test('fix 5: remaining never inflates past the entry amount', () => {
  assert.equal(referralRemaining(entry({ appliedAmount: -200 })), 500);
  assert.equal(referralRemaining(entry({ appliedAmount: 'x' })), 0);
  assert.equal(referralRemaining(entry({ appliedAmount: 9999 })), 0);
});

test('fix 6: queued totals sanitize duplicates instead of double-counting', () => {
  assert.equal(queuedReferralTotalFor([entry(), entry()], 'CUST-A'), 500);
  assert.deepEqual(referralTotalsForReferrer([entry(), entry()], 'CUST-A'),
    { queuedTotal: 500, appliedTotal: 0 });
});

test('fix 7: plan capacity folds Urdu digits and floors to cents', () => {
  assert.deepEqual(planReferralApplications([entry()], 'CUST-A', '۵۰۰'),
    [{ referralId: 'REF-101', amount: 500 }]);
  assert.deepEqual(planReferralApplications([entry()], 'CUST-A', 100.999),
    [{ referralId: 'REF-101', amount: 100.99 }]);
});

test('fix 8: apply sums duplicate rows and caps the recorded application', () => {
  const summed = applyReferralApplications([entry()],
    [{ referralId: 'REF-101', amount: 100 }, { referralId: 'REF-101', amount: 100 }], '2026-12');
  assert.equal(summed[0].appliedAmount, 200);
  const over = applyReferralApplications([entry()],
    [{ referralId: 'REF-101', amount: 900 }], '۲۰۲۶-۱۲');
  assert.equal(over[0].applications[0].amount, 500);
  assert.equal(over[0].applications[0].month, '2026-12');
  assert.equal(over[0].status, 'applied');
});

test('fix 9: first payment must be real — positive, unvoided, strict month/date', () => {
  const cust = (payment, month = '2026-12') => ({ bills: [{ month, payments: [payment] }] });
  const pay = { id: 'P1', date: '2026-12-01', amount: 1500 };
  assert.equal(firstValidPayment(cust({ ...pay, amount: 0 })), null);
  assert.equal(firstValidPayment(cust({ ...pay, amount: -5 })), null);
  assert.equal(firstValidPayment(cust({ ...pay, voided: 'true' })), null);
  assert.equal(firstValidPayment(cust({ ...pay, status: 'voided' })), null);
  assert.equal(firstValidPayment(cust(pay, 'garbage')), null);
  assert.equal(firstValidPayment(cust({ ...pay, date: '2026-99-99' })), null);
  assert.deepEqual(firstValidPayment(cust({ ...pay, date: '۲۰۲۶-۱۲-۰۱', amount: '۱۵۰۰' })),
    { paymentId: 'P1', month: '2026-12', date: '2026-12-01' });
});

test('fix 10: eligibility Urdu-digit date canonicalises, year is bounded', () => {
  assert.equal(normalizeReferralEligibility(elig({ dateChecked: '۲۰۲۶-۱۲-۰۱' })).dateChecked, '2026-12-01');
  assert.equal(validReferralEligibilityDate('0000-01-01'), false);
  assert.equal(validReferralEligibilityDate('9999-01-01'), false);
});

test('fix 11: eligible aliases fold — ineligible, not-eligible, Urdu yes/no', () => {
  assert.equal(foldEligible('ineligible'), false);
  assert.equal(foldEligible('not-eligible'), false);
  assert.equal(foldEligible('ہاں'), true);
  assert.equal(foldEligible('نہیں'), false);
  assert.equal(foldEligible('maybe'), null);
});

test('fix 12: eligibility array row refused and bidi marks stripped', () => {
  assert.equal(normalizeReferralEligibility(Object.assign([], elig())), null);
  assert.equal(normalizeReferralEligibility(elig({ referrer: 'Cust\u202e A' })).referrer, 'Cust A');
});

test('fix 13: same referral checked twice on one day counts once', () => {
  const out = normalizeReferralEligibilityList([elig(), elig({ id: 'E2', eligible: false })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].eligible, true);
});

test('fix 14: eligibility CSV guards spreadsheet formulas', () => {
  const csv = referralEligibilityCsv([elig({ referrer: '=2+2' })]);
  assert.ok(csv.includes(`"'=2+2"`), csv);
});

test('fix 15: thanks language aliases fold to urdu', () => {
  for (const language of ['Urdu script', 'ur', 'اردو', 'nastaliq']) {
    assert.equal(normalizeReferralThanks(thanks({ language })).language, 'urdu', language);
  }
  assert.equal(normalizeReferralThanks(thanks({ language: 'french' })).language, 'roman');
});

test('fix 16: thanks sent aliases fold and unsent draft drops its sent date', () => {
  assert.equal(normalizeReferralThanks(thanks({ sent: 'yes' })).sent, true);
  const unsent = normalizeReferralThanks(thanks({ sent: false, sentDate: '2026-12-01' }));
  assert.equal(unsent.sentDate, '');
});

test('fix 17: Urdu sent date folds and re-marking sent keeps the recorded date', () => {
  assert.equal(normalizeReferralThanks(thanks({ sent: true, sentDate: '۲۰۲۶-۱۲-۰۱' })).sentDate, '2026-12-01');
  const sent = [thanks({ sent: true, sentDate: '2026-12-05' })];
  assert.equal(markReferralThanksSent(sent, 'T1')[0].sentDate, '2026-12-05');
  assert.equal(markReferralThanksSent(sent, 'T1', '2026-12-01')[0].sentDate, '2026-12-05');
});

test('fix 18: cancelled or archived referral link earns no thanks draft', () => {
  const link = { referrerCustomerId: 'CUST-A', referredCustomerId: 'CUST-B' };
  assert.equal(hasStoredReferralLink([link], 'CUST-A', 'CUST-B'), true);
  assert.equal(hasStoredReferralLink([{ ...link, status: 'cancelled' }], 'CUST-A', 'CUST-B'), false);
  assert.equal(hasStoredReferralLink([{ ...link, archived: true }], 'CUST-A', 'CUST-B'), false);
});

test('fix 19: thanks CSV guards formulas and quotes carriage returns', () => {
  const csv = referralThanksCsv([thanks({ message: '=2+2\rnext' })]);
  assert.ok(csv.includes(`"'=2+2\nnext"`), JSON.stringify(csv));
});

test('fix 20: thanks HTML escapes single quotes as well as angle brackets', () => {
  const html = referralThanksHtml(thanks({ message: "it's <b>shukriya</b>" }));
  assert.ok(html.includes('it&#39;s &lt;b&gt;shukriya&lt;/b&gt;'), html);
});
