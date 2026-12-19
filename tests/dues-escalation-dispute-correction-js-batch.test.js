import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEscalationLadder, normalizeEscalationThresholds, stepForDaysOverdue, buildEscalationDraft, logEscalationSent, lastEscalationSent, escalationCsv } from '../escalation-ladder.js';
import { normalizeFollowUp, normalizeFollowUpList, followUpsForOwner, buildFollowUpQueue, buildFollowUpSummary, followUpCsv } from '../dispute-followups.js';
import { normalizeBillingCorrection, correctionSummaryText, correctionCsv } from '../billing-corrections.js';

const bill = (o = {}) => ({ customerId: 'c1', customerName: 'Pattern Ahmed', mohalla: 'Pattern Mohalla', billMonth: '2026-10', dueDate: '2026-10-01', balanceDue: 1500, ...o });
const follow = (o = {}) => ({ id: 'FU-1', caseId: 'DISP-1', customerId: 'CUST-76', owner: 'Saad', nextFollowUpDate: '2026-11-10', lastFollowUpDate: '2026-11-03', escalationStep: 'reminder', note: 'call back', ...o });
const corr = (o = {}) => ({ id: 'CORR-1', customerId: 'CUST-76', customerName: 'Pattern School', originalBillId: 'BILL-1', errorKind: 'wrong_amount', originalAmountCents: 250000, correctedAmountCents: 200000, reason: 'wrong price', approver: 'Owner', date: '2026-11-04', ...o });

