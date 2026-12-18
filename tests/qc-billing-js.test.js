// Quick Collect billing-cycle JS batch: month validity, duplicate
// bill/customer/payment rows, plain-money guards (Urdu digits read,
// hex/bool/array refused), archived flags and totals. Pattern-fake
// data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateFifoForBill, allocateFifoPayment, applicablePriceForMonth,
  applyBillingCycle, applyFifoPaymentEventToState, arrearsAndAdvance,
  arrearsBreakdownTextLines, buildArrearsBreakdown, fifoTextLines,
  forecastBillingCycle, forecastTextLines, isBillingCycleMonth,
  nextBillingMonth, pakistanDateTime, pakistanMonthKey, planBillingCycle,
  planCustomerCycleLine, runBillingCycle, sanitizeBillingCycles,
  saveBillingCycles
} from '../billing-cycle.js';
import {
  billMonthChoiceOf, billMonthLabel, billMonthSelectOptions,
  isStrictBillMonth, normalizeBillMonthChoice
} from '../bill-month-selector.js';
import {
  billClarityBreakdown, billClarityTextLines, customerBillClarityBreakdowns
} from '../billing-clarity.js';

const bill = (month, overrides = {}) => ({
  id: `bill-${month}`, month, dueAmount: 3000, dueDate: `${month}-05`,
  status: 'pending', payments: [], generated: true, priceSnapshot: 3000,
  amountHistory: [], ...overrides
});
const customer = (overrides = {}) => ({
  id: 'c-fake-1', customerNumber: 11, name: 'Pattern Fake One',
  archived: false, billingStartMonth: null,
  monthlyPriceSchedule: [{ effectiveMonth: '2026-08', amount: 3000 }],
  bills: [], ...overrides
});

test('1 year 0000 is not a billing month anywhere; 9999-12 has no next month', () => {
  assert.equal(isBillingCycleMonth('0000-01'), false);
  assert.equal(isStrictBillMonth('0000-01'), false);
  assert.equal(billMonthLabel('0000-01'), '');
  assert.equal(billClarityBreakdown(customer(), bill('0000-01')), null);
  assert.equal(buildArrearsBreakdown(customer(), bill('0000-01')), null);
  assert.throws(() => nextBillingMonth('9999-12'), /valid billing month/);
  assert.equal(nextBillingMonth('2026-12'), '2027-01');
});

test('2 damaged dates read as now, never NaN-NaN or a throw', () => {
  assert.match(pakistanMonthKey(new Date('junk')), /^\d{4}-(0[1-9]|1[0-2])$/);
  assert.match(pakistanMonthKey(null), /^\d{4}-(0[1-9]|1[0-2])$/);
  assert.match(pakistanDateTime(new Date('junk')), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} PKT$/);
  assert.match(pakistanDateTime('2026-01-01'), /PKT$/);
});

test('3 stored cycle totals are plain non-negative money; counts and buckets sanitized', () => {
  const [cycle] = sanitizeBillingCycles([{
    month: '2026-10', ranAt: 5,
    totals: {
      totalBilled: true, totalKist: '0x10', totalArrears: -500,
      netExpectedCollection: '۳۰۰۰', billedCount: -3, skippedCount: 2.5
    },
    defaulterBuckets: { current: -1, oneMonth: 2 },
    lines: [null, 5, { customerId: 'c-fake-1' }], skipped: 'x'
  }]);
  assert.equal(cycle.totals.totalBilled, 0);
  assert.equal(cycle.totals.totalKist, 0);
  assert.equal(cycle.totals.totalArrears, 0);
  assert.equal(cycle.totals.netExpectedCollection, 3000);
  assert.equal(cycle.totals.billedCount, 0);
  assert.equal(cycle.totals.skippedCount, 0);
  assert.deepEqual(cycle.defaulterBuckets,
    { current: 0, oneMonth: 2, twoToThreeMonths: 0, fourPlusMonths: 0 });
  assert.equal(cycle.lines.length, 1);
  assert.deepEqual(cycle.skipped, []);
});

test('4 price schedule: valid month only, Urdu amount read, bool/hex/array refused', () => {
  const price = (schedule, month = '2026-10') =>
    applicablePriceForMonth(customer({ monthlyPriceSchedule: schedule }), month);
  assert.equal(price([{ effectiveMonth: '2026-08', amount: true }]), null);
  assert.equal(price([{ effectiveMonth: '2026-08', amount: '0xBB8' }]), null);
  assert.equal(price([{ effectiveMonth: '2026-08', amount: [3000] }]), null);
  assert.equal(price([{ effectiveMonth: '2026-08', amount: '۳۰۰۰' }]), 3000);
  assert.equal(price([
    { effectiveMonth: '2026-08', amount: 3000 },
    { effectiveMonth: '2026-13', amount: 9999 }
  ], '2027-01'), 3000);
});

