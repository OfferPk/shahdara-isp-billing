/**
 * dues-dispute-case-resolution-letter-js-batch.test.js — Dues List JS
 * batch: dispute-cases + dispute-resolutions + dispute-letters.
 * 20 verified fixes, probe-first on the original code:
 * cases: Urdu-digit date honoured, junk-glued date refused;
 * Urdu/comma disputed amount honoured; a sub-cent amount is not a
 * Rs. 0 dispute; duplicate case ids never double the summary;
 * CSV formula/CR guard; numeric ids accepted; billMonth folded
 * and validated. Resolutions: Urdu-digit threshold/amount (the
 * sign-off gate can no longer be bypassed by typing the threshold
 * in Urdu digits); sub-cent adjustment refused; duplicate caseId
 * never doubles adjustments; CSV guard; a placeholder dash is not
 * an owner sign-off; Urdu date honoured, junk date refused.
 * Letters: a blank/array ledger figure never zero-fills the
 * balance; Urdu/comma ledger figures and Urdu month honoured;
 * a junk disputed amount never prints as Rs. [object Object] or
 * Rs. null; another case's resolution is not this case's letter;
 * the same case stored twice counts once in the monthly view;
 * monthly CSV header/formula guard; junk send times refused and
 * a double-tap logs one send.
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validDisputeDate, normalizeDisputeCase, buildDisputeSummary, disputeCsv,
} from '../dispute-cases.js';
import {
  validResolutionDate, thresholdCents, normalizeResolution, signOffRequired,
  resolutionReadiness, resolutionChecklist, buildResolutionSummary,
  buildResolutionSummaryWithThreshold, resolutionCsv,
} from '../dispute-resolutions.js';
import {
  validLetterMonth, letterStatus, buildOutcomeLetter, buildMonthlyDisputeView,
  monthlyDisputeCsv, logLetterSent, findLetterSends,
} from '../dispute-letters.js';

const bc = (o = {}) => ({
  id: 'd1', customerId: 'c1', customerName: 'Fake Name', billId: 'b1',
  billMonth: '2026-10', disputedAmount: 500, reason: 'wrong_amount',
  status: 'open', dateOpened: '2026-10-12', mohalla: 'Bani', ...o,
});
const br = (o = {}) => ({
  caseId: 'd1', finding: 'Fake finding', outcome: 'Fake outcome',
  path: 'correction', adjustmentAmount: 5000, linkedId: 'k1',
  dateResolved: '2026-10-20', ...o,
});
const rc = {
  id: 'D-001', customerId: 'C-1', customerName: 'Fake', billId: 'B-1',
  billMonth: '2026-10', disputedAmount: 500, reason: 'double_charge',
  status: 'resolved', outcome: 'Done',
};
const corr = {
  caseId: 'D-001', finding: 'Fake finding', outcome: 'Done',
  path: 'correction', adjustmentAmount: 500, linkedId: 'K-9',
  dateResolved: '2026-10-20',
};

test('1 cases: Urdu-digit date honoured, junk-glued date refused', () => {
  assert.equal(validDisputeDate('۲۰۲۶-۱۰-۱۲'), '2026-10-12');
  assert.equal(validDisputeDate('2026-10-12XYZ'), null);
  assert.equal(validDisputeDate('2026-10-12T09:00:00'), '2026-10-12');
});
test('2 cases: Urdu/comma disputed amount honoured', () => {
  assert.equal(normalizeDisputeCase(bc({ disputedAmount: '۵۰۰' })).disputedAmount, 500);
  assert.equal(normalizeDisputeCase(bc({ disputedAmount: '1,500' })).disputedAmount, 1500);
});
test('3 cases: sub-cent amount is not a Rs. 0 dispute', () => {
  assert.equal(normalizeDisputeCase(bc({ disputedAmount: 0.001 })), null);
});
test('4 cases: duplicate case ids never double the summary', () => {
  const s = buildDisputeSummary([bc(), bc()]);
  assert.equal(s.total, 1);
  assert.equal(s.totalDisputed, 500);
});
test('5 cases: CSV formula and CR guard', () => {
  const csv = disputeCsv([bc({ customerName: '=2+2', evidenceNote: 'x\ry' })]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes('"x\ry"'));
});
test('6 cases: numeric ids accepted as the same id', () => {
  const item = normalizeDisputeCase(bc({ id: 101, customerId: 202, billId: 303 }));
  assert.equal(item.id, '101');
  assert.equal(item.customerId, '202');
  assert.equal(item.billId, '303');
});
test('7 cases: billMonth folded and validated', () => {
  assert.equal(normalizeDisputeCase(bc({ billMonth: '۲۰۲۶-۱۰' })).billMonth, '2026-10');
  assert.equal(normalizeDisputeCase(bc({ billMonth: 'junk' })).billMonth, '');
});
test('8 resolutions: Urdu threshold/amount cannot bypass sign-off', () => {
  assert.equal(thresholdCents('۱۰۰۰'), 100000);
  assert.equal(signOffRequired(br(), '۱۰۰۰'), true);
  assert.equal(normalizeResolution(br({ adjustmentAmount: '۵۰۰۰' })).adjustmentAmount, 5000);
});
test('9 resolutions: sub-cent adjustment refused', () => {
  assert.equal(normalizeResolution(br({ adjustmentAmount: 0.001 })), null);
});
test('10 resolutions: duplicate caseId never doubles adjustments', () => {
  const s = buildResolutionSummary([br(), br()]);
  assert.equal(s.total, 1);
  assert.equal(s.totalAdjustment, 5000);
});
test('11 resolutions: CSV formula and CR guard', () => {
  const csv = resolutionCsv([br({ finding: '=2+2', signOffNote: 'a\rb' })]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes('"a\rb"'));
});
test('12 resolutions: placeholder dash is not an owner sign-off', () => {
  const gate = resolutionReadiness(br({ signOffNote: '—' }), 1000);
  assert.equal(gate.ready, false);
  assert.equal(gate.signOffPresent, false);
  assert.equal(resolutionChecklist(br({ signOffNote: '-' }), 1000).complete, false);
  assert.equal(buildResolutionSummaryWithThreshold([br({ signOffNote: '—' })], 1000).awaitingSignOff, 1);
  assert.equal(resolutionReadiness(br({ signOffNote: 'Owner approved' }), 1000).ready, true);
});
test('13 resolutions: Urdu date honoured, junk date refused', () => {
  assert.equal(validResolutionDate('۲۰۲۶-۱۰-۲۰'), '2026-10-20');
  assert.equal(validResolutionDate('2026-10-20XYZ'), null);
});
test('14 letters: blank/array ledger never zero-fills the balance', () => {
  const letter = buildOutcomeLetter({ caseRecord: rc, resolution: corr, billTotal: '', paymentsReceived: [] });
  assert.equal(letter.resultingBalance, null);
  assert.match(letter.text, /not recorded/);
});
test('15 letters: Urdu/comma ledger and Urdu month honoured', () => {
  const letter = buildOutcomeLetter({ caseRecord: rc, resolution: corr, billTotal: '۱,۵۰۰', paymentsReceived: '۵۰۰' });
  assert.equal(letter.resultingBalance, 500);
  assert.equal(validLetterMonth('۲۰۲۶-۱۰'), '2026-10');
});
test('16 letters: junk disputed amount never leaks into the draft', () => {
  const letter = buildOutcomeLetter({
    caseRecord: { ...rc, disputedAmount: { x: 1 } }, resolution: corr,
    billTotal: 1500, paymentsReceived: 500,
  });
  assert.equal(letter.disputedAmount, null);
  assert.ok(!letter.text.includes('[object Object]'));
  assert.ok(!letter.text.includes('Rs. null'));
  const urdu = buildOutcomeLetter({
    caseRecord: { ...rc, disputedAmount: true }, resolution: corr,
    billTotal: 1500, paymentsReceived: 500, variant: 'urdu',
  });
  assert.ok(!urdu.text.includes('Rs. null'));
});
test('17 letters: another case resolution is not this letter', () => {
  assert.equal(letterStatus(rc, { ...corr, caseId: 'D-999' }), 'awaiting');
  assert.equal(letterStatus(rc, corr), 'ready');
});
test('18 letters: same case stored twice counts once monthly', () => {
  const view = buildMonthlyDisputeView([rc, rc], [corr], '2026-10');
  assert.equal(view.resolvedInMonth, 1);
  assert.equal(view.allResolved, 1);
});
test('19 letters: monthly CSV header and formula guard', () => {
  const csv = monthlyDisputeCsv(buildMonthlyDisputeView([{ ...rc, outcome: '=2+2' }], [corr], '2026-10'));
  assert.ok(csv.startsWith('section,reason,outcome,count\n'));
  assert.ok(csv.includes("'=2+2"));
});
test('20 letters: junk send time refused, double-tap logs once', () => {
  let log = logLetterSent([], { caseId: 'D-001', customerId: 'C-1', sentAt: 'not-a-time' });
  assert.equal(log.length, 0);
  const send = { caseId: 'D-001', customerId: 'C-1', sentAt: '2026-10-21T10:00:00Z', variant: 'roman' };
  log = logLetterSent(log, send);
  log = logLetterSent(log, send);
  assert.equal(findLetterSends(log, 'D-001').length, 1);
  log = logLetterSent(log, { ...send, sentAt: '2026-10-22T10:00:00Z' });
  assert.equal(findLetterSends(log, 'D-001').length, 2);
});
