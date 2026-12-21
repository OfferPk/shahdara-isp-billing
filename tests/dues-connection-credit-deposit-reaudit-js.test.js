// Dues connection-credit-transfer / credit-transfer / deposit-to-bill-offset re-audit JS batch.
// Pattern-fake fixtures only; plan210, credit-transfer and deposit pins kept
// (strict validTransferDate, hex/scientific/bool money refused, 'false'/'nahi' live).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../connection-credit-transfer.js';
import * as C from '../credit-transfer.js';
import * as D from '../deposit-to-bill-offset.js';

const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } });
const tr = (over = {}) => ({
  id: 'CCT-1', customer: 'Pattern A', fromConnection: 'CONN-1', toConnection: 'CONN-2',
  amount: 200, date: '2026-11-05', operator: 'Pattern Op', ...over,
});
const entry = (over = {}) => ({
  transferId: 'TRF-101', fromCustomerId: 'cust-a', toCustomerId: 'cust-b', amount: 500,
  date: '2026-10-05', status: 'active',
  consumedFrom: [{ paymentId: 'pay-1', month: '2026-09', amount: 500 }],
  appliedTo: [{ month: '2026-10', amount: 500 }], ...over,
});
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
const cust = (over = {}) => ({
  id: 'cust-a', archived: false, isFreeConnection: false, securityDeposit: 5000,
  bills: [{ month: '2026-10' }], ...over,
});
const dof = (over = {}) => ({
  id: 'DOF-101', date: '2026-10-05', amount: 500,
  bills: [{ month: '2026-10', amount: 500 }], depositBefore: 5000, depositAfter: 4500, reversedAt: null, ...over,
});

