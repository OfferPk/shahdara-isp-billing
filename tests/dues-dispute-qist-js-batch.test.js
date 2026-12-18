/**
 * dues-dispute-qist-js-batch.test.js — Dues List JS batch:
 * disputed-balance + repayment-plan + payment-difficulty.
 * 20 verified fixes (probe 0/20 before, 20/20 after):
 * 1 disputed strict decimal money (no hex/scientific/array, no
 *   rounds-to-zero, no unsafe cents) + strict display format
 * 2 disputed numeric customer/bill/case ids match string form
 * 3 'escalated to owner' counts as the open status it names
 * 4 duplicated stored case/bill rows counted once
 * 5 month-only case matches bill id+month; different bill id never
 * 6 reminder draft amounts from integer cents, impossible due date
 *   and negative/fractional days never render, name spoofing stripped
 * 7 disputed CSV formula injection + HTML numeric-cell coercion
 * 8 repayment strict decimal amount/paid (3000.555 pin kept)
 * 9 repayment numeric ids + stored ' Closed ' canon
 * 10 duplicated stored plan counted once in follow-up queue
 * 11 split instalments chronological, no duplicate dates, no zero
 * 12 monthly due dates capped, never past year 9999
 * 13 closed plan takes no payment; sequence string accepted
 * 14 close needs instalments covering arrears; first reason kept
 * 15 repayment names null/prototype safe + CSV formula guard
 * 16 difficulty numeric id find/remove
 * 17 same talk recorded twice (double tap) is one note
 * 18 customer fold: spacing/case/Urdu marks one spelling
 * 19 punctuation-only note refused, Urdu full stop once, bidi stripped
 * 20 difficulty CSV formula injection guard
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../disputed-balance.js';
import * as R from '../repayment-plan.js';
import * as P from '../payment-difficulty.js';

const oc = (o = {}) => ({ id: 'd1', customerId: 'c1', billId: 'b1', billMonth: '2026-10', disputedAmount: 300, status: 'open', ...o });
const basePlan = { id: 'rp1', customerId: 'c1', arrearsBalance: 900, instalments: [{ dueDate: '2026-10-01', amount: 900, paidAmount: 0 }], status: 'open' };

test('1 disputed strict money', () => {
  assert.equal(D.splitBillBalance({ total: '0x3e8', cases: [], customerId: 'c1', billId: 'b1' }), null);
  assert.equal(D.splitBillBalance({ total: [1000], cases: [], customerId: 'c1', billId: 'b1' }), null);
  assert.equal(D.splitBillBalance({ total: 0.001, cases: [], customerId: 'c1', billId: 'b1' }), null);
  assert.equal(D.formatDisputedAmount(true), 'Rs. 0');
  assert.equal(D.formatDisputedAmount(-5), 'Rs. 0');
  assert.equal(D.formatDisputedAmount(700), 'Rs. 700');
});
test('2 disputed numeric ids', () => {
  const s = D.splitBillBalance({ total: 1000, cases: [oc({ id: 7, customerId: 123, billId: 99 })], customerId: '123', billId: 99 });
  assert.equal(s.disputed, 300); assert.equal(s.caseIds[0], '7');
});
test('3 escalated to owner is open', () => {
  assert.equal(D.splitBillBalance({ total: 1000, cases: [oc({ status: 'escalated to owner' })], customerId: 'c1', billId: 'b1' }).disputed, 300);
});
test('4 duplicate case/bill counted once', () => {
  const s = D.splitBillBalance({ total: 1000, cases: [oc(), oc()], customerId: 'c1', billId: 'b1' });
  assert.equal(s.disputed, 300); assert.equal(s.caseCount, 1);
  const bill = { customerId: 'c1', billId: 'b1', billMonth: '2026-10', total: 1000 };
  assert.equal(D.splitBillList([bill, bill], [oc()]).rows.length, 1);
});
test('5 month-only case matches, different bill id never', () => {
  assert.equal(D.splitBillBalance({ total: 1000, cases: [oc({ billId: '' })], customerId: 'c1', billId: 'b1', billMonth: '2026-10' }).disputed, 300);
  assert.equal(D.splitBillBalance({ total: 1000, cases: [oc({ billId: 'other' })], customerId: 'c1', billId: 'b1', billMonth: '2026-10' }).disputed, 0);
});
test('6 draft from cents, bad date/days/name clean', () => {
  const split = D.splitBillBalance({ total: 1000, cases: [oc()], customerId: 'c1', billId: 'b1' });
  const draft = D.buildDisputedReminderDraft({ customerName: 'Ayesha\nFake', dueDate: '2026-13-40', daysOverdue: -3, split: { ...split, undisputed: 999999, disputed: 1 } });
  assert.equal(draft.text.includes('Rs. 700'), true);
  assert.equal(draft.text.includes('999999'), false);
  assert.equal(draft.text.includes('undefined'), false);
  assert.equal(draft.text.includes('\n'), false);
});
test('7 disputed csv/html injection', () => {
  const csv = D.disputedBalanceCsv(D.splitBillList([{ customerId: 'c1', customerName: '=2+5', billId: 'b1', billMonth: '2026-10', total: 1000 }], [oc()]));
  assert.equal(csv.includes("'=2+5"), true);
  const html = D.disputedBalanceHtml({ rows: [{ customerId: 'c1', customerName: 'A', billId: 'b1', billMonth: '2026-10', total: '<script>x</script>', disputed: 1, undisputed: 2, caseCount: 1, excessCents: 0, unusableCaseCount: 0 }] });
  assert.equal(html.includes('<script>'), false);
});
test('8 repayment strict amount', () => {
  assert.equal(R.normalizeRepaymentAmount('0x10'), null);
  assert.equal(R.normalizeRepaymentAmount('1e3'), null);
  assert.equal(R.normalizeRepaymentAmount(0.001), null);
  assert.equal(R.normalizeRepaymentAmount('3000.555'), 3000.56);
});
test('9 repayment numeric ids and closed canon', () => {
  const plan = R.normalizeRepaymentPlan({ id: 9, customerId: 123, arrearsBalance: 900, status: ' Closed ', instalments: [] });
  assert.equal(plan.id, '9'); assert.equal(plan.customerId, '123'); assert.equal(plan.status, 'closed');
});
test('10 duplicate plan queue once, first copy wins', () => {
  assert.equal(R.missedInstalmentFollowUps([basePlan, basePlan], '2026-11-01').length, 1);
  assert.equal(R.normalizeRepaymentPlans([basePlan, { ...basePlan, arrearsBalance: 9000 }])[0].arrearsBalance, 900);
});
test('11 split guards', () => {
  assert.equal(R.splitArrearsIntoInstalments(0.02, ['2026-11-01', '2026-12-01', '2027-01-01']), null);
  assert.equal(R.splitArrearsIntoInstalments(900, ['2026-12-01', '2026-11-01'])[0].dueDate, '2026-11-01');
  assert.equal(R.splitArrearsIntoInstalments(900, ['2026-11-01', '2026-11-01']), null);
});
test('12 monthly cap', () => {
  assert.equal(R.monthlyDueDates('2026-01-15', 121), null);
  assert.equal(R.monthlyDueDates('9999-12-15', 2), null);
});
test('13 closed plan no payment, sequence string', () => {
  const rec = R.recordInstalmentPayment({ ...basePlan, status: 'closed', closeReason: 'x' }, 1, 100);
  assert.equal(rec.applied, 0); assert.equal(rec.excess, 100);
  assert.equal(R.recordInstalmentPayment(basePlan, '1', 100).applied, 100);
});
test('14 close gap and first reason kept', () => {
  const gap = { id: 'g', customerId: 'c1', arrearsBalance: 9000, instalments: [{ dueDate: '2026-11-01', amount: 100, paidAmount: 100 }], status: 'open' };
  assert.equal(R.canCloseRepaymentPlan(gap), false);
  assert.equal(R.closeRepaymentPlan({ ...basePlan, status: 'closed', closeReason: 'x' }, 'new').closeReason, 'x');
});
test('15 repayment names and csv safe', () => {
  const html = R.repaymentPlanHtml([{ ...basePlan, customerId: 'constructor' }], { names: null, today: '2026-11-01' });
  assert.equal(html.includes('function'), false);
  assert.equal(R.repaymentPlanCsv([basePlan], { names: { c1: '=2+5' } }).includes("'=2+5"), true);
});
test('16 difficulty numeric id', () => {
  const notes = P.recordDifficultyNote([], { id: 42, customer: 'Ayesha', date: '2026-11-10', difficulty: 'Hard.' });
  assert.equal(notes[0].id, '42');
  assert.equal(P.findDifficultyNote(notes, 42).customer, 'Ayesha');
});
test('17 duplicate talk recorded once', () => {
  const once = P.recordDifficultyNote([{ id: '1', customer: 'Ayesha', date: '2026-11-10', difficulty: 'Hard month' }], { id: '2', customer: 'ayesha', date: '2026-11-10', difficulty: 'hard  month' });
  assert.equal(once.length, 1);
});
test('18 customer fold one spelling', () => {
  const list = [{ id: '1', customer: 'Ayesha  Khan', date: '2026-11-10', difficulty: 'Hard' }];
  assert.equal(P.difficultyNotesForCustomer(list, ' ayesha khan ').length, 1);
  assert.equal(P.difficultyNoteCustomers([...list, { id: '2', customer: 'AYESHA KHAN', date: '2026-11-11', difficulty: 'Hard' }]).length, 1);
});
test('19 difficulty text clean', () => {
  const txt = P.difficultyNoteText({ id: '1', customer: 'Ayesha\u202e', date: '2026-11-10', difficulty: 'Hard month۔', nextStep: '...' });
  assert.equal(txt.includes('\u202e'), false);
  assert.equal(txt.includes('Next step'), false);
  assert.equal(txt.includes('۔.'), false);
});
test('20 difficulty csv formula guard', () => {
  const csv = P.difficultyNoteCsv([{ id: '1', customer: '=2+5', date: '2026-11-10', difficulty: '@cmd', nextStep: '', followUpDate: '' }]);
  assert.equal(csv.includes("'=2+5"), true);
  assert.equal(csv.includes("'@cmd"), true);
});
