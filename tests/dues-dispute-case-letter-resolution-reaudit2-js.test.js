/**
 * dues-dispute-case-letter-resolution-reaudit2-js.test.js — Dues
 * re-audit 2: dispute-cases + dispute-letters + dispute-resolutions.
 * 20 counted fixes, probe-first on the original code (0/20 -> 20/20):
 * stored backup shapes read back safely — placeholder-first fallback
 * fields read separately, currency/plus/fullwidth amounts, dot/slash
 * dates, punctuated/label/Urdu enum spellings, compound placeholders
 * never posing as an outcome/finding/sign-off while pure Urdu text
 * is kept, canonical id matching so one case never counts twice,
 * and a throwing getter on one restored row never hiding the rest.
 * Stored spellings are matched, never rewritten. Pattern-fake only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validDisputeDate, disputeMohallaKey, normalizeDisputeCase,
  buildDisputeSummary, openDisputeCases, findDisputeCase,
} from '../dispute-cases.js';
import {
  validResolutionDate, thresholdCents, normalizeResolution,
  normalizeResolutionPath, resolutionReadiness, buildResolutionSummary,
  findResolution, removeResolution,
} from '../dispute-resolutions.js';
import {
  validLetterMonth, letterStatus, buildOutcomeLetter,
  buildMonthlyDisputeView, logLetterSent, findLetterSends,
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

test('1 cases: placeholder amount falls back, currency/fullwidth/plus honoured', () => {
  assert.equal(normalizeDisputeCase(bc({ disputedAmount: '—', amount: 'Rs. 1,500' })).disputedAmount, 1500);
  assert.equal(normalizeDisputeCase(bc({ disputedAmount: 'Rs. ５００' })).disputedAmount, 500);
  assert.equal(normalizeDisputeCase(bc({ disputedAmount: '+500/-' })).disputedAmount, 500);
});
test('2 cases: dot/slash date and month, placeholder date falls back', () => {
  assert.equal(validDisputeDate('2026.10.12'), '2026-10-12');
  assert.equal(validDisputeDate('2026/10/12'), '2026-10-12');
  assert.equal(normalizeDisputeCase(bc({ dateOpened: 'n/a', date: '2026/10/12' })).dateOpened, '2026-10-12');
  assert.equal(normalizeDisputeCase(bc({ billMonth: '2026/10' })).billMonth, '2026-10');
});
test('3 cases: punctuated, label and Urdu reason/status honoured', () => {
  const a = normalizeDisputeCase(bc({ reason: 'Wrong Amount.', status: 'Open!' }));
  assert.equal(a.reason, 'wrong_amount');
  assert.equal(a.status, 'open');
  const b = normalizeDisputeCase(bc({ reason: 'غلط رقم', status: 'کھلا' }));
  assert.equal(b.reason, 'wrong_amount');
  assert.equal(b.status, 'open');
});
test('4 cases: compound placeholder outcome refused, Urdu outcome and evidence fallback kept', () => {
  assert.equal(normalizeDisputeCase(bc({ status: 'resolved', outcome: 'n/a - unknown' })), null);
  assert.equal(normalizeDisputeCase(bc({ status: 'resolved', outcome: 'رقم درست کر دی گئی' })).outcome, 'رقم درست کر دی گئی');
  assert.equal(normalizeDisputeCase(bc({ evidenceNote: '—', evidence: 'TID 9' })).evidenceNote, 'TID 9');
});
test('5 cases: mohalla colon/punctuation/Urdu prefix canonical key and filter', () => {
  assert.equal(disputeMohallaKey('Mohalla: Bani.'), 'BANII');
  assert.equal(disputeMohallaKey('محلہ بنی'), 'BANII');
  assert.equal(openDisputeCases([bc()], { mohalla: 'bani.' }).length, 1);
  assert.equal(openDisputeCases([bc()], { status: 'Open.', reason: 'Wrong Amount.' }).length, 1);
});
test('6 cases: canonical id duplicate counts once, placeholder id refused', () => {
  const s = buildDisputeSummary([bc({ id: 'D-001' }), bc({ id: 'd 001' })]);
  assert.equal(s.total, 1);
  assert.equal(s.totalDisputed, 500);
  assert.equal(normalizeDisputeCase(bc({ id: 'n/a' })), null);
  assert.equal(findDisputeCase([bc({ id: 'D-001' })], 'd001').id, 'D-001');
});
test('7 cases: throwing getter row/field never hides the rest', () => {
  const bad = bc({ id: 'd2' });
  Object.defineProperty(bad, 'id', { enumerable: true, get() { throw new Error('x'); } });
  const s = buildDisputeSummary([bc(), bad, bc({ id: 'd3' })]);
  assert.equal(s.total, 2);
  const named = bc();
  Object.defineProperty(named, 'customerName', { enumerable: true, get() { throw new Error('x'); } });
  assert.equal(normalizeDisputeCase(named).customerName, '');
});
test('8 resolutions: punctuated, label and Urdu path honoured', () => {
  assert.equal(normalizeResolutionPath('Correction.'), 'correction');
  assert.equal(normalizeResolutionPath('Matched Payment!'), 'matched_payment');
  assert.equal(normalizeResolutionPath('اصلاح'), 'correction');
  assert.equal(normalizeResolutionPath('write-off'), null);
});
test('9 resolutions: placeholder amount falls back, currency threshold cannot bypass gate', () => {
  assert.equal(normalizeResolution(br({ adjustmentAmount: '—', amount: 'Rs. ５,０００' })).adjustmentAmount, 5000);
  assert.equal(thresholdCents('Rs. 1,000'), 100000);
  assert.equal(resolutionReadiness(br(), 'Rs. 1,000').signOffRequired, true);
});
test('10 resolutions: dot/slash date, placeholder date falls back', () => {
  assert.equal(validResolutionDate('2026.10.20'), '2026-10-20');
  assert.equal(normalizeResolution(br({ dateResolved: 'n/a', date: '2026/10/20' })).dateResolved, '2026-10-20');
});
test('11 resolutions: compound placeholder is no sign-off, Urdu sign-off kept', () => {
  assert.equal(resolutionReadiness(br({ signOffNote: 'n/a - unknown' }), 1000).ready, false);
  assert.equal(resolutionReadiness(br({ signOffNote: 'مالک نے منظور کیا' }), 1000).ready, true);
});
test('12 resolutions: placeholder link falls back, numeric ids honoured', () => {
  const item = normalizeResolution(br({ caseId: 101, linkedId: '—', appliedLinkId: 909 }));
  assert.equal(item.caseId, '101');
  assert.equal(item.linkedId, '909');
});
test('13 resolutions: compound placeholder finding/outcome refused, Urdu kept', () => {
  assert.equal(normalizeResolution(br({ finding: 'n/a - unknown' })), null);
  assert.equal(normalizeResolution(br({ outcome: '—' })), null);
  assert.equal(normalizeResolution(br({ finding: 'بل میں دوہری رقم تھی' })).finding, 'بل میں دوہری رقم تھی');
});
test('14 resolutions: canonical caseId duplicate counts once, getter row isolated', () => {
  const s = buildResolutionSummary([br({ caseId: 'D-001' }), br({ caseId: 'd001' })]);
  assert.equal(s.total, 1);
  assert.equal(findResolution([br({ caseId: 'D-001' })], 'd 001').caseId, 'D-001');
  assert.equal(removeResolution([br({ caseId: 'D-001' })], 'd001').length, 0);
  const bad = br({ caseId: 'd2' });
  Object.defineProperty(bad, 'caseId', { enumerable: true, get() { throw new Error('x'); } });
  assert.equal(buildResolutionSummary([br(), bad]).total, 1);
});
test('15 letters: punctuated status/reason/path and Urdu variant honoured', () => {
  const letter = buildOutcomeLetter({
    caseRecord: { ...rc, status: 'Resolved.', reason: 'Wrong Amount.' },
    resolution: { ...corr, path: 'Correction.' },
    billTotal: 1500, paymentsReceived: 500, variant: 'اردو',
  });
  assert.equal(letter.variant, 'urdu');
  assert.equal(letter.reasonLabel, 'غلط رقم');
  assert.match(letter.text, /السلام علیکم/);
});
test('16 letters: currency/fullwidth/plus ledger and disputed figures honoured', () => {
  const letter = buildOutcomeLetter({
    caseRecord: { ...rc, disputedAmount: 'Rs. 500' },
    resolution: { ...corr, adjustmentAmount: 'Rs. 500' },
    billTotal: 'Rs. 1,500', paymentsReceived: '＋５００',
  });
  assert.equal(letter.disputedAmount, 500);
  assert.equal(letter.resultingBalance, 500);
});
test('17 letters: canonical id resolution is this case letter', () => {
  assert.equal(letterStatus(rc, { ...corr, caseId: 'd 001' }), 'ready');
  assert.equal(letterStatus({ ...rc, id: 101 }, { ...corr, caseId: '101' }), 'ready');
});
test('18 letters: monthly slash date, punctuated reason, placeholder outcome fallback', () => {
  const view = buildMonthlyDisputeView(
    [{ ...rc, reason: 'Double Charge.', outcome: 'n/a' }],
    [{ ...corr, dateResolved: '2026/10/20' }],
    '2026/10',
  );
  assert.equal(validLetterMonth('2026/10'), '2026-10');
  assert.equal(view.resolvedInMonth, 1);
  assert.equal(view.byReason[0].reason, 'double_charge');
  assert.equal(view.byOutcome[0].outcome, 'Done');
});
test('19 letters: send log canonical date/id/channel/variant, double spelling once', () => {
  let log = logLetterSent([], { caseId: 'D-001', customerId: 'C-1', sentAt: '2026/10/21', channel: 'WhatsApp.', variant: 'اردو' });
  assert.equal(log.length, 1);
  assert.equal(log[0].channel, 'whatsapp');
  assert.equal(log[0].variant, 'urdu');
  log = logLetterSent(log, { caseId: 'd001', customerId: 'C-1', sentAt: '2026-10-21', variant: 'urdu' });
  assert.equal(log.length, 1);
  assert.equal(findLetterSends(log, 'd 001').length, 1);
});
test('20 letters: throwing getter row isolated, placeholder name falls back to id', () => {
  const bad = { ...rc, id: 'D-002' };
  Object.defineProperty(bad, 'status', { enumerable: true, get() { throw new Error('x'); } });
  const view = buildMonthlyDisputeView([rc, bad], [corr], '2026-10');
  assert.equal(view.resolvedInMonth, 1);
  const letter = buildOutcomeLetter({
    caseRecord: { ...rc, customerName: '—' }, resolution: corr,
    billTotal: 1500, paymentsReceived: 500,
  });
  assert.equal(letter.customerName, '');
  assert.match(letter.text, /Assalam-o-Alaikum C-1,/);
});