test('5 arrears scope: only real earlier months, duplicate bill month once', () => {
  const dup = customer({ bills: [bill('2026-09'), bill('2026-09')] });
  assert.deepEqual(arrearsAndAdvance(dup, '2026-10'),
    { previousArrears: 3000, advanceCredit: 0, arrearsMonths: 1 });
  const damaged = customer({ bills: [bill('2026-13'), bill('0000-01')] });
  assert.deepEqual(arrearsAndAdvance(damaged, '2027-01'),
    { previousArrears: 0, advanceCredit: 0, arrearsMonths: 0 });
  assert.deepEqual(arrearsAndAdvance(dup, 'junk'),
    { previousArrears: 0, advanceCredit: 0, arrearsMonths: 0 });
});

test('6 canonical archived/free flags; referral and feeder credits are plain money', () => {
  assert.equal(planCustomerCycleLine(customer({ archived: 'false' }), '2026-10').skipped, false);
  assert.equal(planCustomerCycleLine(customer({ archived: true }), '2026-10').reason, 'archived');
  assert.equal(planCustomerCycleLine(customer({ isFreeConnection: 'false' }), '2026-10').skipped, false);
  assert.equal(planCustomerCycleLine(customer(), '2026-10', true, 0).referralCreditApplied, 0);
  assert.equal(planCustomerCycleLine(customer(), '2026-10', '0x64', 0).referralCreditApplied, 0);
  assert.equal(planCustomerCycleLine(customer(), '2026-10', '۵۰۰', 0).referralCreditApplied, 500);
  assert.equal(planCustomerCycleLine(customer(), '2026-10', 0, true).feederCreditApplied, 0);
});

test('7 plan: duplicate customer row counted once, damaged roster reads empty, totals exact', () => {
  const c = customer();
  const plan = planBillingCycle({ customers: [c, { ...c }] }, '2026-10');
  assert.equal(plan.lines.length, 1);
  assert.equal(plan.totals.totalBilled, 3000);
  assert.equal(plan.totals.billedCount, 1);
  assert.equal(planBillingCycle({ customers: { a: c } }, '2026-10').totals.billedCount, 0);
  assert.equal(planBillingCycle({ customers: 'abc' }, '2026-10').totals.skippedCount, 0);
});

test('8 apply: only first duplicate customer row is billed; damaged bill month never throws', () => {
  const c = customer();
  const { state } = applyBillingCycle(
    { customers: [c, { ...c }] }, '2026-10', new Date('2026-10-01T00:00:00Z'));
  assert.deepEqual(state.customers.map((row) => row.bills.length), [1, 0]);
  const damaged = customer({ bills: [{ id: 'x' }] });
  const applied = applyBillingCycle(
    { customers: [damaged] }, '2026-10', new Date('2026-10-01T00:00:00Z'));
  assert.equal(applied.state.customers[0].bills.length, 2);
});

test('9 run guard: damaged cycles value reads empty, recorded month still refuses', () => {
  const first = runBillingCycle({ customers: [] }, '2026-10', {});
  assert.equal(first.cycle.month, '2026-10');
  assert.throws(
    () => runBillingCycle({ customers: [] }, '2026-10', [first.cycle]),
    /already ran/);
});

test('10 arrears breakdown: plain due/waivers, Urdu due read, kist never exceeds bill', () => {
  assert.equal(buildArrearsBreakdown(customer(), bill('2026-10', { dueAmount: true })), null);
  assert.equal(buildArrearsBreakdown(customer(), bill('2026-10', { dueAmount: '0xBB8' })), null);
  const urdu = buildArrearsBreakdown(customer(), bill('2026-10', {
    dueAmount: '۳۰۰۰', referralCreditAmount: true, depositOffsetAmount: '0x64'
  }));
  assert.equal(urdu.totalDue, 3000);
  assert.equal(urdu.referralCreditAmount, 0);
  assert.equal(urdu.depositOffsetAmount, 0);
  assert.equal(urdu.packageAmount + urdu.kistAmount, 3000);
});

test('11 FIFO split: plain buckets only, Urdu read, no NaN/Infinity totals', () => {
  const split = allocateFifoPayment({
    previousArrears: true, currentMonthBill: '0x64',
    monthlyKist: '۵۰۰', amount: '0x64'
  });
  assert.equal(split.allocatedTotal, 0);
  assert.equal(split.remainingKist, 500);
  const urdu = allocateFifoPayment({ currentMonthBill: 1000, amount: '۵۰۰' });
  assert.equal(urdu.toPackage, 500);
  const inf = allocateFifoPayment({ currentMonthBill: Infinity, amount: 100 });
  assert.equal(inf.remainingTotal, 0);
  assert.equal(Number.isFinite(inf.allocatedTotal), true);
});

test('12 FIFO bill: duplicate payment row settles once; amount/discount plain', () => {
  const c = customer({
    bills: [bill('2026-09'), bill('2026-10', {
      payments: [{ id: 'p1', amount: 1000 }, { id: 'p1', amount: 1000 }]
    })]
  });
  const derived = allocateFifoForBill(c, c.bills[1]);
  assert.equal(derived.payments.length, 1);
  assert.equal(derived.remaining.arrears, 2000);
  const shapes = customer({
    bills: [bill('2026-10', {
      payments: [
        { id: 'p1', amount: true, discount: true },
        { id: 'p2', amount: '0x64' },
        { id: 'p3', amount: '۵۰۰' }
      ]
    })]
  });
  const split = allocateFifoForBill(shapes, shapes.bills[0]);
  assert.deepEqual(split.payments.map((row) => row.toPackage), [0, 0, 500]);
});

