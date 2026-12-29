// Batch 20 QC reversal core — differential oracle + targeted pins.
// Pattern-fake data only. S0 = no original, S1 = original recorded,
// S2 = original + full reversal, S-void = original voided. The
// month summary of S2 (and S-void) must equal S0 field for field:
// a reversal returns the ledger to exactly where it was, on
// whichever bill months the two entries sit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPayment, calculatePaymentAllocations, correctPayment, deletePayment,
  manualBaqayaOutstandingCents, validatePayment, calculateMethodCollectionTotals,
  summarizeCustomerReceipts,
} from '../core.js';
import { voidPayment } from '../payment-void-audit.js';
import { calculatePaymentMethodBreakdown } from '../dashboard.js';
import { ledgerMethodSummary } from '../ledger-payment-method.js';
import { buildMonthlyCommission, collectFieldPayments } from '../collector-commission.js';
import { collectShopPayments, buildShopSummaries } from '../shop-settlement.js';
import { collectDirectCashPayments, buildRoznamchaDay, closeRoznamchaDay } from '../roznamcha.js';
import { quickCollectReversalUndoIsPlainPayment } from '../quick-collect-reversal-undo.js';
import { createQuickUndoController } from '../quick-undo-toast.js';

const REF = new Date('2026-12-29T10:00:00+05:00');
const MONTHS = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clone = (value) => JSON.parse(JSON.stringify(value));

