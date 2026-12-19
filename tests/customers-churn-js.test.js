// Customers churn/retention JS batch: 20 verified guards.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validChurnDate, validChurnMonth, buildMonthlyChurnSummary,
  churnSummaryText, churnHtml, churnCsv,
} from '../churn-summary.js';
import {
  sanitizeDisconnectDetails, sanitizeDisconnectHistory,
  sanitizeDisconnectDateTime, disconnectReasonLabelKey,
  buildWinBackQueue, buildWinBackOfferText, buildDisconnectAnalytics,
} from '../churn-winback.js';
import {
  validRetentionReviewDay, normalizeRetentionReviewList,
  findRetentionReview, removeRetentionReview,
  overdueRetentionReviews, retentionReviewCsv,
} from '../retention-review.js';

test('1 churn dates/months fold Urdu digits and slash separators', () => {
  assert.equal(validChurnDate('۲۰۲۶-۱۲-۰۵'), '2026-12-05');
  assert.equal(validChurnDate('2026/12/05'), '2026-12-05');
  assert.equal(validChurnMonth('۲۰۲۶-۱۲'), '2026-12');
  assert.equal(validChurnMonth('2026/12'), '2026-12');
  assert.equal(validChurnMonth('2026-1'), null);
});

test('2 churn datetime suffix forge is refused', () => {
  assert.equal(validChurnDate('2026-12-05garbage'), null);
  assert.equal(validChurnDate('2026-12-05T99:99'), null);
  assert.equal(validChurnDate('2026-12-05T10:30:00'), '2026-12-05');
});

test('3 duplicate churn customer variants count once, numeric id counts', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'C-1', name: 'Fake One', joinedDate: '2026-11-01' },
    { id: 'c_01', name: 'Fake One Again', joinedDate: '2026-11-01' },
    { id: 7, name: 'Fake Seven', joinedDate: '2026-12-03' },
  ] });
  assert.equal(view.start, 1);
  assert.equal(view.newCustomers, 1);
  assert.equal(view.end, 2);
  assert.equal(view.reconciles, true);
});

test('4 churn name forge characters clean to one line, placeholder falls back to id', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'C-2', name: 'Fake\nInjected\u202E Name\u200B', joinedDate: '2026-12-04' },
    { id: 'C-3', name: 'unknown', joinedDate: '2026-12-05' },
  ] });
  assert.deepEqual(view.newList.map((r) => r.customerName), ['C-3', 'Fake Injected Name']);
});

test('5 at-risk duplicate variants count once, numeric id counts', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [], atRisk: [
    { customerId: 'C-1', monthlyAmount: 1000 },
    { customerId: 'c-1', monthlyAmount: 1000 },
    { customerId: 7, monthlyAmount: 500 },
  ] });
  assert.equal(view.atRiskCount, 2);
  assert.equal(view.revenueAtRisk, 1500);
});

test('6 at-risk amounts: grouped/Urdu parse, hex/exp/array/sub-cent/unsafe unknown', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [], atRisk: [
    { customerId: 'A', monthlyAmount: '1,500' },
    { customerId: 'B', monthlyAmount: '۱۵۰۰' },
    { customerId: 'C', monthlyAmount: '0x10' },
    { customerId: 'D', monthlyAmount: '1e3' },
    { customerId: 'E', monthlyAmount: [100] },
    { customerId: 'F', monthlyAmount: 10.005 },
    { customerId: 'G', monthlyAmount: 1e20 },
  ] });
  assert.equal(view.revenueAtRisk, 3000);
  assert.equal(view.atRiskUnknownAmount, 5);
});