test('1 connection amount currency/arabic-sep/space-grouped/fullwidth', () => {
  assert.equal(N.transferAmountCents({ amount: 'Rs. 1,500' }), 150000);
  assert.equal(N.transferAmountCents({ amount: '١٬٥٠٠' }), 150000);
  assert.equal(N.transferAmountCents({ amount: '1 500/-' }), 150000);
  assert.equal(N.transferAmountCents({ amount: '５００' }), 50000);
  assert.equal(N.transferAmountCents({ amount: '0x10' }), null);
  assert.equal(N.transferAmountCents({ amount: true }), null);
});
test('2 gone connection transfer both fields excluded, false/nahi live', () => {
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ status: 'Voided.' })), null);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ state: 'deleted' })), null);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ voided: 'haan' })), null);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ deletedAt: '2026-11-06' })), null);
  assert.ok(N.normalizeConnectionCreditTransfer(tr({ status: 'active', voided: 'false' })));
  assert.ok(N.normalizeConnectionCreditTransfer(tr({ voided: 'nahi' })));
  assert.deepEqual(N.connectionCreditTransferSummary([tr(), tr({ id: 'CCT-2', status: 'reversed' })]),
    { totalCount: 1, totalAmountCents: 20000 });
});
test('3 placeholder operator/id/customer/connection refused', () => {
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ operator: 'N.A.' })), null);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ operator: 'not-set' })), null);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ id: '-' })), null);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ customer: 'unknown' })), null);
  assert.equal(N.normalizeConnectionCredit({ id: '-', customer: 'Pattern A', creditCents: 100 }), null);
  assert.equal(N.normalizeConnectionCredit({ id: 'CONN-1', customer: 'Pattern A', label: 'N/A', creditCents: 100 }).label, '');
});
test('4 canonical duplicate connection transfer id once, remove canonical', () => {
  const list = [tr({ id: 'CCT-01.' }), tr({ id: 'cct-1' }), tr({ id: 'CCT-2' })];
  assert.equal(N.normalizeConnectionCreditTransferList(list).length, 2);
  assert.equal(N.recordConnectionCreditTransfer([tr({ id: 'CCT-01' })], tr({ id: 'cct-1.' })).length, 1);
  assert.equal(N.removeConnectionCreditTransfer(list, 'cct-01').length, 1);
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ toConnection: 'conn-01.' })), null);
});
test('5 getter guard connection list/total/apply', () => {
  const bad = getter(tr({ id: 'CCT-9' }), 'amount');
  assert.equal(N.normalizeConnectionCreditTransferList([bad, tr()]).length, 1);
  const badRow = getter({ id: 'CONN-9', customer: 'Pattern A' }, 'creditCents');
  assert.equal(N.connectionCreditTotal([badRow, { id: 'CONN-1', customer: 'Pattern A', creditCents: 100 }]), 100);
  const applied = N.applyConnectionCreditTransfers(
    [{ id: 'CONN-1', customer: 'Pattern A', creditCents: 50000 }, { id: 'CONN-2', customer: 'Pattern A', creditCents: 0 }],
    [bad, tr()],
  );
  assert.equal(applied.applied.length, 1);
});
test('6 stored dot/slash/datetime connection date canonical, strict validator pinned', () => {
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ date: '2026.11.05' })).date, '2026-11-05');
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ date: '2026/11/05' })).date, '2026-11-05');
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ date: '2026-11-05T09:30' })).date, '2026-11-05');
  assert.equal(N.normalizeConnectionCreditTransfer(tr({ date: '2026.02.30' })), null);
  assert.equal(N.validTransferDate('2026.11.05'), false);
  assert.equal(N.validTransferDate('2026-11-05'), true);
});
test('7 gone connection row excluded and canonical connection/customer match', () => {
  assert.equal(N.normalizeConnectionCredit({ id: 'CONN-1', customer: 'Pattern A', creditCents: 100, status: 'archived' }), null);
  assert.equal(N.normalizeConnectionCredit({ id: 'CONN-1', customer: 'Pattern A', creditCents: 100, isDeleted: 'yes' }), null);
  const result = N.applyConnectionCreditTransfers(
    [{ id: 'CONN-01.', customer: 'Pattern A', creditCents: 50000 }, { id: 'CONN-2', customer: 'pattern a.', creditCents: 0 }],
    [tr({ customer: 'PATTERN A', fromConnection: 'conn-1', toConnection: 'CONN-02' })],
  );
  assert.equal(result.applied.length, 1);
  assert.equal(result.connections[1].creditCents, 20000);
  assert.equal(N.connectionCreditTransfersForCustomer([tr()], 'pattern a.').length, 1);
});
test('8 credit money currency and punctuated reversed status', () => {
  assert.equal(C.formatTransferPKR('Rs. 1,500'), 'Rs. 1,500');
  assert.equal(C.formatTransferPKR('١٬٥٠٠'), 'Rs. 1,500');
  assert.equal(C.formatTransferPKR('５００'), 'Rs. 500');
  assert.equal(C.sanitizeCreditTransfers([entry({ status: 'Reversed.' })])[0].status, 'reversed');
  assert.equal(C.sanitizeCreditTransfers([entry({ status: 'voided!' })])[0].status, 'reversed');
  assert.equal(C.sanitizeCreditTransfers([entry({ reversedAt: '2026-10-06' })])[0].status, 'reversed');
  assert.equal(C.sanitizeCreditTransfers([entry({ status: 'active', voided: 'false' })])[0].status, 'active');
});
test('9 canonical TRF id duplicate once, next id and reverse lookup', () => {
  const out = C.sanitizeCreditTransfers([entry({ transferId: 'trf-0101.' }), entry({ transferId: 'TRF-101', note: 'second' })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].transferId, 'TRF-101');
  assert.equal(C.nextCreditTransferId([{ transferId: 'trf-0105.' }]), 'TRF-106');
  const r = C.executeCreditTransfer({ fromCustomer: src(), toCustomer: tgt(), allocations: goodAlloc, amount: 500, date: '2026-10-05' });
  const rev = C.reverseCreditTransfer({
    transfers: r.transfers, transferId: 'trf-0101.', fromCustomer: r.fromCustomer, toCustomer: r.toCustomer, date: '2026-10-06',
  });
  assert.equal(rev.transfer.status, 'reversed');
});
test('10 numeric credit customer ids canonical, placeholder refused, number shapes', () => {
  const out = C.sanitizeCreditTransfers([entry({
    fromCustomerId: 101, toCustomerId: 202, fromCustomerNumber: '۱۱', toCustomerNumber: '22',
    fromCustomerName: 'N.A.', toCustomerName: 'Pattern B',
  })]);
  assert.equal(out[0].fromCustomerId, '101');
  assert.equal(out[0].toCustomerId, '202');
  assert.equal(out[0].fromCustomerNumber, 11);
  assert.equal(out[0].toCustomerNumber, 22);
  assert.equal(out[0].fromCustomerName, '');
  assert.equal(C.sanitizeCreditTransfers([entry({ fromCustomerId: '-' })]).length, 0);
  assert.equal(C.transfersForCustomer(out, 101).length, 1);
});
test('11 stored dot/slash/datetime credit date and month shares canonical', () => {
  const out = C.sanitizeCreditTransfers([entry({
    date: '2026.10.05',
    consumedFrom: [{ paymentId: 'pay-1', month: '2026/09', amount: 'Rs. 500' }],
    appliedTo: [{ month: '2026.10', amount: 500 }],
  })]);
  assert.equal(out[0].date, '2026-10-05');
  assert.equal(out[0].consumedFrom[0].month, '2026-09');
  assert.equal(out[0].appliedTo[0].month, '2026-10');
  assert.equal(C.sanitizeCreditTransfers([entry({ date: '2026.02.30' })]).length, 0);
});
test('12 credit flag haan/yes and gone state execute/reverse, false/nahi live', () => {
  assert.throws(() => C.executeCreditTransfer({
    fromCustomer: src({ archived: 'haan' }), toCustomer: tgt(), allocations: goodAlloc, amount: 100, date: '2026-10-05',
  }), /Archived/);
  assert.throws(() => C.executeCreditTransfer({
    fromCustomer: src(), toCustomer: tgt({ state: 'archived' }), allocations: goodAlloc, amount: 100, date: '2026-10-05',
  }), /Archived/);
  assert.throws(() => C.executeCreditTransfer({
    fromCustomer: src({ isFreeConnection: 'yes' }), toCustomer: tgt(), allocations: goodAlloc, amount: 100, date: '2026-10-05',
  }), /Free/);
  const ok = C.executeCreditTransfer({
    fromCustomer: src({ archived: 'nahi' }), toCustomer: tgt({ isFreeConnection: 'false' }),
    allocations: goodAlloc, amount: 'Rs. 100', date: '2026.10.05',
  });
  assert.equal(ok.transfer.amount, 100);
  assert.equal(ok.transfer.date, '2026-10-05');
});
test('13 getter guard credit sanitize/available/pending, duplicate source once', () => {
  const bad = getter(entry({ transferId: 'TRF-109' }), 'amount');
  assert.equal(C.sanitizeCreditTransfers([bad, entry()]).length, 1);
  const dup = alloc([
    { customerId: 'cust-a', paymentId: 'pay-1', originMonth: '2026-09', unappliedCreditCents: 5000 },
    { customerId: 'cust-a', paymentId: 'PAY-01.', originMonth: '2026.09', unappliedCreditCents: 5000 },
    { customerId: 'cust-a', paymentId: '-', originMonth: '2026-09', unappliedCreditCents: 9000 },
  ]);
  assert.equal(C.availableCreditCents(dup, 'cust-a', '2026-10'), 5000);
  const badBill = getter({ month: '2026-11' }, 'month');
  assert.equal(C.pendingBillBalances(alloc([], { '2026-10': 3000 }), tgt({ bills: [badBill, { month: '2026.10' }] })).length, 1);
});
test('14 deposit money currency/arabic/fullwidth', () => {
  assert.equal(D.activeDepositOffsetQuote(cust(), 'Rs. 3,000').pendingBalance, 3000);
  assert.equal(D.activeDepositOffsetQuote(cust(), '٣٬٠٠٠').pendingBalance, 3000);
  const r = D.applyActiveDepositOffset(cust(), 3000, {
    date: '2026-10-05', amount: 'Rs. 500', billBalances: [{ month: '2026-10', balanceDue: 'Rs. 3,000' }],
  });
  assert.equal(r.depositOffsets[0].amount, 500);
  assert.equal(D.sanitizeDepositOffsets([dof({ amount: '５００', bills: [{ month: '2026-10', amount: '５００' }] })])[0].amount, 500);
});
test('15 canonical DOF id duplicate once, next id, entry and reverse lookup', () => {
  const out = D.sanitizeDepositOffsets([dof({ id: 'dof-0101.' }), dof({ id: 'DOF-101', amount: 900, bills: [{ month: '2026-10', amount: 900 }] })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'DOF-101');
  assert.equal(D.nextDepositOffsetId({ depositOffsets: [dof({ id: 'dof-0105.' })] }), 'DOF-106');
  assert.equal(D.depositOffsetEntryOf({ depositOffsets: [dof()] }, 'dof-0101.').amount, 500);
  const applied = D.applyActiveDepositOffset(cust(), 3000, {
    date: '2026-10-05', amount: 500, billBalances: [{ month: '2026-10', balanceDue: 3000 }],
  });
  assert.equal(D.reverseActiveDepositOffset(applied, 'dof-0101.', { date: '2026-10-06' }).securityDeposit, 5000);
});
test('16 stored dot/slash/datetime deposit date, reversedAt and month canonical', () => {
  const out = D.sanitizeDepositOffsets([dof({
    date: '2026.10.05', reversedAt: '2026-10-06T09:30',
    bills: [{ month: '2026/10', amount: 500 }],
  })]);
  assert.equal(out[0].date, '2026-10-05');
  assert.equal(out[0].reversedAt, '2026-10-06');
  assert.equal(out[0].bills[0].month, '2026-10');
  const customer = cust({ bills: [{ month: '2026-10', depositOffsetAmount: 500 }], securityDeposit: 4500, depositOffsets: out });
  assert.throws(() => D.reverseActiveDepositOffset(customer, 'DOF-101', { date: '2026-10-07' }), /already reversed/);
  assert.equal(D.sanitizeDepositOffsets([dof({ date: '2026.02.30' })]).length, 0);
});
test('17 deposit flag haan and gone state quote/apply/reverse, false/nahi live', () => {
  assert.equal(D.activeDepositOffsetQuote(cust({ archived: 'haan' }), 3000).reason, 'archived');
  assert.equal(D.activeDepositOffsetQuote(cust({ state: 'archived' }), 3000).reason, 'archived');
  assert.equal(D.activeDepositOffsetQuote(cust({ isFreeConnection: 'haan' }), 3000).reason, 'free-connection');
  assert.equal(D.activeDepositOffsetQuote(cust({ archived: 'nahi', isFreeConnection: 'false' }), 3000).eligible, true);
  const applied = D.applyActiveDepositOffset(cust(), 3000, {
    date: '2026.10.05', amount: 500, billBalances: [{ month: '2026-10', balanceDue: 3000 }],
  });
  assert.equal(applied.depositOffsets[0].date, '2026-10-05');
  assert.throws(() => D.reverseActiveDepositOffset({ ...applied, state: 'deleted' }, 'DOF-101', { date: '2026-10-06' }), /archived/);
});
test('18 getter guard deposit sanitize/quote/entry/next', () => {
  const bad = getter(dof({ id: 'DOF-109' }), 'amount');
  assert.equal(D.sanitizeDepositOffsets([bad, dof()]).length, 1);
  const badCust = getter(cust(), 'archived');
  assert.equal(D.activeDepositOffsetQuote(badCust, 3000).eligible, true);
  assert.equal(D.depositOffsetEntryOf({ depositOffsets: [bad, dof()] }, 'DOF-101').amount, 500);
  assert.equal(D.nextDepositOffsetId({ depositOffsets: [bad, dof()] }), 'DOF-102');
});
test('19 placeholder deposit id refused, currency deposit before/after', () => {
  assert.equal(D.sanitizeDepositOffsets([dof({ id: '-' })]).length, 0);
  assert.equal(D.sanitizeDepositOffsets([dof({ id: 'N.A.' })]).length, 0);
  const out = D.sanitizeDepositOffsets([dof({ depositBefore: 'Rs. 5,000', depositAfter: '٤٬٥٠٠' })]);
  assert.equal(out[0].depositBefore, 5000);
  assert.equal(out[0].depositAfter, 4500);
});
test('20 deposit billBalances dot month/currency/duplicate canonical month once', () => {
  const r = D.applyActiveDepositOffset(cust({ bills: [{ month: '2026.10' }] }), 3000, {
    date: '2026-10-05', amount: 1000,
    billBalances: [
      { month: '2026.10', balanceDue: 'Rs. 500' },
      { month: '2026/10', balanceDue: 500 },
    ],
  });
  assert.equal(r.bills[0].depositOffsetAmount, 500);
  assert.equal(r.depositOffsets[0].amount, 500);
  assert.equal(r.depositOffsets[0].bills[0].month, '2026-10');
});
