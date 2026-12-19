import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLedgerBillMonth, ledgerBillMonthMatches, ledgerBillMonthSummary } from '../ledger-bill-month.js';
import { sanitizePauseFields, validatePauseFields, pauseMonthsBetween, isBillingPaused, buildExpiredVacationHoldQueue, pauseSkippedMonthsOnResume } from '../pause-billing.js';
import { normalizeBillingLink, normalizeBillingLinkList, recordBillingLink, unlinkBillingLink, billingLinkCombinedDues, billingLinkCsv, billingLinkText } from '../billing-link.js';

// Dues ledger-bill-month / pause-billing / billing-link JS batch.
// Pattern-fake fixtures only; no real customer data.
const link = { id: 'BL-1', customer: 'Ahmed Raza', primaryConnection: 'CONN-HOUSE', linkedConnection: 'CONN-SHOP', linkDate: '2026-01-05', linkNote: 'House and shop.' };

test('1 ledger month accepts Urdu and Arabic-Indic digits', () => {
  assert.equal(normalizeLedgerBillMonth('۲۰۲۶-۰۳'), '2026-03');
  assert.equal(normalizeLedgerBillMonth('٢٠٢٦-١١'), '2026-11');
});
test('2 ledger entry month with spaces and Urdu digits still matches', () => {
  assert.equal(ledgerBillMonthMatches({ month: ' ۲۰۲۶-۰۳ ' }, '2026-03'), true);
  assert.equal(ledgerBillMonthMatches({ month: '2026-04' }, '2026-03'), false);
});
test('3 ledger summary reads comma and Urdu-digit string amounts', () => {
  assert.deepEqual(ledgerBillMonthSummary([{ amount: '1,500' }, { amount: '۱۵۰۰' }]), { count: 2, total: 3000 });
});
test('4 ledger summary skips voided rows in string and status shapes', () => {
  assert.deepEqual(ledgerBillMonthSummary([
    { amount: 1000, voided: 'true' }, { amount: 2000, status: 'voided' },
    { amount: 500, voided: 1 }, { amount: 700 },
  ]), { count: 1, total: 700 });
});
test('5 ledger summary is not poisoned by Infinity or boolean amounts', () => {
  assert.deepEqual(ledgerBillMonthSummary([{ amount: Infinity }, { amount: true }, { amount: 1000 }]), { count: 3, total: 1000 });
});
test('6 ledger summary counts a duplicated payment id once', () => {
  assert.deepEqual(ledgerBillMonthSummary([
    { paymentId: 'seed-1', amount: 1000 }, { paymentId: 'seed-1', amount: 1000 }, { amount: 500 },
  ]), { count: 2, total: 1500 });
});
test('7 pause dates in Urdu digits sanitize and pause billing', () => {
  const c = { paused: true, pauseStartDate: '۲۰۲۶-۱۱-۰۵', autoResumeDate: '۲۰۲۷-۰۱-۱۰', pauseSkippedMonths: [] };
  assert.equal(sanitizePauseFields(c).pauseStartDate, '2026-11-05');
  assert.equal(isBillingPaused(c, '2026-12'), true);
  assert.equal(isBillingPaused(c, '2027-01'), false);
});
test('8 skipped months in Urdu digits or spaces sanitize and dedupe', () => {
  assert.deepEqual(sanitizePauseFields({ pauseSkippedMonths: ['۲۰۲۶-۱۱', ' 2026-11 ', '2026-10'] }).pauseSkippedMonths, ['2026-10', '2026-11']);
});
test('9 validate treats spaces-only auto-resume as none and reads Urdu dates', () => {
  assert.equal(validatePauseFields({ paused: true, pauseStartDate: '2026-11-05', autoResumeDate: '   ' }), null);
  assert.match(validatePauseFields({ paused: true, pauseStartDate: '2026-11-05', autoResumeDate: '۲۰۲۶-۱۱-۰۱' }), /after the pause/);
});
test('10 pauseMonthsBetween caps at exactly 120 months', () => {
  assert.equal(pauseMonthsBetween('2026-01', '2040-01').length, 120);
});
test('11 expired-hold queue dedupes the same customer id', () => {
  const row = { id: 'c1', customerNumber: 1, name: 'Ahmed Raza', paused: true, pauseStartDate: '2026-01-01', autoResumeDate: '2026-02-01' };
  assert.equal(buildExpiredVacationHoldQueue([row, { ...row }], '2026-03-01').length, 1);
});
test('12 expired-hold queue strips bidi and control characters from names', () => {
  const row = { id: 'c2', customerNumber: 2, name: 'Ahmed‮Raza', paused: true, pauseStartDate: '2026-01-01', autoResumeDate: '2026-02-01' };
  assert.equal(buildExpiredVacationHoldQueue([row], '2026-03-01')[0].name, 'AhmedRaza');
});
test('13 resume does not flag a month billed in Urdu-digit or spaced shape', () => {
  const c = { paused: true, pauseStartDate: '2026-10-20', pauseSkippedMonths: [], bills: [{ month: ' ۲۰۲۶-۱۰ ' }] };
  assert.deepEqual(pauseSkippedMonthsOnResume(c, '۲۰۲۶-۱۲'), ['2026-11']);
});
test('14 billing link dates in Urdu digits are accepted and normalized', () => {
  const rec = normalizeBillingLink({ ...link, linkDate: '۲۰۲۶-۰۱-۰۵' });
  assert.equal(rec.linkDate, '2026-01-05');
  assert.equal(unlinkBillingLink([link], 'BL-1', '۲۰۲۶-۰۴-۱۰')[0].dateUnlinked, '2026-04-10');
});
test('15 placeholder customer or connection values are refused', () => {
  assert.equal(recordBillingLink([], { ...link, customer: 'null' }), null);
  assert.equal(recordBillingLink([], { ...link, primaryConnection: 'N/A' }), null);
  assert.equal(recordBillingLink([], { ...link, linkedConnection: '-' }), null);
});
test('16 billing link strips bidi and control characters', () => {
  const rec = normalizeBillingLink({ ...link, customer: 'Ahmed‮ Raza', linkNote: 'notehere' });
  assert.equal(rec.customer, 'Ahmed Raza');
  assert.equal(rec.linkNote, 'notehere');
});
test('17 unlink before the link date is refused', () => {
  assert.deepEqual(unlinkBillingLink([link], 'BL-1', '2025-12-01'), normalizeBillingLinkList([link]));
  assert.equal(normalizeBillingLink({ ...link, dateUnlinked: '2025-12-01' }), null);
});
test('18 CSV cells cannot start a spreadsheet formula', () => {
  const csv = billingLinkCsv([{ ...link, customer: '=2+5', linkNote: '@SUM(A1:A9)' }]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'@SUM(A1:A9)"));
});
test('19 combined dues match connection ids case-insensitively and report unreadable amounts', () => {
  const view = billingLinkCombinedDues(link, [
    { connectionId: 'conn-house', amountCents: 150000 },
    { connectionId: 'CONN-SHOP', amount: 'not-a-number' },
  ]);
  assert.equal(view.primaryCents, 150000);
  assert.deepEqual(view.missing, ['CONN-SHOP']);
  assert.equal(view.totalCents, 150000);
});
test('20 link text is safe for a missing record', () => {
  assert.equal(billingLinkText(null), '');
  assert.equal(billingLinkText(undefined), '');
});