test('7 churn CSV neutralises formula names and quotes CR', () => {
  const view = buildMonthlyChurnSummary({ month: '2026-12', customers: [
    { id: 'C-2', name: '=HYPERLINK("x")', joinedDate: '2026-12-04' },
  ] });
  const csv = churnCsv(view);
  assert.match(csv, /"'=HYPERLINK/);
  assert.doesNotMatch(csv, /\r/);
});

test('8 malformed churn view cannot inject markup or NaN', () => {
  const forged = { month: 'x\ny', start: '<script>x</script>', newCustomers: undefined,
    departed: 0, stayed: 0, end: 0, netChange: NaN, churnRate: 0,
    churnRatePercent: '<i>', revenueAtRisk: '<b>9</b>', atRiskCount: 0,
    basis: 'b', assumptions: [], newList: [], departedList: [], reconciles: true };
  assert.doesNotMatch(churnHtml(forged), /<script>/);
  assert.doesNotMatch(churnSummaryText(forged), /NaN|undefined|<i>/);
  assert.doesNotMatch(churnCsv(forged), /<b>/);
});

test('9 disconnect reason label never reads through the prototype', () => {
  assert.equal(disconnectReasonLabelKey('constructor'), 'winback_reason_not_recorded');
  assert.equal(disconnectReasonLabelKey('toString'), 'winback_reason_not_recorded');
  assert.equal(disconnectReasonLabelKey('shifted'), 'winback_reason_shifted');
  // Stored-key strictness pin stays: case variants are not recorded.
  assert.equal(sanitizeDisconnectDetails({ disconnectReason: 'Competitor' }).disconnectReason, '');
});

test('10 disconnect datetime must be a real date and clock time, Urdu folds', () => {
  assert.equal(sanitizeDisconnectDateTime('2026-02-30T99:99'), null);
  assert.equal(sanitizeDisconnectDateTime('0000-01-01T10:00'), null);
  assert.equal(sanitizeDisconnectDateTime('۲۰۲۶-۱۲-۰۵T۱۰:۳۰'), '2026-12-05T10:30');
  assert.equal(sanitizeDisconnectDateTime('2026-12-05'), '2026-12-05T00:00');
});

test('11 disconnect note cleans forge characters and caps surrogate-safely', () => {
  const note = sanitizeDisconnectDetails({ disconnectNote: 'a\u202Eevil\nline2\u200B' }).disconnectNote;
  assert.equal(note, 'aevil line2');
  const capped = sanitizeDisconnectDetails({ disconnectNote: 'x'.repeat(499) + '\u{1F600}tail' }).disconnectNote;
  assert.equal(capped.length, 499);
  assert.doesNotMatch(capped, /[\uD800-\uDBFF]$/);
});

test('12 disconnect history dedupes identical events and sorts by time', () => {
  const entry = { archivedAt: '2026-12-01T10:00', disconnectReason: 'shifted', winBackEligible: true, disconnectNote: 'n' };
  const history = sanitizeDisconnectHistory([
    entry, { ...entry },
    { archivedAt: '2026-11-01T10:00', disconnectReason: 'competitor', winBackEligible: false, disconnectNote: '' },
  ]);
  assert.equal(history.length, 2);
  assert.equal(history[0].archivedAt, '2026-11-01T10:00');
});

const queueCustomer = (over = {}) => ({
  id: 'C-1', customerNumber: 1, name: 'Fake One', phone: '03000000001',
  mohalla: 'Fake Mohalla', archived: true, archivedAt: '2026-12-05T10:00',
  disconnectReason: 'shifted', winBackEligible: true, ...over,
});

test('13 win-back queue dedupes customers and excludes opted-out/deleted', () => {
  const queue = buildWinBackQueue({ customers: [
    queueCustomer(),
    queueCustomer({ id: 'c-1', name: 'Fake One Again' }),
    queueCustomer({ id: 'C-2', doNotContact: true }),
    queueCustomer({ id: 'C-3', deleted: true }),
    queueCustomer({ id: 'C-4', optOut: true }),
  ] });
  assert.deepEqual(queue.map((r) => r.customerId), ['C-1']);
});

test('14 queue phone/archivedAt/number/name fields are honest and clean', () => {
  const [row] = buildWinBackQueue({ customers: [
    queueCustomer({ customerNumber: '۱۰', name: 'Fake\nOne\u202E', phone: '0000', archivedAt: 'garbage' }),
  ] });
  assert.equal(row.customerNumber, 10);
  assert.equal(row.customerName, 'Fake One');
  assert.equal(row.hasPhone, false);
  assert.equal(row.archivedAt, null);
  const [urdu] = buildWinBackQueue({ customers: [queueCustomer({ phone: '۰۳۰۰۰۰۰۰۰۰۱' })] });
  assert.equal(urdu.phone, '03000000001');
  assert.equal(urdu.hasPhone, true);
});

test('15 win-back offer name is one clean line, placeholder becomes Customer', () => {
  assert.match(buildWinBackOfferText({ name: 'Fake\nInjected\u202E' }), /Fake Injected/);
  assert.doesNotMatch(buildWinBackOfferText({ name: 'Fake\nInjected' }), /\n/);
  assert.match(buildWinBackOfferText({ name: 'unknown' }), /Customer/);
  assert.match(buildWinBackOfferText({ name: { toString: () => 'ObjName' } }), /Customer/);
});

test('16 disconnect analytics dedupes and only real archivedAt counts this month', () => {
  const analytics = buildDisconnectAnalytics({ customers: [
    queueCustomer({ archivedAt: '2026-12-99T10:00', winBackOfferSentAt: '2026-12-10T10:00' }),
    queueCustomer({ id: 'c-1', archivedAt: '2026-12-10T10:00' }),
    queueCustomer({ id: 'C-9', archivedAt: '۲۰۲۶-۱۲-۱۰T۱۰:۰۰' }),
  ] }, new Date('2026-12-15T10:00:00'));
  assert.equal(analytics.totalArchived, 2);
  assert.equal(analytics.byReason.find((r) => r.reason === 'shifted').allTime, 2);
  assert.equal(analytics.byReason.find((r) => r.reason === 'shifted').thisMonth, 1);
  assert.equal(analytics.winBackEligibleCount, 2);
});

const review = (over = {}) => ({
  id: 'RR-1', reviewDate: '2026-11-01', reviewer: 'Fake Reviewer',
  sectionsChecked: ['Records'], findings: [], followUpNote: '',
  nextReviewDate: '2027-05-01', ...over,
});

test('17 retention dates refuse year 0000 and fold Urdu digits', () => {
  assert.equal(validRetentionReviewDay('0000-01-01'), false);
  assert.equal(validRetentionReviewDay('۲۰۲۶-۱۱-۰۵'), true);
  const [row] = normalizeRetentionReviewList([review({ reviewDate: '۲۰۲۶-۱۱-۰۱', nextReviewDate: '۲۰۲۶-۱۲-۰۱' })]);
  assert.equal(row.reviewDate, '2026-11-01');
  assert.equal(row.nextReviewDate, '2026-12-01');
  assert.equal(overdueRetentionReviews([row], '۲۰۲۶-۱۲-۰۲').length, 1);
});

test('18 retention numeric id counts, duplicate variants once, variant lookup works', () => {
  const list = normalizeRetentionReviewList([
    review(), review({ id: 'rr_01', reviewer: 'Dup' }), review({ id: 9, reviewer: 'Num' }),
  ]);
  assert.deepEqual(list.map((r) => r.id), ['RR-1', '9']);
  assert.equal(findRetentionReview(list, ' rr-1 ').reviewer, 'Fake Reviewer');
  assert.equal(findRetentionReview(list, 9).reviewer, 'Num');
  assert.equal(removeRetentionReview(list, 'RR_1').length, 1);
});

test('19 retention text cleans, sections dedupe invisibly, duplicate findings once', () => {
  const [row] = normalizeRetentionReviewList([review({
    reviewer: 'Fake\nReviewer\u202E',
    sectionsChecked: ['Records', 'records\u200B', 'Who reads'],
    findings: [
      { section: 'Records', finding: 'f', followUpDate: '2026-11-20' },
      { section: 'records', finding: 'F', followUpDate: '2026-11-20' },
    ],
    followUpNote: 'note\nline2',
  })]);
  assert.equal(row.reviewer, 'Fake Reviewer');
  assert.deepEqual(row.sectionsChecked, ['Records', 'Who reads']);
  assert.equal(row.findings.length, 1);
  assert.equal(row.followUpNote, 'note line2');
});

test('20 retention CSV neutralises formula cells', () => {
  const csv = retentionReviewCsv([review({ reviewer: '=cmd', followUpNote: '@sum' })]);
  assert.match(csv, /'=cmd/);
  assert.match(csv, /'@sum/);
  assert.doesNotMatch(csv, /\r/);
});
