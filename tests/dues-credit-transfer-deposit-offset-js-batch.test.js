// Dues credit-transfer / connection-credit-transfer / deposit-to-bill-offset JS batch.
// Pattern-fake fixtures only; credit-transfer, plan210 and deposit-to-bill-offset pins kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availableCreditCents, availableCreditSources, executeCreditTransfer, formatTransferPKR,
  nextCreditTransferId, pendingBillBalances, reverseCreditTransfer, sanitizeCreditTransfers,
} from '../credit-transfer.js';
import {
  connectionCreditTransferCsv, connectionCreditTransferText, normalizeConnectionCredit,
  transferAmountCents,
} from '../connection-credit-transfer.js';
import {
  activeDepositOffsetQuote, applyActiveDepositOffset, nextDepositOffsetId,
  reverseActiveDepositOffset, sanitizeDepositOffsets,
} from '../deposit-to-bill-offset.js';

const alloc = (ledgers, dues = {}) => ({
  byPaymentId: new Map(ledgers.map((l, i) => [i, l])),
  forMonth: (id, m) => (dues[m] ? { balanceDueCents: dues[m] } : null),
});
const src = (over = {}) => ({ id: 'cust-a', customerNumber: 11, name: 'Pattern A', archived: false, isFreeConnection: false, bills: [{ month: '2026-09' }], ...over });
const tgt = (over = {}) => ({ id: 'cust-b', customerNumber: 22, name: 'Pattern B', archived: false, isFreeConnection: false, bills: [{ month: '2026-10' }], ...over });
const goodAlloc = alloc(
  [{ customerId: 'cust-a', paymentId: 'pay-1', originMonth: '2026-09', unappliedCreditCents: 500000, targetMonth: null }],
  { '2026-10': 300000 },
);
const entry = (over = {}) => ({
  transferId: 'TRF-101', fromCustomerId: 'cust-a', toCustomerId: 'cust-b', amount: 500,
  date: '2026-10-05', status: 'active',
  consumedFrom: [{ paymentId: 'pay-1', month: '2026-09', amount: 500 }],
  appliedTo: [{ month: '2026-10', amount: 500 }], ...over,
});
const tr = (over = {}) => ({
  id: 'CCT-1', customer: 'Pattern A', fromConnection: 'CONN-1', toConnection: 'CONN-2',
  amount: 200, date: '2026-11-05', operator: 'Op', ...over,
});
const cust = (over = {}) => ({
  id: 'cust-a', archived: false, isFreeConnection: false, securityDeposit: 5000,
  bills: [{ month: '2026-10' }], ...over,
});