test('13 FIFO event marks only the first duplicated customer/bill/payment row', () => {
  const make = () => customer({
    bills: [bill('2026-10', { payments: [{ id: 'p1', amount: 3000 }] })]
  });
  const state = { customers: [make(), make()] };
  const next = applyFifoPaymentEventToState(state, 'c-fake-1', '2026-10', 'p1', {});
  assert.equal(next.customers[0].bills[0].payments[0].fifoEventApplied, true);
  assert.equal(next.customers[1].bills[0].payments[0].fifoEventApplied, undefined);
  const again = applyFifoPaymentEventToState(next, 'c-fake-1', '2026-10', 'p1', {});
  assert.equal(again, next);
});

test('14 forecast survives damaged state; damaged text inputs render nothing', () => {
  const forecast = forecastBillingCycle(
    { customers: [customer({ fn: () => 1 })] }, '2026-10');
  assert.equal(forecast.billedCount, 1);
  assert.deepEqual(forecastTextLines({}), []);
  assert.deepEqual(arrearsBreakdownTextLines({}), []);
  assert.deepEqual(fifoTextLines({}, {}), []);
  assert.ok(forecastTextLines(forecast).length > 0);
});

test('15 saving cycles never throws on blocked storage', () => {
  assert.equal(saveBillingCycles([], { setItem() { throw new Error('quota'); } }), false);
  const store = new Map();
  assert.equal(saveBillingCycles([], {
    setItem: (key, value) => store.set(key, value)
  }), true);
});

test('16 bill-month selector reads Urdu digits as the strict month, spaces stay non-strict', () => {
  assert.equal(normalizeBillMonthChoice('۲۰۲۶-۱۲', '2026-10'), '2026-12');
  assert.equal(normalizeBillMonthChoice(' 2026-12 ', '2026-10'), '2026-10');
  assert.equal(normalizeBillMonthChoice('2026-13', '2026-10'), '2026-10');
  assert.match(billMonthSelectOptions(['۲۰۲۶-۱۲', '2026-12'], '۲۰۲۶-۱۲'),
    /value="2026-12" selected/);
});

test('17 bill-month source that throws reads as the fallback month', () => {
  assert.equal(
    billMonthChoiceOf({ get() { throw new Error('boom'); } }, '2026-10'),
    '2026-10');
  assert.equal(billMonthChoiceOf({ billMonth: '۲۰۲۶-۱۱' }, '2026-10'), '2026-11');
});

test('18 clarity: plain due/fees/waivers; damaged summary cents never concatenate', () => {
  assert.equal(billClarityBreakdown(customer(), bill('2026-10', { dueAmount: true })), null);
  assert.equal(billClarityBreakdown(customer(), bill('2026-10', { dueAmount: '0xBB8' })), null);
  const urdu = billClarityBreakdown(customer(), bill('2026-10', {
    dueAmount: '۳۰۰۰', concessionAmount: true, lateFee: '0x64', shiftingFee: '۵۰۰'
  }));
  assert.equal(urdu.grossTotal, 3500);
  assert.equal(urdu.concessionAmount, 0);
  assert.equal(urdu.lateFeeAmount, 0);
  const damaged = billClarityBreakdown(customer(), bill('2026-10'), {
    forMonth: () => ({
      creditAppliedCents: '50000', sameMonthAppliedCents: 100.5,
      discountAppliedCents: -5, balanceDueCents: 'x'
    })
  });
  assert.equal(damaged.advanceConsumed, 0);
  assert.equal(damaged.cashPaid, 1.01);
  assert.equal(damaged.deductionsTotal, 1.01);
  assert.equal(damaged.netBalance, 2998.99);
  const throwing = billClarityBreakdown(customer(), bill('2026-10'), {
    forMonth() { throw new Error('boom'); }
  });
  assert.equal(throwing.netBalance, 3000);
});

test('19 clarity list: duplicate bill month once, damaged bills field reads empty', () => {
  const dup = customer({ bills: [bill('2026-10'), bill('2026-10')] });
  assert.equal(customerBillClarityBreakdowns(dup).length, 1);
  assert.deepEqual(
    customerBillClarityBreakdowns(customer({ bills: { a: bill('2026-10') } })), []);
});

test('20 clarity text: damaged breakdown renders nothing, real lines reconcile', () => {
  assert.deepEqual(billClarityTextLines({}), []);
  assert.deepEqual(billClarityTextLines(null), []);
  const breakdown = billClarityBreakdown(customer(), bill('2026-10'));
  const lines = billClarityTextLines(breakdown);
  assert.ok(lines.some((line) => line.includes('Total Due')));
  assert.equal(breakdown.packageAmount + breakdown.kistAmount, 3000);
  assert.equal(breakdown.grossTotal - breakdown.deductionsTotal, breakdown.netBalance);
});
