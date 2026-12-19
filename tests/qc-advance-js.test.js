/**
 * qc-advance-js.test.js — Quick Collect advance-payment JS batch:
 * 20 verified fixes across advance-allocation.js, advance-payment.js
 * and advance-prepay.js. Double allocation/submit, amount guards
 * (Urdu digits, hex, bool), duplicate month/customer, negative and
 * overflow figures, undo consistency. Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validAdvanceMonth, normalizeAdvanceAllocation, normalizeAdvanceAllocationList,
  allocateAdvance, billsMarkedCovered, advanceSummaryText, advanceHtml, advanceCsv,
} from '../advance-allocation.js';
import {
  parseAdvanceMoney, advanceTargetMonthOptions, advanceBalanceCents,
  normalPaymentBlockReason, recordAdvancePayment,
} from '../advance-payment.js';
import { prepayQuote, recordPrepay, livePrepayRecords, prepaidUntilMonth } from '../advance-prepay.js';
import { createInitialState, updateCustomerProfile, generateMonthlyBillsThroughCurrentMonth, addPayment } from '../core.js';
import { voidPayment } from '../payment-void-audit.js';

const adv = (o = {}) => ({ id: 'ADV-1', customer: 'C-1', customerName: 'Fake One', date: '2026-11-04', amountCents: 400000, monthsCovered: ['2026-12', '2027-01'], ...o });
const bill = (o = {}) => ({ id: 'B-1', month: '2026-12', amountCents: 200000, ...o });
const OCT_29 = new Date(2026, 9, 29, 12);
function octoberState() {
  let state = createInitialState(['Fake Advance']);
  state = updateCustomerProfile(state, 'seed-001', { monthlySellingAmount: '3000' }, OCT_29);
  return generateMonthlyBillsThroughCurrentMonth(state, OCT_29);
}

test('fix 1: duplicated advance record in a list is counted once', () => {
  assert.equal(normalizeAdvanceAllocationList([adv(), adv()]).length, 1);
  assert.equal(normalizeAdvanceAllocationList([adv(), adv({ id: 'ADV-2' })]).length, 2);
});

test('fix 2: same bill listed twice is allocated once', () => {
  const result = allocateAdvance(adv(), [bill(), bill()]);
  assert.equal(result.allocations.length, 1);
  assert.equal(result.consumedCents, 200000);
  assert.equal(result.remainingCents, 200000);
});

test('fix 3: covered mark is consumed once per bill id + month', () => {
  const dup = billsMarkedCovered(adv({ amountCents: 200000 }), [bill(), bill()]);
  assert.deepEqual(dup.map((b) => b.coverStatus), ['covered', 'open']);
  const reused = billsMarkedCovered(adv({ amountCents: 200000 }), [bill(), bill({ month: '2027-01' })]);
  assert.deepEqual(reused.map((b) => b.coverStatus), ['covered', 'open']);
});

test('fix 4: a bill naming another customer never receives the advance', () => {
  assert.equal(allocateAdvance(adv(), [bill({ customer: 'C-OTHER' })]).consumedCents, 0);
  assert.equal(allocateAdvance(adv(), [bill({ customerId: 'C-OTHER' })]).consumedCents, 0);
  assert.equal(allocateAdvance(adv(), [bill({ customer: 'C-1' })]).consumedCents, 200000);
});

test('fix 5: paid flag shapes and voided bills never take advance money', () => {
  for (const shape of [{ paid: 'true' }, { paid: 'paid' }, { paid: 1 }, { voided: true }]) {
    assert.equal(allocateAdvance(adv(), [bill(shape)]).consumedCents, 0, JSON.stringify(shape));
    assert.equal(billsMarkedCovered(adv(), [bill(shape)])[0].coverStatus, 'paid', JSON.stringify(shape));
  }
});

test('fix 6: allocation amount is plain decimal — Urdu digits in, hex/bool/3dp out', () => {
  assert.equal(normalizeAdvanceAllocation(adv({ amountCents: undefined, amount: '۱۵۰۰.۵۰' })).amountCents, 150050);
  assert.equal(normalizeAdvanceAllocation(adv({ amountCents: undefined, amount: '1500.50' })).amountCents, 150050);
  for (const bad of ['0x10', '1e3', true, [1500], '1500.005', 1500.005, -5, Infinity]) {
    assert.equal(normalizeAdvanceAllocation(adv({ amountCents: undefined, amount: bad })), null, String(bad));
  }
});

test('fix 7: unsafe-integer cents are refused, never silently rounded', () => {
  assert.equal(normalizeAdvanceAllocation(adv({ amountCents: Number.MAX_SAFE_INTEGER + 100 })), null);
  assert.equal(normalizeAdvanceAllocation(adv({ amountCents: undefined, amount: 1e18 })), null);
});

test('fix 8: bool/object ids and customers never stringify into keys', () => {
  assert.equal(normalizeAdvanceAllocation(adv({ id: {} })), null);
  assert.equal(normalizeAdvanceAllocation(adv({ customer: true })), null);
  assert.equal(normalizeAdvanceAllocation(adv({ customerName: {} })).customerName, '');
});

test('fix 9: summary/html/csv rebuild safe figures and count duplicates once', () => {
  const bad = { id: 'A1', customer: 'C-1', date: '2026-11-04', monthsCovered: ['2026-12'], amountCents: 1000, consumedCents: NaN, remainingCents: -50, allocations: [{ month: '2026-12', amountCents: NaN }] };
  const text = advanceSummaryText([bad, bad]);
  assert.match(text, /1 advance — paid PKR 10\.00, consumed PKR 0\.00, remaining PKR 10\.00\./);
  assert.doesNotMatch(advanceHtml([bad]), /NaN|PKR -/);
  assert.doesNotMatch(advanceCsv([bad]), /NaN|-0\.50/);
  const over = advanceSummaryText([{ id: 'A2', amountCents: 1000, consumedCents: 5000, remainingCents: -4000 }]);
  assert.match(over, /consumed PKR 10\.00, remaining PKR 0\.00/);
});

test('fix 10: CSV formula cells are neutralised and CR is quoted', () => {
  const csv = advanceCsv([{ id: 'A1', customerName: '=2+5', date: '2026-11-04', monthsCovered: ['2026-12'], amountCents: 100, consumedCents: 0, remainingCents: 100, allocations: [] }]);
  assert.match(csv, /'=2\+5/);
  const cr = advanceCsv([{ id: 'A1', customerName: 'Fake\rName', date: '2026-11-04', monthsCovered: [], amountCents: 100, consumedCents: 0, remainingCents: 100, allocations: [] }]);
  assert.match(cr, /"Fake\rName"/);
});

test('fix 11: year 0000 is not a billing month', () => {
  assert.equal(validAdvanceMonth('0000-01'), false);
  assert.equal(validAdvanceMonth('2026-12'), true);
});

test('fix 12: advance balance skips damaged allocation rows, never throws', () => {
  const state = { customers: [{ id: 'C-1', bills: [] }] };
  const allocations = { byPaymentId: new Map([
    ['p1', null],
    ['p2', { customerId: 'C-1', unappliedCreditCents: -500 }],
    ['p3', { customerId: 'C-1', unappliedCreditCents: '700' }],
    ['p4', { customerId: 'C-1', unappliedCreditCents: true }],
    ['p5', { customerId: 'C-1', unappliedCreditCents: 12500 }],
    ['p6', { customerId: 'C-2', unappliedCreditCents: 99900 }],
  ]) };
  assert.equal(advanceBalanceCents(state, 'C-1', allocations), 12500);
  assert.equal(advanceBalanceCents(state, 'C-1', { byPaymentId: 'junk' }), 0);
});

test('fix 13: target-month span is a plain count — Urdu in, bool/hex default', () => {
  assert.equal(advanceTargetMonthOptions(OCT_29, '۳').length, 3);
  assert.equal(advanceTargetMonthOptions(OCT_29, true).length, 6);
  assert.equal(advanceTargetMonthOptions(OCT_29, '0x3').length, 6);
  assert.equal(advanceTargetMonthOptions(OCT_29, [3]).length, 6);
});

test('fix 14: normal-payment guard reads damaged state as no block', () => {
  assert.equal(normalPaymentBlockReason({ customers: 'x' }, 'C-1', '2026-12'), null);
  assert.equal(normalPaymentBlockReason({ customers: [{ id: 'C-1', bills: 'x' }] }, 'C-1', '2026-12'), null);
  assert.equal(normalPaymentBlockReason(null, 'C-1', '2026-12'), null);
});

test('fix 15: advance amount parser — Urdu digits in, hex/bool/array/exp out', () => {
  assert.equal(parseAdvanceMoney('۱۵۰۰'), 1500);
  assert.equal(parseAdvanceMoney('1500.50'), 1500.5);
  for (const bad of [true, '0x10', '1e3', [1500], '1500.005', 0, -5, Infinity, '']) {
    assert.equal(parseAdvanceMoney(bad), null, String(bad));
  }
  const { payment } = recordAdvancePayment(octoberState(), 'seed-001', { amount: '۱۵۰۰', date: '2026-10-29', method: 'Cash' }, OCT_29);
  assert.equal(payment.amount, 1500);
  assert.throws(
    () => recordAdvancePayment(octoberState(), 'seed-001', { amount: true, date: '2026-10-29', method: 'Cash' }, OCT_29),
    /greater than zero/,
  );
});

test('fix 16: duplicate transaction reference is one advance; void frees it; override confirms', () => {
  const first = recordAdvancePayment(octoberState(), 'seed-001',
    { amount: 1500, date: '2026-10-29', method: 'JazzCash', transactionId: 'FAKE-TXN-1' }, OCT_29);
  assert.throws(
    () => recordAdvancePayment(first.nextState, 'seed-001',
      { amount: 1500, date: '2026-10-29', method: 'JazzCash', transactionId: ' fake-txn-1 ' }, OCT_29),
    /already recorded/,
  );
  const confirmed = recordAdvancePayment(first.nextState, 'seed-001',
    { amount: 1500, date: '2026-10-29', method: 'JazzCash', transactionId: 'FAKE-TXN-1', referenceOverrideReason: 'second transfer, same digits' }, OCT_29);
  assert.equal(confirmed.payment.amount, 1500);
  const voided = voidPayment(first.nextState, 'seed-001', '2026-10', first.payment.id, { voidReason: 'wrong entry' }).state;
  const rerecorded = recordAdvancePayment(voided, 'seed-001',
    { amount: 1500, date: '2026-10-29', method: 'JazzCash', transactionId: 'FAKE-TXN-1' }, OCT_29);
  assert.equal(rerecorded.payment.amount, 1500);
});

test('fix 17: prepay months/discount are plain values; coverage stays in range', () => {
  const customer = octoberState().customers[0];
  assert.equal(prepayQuote(customer, { months: '۳', startMonth: '2026-12', discount: '۵۰۰' }).netPaid, 8500);
  assert.throws(() => prepayQuote(customer, { months: '0x3', startMonth: '2026-12' }), /Choose 2, 3, 6 or 12/);
  assert.throws(() => prepayQuote(customer, { months: [3], startMonth: '2026-12' }), /Choose 2, 3, 6 or 12/);
  assert.throws(() => prepayQuote(customer, { months: 3, startMonth: '2026-12', discount: true }), /cannot be negative/);
  assert.throws(() => prepayQuote(customer, { months: 3, startMonth: '2026-12', discount: '0x10' }), /cannot be negative/);
  assert.throws(() => prepayQuote(customer, { months: 12, startMonth: '9999-12' }), /starts from/);
  assert.equal(prepayQuote(customer, { months: 3, startMonth: ' 2026-12 ' }).startMonth, '2026-12');
});

test('fix 18: discount rounding to the gross never mints a zero-cash prepay', () => {
  const customer = octoberState().customers[0];
  assert.throws(() => prepayQuote(customer, { months: 3, startMonth: '2026-12', discount: 8999.999 }), /cannot be negative|less than/);
  assert.throws(() => recordPrepay(octoberState(), 'seed-001', null, OCT_29), /Choose 2, 3, 6 or 12/);
});

test('fix 19: duplicated prepay row is one live record', () => {
  const payment = { id: 'p1', kind: 'advance', targetMonth: '2026-12', prepayMonths: 3, prepayGross: 9000, prepayRate: 3000, amount: 8500, date: '2026-10-29' };
  const state = { customers: [{ id: 'C-1', bills: [
    { month: '2026-11', payments: [payment] },
    { month: '2026-12', payments: [{ ...payment }] },
  ] }] };
  assert.equal(livePrepayRecords(state, 'C-1').length, 1);
  assert.equal(livePrepayRecords({ customers: 'x' }, 'C-1').length, 0);
});

test('fix 20: prepaid-until walk survives damaged shapes without free months', () => {
  assert.equal(prepaidUntilMonth({ customers: 'x' }, 'C-1', OCT_29), null);
  const paid = addPayment(octoberState(), 'seed-001', '2026-10', { date: '2026-10-05', amount: '3000', method: 'Cash' }, OCT_29);
  const { nextState, prepaidUntil } = recordPrepay(paid, 'seed-001', { months: 3, discount: 500, date: '2026-10-29', method: 'Cash' }, OCT_29);
  assert.equal(prepaidUntil, '2027-01');
  assert.equal(prepaidUntilMonth(nextState, 'seed-001', OCT_29), '2027-01');
});