test('1 bool/Infinity money never becomes rupees (credit-transfer)', () => {
  assert.equal(sanitizeCreditTransfers([entry({ amount: true })]).length, 0);
  assert.ok(!formatTransferPKR(Infinity).includes('∞'));
  assert.ok(!formatTransferPKR(true).includes('Rs. 1'));
  assert.equal(formatTransferPKR('۵۰۰'), 'Rs. 500');
});
test('2 duplicate transferId keeps first only', () => {
  const out = sanitizeCreditTransfers([entry(), entry({ amount: 500, note: 'second' })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].note, '');
});
test('3 damaged status casing stays reversed', () => {
  assert.equal(sanitizeCreditTransfers([entry({ status: 'REVERSED' })])[0].status, 'reversed');
  assert.equal(sanitizeCreditTransfers([entry({ status: ' reversed ' })])[0].status, 'reversed');
});
test('4 share sums must reconcile and duplicate months merge', () => {
  assert.equal(sanitizeCreditTransfers([entry({ amount: 900 })])[0].amount, 500);
  const merged = sanitizeCreditTransfers([entry({
    appliedTo: [{ month: '2026-10', amount: 300 }, { month: '2026-10', amount: 200 }],
  })]);
  assert.equal(merged[0].appliedTo.length, 1);
  assert.equal(merged[0].appliedTo[0].amount, 500);
});
test('5 bool customerNumber is not forged to 1', () => {
  assert.equal(sanitizeCreditTransfers([entry({ fromCustomerNumber: true })])[0].fromCustomerNumber, null);
});
test('6 huge register id cannot overflow safe integer', () => {
  const next = nextCreditTransferId([{ transferId: 'TRF-99999999999999999999' }]);
  assert.ok(Number(next.slice(4)) <= Number.MAX_SAFE_INTEGER);
});
test('7 available credit sources are canonical cents with real month/payment', () => {
  const bad = alloc([
    { customerId: 'cust-a', paymentId: 'p', originMonth: '2026-09', unappliedCreditCents: '5000' },
    { customerId: 'cust-a', paymentId: 'q', originMonth: '2026-09', unappliedCreditCents: 100.5 },
    { customerId: 'cust-a', paymentId: '', originMonth: 'bad', unappliedCreditCents: 5000 },
  ]);
  assert.equal(availableCreditCents(bad, 'cust-a', '2026-10'), 0);
  assert.equal(availableCreditSources(bad, 'cust-a', '2026-10').length, 0);
});
test('8 duplicate pending bill month is not double due', () => {
  const rows = pendingBillBalances(alloc([], { '2026-10': 300000 }), tgt({ bills: [{ month: '2026-10' }, { month: '2026-10' }] }));
  assert.equal(rows.length, 1);
});
test('9 archived/free string flags canonical in execute', () => {
  const ok = executeCreditTransfer({ fromCustomer: src({ archived: 'false' }), toCustomer: tgt({ isFreeConnection: 'false' }), allocations: goodAlloc, amount: 100, date: '2026-10-05' });
  assert.equal(ok.transfer.amount, 100);
  assert.throws(() => executeCreditTransfer({ fromCustomer: src({ archived: 'true' }), toCustomer: tgt(), allocations: goodAlloc, amount: 100, date: '2026-10-05' }), /Archived/);
  assert.throws(() => executeCreditTransfer({ fromCustomer: src(), toCustomer: tgt({ isFreeConnection: 'true' }), allocations: goodAlloc, amount: 100, date: '2026-10-05' }), /Free/);
});
test('10 reversal before transfer date refused', () => {
  const r = executeCreditTransfer({ fromCustomer: src(), toCustomer: tgt(), allocations: goodAlloc, amount: 500, date: '2026-10-05' });
  assert.throws(() => reverseCreditTransfer({
    transfers: r.transfers, transferId: 'TRF-101', fromCustomer: r.fromCustomer, toCustomer: r.toCustomer, date: '2026-10-01',
  }), /before the transfer date/);
});
test('11 connection amount: Urdu digits read, hex/scientific/unsafe refused', () => {
  assert.equal(transferAmountCents({ amount: '۵۰۰' }), 50000);
  assert.equal(transferAmountCents({ amount: '0x10' }), null);
  assert.equal(transferAmountCents({ amount: '1e3' }), null);
  assert.equal(transferAmountCents({ amount: 1e21 }), null);
});
test('12 numeric connection/customer ids canonicalise', () => {
  assert.equal(normalizeConnectionCredit({ id: 123, customer: 'Pattern A', creditCents: 100 }).id, '123');
});
test('13 CSV formula cells neutralised', () => {
  assert.ok(!connectionCreditTransferCsv([tr({ note: '=2+2' })]).includes('"=2+2"'));
});
test('14 newline in note cannot forge a text line', () => {
  assert.ok(!connectionCreditTransferText(tr({ note: 'a\nFAKE LINE' })).includes('\n'));
});
test('15 deposit money: bool refused, Urdu pending read', () => {
  assert.equal(activeDepositOffsetQuote(cust(), true).eligible, false);
  assert.equal(activeDepositOffsetQuote(cust(), '۳۰۰۰').pendingBalance, 3000);
  assert.throws(() => applyActiveDepositOffset(cust(), 3000, {
    date: '2026-10-05', amount: true, billBalances: [{ month: '2026-10', balanceDue: 3000 }],
  }), /greater than zero/);
});
test('16 deposit quote archived/free string flags canonical', () => {
  assert.equal(activeDepositOffsetQuote(cust({ isFreeConnection: 'true' }), 3000).reason, 'free-connection');
  assert.equal(activeDepositOffsetQuote(cust({ archived: 'true' }), 3000).reason, 'archived');
  assert.equal(activeDepositOffsetQuote(cust({ archived: 'false', isFreeConnection: 'false' }), 3000).eligible, true);
});
test('17 duplicate billBalances month cannot over-offset one bill', () => {
  const r = applyActiveDepositOffset(cust(), 3000, {
    date: '2026-10-05', amount: 1000,
    billBalances: [{ month: '2026-10', balanceDue: 500 }, { month: '2026-10', balanceDue: 500 }],
  });
  assert.equal(r.bills[0].depositOffsetAmount, 500);
  assert.equal(r.depositOffsets[0].amount, 500);
});
test('18 deposit sanitize: bills reconcile and duplicate months merge', () => {
  assert.equal(sanitizeDepositOffsets([{ id: 'DOF-101', date: '2026-10-05', amount: 1000, bills: [{ month: '2026-10', amount: 100 }] }])[0].amount, 100);
  const merged = sanitizeDepositOffsets([{
    id: 'DOF-101', date: '2026-10-05', amount: 500,
    bills: [{ month: '2026-10', amount: 300 }, { month: '2026-10', amount: 200 }],
  }]);
  assert.equal(merged[0].bills.length, 1);
  assert.equal(merged[0].bills[0].amount, 500);
});
test('19 huge deposit offset id cannot overflow safe integer', () => {
  const next = nextDepositOffsetId({
    depositOffsets: [{ id: 'DOF-99999999999999999999', date: '2026-10-05', amount: 1, bills: [{ month: '2026-10', amount: 1 }] }],
  });
  assert.ok(Number(next.slice(4)) <= Number.MAX_SAFE_INTEGER);
});
test('20 deposit reversal before offset date refused', () => {
  const r = applyActiveDepositOffset(cust(), 3000, {
    date: '2026-10-05', amount: 500, billBalances: [{ month: '2026-10', balanceDue: 3000 }],
  });
  assert.throws(() => reverseActiveDepositOffset(r, 'DOF-101', { date: '2026-10-01' }), /before the offset date/);
});
