// Add Customer referral/warranty JS batch (2026-12-18) — 20 verified
// fixes across referral-tracking.js, referral-outcome.js and
// warranty-returns.js. Pattern-fake data only; no real customer,
// supplier or serial data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeReferral, normalizeReferrals, findReferral, upsertReferral,
  removeReferral, deriveReferralStatuses, buildReferralReport,
  referralSummaryText, referralReportHtml, referralReportCsv,
} from '../referral-tracking.js';
import {
  validReferralOutcomeDate, normalizeReferralOutcomeList,
  recordReferralOutcome, removeReferralOutcome, findReferralOutcome,
  addReferralOutcomeNote, referralOutcomeCounts, referralOutcomeCsv,
  referralOutcomeHtml,
} from '../referral-outcome.js';
import {
  validRmaDate, normalizeRma, normalizeRmaList, findRma, upsertRma,
  removeRma, markRmaReplaced, rmasFiltered, awaitingRmas,
  buildRmaSummary, rmaSummaryText, rmaHtml, rmaCsv,
} from '../warranty-returns.js';

const referral = (referred, referrer, extra = {}) => ({
  referredCustomerId: referred, referrerCustomerId: referrer, ...extra,
});
const outcome = (extra = {}) => ({
  id: 'RO-1', referrer: 'Ahmed Raza', referredCustomer: 'Bilal Ahmed',
  outcome: 'joined', date: '2026-11-01', note: 'Online.', ...extra,
});
const rma = (extra = {}) => ({
  id: 'RMA-001', serial: 'ONU-111', deviceType: 'onu',
  supplier: 'Supplier A', faultNote: 'No power',
  dateSent: '2026-01-05', status: 'sent', ...extra,
});

test('fix 1: Urdu-digit, slash, non-padded, timed and month-name dates canonicalise in all three modules', () => {
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: '۲۰۲۶-۰۳-۰۵' })).date, '2026-03-05');
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: '2026/3/5' })).date, '2026-03-05');
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: '05/03/2026' })).date, '2026-03-05');
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: '5 مارچ 2026' })).date, '2026-03-05');
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: 'March 5, 2026' })).date, '2026-03-05');
  assert.equal(recordReferralOutcome([], outcome({ date: '۲۰۲۶-۱۱-۰۱' }))[0].date, '2026-11-01');
  assert.equal(validRmaDate('۲۰۲۶-۰۱-۰۵'), '2026-01-05');
  assert.equal(validRmaDate('2026-01-05T10:30:00'), '2026-01-05');
});

test('fix 2: placeholder years, impossible dates and garbage suffixes are refused', () => {
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: '0000-01-01' })).date, null);
  assert.equal(normalizeReferral(referral('c1', 'c2', { date: '1899-01-01' })).date, null);
  assert.equal(validReferralOutcomeDate('0000-01-01'), false);
  assert.equal(validReferralOutcomeDate('2026-02-30'), false);
  assert.equal(validRmaDate('2026-01-05garbage'), null);
  assert.equal(validRmaDate('2026-01-05T99:99'), null);
  assert.equal(normalizeRma(rma({ dateSent: '2026-01-05xyz' })), null);
});

test('fix 3: status, outcome and device variants (case, separator, label, Urdu) are recognised', () => {
  assert.equal(normalizeReferral(referral('c1', 'c2', { status: 'Not Eligible' })).status, 'not_eligible');
  assert.equal(normalizeReferral(referral('c1', 'c2', { status: 'نااہل' })).status, 'not_eligible');
  assert.equal(recordReferralOutcome([], outcome({ outcome: 'شامل' }))[0].outcome, 'joined');
  assert.equal(recordReferralOutcome([], outcome({ outcome: 'چھوڑ گیا' }))[0].outcome, 'left');
  assert.equal(normalizeRma(rma({ status: 'Sent to supplier', deviceType: 'ONU' })).status, 'sent');
  assert.equal(normalizeRma(rma({ status: 'Awaiting decision', deviceType: 'Other device' })).deviceType, 'other');
  assert.equal(normalizeRma(rma({ status: 'lost' })), null);
});

test('fix 4: archived, cancelled, deleted and opted-out records never count', () => {
  assert.equal(normalizeReferrals([
    referral('c1', 'c2', { archived: true }),
    referral('c3', 'c2', { status: 'cancelled' }),
    referral('c4', 'c2', { optOut: 'yes' }),
  ]).length, 0);
  assert.equal(normalizeReferralOutcomeList([
    outcome({ archived: true }),
    outcome({ id: 'RO-2', status: 'deleted', referredCustomer: 'X Y' }),
  ]).length, 0);
  assert.equal(buildRmaSummary([rma({ archived: true }), rma({ id: 'RMA-002', status: 'cancelled' })]).total, 0);
  assert.equal(awaitingRmas([rma({ deleted: true })], '2026-01-20').length, 0);
});