test('1 numeric customerId kept as text', () => {
  assert.equal(buildEscalationLadder({ today: '2026-11-03', bills: [bill({ customerId: 123 })] }).rows[0].customerId, '123');
});
test('2 Urdu/comma money parsed; boolean and 3-decimal refused', () => {
  const l = buildEscalationLadder({ today: '2026-11-03', bills: [bill({ balanceDue: '۱,۵۰۰' }), bill({ customerId: 'c2', balanceDue: true }), bill({ customerId: 'c3', balanceDue: 1500.555 })] });
  assert.equal(l.rows.length, 1); assert.equal(l.rows[0].amount, 1500);
});
test('3 duplicate bill same customer+month counted once', () => {
  const l = buildEscalationLadder({ today: '2026-11-03', bills: [bill(), bill()] });
  assert.equal(l.rows[0].amount, 1500); assert.equal(l.rows[0].billCount, 1);
});
test('4 boolean/array thresholds fall back per field', () => {
  assert.equal(normalizeEscalationThresholds({ gentleDays: true, firmDays: 10, finalDays: 30 }).gentleDays, 1);
  assert.equal(normalizeEscalationThresholds({ gentleDays: [3], firmDays: 10, finalDays: 30 }).gentleDays, 1);
});
test('5 step needs a whole number of days', () => {
  assert.equal(stepForDaysOverdue(7.9), null);
  assert.equal(stepForDaysOverdue('30'), null);
  assert.equal(stepForDaysOverdue(true), null);
  assert.equal(stepForDaysOverdue(30), 'final');
});
test('6 draft cleans control characters and refuses negative amount/fractional days', () => {
  const d = buildEscalationDraft({ customerName: 'Ahmed\nFINAL: pay now', amount: -500, dueDate: '2026-10-01', daysOverdue: 7.9, step: 'gentle' });
  assert.ok(!d.text.includes('\n')); assert.ok(!d.text.includes('-500')); assert.ok(!d.text.includes('7.9'));
});
test('7 send log needs a real send time and dedupes double-tap', () => {
  let log = logEscalationSent([], { customerId: 'c1', step: 'gentle', sentAt: 'kal' });
  log = logEscalationSent(log, { customerId: 'c1', step: 'gentle', sentAt: '2026-11-01T10:00:00.000Z' });
  log = logEscalationSent(log, { customerId: 'c1', step: 'gentle', sentAt: '2026-11-01T10:00:00.000Z' });
  assert.equal(log.length, 1);
});
test('8 last sent is latest valid step; CSV formula guarded', () => {
  const last = lastEscalationSent([
    { customerId: 'c1', step: 'final', sentAt: '2026-11-02T10:00:00Z' },
    { customerId: 'c1', step: 'gentle', sentAt: '2026-11-01T10:00:00Z' },
    { customerId: 'c1', step: 'shout', sentAt: '2026-11-03T10:00:00Z' },
  ], 'c1');
  assert.equal(last.step, 'final');
  assert.ok(escalationCsv(buildEscalationLadder({ today: '2026-11-03', bills: [bill({ customerName: '=2+5' })] })).includes("'=2+5"));
});
test('9 numeric follow-up ids kept as text', () => {
  assert.equal(normalizeFollowUp(follow({ id: 7, caseId: 9, customerId: 11 })).caseId, '9');
});
test('10 duplicate follow-up for a case: last record wins', () => {
  const dl = normalizeFollowUpList([follow(), follow({ id: 'FU-2', nextFollowUpDate: '2026-11-20' })]);
  assert.equal(dl.length, 1); assert.equal(dl[0].nextFollowUpDate, '2026-11-20');
});
test('11 duplicate case appears once in queue', () => {
  const q = buildFollowUpQueue([{ id: 'DISP-1', status: 'open' }, { id: 'DISP-1', status: 'open' }], [follow()], '2026-11-04');
  assert.equal(q.length, 1);
});
test('12 owner filter folds case; control characters cleaned', () => {
  assert.equal(followUpsForOwner([follow({ owner: 'Saad\nX' })], 'saad x').length, 1);
});
test('13 duplicate follow-up id across cases: last record wins', () => {
  const dl = normalizeFollowUpList([follow(), follow({ caseId: 'DISP-2' })]);
  assert.equal(dl.length, 1); assert.equal(dl[0].caseId, 'DISP-2');
});
test('14 follow-up CSV formula guarded', () => {
  const csv = followUpCsv([{ caseId: 'D1', customerId: '', customerName: '=cmd', billId: '', reason: '', status: 'open', owner: '', nextFollowUpDate: null, lastFollowUpDate: null, escalationStep: 'none', overdue: false, daysOverdue: 0, note: '+x' }]);
  assert.ok(csv.includes("'=cmd"));
});
test('15 summary never reports NaN overdue days', () => {
  assert.equal(buildFollowUpSummary([{ overdue: true, daysOverdue: 'abc', nextFollowUpDate: '2026-11-01' }]).mostOverdueDays, 0);
});
test('16 correction rupees string strict: Urdu/comma ok, 3-decimal refused', () => {
  assert.equal(normalizeBillingCorrection(corr({ originalAmountCents: undefined, originalAmount: '۲,۵۰۰', correctedAmountCents: undefined, correctedAmount: '2000.555' })), null);
  assert.equal(normalizeBillingCorrection(corr({ originalAmountCents: undefined, originalAmount: '۲,۵۰۰' })).originalAmountCents, 250000);
});
test('17 error kind folds case/spaces', () => {
  assert.equal(normalizeBillingCorrection(corr({ errorKind: 'Wrong Amount' })).errorKind, 'wrong_amount');
});
test('18 boolean id refused; control characters cleaned in reason', () => {
  assert.equal(normalizeBillingCorrection(corr({ id: true })), null);
  assert.equal(normalizeBillingCorrection(corr({ reason: 'wrong\nprice' })).reason, 'wrong price');
});
test('19 paisa shown with two decimals', () => {
  assert.ok(correctionSummaryText([corr({ correctedAmountCents: 250050 })]).includes('PKR 2,500.50'));
});
test('20 correction CSV formula guarded', () => {
  assert.ok(correctionCsv([corr({ reason: '=2+5' })]).includes("'=2+5"));
});
