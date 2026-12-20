// Add Customer referral credits/eligibility/thanks re-audit pins.
// Pattern-fake data only; no real customer data anywhere below.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyReferralApplications, firstValidPayment, nextReferralId,
  planReferralApplications, queuedReferralTotalFor, reconcileReferralCredits,
  referralEntriesForReferrer, referralRemaining, sanitizeReferralCredits,
} from '../referral-credits.js';
import {
  foldEligible, normalizeReferralEligibility, normalizeReferralEligibilityList,
  recordReferralEligibility, referralEligibilityCsv,
} from '../referral-eligibility.js';
import {
  hasStoredReferralLink, markReferralThanksSent, normalizeReferralThanks,
  normalizeReferralThanksList, referralThanksCsv, removeReferralThanks,
} from '../referral-thanks.js';

const entry = (o = {}) => ({
  referralId: 'REF-101', referrerCustomerId: 'CUST-A', referredCustomerId: 'CUST-B',
  amount: 500, appliedAmount: 0, applications: [], status: 'queued',
  triggerPaymentId: 'PAY-1', triggerMonth: '2026-12',
  queuedAt: '2026-12-01T00:00:00.000Z', cancelledReason: '', ...o,
});
const elig = (o = {}) => ({
  id: 'E1', referrer: 'Cust A', referralId: 'REF-101', rule: 'first payment paid',
  eligible: true, dateChecked: '2026-12-01', note: '', ...o,
});
const thanks = (o = {}) => ({
  id: 'T1', referrerId: 'CUST-A', newCustomerId: 'CUST-B', message: 'Shukriya',
  language: 'roman', sent: false, sentDate: '', ...o,
});
const pay = { id: 'P1', date: '2026-12-01', amount: 1500 };
const cust = (payment, o = {}) => ({
  id: 'CUST-B', referredByCustomerId: 'CUST-A',
  bills: [{ month: '2026-12', payments: [payment] }], ...o,
});

test('fix 1: placeholder and zero-width credit ids cannot forge identity', () => {
  assert.deepEqual(sanitizeReferralCredits([entry({ referrerCustomerId: 'not set' })]), []);
  assert.deepEqual(sanitizeReferralCredits(
    [entry({ referrerCustomerId: 'CUST\u200b-A', referredCustomerId: 'CUST-A' })]), []);
  assert.equal(sanitizeReferralCredits(
    [entry(), entry({ referralId: 'REF-102', referredCustomerId: 'CUST\u200b-B' })]).length, 1);
  assert.equal(sanitizeReferralCredits([entry({ triggerPaymentId: 'not set' })])[0].triggerPaymentId, '');
});

test('fix 2: comma grouping is strict and fullwidth amounts fold', () => {
  assert.deepEqual(sanitizeReferralCredits([entry({ amount: '5,0,0' })]), []);
  assert.deepEqual(sanitizeReferralCredits([entry({ amount: ',500' })]), []);
  assert.equal(sanitizeReferralCredits([entry({ amount: '５００' })])[0].amount, 500);
  assert.equal(sanitizeReferralCredits([entry({ amount: '1,000' })])[0].amount, 1000);
});

test('fix 3: impossible queuedAt and out-of-range months are cleared/refused', () => {
  assert.equal(sanitizeReferralCredits([entry({ queuedAt: '2026-02-31T99:99:99Z' })])[0].queuedAt, '');
  assert.equal(sanitizeReferralCredits([entry({ triggerMonth: '0000-01' })])[0].triggerMonth, '');
  assert.equal(applyReferralApplications([entry()],
    [{ referralId: 'REF-101', amount: 100 }], '0000-01')[0].appliedAmount, 0);
});

test('fix 4: nextReferralId sees space/case/Urdu-digit spellings', () => {
  assert.equal(nextReferralId([{ referralId: ' ref-999 ' }, { referralId: 'REF-۹۹۸' }]), 'REF-1000');
});

test('fix 5: Cancelled status spelling stays cancelled', () => {
  assert.equal(sanitizeReferralCredits(
    [entry({ status: ' Cancelled ', cancelledReason: 'x' })])[0].status, 'cancelled');
});

test('fix 6: first payment refuses sub-paisa, placeholder id, void spellings', () => {
  assert.equal(firstValidPayment(cust({ ...pay, amount: 0.001 })), null);
  assert.equal(firstValidPayment(cust({ ...pay, amount: 500.005 })), null);
  assert.equal(firstValidPayment(cust({ ...pay, id: 'not set' })), null);
  assert.equal(firstValidPayment(cust({ ...pay, status: 'reversed' })), null);
  assert.equal(firstValidPayment(cust({ ...pay, voided: '1' })), null);
});

test('fix 7: deleted/archived customer or bill earns no credit', () => {
  assert.equal(reconcileReferralCredits(
    { customers: [{ id: 'CUST-A', deleted: true }, cust(pay)] }, []).created.length, 0);
  assert.equal(reconcileReferralCredits(
    { customers: [{ id: 'CUST-A' }, cust(pay, { archived: true })] }, []).created.length, 0);
  assert.equal(firstValidPayment(
    { bills: [{ month: '2026-12', deleted: true, payments: [pay] }] }), null);
});