function seededState(seed) {
  const rand = mulberry32(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const money = (max) => Math.floor(rand() * max) * 50 + 50;
  let seq = 0;
  const bills = MONTHS.map((month) => {
    const roll = rand();
    const bill = {
      id: `B-${month}`, month, status: 'pending', payments: [],
      dueAmount: roll < 0.15 ? null : money(80),
    };
    if (rand() < 0.2) bill.lateFee = money(4);
    if (rand() < 0.1) bill.shiftingFee = money(4);
    // Background payments that are NOT the reversed original.
    const others = Math.floor(rand() * 3);
    for (let i = 0; i < others; i++) {
      seq += 1;
      const payment = {
        id: `BG-${seed}-${seq}`, date: `${month}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`,
        amount: money(90), method: pick(['Cash', 'JazzCash', 'Easypaisa', 'Cash at Hassan shop']),
      };
      if (rand() < 0.25) payment.discount = money(10);
      if (rand() < 0.2) { payment.kind = 'advance'; payment.targetMonth = pick(MONTHS); }
      bill.payments.push(payment);
    }
    return bill;
  });
  const otherCustomer = {
    id: 'CUST-OTHER', customerNumber: 902, name: 'Fake Other',
    bills: [{ id: 'B-OTHER', month: '2026-11', dueAmount: 3000, status: 'pending',
      payments: [{ id: `OTHER-${seed}`, date: '2026-11-05', amount: 1500, method: 'Cash' }] }],
  };
  const customer = { id: 'CUST-1', customerNumber: 901, name: 'Fake One', bills };
  // The original under reversal, with every stamp family in rotation.
  const originMonth = pick(MONTHS);
  const original = {
    id: `ORIG-${seed}`, date: `${originMonth}-10`, amount: money(120),
    method: pick(['Cash', 'JazzCash', 'Cash at Hassan shop']),
  };
  const flavour = seed % 6;
  if (flavour === 1) original.discount = money(10);
  if (flavour === 2) { original.kind = 'advance'; original.targetMonth = pick(MONTHS); }
  if (flavour === 3) original.manualBaqayaSettlements = [{ entryId: 'MBQ-FAKE-1', amount: Math.min(500, original.amount) }];
  if (flavour === 4) original.ticketCharges = [{ ticketId: 'TKT-1', amount: Math.min(300, original.amount) }];
  if (flavour === 5) original.addonCharges = [{ addonId: 'ADD-1', amount: Math.min(200, original.amount) }];
  const reversalMonth = pick(MONTHS);
  const reversal = {
    id: `REV-${seed}`, date: '2026-12-20', amount: -original.amount, method: original.method,
    reversalLink: { reversesPaymentId: original.id, reason: 'Fake undo', date: '2026-12-20' },
  };
  const withPayments = (extra) => {
    const state = clone({ customers: [customer, otherCustomer] });
    for (const { month, payment } of extra) {
      state.customers[0].bills.find((b) => b.month === month).payments.push(clone(payment));
    }
    return state;
  };
  return {
    s0: withPayments([]),
    s1: withPayments([{ month: originMonth, payment: original }]),
    s2: withPayments([{ month: originMonth, payment: original }, { month: reversalMonth, payment: reversal }]),
    sVoid: withPayments([{ month: originMonth, payment: { ...original, voided: true } }]),
    original, reversal,
  };
}

function summaries(state) {
  const allocations = calculatePaymentAllocations(state);
  const out = {};
  for (const customer of state.customers) {
    for (const bill of customer.bills) {
      out[`${customer.id}|${bill.month}`] = clone(allocations.forMonth(customer.id, bill.month));
    }
  }
  return out;
}

test('oracle: 600 seeded ledgers — full reversal and void both return every month summary to S0', () => {
  for (let seed = 1; seed <= 600; seed++) {
    const { s0, s1, s2, sVoid } = seededState(seed);
    assert.deepEqual(summaries(s2), summaries(s0), `seed ${seed}: S2 != S0`);
    assert.deepEqual(summaries(sVoid), summaries(s0), `seed ${seed}: S-void != S0`);
    // Sanity: S1 really did move money (the oracle is not vacuous).
    assert.notDeepEqual(summaries(s1), summaries(s0), `seed ${seed}: S1 == S0`);
  }
});

function simpleState(payments, bills = null) {
  return { customers: [{ id: 'CUST-1', customerNumber: 901, name: 'Fake One',
    bills: bills ?? [{ id: 'B1', month: '2026-11', dueAmount: 3000, status: 'pending', payments }] }] };
}
const ORIG = { id: 'P-ORIG', date: '2026-11-05', amount: 3000, method: 'Cash' };
const REV = { id: 'P-REV', date: '2026-11-06', amount: -3000, method: 'Cash',
  reversalLink: { reversesPaymentId: 'P-ORIG', reason: 'Fake undo', date: '2026-11-06' } };

test('special: new bill after reversal sees no phantom credit; consumed credit reopens', () => {
  const bills = [
    { id: 'B1', month: '2026-11', dueAmount: 3000, status: 'pending', payments: [{ ...ORIG, amount: 5000 }, { ...REV, amount: -5000 }] },
    { id: 'B2', month: '2026-12', dueAmount: 3000, status: 'pending', payments: [] },
  ];
  const allocations = calculatePaymentAllocations(simpleState([], bills));
  assert.equal(allocations.forMonth('CUST-1', '2026-11').balanceDueCents, 300000);
  assert.equal(allocations.forMonth('CUST-1', '2026-12').balanceDueCents, 300000);
  assert.equal(allocations.forMonth('CUST-1', '2026-12').creditAppliedCents, 0);
  assert.equal(allocations.byPaymentId.get('P-ORIG').amount, 0);
  assert.equal(allocations.byPaymentId.get('P-ORIG').fullyReversed, true);
  assert.equal(allocations.byPaymentId.get('P-REV').isReversal, true);
  assert.equal(allocations.byPaymentId.get('P-REV').reversalAppliedCents, 500000);
});

test('special: voided reversal lets the original stand again (S2-voided-reversal == S1)', () => {
  const s1 = simpleState([ORIG]);
  const s2 = simpleState([ORIG, { ...REV, voided: true }]);
  assert.deepEqual(summaries(s2), summaries(s1));
});

test('special: double and over reversals are capped at the original', () => {
  const double = simpleState([ORIG, REV, { ...REV, id: 'P-REV2', date: '2026-11-07' }]);
  const over = simpleState([ORIG, { ...REV, amount: -4500 }]);
  const s0 = simpleState([]);
  assert.deepEqual(summaries(double), summaries(s0));
  assert.deepEqual(summaries(over), summaries(s0));
});

test('special: partial reversal reopens exactly the returned amount', () => {
  const state = simpleState([ORIG, { ...REV, amount: -1200 }]);
  const summary = calculatePaymentAllocations(state).forMonth('CUST-1', '2026-11');
  assert.equal(summary.balanceDueCents, 120000);
  assert.equal(summary.actualReceiptsCents, 180000);
  assert.equal(summary.sameMonthAppliedCents, 180000);
  const ledger = calculatePaymentAllocations(state).byPaymentId.get('P-ORIG');
  assert.equal(ledger.amount, 1800);
  assert.equal(ledger.reversedCents, 120000);
});

test('special: targeted advance and discount vanish with a full reversal', () => {
  const advance = simpleState([], [
    { id: 'B1', month: '2026-11', dueAmount: 3000, status: 'pending',
      payments: [{ ...ORIG, amount: 6000, kind: 'advance', targetMonth: '2026-12' }, { ...REV, amount: -6000 }] },
    { id: 'B2', month: '2026-12', dueAmount: 3000, status: 'pending', payments: [] },
  ]);
  const a = calculatePaymentAllocations(advance);
  assert.equal(a.forMonth('CUST-1', '2026-12').creditAppliedCents, 0);
  assert.equal(a.forMonth('CUST-1', '2026-11').pendingCreditCents, 0);
  const discounted = simpleState([{ ...ORIG, amount: 2500, discount: 500 }, { ...REV, amount: -2500 }]);
  const d = calculatePaymentAllocations(discounted).forMonth('CUST-1', '2026-11');
  assert.equal(d.discountAppliedCents, 0);
  assert.equal(d.balanceDueCents, 300000);
});

test('special: manual baqaya reopens on full reversal, shrinks on partial past the bill portion', () => {
  const customer = (payments) => ({ id: 'CUST-1', customerNumber: 901, name: 'Fake One',
    manualBaqaya: [{ id: 'MBQ-1', amount: 1000, date: '2026-10-01', createdAt: '2026-10-01T00:00:00.000Z' }],
    bills: [{ id: 'B1', month: '2026-11', dueAmount: 3000, status: 'pending', payments }] });
  const settled = { ...ORIG, amount: 4000, manualBaqayaSettlements: [{ entryId: 'MBQ-1', amount: 1000 }] };
  assert.equal(manualBaqayaOutstandingCents(customer([settled])), 0);
  assert.equal(manualBaqayaOutstandingCents(customer([settled, { ...REV, amount: -4000 }])), 100000);
  // Partial 3500: bill portion 3000 eaten first, then 500 of baqaya.
  assert.equal(manualBaqayaOutstandingCents(customer([settled, { ...REV, amount: -3500 }])), 50000);
  // Partial 2000: only bill money came back, baqaya stays settled.
  assert.equal(manualBaqayaOutstandingCents(customer([settled, { ...REV, amount: -2000 }])), 0);
});

test('core validation: ghost, cross-customer, over, double and voided-original reversals refused', () => {
  const base = simpleState([ORIG]);
  const fields = (over) => ({ date: '2026-11-06', amount: -3000, method: 'Cash',
    reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-11-06' }, ...over });
  assert.throws(() => addPayment(base, 'CUST-1', '2026-11',
    fields({ reversalLink: { reversesPaymentId: 'P-GHOST', date: '2026-11-06' } }), REF), /not found/);
  const twoCustomers = { customers: [...base.customers,
    { id: 'CUST-2', customerNumber: 902, name: 'Fake Two', bills: [
      { id: 'B9', month: '2026-11', dueAmount: 3000, status: 'pending',
        payments: [{ id: 'P-OTHER', date: '2026-11-05', amount: 3000, method: 'Cash' }] }] }] };
  assert.throws(() => addPayment(twoCustomers, 'CUST-1', '2026-11',
    fields({ reversalLink: { reversesPaymentId: 'P-OTHER', date: '2026-11-06' } }), REF), /another customer/);
  assert.throws(() => addPayment(base, 'CUST-1', '2026-11', fields({ amount: -3001 }), REF), /more than the original/);
  const once = addPayment(base, 'CUST-1', '2026-11', fields({}), REF);
  assert.throws(() => addPayment(once, 'CUST-1', '2026-11', fields({}), REF), /more than the original/);
  const voidedOriginal = simpleState([{ ...ORIG, voided: true }]);
  assert.throws(() => addPayment(voidedOriginal, 'CUST-1', '2026-11', fields({}), REF), /voided/);
  assert.throws(() => addPayment(base, 'CUST-1', '2026-11',
    fields({ date: '2026-11-01', reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-11-01' } }), REF), /before the original/);
  assert.throws(() => addPayment(base, 'CUST-1', '2026-11', fields({ discount: 100 }), REF), /plain negative/);
  // Restore narmi: validatePayment alone (backup restore path) does
  // not demand the original — a legacy ghost reversal still restores.
  assert.equal(validatePayment(fields({ reversalLink: { reversesPaymentId: 'P-GHOST', date: '2026-11-06' } }), REF).amount, -3000);
});

test('addPayment fence: reversal never clears waada, drops override, or auto-unblocks', () => {
  const state = { customers: [{ id: 'CUST-1', customerNumber: 901, name: 'Fake One',
    promiseDate: '2026-12-10', promiseAmount: 3000, promiseNote: 'Fake waada',
    nextDueDateOverride: '2027-01-15', blockState: 'unpaid', blockedAt: '2026-11-01',
    serviceStatus: 'offline',
    bills: [{ id: 'B1', month: '2026-11', dueAmount: 3000, status: 'pending', payments: [ORIG] }] }] };
  const next = addPayment(state, 'CUST-1', '2026-11',
    { date: '2026-11-06', amount: -3000, method: 'Cash',
      reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-11-06' } }, REF);
  const customer = next.customers[0];
  assert.equal(customer.promiseDate, '2026-12-10');
  assert.equal(customer.nextDueDateOverride, '2027-01-15');
  assert.equal(customer.blockState, 'unpaid');
  const reversal = customer.bills[0].payments.find((p) => p.amount < 0);
  assert.equal('clearedWaada' in reversal, false);
});

test('guards: original with a standing reversal cannot be deleted, corrected or voided', () => {
  const state = simpleState([ORIG, REV]);
  assert.throws(() => deletePayment(state, 'CUST-1', '2026-11', 'P-ORIG', REF), /reversal recorded/);
  assert.throws(() => correctPayment(state, 'CUST-1', '2026-11', 'P-ORIG',
    { date: '2026-11-05', amount: 2500, method: 'Cash' }, REF), /reversal recorded/);
  assert.throws(() => voidPayment(state, 'CUST-1', '2026-11', 'P-ORIG', { voidReason: 'Fake' }), /reversal recorded/);
  // The reversal itself may be deleted — that undoes the reversal.
  const undone = deletePayment(state, 'CUST-1', '2026-11', 'P-REV', REF);
  assert.equal(calculatePaymentAllocations(undone).forMonth('CUST-1', '2026-11').balanceDueCents, 0);
});

test('cash surfaces: dashboard breakdown, ledger summary, method totals net the reversal, count positive only', () => {
  const state = simpleState([ORIG, { ...REV, date: '2026-12-02', reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-12-02' } }]);
  const all = calculatePaymentMethodBreakdown(state, REF, { period: 'all' });
  assert.equal(all.totalAmount, 0);
  assert.equal(all.totalCount, 1);
  assert.equal(all.cashTotal, 0);
  assert.equal(all.methods.find((m) => m.method === 'Cash').count, 1);
  const december = calculatePaymentMethodBreakdown(state, REF, { period: 'currentMonth' });
  assert.equal(december.totalAmount, -3000);
  assert.equal(december.totalCount, 0);
  assert.deepEqual(ledgerMethodSummary([
    { id: 'a', amount: 3000, method: 'Cash' },
    { id: 'b', amount: -3000, method: 'Cash', reversalLink: { reversesPaymentId: 'a' } },
    { id: 'c', amount: -500, method: 'Cash' },
  ]), { count: 1, total: 0 });
  const totals = calculateMethodCollectionTotals(state);
  assert.equal(totals.total, 0);
  assert.equal(totals.byMethod.Cash.count, 1);
  const receipts = summarizeCustomerReceipts(state.customers[0]);
  assert.equal(receipts.total, 0);
  assert.equal(receipts.receiptCount, 1);
});

test('cash surfaces: collector commission nets field and shop reversals in the reversal month', () => {
  const fieldState = simpleState([
    { ...ORIG, paidBy: 'Fake Collector' },
    { ...REV, date: '2026-12-02', reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-12-02' } },
  ]);
  const fieldRows = collectFieldPayments(fieldState);
  assert.deepEqual(fieldRows.map((r) => [r.collector, r.amount]), [['Fake Collector', 3000], ['Fake Collector', -3000]]);
  const rule = [{ kind: 'field', label: 'Fake Collector', mode: 'percent', percentageOfCollection: 10 }];
  const november = buildMonthlyCommission(fieldState, rule, '2026-11').rows[0];
  assert.equal(november.receipts, 1);
  assert.equal(november.commission, 300);
  const december = buildMonthlyCommission(fieldState, rule, '2026-12').rows[0];
  assert.equal(december.receipts, 0);
  assert.equal(december.collected, -3000);
  assert.equal(december.commission, -300);

  const shopState = simpleState([
    { ...ORIG, method: 'Cash at Hassan shop' },
    { ...REV, method: 'Cash at Hassan shop', date: '2026-12-02',
      reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-12-02' } },
  ]);
  const shopRows = collectShopPayments(shopState);
  assert.equal(shopRows.find((r) => r.paymentId === 'P-ORIG').remaining, 0);
  assert.equal(shopRows.find((r) => r.paymentId === 'P-REV').amount, -3000);
  const summary = buildShopSummaries(shopState, [], REF)[0];
  assert.equal(summary.totalCollected, 0);
  assert.equal(summary.unsettled, 0);
  assert.equal(summary.receiptCount, 1);
  const shopRule = [{ kind: 'shop', label: summary.shop, mode: 'percent', percentageOfCollection: 10 }];
  assert.equal(buildMonthlyCommission(shopState, shopRule, '2026-12').rows[0].collected, -3000);
});

test('cash surfaces: roznamcha drawer nets a Cash reversal on its date, closed snapshot keeps it', () => {
  const state = simpleState([ORIG, { ...REV, date: '2026-12-02', reversalLink: { reversesPaymentId: 'P-ORIG', date: '2026-12-02' } }]);
  assert.deepEqual(collectDirectCashPayments(state, '2026-12-02').map((p) => p.amount), [-3000]);
  const day = buildRoznamchaDay(state, [], '2026-12-02', []);
  assert.equal(day.cashIn, -3000);
  const closed = closeRoznamchaDay([], day, 0);
  assert.equal(closed[0].cashPayments.length, 1);
  assert.equal(closed[0].cashPayments[0].amount, -3000);
  assert.equal(closed[0].cashIn, -3000);
});

test('eligibility: manual baqaya and package rollback are not plain', () => {
  assert.equal(quickCollectReversalUndoIsPlainPayment({}), true);
  assert.equal(quickCollectReversalUndoIsPlainPayment({ manualBaqayaSettlements: [{ entryId: 'MBQ-1', amount: 500 }] }), false);
  assert.equal(quickCollectReversalUndoIsPlainPayment({ hasManualBaqaya: true }), false);
  assert.equal(quickCollectReversalUndoIsPlainPayment({ hasPackageRollback: true }), false);
  assert.equal(quickCollectReversalUndoIsPlainPayment({ manualBaqayaSettlements: 'damaged' }), false);
});

test('host toast: cancelFor retires only the named payment offer', () => {
  let dismissed = 0;
  const controller = createQuickUndoController({
    present: () => ({ dismiss: () => { dismissed += 1; }, setUndoLabel: () => {} }),
    reverse: () => {},
    now: () => 1000,
    setIntervalFn: () => 1,
    clearIntervalFn: () => {},
  });
  assert.equal(controller.offer({ customerId: 'CUST-1', paymentId: 'P-ORIG', amount: 3000, customerName: 'Fake One' }), true);
  assert.equal(controller.cancelFor('P-OTHER'), false);
  assert.equal(controller.pending().paymentId, 'P-ORIG');
  assert.equal(controller.cancelFor('P-ORIG'), true);
  assert.equal(controller.pending(), null);
  assert.equal(dismissed, 1);
  assert.equal(controller.cancelFor('P-ORIG'), false);
});