test('fix 5: self-referral under a spelling variant is refused', () => {
  assert.equal(normalizeReferral(referral('C-01', 'c1')), null);
  assert.equal(normalizeReferral(referral('c۱', 'c1')), null);
  assert.deepEqual(recordReferralOutcome([], outcome({ referredCustomer: 'ahmed  raza' })), []);
});

test('fix 6: duplicate identity ignores case, separators, Urdu digits and leading zeros', () => {
  assert.equal(normalizeReferrals([
    referral('c1', 'c2'), referral('C-01', 'c3'),
  ]).length, 1);
  assert.equal(normalizeReferralOutcomeList([
    outcome(), outcome({ id: 'ro 01', referredCustomer: 'Other One', date: '2026-11-02' }),
  ]).length, 1);
  const list = normalizeRmaList([rma(), rma({ id: 'rma 1', supplier: 'Supplier B' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].supplier, 'Supplier B');
});

test('fix 7: integer ids are accepted; boolean, float, object and array ids are refused', () => {
  assert.equal(normalizeReferral(referral(101, 102)).referredCustomerId, '101');
  assert.equal(normalizeReferral(referral(true, 'c2')), null);
  assert.equal(normalizeReferral(referral(1.5, 'c2')), null);
  assert.equal(recordReferralOutcome([], outcome({ id: 101 }))[0].id, '101');
  assert.equal(normalizeRma(rma({ id: true })), null);
  assert.equal(normalizeRma(rma({ id: {} })), null);
  assert.equal(normalizeRma(rma({ id: ['RMA-1'] })), null);
});

test('fix 8: zero-width/bidi-only fields are empty and newline forges collapse', () => {
  assert.equal(normalizeReferral(referral('c1', 'c2', { note: '​‮' })).note, null);
  assert.equal(normalizeRma(rma({ supplier: '​‮' })), null);
  assert.equal(normalizeReferralOutcomeList([outcome({ referrer: 'Ahmed\nRaza' })])[0].referrer, 'Ahmed Raza');
  assert.equal(normalizeRma(rma({ faultNote: 'line one\r\nline two' })).faultNote, 'line one line two');
});

test('fix 9: the activation gate accepts a Set and variant or numeric ids', () => {
  const rows = [referral('c1', 'c2'), referral('101', 'c2')];
  const derived = deriveReferralStatuses(rows, new Set(['C-01', 101]));
  assert.deepEqual(derived.map((r) => r.status), ['activated', 'activated']);
});

test('fix 10: find, remove, upsert and annotate match id spelling variants', () => {
  assert.equal(findReferral([referral('c1', 'c2')], 'C-01').referrerCustomerId, 'c2');
  assert.equal(removeReferral([referral('c1', 'c2')], 'c 1').length, 0);
  assert.equal(upsertReferral([referral('c1', 'c2')], referral('C-01', 'c3')).length, 1);
  assert.equal(findReferralOutcome([outcome()], 'ro 01').id, 'RO-1');
  assert.equal(removeReferralOutcome([outcome()], 'RO-۰۱').length, 0);
  assert.equal(findRma([rma()], 'rma 1').serial, 'ONU-111');
  assert.equal(removeRma([rma()], 'RMA-1').length, 0);
  assert.equal(upsertRma([rma()], rma({ id: 'rma-1', faultNote: 'Updated' })).length, 1);
});

test('fix 11: CSV formula cells are neutralised and CR cannot forge a row', () => {
  const report = buildReferralReport([referral('c1', 'c2')],
    { names: { c1: '=cmd', c2: 'A\rB' } });
  const csv = referralReportCsv(report);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('\r'));
  assert.ok(referralOutcomeCsv([outcome({ note: '=cmd' })]).includes('"\'=cmd"'));
  const rmaOut = rmaCsv([rma({ supplier: '=cmd', faultNote: 'a\rb' })]);
  assert.ok(rmaOut.includes("'=cmd"));
  assert.ok(!rmaOut.includes('\r'));
});

test('fix 12: HTML escaping covers single quotes and strips bidi controls', () => {
  const html = rmaHtml([rma({ supplier: "A'B‮" })]);
  assert.ok(html.includes('A&#39;B'));
  assert.ok(!html.includes('‮'));
  const report = buildReferralReport([referral('c1', 'c2')],
    { names: { c1: 'Ahmed‮evil', c2: 'Bilal' } });
  assert.ok(!referralReportHtml(report).includes('‮'));
  assert.ok(!referralOutcomeHtml(outcome({ referredCustomer: 'Bilal‮' })).includes('‮'));
});

test('fix 13: malformed report and summary inputs cannot crash or show NaN counts', () => {
  assert.equal(referralReportHtml([{ referrerName: 'X' }]),
    '<p class="empty-state">No referral records yet.</p>');
  const html = referralReportHtml([{
    referrerName: 'Bilal',
    referrals: [{ referredCustomerId: 'c1', referredName: 'Ahmed', status: 'activated' }],
  }]);
  assert.ok(html.includes('1 activated of 1'));
  assert.equal(rmaSummaryText({ total: 2, awaiting: 1 }),
    '2 warranty returns — 1 still with the supplier.');
  assert.equal(rmaSummaryText({ total: 'x', byStatus: null }),
    'No warranty returns recorded yet.');
});

test('fix 14: follow-ups dedupe, sort by date, and cannot be added twice', () => {
  const entry = normalizeReferralOutcomeList([outcome({
    followups: [
      { date: '2026-11-10', note: 'b' },
      { date: '2026-11-05', note: 'a' },
      { date: '2026-11-10', note: ' b ' },
    ],
  })])[0];
  assert.deepEqual(entry.followups.map((f) => f.note), ['a', 'b']);
  const once = addReferralOutcomeNote([outcome()], 'ro-01', '2026-11-10', 'hi');
  const twice = addReferralOutcomeNote(once, 'RO-1', '۲۰۲۶-۱۱-۱۰', 'hi');
  assert.equal(twice[0].followups.length, 1);
});

test('fix 15: outcome counts match name spelling variants and still sum to total', () => {
  const counts = referralOutcomeCounts(
    [outcome()], 'Ahmed  Raza', ['Bilal​Ahmed', 'bilal ahmed', 'Danish Ali'],
  );
  assert.deepEqual(counts, { joined: 1, stayed: 0, left: 0, noOutcome: 1, total: 2 });
});

test('fix 16: report and awaiting sorts are deterministic with natural id order', () => {
  const report = buildReferralReport([
    referral('c10', 'c2', { date: '2026-03-01' }),
    referral('c2x', 'c2', { date: '2026-03-01' }),
  ], { names: { c10: 'Same', c2x: 'Same', c2: 'Bilal' } });
  assert.deepEqual(report[0].referrals.map((r) => r.referredCustomerId), ['c2x', 'c10']);
  const awaiting = awaitingRmas([
    rma({ id: 'RMA-10', dateSent: '' }),
    rma({ id: 'RMA-2', serial: 'ONU-222', dateSent: '' }),
  ], '2026-01-20');
  assert.deepEqual(awaiting.map((r) => r.id), ['RMA-2', 'RMA-10']);
  assert.ok(referralSummaryText([referral('c1', 'C-02'), referral('c3', 'c2')])
    .endsWith('1 referrer'));
});

test('fix 17: a return date before the sent date is refused', () => {
  assert.equal(normalizeRma(rma({ status: 'repaired', dateReturned: '2026-01-01' })), null);
  assert.equal(normalizeRma(rma({ status: 'repaired', dateReturned: '2026-01-05' })).status, 'repaired');
});

test('fix 18: the replacement serial cannot be the faulty serial respelled', () => {
  assert.equal(markRmaReplaced([rma()], 'RMA-001', 'onu 111')[0].status, 'sent');
  assert.equal(markRmaReplaced([rma()], 'rma 1', 'ONU-222')[0].status, 'replaced');
});

test('fix 19: days away never goes negative for a future sent date', () => {
  assert.equal(awaitingRmas([rma({ dateSent: '2026-02-01' })], '2026-01-20')[0].daysAway, 0);
  assert.equal(awaitingRmas([rma()], '۲۰۲۶-۰۱-۲۰')[0].daysAway, 15);
});

test('fix 20: warranty filters accept label variants and supplier spacing variants', () => {
  assert.equal(rmasFiltered([rma()], { status: 'Sent to supplier', deviceType: 'ONU' }).length, 1);
  assert.equal(rmasFiltered([rma()], { supplier: 'supplier  a' }).length, 1);
  assert.equal(rmasFiltered([rma()], { supplier: 'Supplier B' }).length, 0);
});