test('fix 8: invalid now Date does not throw', () => {
  const out = reconcileReferralCredits(
    { customers: [{ id: 'CUST-A' }, cust(pay)] }, [], { now: new Date('junk') });
  assert.equal(out.created.length, 1);
  assert.ok(out.created[0].queuedAt);
});

test('fix 9: remaining honours applications over forged appliedAmount', () => {
  assert.equal(referralRemaining(entry(
    { appliedAmount: 0, applications: [{ month: '2026-12', amount: 500 }] })), 0);
  assert.equal(referralRemaining(entry(
    { appliedAmount: 100, applications: [{ month: '2026-12', amount: 300 }] })), 200);
});

test('fix 10: query customer id trim/zero-width folds', () => {
  assert.equal(queuedReferralTotalFor([entry()], ' CUST\u200b-A '), 500);
  assert.equal(planReferralApplications([entry()], ' CUST-A ', 500).length, 1);
  assert.equal(referralEntriesForReferrer([entry()], 'CUST\u200b-A').length, 1);
});

test('fix 11: eligibility placeholder refused, whitespace collapses', () => {
  assert.equal(normalizeReferralEligibility(elig({ referrer: 'not set' })), null);
  assert.equal(normalizeReferralEligibility(elig({ rule: 'TODO' })), null);
  assert.equal(normalizeReferralEligibility(
    elig({ referrer: 'Cust\u200b   A', rule: 'first\n  payment' })).referrer, 'Cust A');
});

test('fix 12: foldEligible punctuation, in-eligible, Urdu full stop', () => {
  assert.equal(foldEligible('yes!'), true);
  assert.equal(foldEligible('in-eligible'), false);
  assert.equal(foldEligible('جی ہاں۔'), true);
  assert.equal(foldEligible('نہیں۔'), false);
});

test('fix 13: fullwidth dates fold in eligibility and thanks', () => {
  assert.equal(normalizeReferralEligibility(
    elig({ dateChecked: '２０２６-１２-０１' })).dateChecked, '2026-12-01');
  assert.equal(normalizeReferralThanks(
    thanks({ sent: true, sentDate: '２０２６-１２-０１' })).sentDate, '2026-12-01');
});

test('fix 14: re-check referralId case variant same day is refused', () => {
  assert.equal(recordReferralEligibility([elig()],
    elig({ id: 'E2', referralId: 'ref-101', eligible: false })).length, 1);
});

test('fix 15: CSV formula behind zero-width marks stays guarded', () => {
  assert.ok(referralEligibilityCsv([elig({ referrer: '\u200b=2+2' })]).includes(`"'=2+2"`));
  assert.ok(referralThanksCsv([thanks({ message: '\u200b=2+2' })]).includes(`"'=2+2"`));
});

test('fix 16: thanks placeholder and zero-width-only fields refused', () => {
  assert.equal(normalizeReferralThanks(thanks({ message: '\u200b\u2060' })), null);
  assert.equal(normalizeReferralThanks(thanks({ referrerId: 'not set' })), null);
  assert.equal(normalizeReferralThanks(thanks({ message: 'TODO' })), null);
});

test('fix 17: junk alias does not block a valid alias', () => {
  assert.notEqual(normalizeReferralThanks(thanks({
    referrerId: '', referrer: 'CUST-A', newCustomerId: '', newCustomer: 'CUST-B',
    message: '', thankYou: 'Shukriya',
  })), null);
  assert.equal(hasStoredReferralLink(
    [{ referrerCustomerId: '', referrerId: 'CUST-A', referredCustomerId: 'CUST-B' }],
    'CUST-A', 'CUST-B'), true);
});

test('fix 18: language and sent alias folds', () => {
  assert.equal(normalizeReferralThanks(thanks({ language: 'ur-PK' })).language, 'urdu');
  assert.equal(normalizeReferralThanks(thanks({ language: 'Urdu (Nastaliq)' })).language, 'urdu');
  assert.equal(normalizeReferralThanks(thanks({ sent: 'ہاں' })).sent, true);
  assert.equal(normalizeReferralThanks(thanks({ sent: 'bhej diya' })).sent, true);
});

test('fix 19: dead link flags in any spelling block the draft', () => {
  const link = { referrerCustomerId: 'CUST-A', referredCustomerId: 'CUST-B' };
  assert.equal(hasStoredReferralLink([{ ...link, archived: 'yes' }], 'CUST-A', 'CUST-B'), false);
  assert.equal(hasStoredReferralLink([{ ...link, deleted: true }], 'CUST-A', 'CUST-B'), false);
  assert.equal(hasStoredReferralLink([{ ...link, status: 'void' }], 'CUST-A', 'CUST-B'), false);
});

test('fix 20: getter-throw rows skipped, unknown mark/remove identity', () => {
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeReferralEligibilityList([bad, elig()]).length, 1);
  assert.equal(normalizeReferralThanksList([bad, thanks()]).length, 1);
  assert.equal(sanitizeReferralCredits([bad, entry()]).length, 1);
  const list = normalizeReferralThanksList([thanks()]);
  assert.equal(markReferralThanksSent(list, 'NOPE'), list);
  assert.equal(removeReferralThanks(list, 'NOPE'), list);
});
