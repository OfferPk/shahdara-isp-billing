import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validRefundDate, normalizeRefund, normalizeRefundList, findRefund,
  refundsForCustomer, refundsForSource, totalRefundedForSource,
  sourceRemaining, checkRefundApproval, upsertRefund,
} from '../refund-records.js';
import {
  validRefundApprovalDate, normalizeRefundApproval,
  normalizeRefundApprovalList, recordRefundApproval,
  removeRefundApproval, findRefundApproval, approvalsForRefund,
  approvalsForPeriod, refundApprovalStatus, refundsMissingApproval,
  refundNeedsApproval,
} from '../refund-approval.js';

const rec = (o = {}) => ({
  id: 'REF-1', customerId: 'CUST-1', customerName: 'Pattern Fake',
  sourceKind: 'credit', sourceId: 'CRED-1', sourceAmountCents: 200000,
  amountCents: 150000, reason: 'Overpaid', method: 'cash',
  approvalId: '', refundDate: '2026-11-05', ...o,
});
const appr = (o = {}) => ({
  id: 'RA-1', refundRef: 'RF-100', approver: 'Owner',
  date: '2026-11-01', amount: 5000, ...o,
});

// --- refund-records (10) ---
test('1 compound placeholder id/customer/source/reason refused; pure Urdu kept', () => {
  assert.equal(normalizeRefund(rec({ id: 'N/A - 11' })), null);
  assert.equal(normalizeRefund(rec({ customerId: 'unknown.' })), null);
  assert.equal(normalizeRefund(rec({ sourceId: '(none)' })), null);
  assert.equal(normalizeRefund(rec({ reason: 'not set yet' })), null);
  const n = normalizeRefund(rec({ customerName: 'نمونہ', reason: 'زیادہ ادائیگی' }));
  assert.equal(n.customerName, 'نمونہ');
  assert.equal(n.reason, 'زیادہ ادائیگی');
});
test('2 fallback fields rescue, placeholder primary skipped', () => {
  const n = normalizeRefund({
    id: 'REF-2', customerId: 'N/A', customer_id: 'CUST-2',
    source_type: 'credit', source_ref: 'CRED-2',
    source_amount: '2000', refund_amount: '1500',
    note: 'Overpaid', payment_method: 'cash', date: '2026-11-05',
  });
  assert.equal(n.customerId, 'CUST-2');
  assert.equal(n.sourceId, 'CRED-2');
  assert.equal(n.amountCents, 150000);
  assert.equal(n.sourceAmountCents, 200000);
  assert.equal(n.reason, 'Overpaid');
  assert.equal(n.refundDate, '2026-11-05');
});
test('3 slash/dot/datetime refund date read; impossible refused; validator strict', () => {
  assert.equal(normalizeRefund(rec({ refundDate: '2026/11/05' })).refundDate, '2026-11-05');
  assert.equal(normalizeRefund(rec({ refundDate: '2026.11.6' })).refundDate, '2026-11-06');
  assert.equal(normalizeRefund(rec({ refundDate: '2026-11-07T10:30:00' })).refundDate, '2026-11-07');
  assert.equal(normalizeRefund(rec({ refundDate: '2026/02/30' })), null);
  assert.equal(validRefundDate('2026/11/05'), false);
});
test('4 fullwidth and tatweel stored forms cleaned', () => {
  const n = normalizeRefund(rec({
    customerName: 'Patternـ Fake', reason: 'Overـpaid',
    method: 'ｃａｓｈ', amountCents: undefined, amount: '１５００',
  }));
  assert.equal(n.customerName, 'Pattern Fake');
  assert.equal(n.reason, 'Overpaid');
  assert.equal(n.method, 'cash');
  assert.equal(n.amountCents, 150000);
});
test('5 Rs/PKR money and placeholder cents fall back to plain; hex/exponent refused', () => {
  const n = normalizeRefund(rec({
    amountCents: 'N/A', amount: 'Rs 1,500',
    sourceAmountCents: '-', sourceAmount: 'PKR 2,000/-',
  }));
  assert.equal(n.amountCents, 150000);
  assert.equal(n.sourceAmountCents, 200000);
  assert.equal(normalizeRefund(rec({ amountCents: undefined, amount: 'Rs 1e3' })), null);
  assert.equal(normalizeRefund(rec({ amountCents: undefined, amount: '0x10' })), null);
});
test('6 canonical id/customer/source matching; stored spelling kept; duplicate upsert refused', () => {
  const list = [rec({ id: '#REF-1' })];
  assert.equal(findRefund(list, 'ref1').id, '#REF-1');
  assert.equal(refundsForCustomer(list, 'cust 1').length, 1);
  assert.equal(refundsForSource(list, 'Credit', 'cred1').length, 1);
  assert.equal(totalRefundedForSource(list, 'credit', 'CRED1'), 150000);
  assert.equal(sourceRemaining(list, 'credit', 'cred-01'), 50000);
  assert.equal(upsertRefund(list, rec({ id: 'ref1', amountCents: 10000 })).length, 1);
  assert.equal(findRefund(list, 'N/A - 1'), null);
});
test('7 throwing getter row and field isolated', () => {
  const badRow = {};
  Object.defineProperty(badRow, 'id', { get() { throw new Error('x'); } });
  const badField = rec({ id: 'REF-3', sourceId: 'CRED-3' });
  Object.defineProperty(badField, 'customerName', { get() { throw new Error('x'); } });
  const list = normalizeRefundList([badRow, rec(), badField]);
  assert.equal(list.length, 2);
  assert.equal(list[1].customerName, '');
});
test('8 voided variants retired; nahi/false spellings still count', () => {
  assert.equal(normalizeRefund(rec({ status: 'Cancelled.' })), null);
  assert.equal(normalizeRefund(rec({ voided: 'ہاں' })), null);
  assert.equal(normalizeRefund(rec({ status: 'منسوخ' })), null);
  assert.notEqual(normalizeRefund(rec({ voided: 'nahi' })), null);
  assert.notEqual(normalizeRefund(rec({ voided: 'false.' })), null);
});
test('9 method and source-kind synonyms canonical; unknown method refused', () => {
  assert.equal(normalizeRefund(rec({ method: 'bank' })).method, 'bank_transfer');
  assert.equal(normalizeRefund(rec({ method: 'Easypaisa' })).method, 'mobile_wallet');
  assert.equal(normalizeRefund(rec({ method: 'wallet' })).method, 'mobile_wallet');
  assert.equal(normalizeRefund(rec({ sourceKind: 'credit balance' })).sourceKind, 'credit');
  assert.equal(normalizeRefund(rec({ sourceKind: 'over payment' })).sourceKind, 'overpayment');
  assert.equal(normalizeRefund(rec({ method: 'bitcoin' })), null);
});
test('10 tier gate stored forms: fullwidth grouped cents, compound approval refused, Urdu approval passes', () => {
  assert.equal(checkRefundApproval('２００，０００', '１００，０００', 'منظوری').allowed, true);
  assert.equal(checkRefundApproval(200000, 100000, 'N/A - 11').allowed, false);
  assert.equal(checkRefundApproval(200000, '100,000', '').allowed, false);
});

// --- refund-approval (10) ---
test('11 compound placeholder id/ref/approver refused; pure Urdu approver kept', () => {
  assert.equal(normalizeRefundApproval(appr({ id: 'N/A - 11' })), null);
  assert.equal(normalizeRefundApproval(appr({ refundRef: 'unknown (old)' })), null);
  assert.equal(normalizeRefundApproval(appr({ approver: '(none)' })), null);
  assert.equal(normalizeRefundApproval(appr({ approver: 'مالک' })).approver, 'مالک');
});
test('12 approval fallback fields rescue, placeholder primary skipped', () => {
  const n = normalizeRefundApproval({
    id: 'RA-2', refundRef: 'N/A', refund_ref: 'RF-200',
    approved_by: 'Owner', approval_date: '2026-11-02',
    approved_amount: '6000',
  });
  assert.equal(n.refundRef, 'RF-200');
  assert.equal(n.approver, 'Owner');
  assert.equal(n.date, '2026-11-02');
  assert.equal(n.amountCents, 600000);
});
test('13 slash/dot/datetime approval date and period bounds; validator strict', () => {
  assert.equal(normalizeRefundApproval(appr({ date: '2026/11/01' })).date, '2026-11-01');
  assert.equal(normalizeRefundApproval(appr({ date: '2026.11.2' })).date, '2026-11-02');
  assert.equal(normalizeRefundApproval(appr({ date: '2026-11-03T09:00:00' })).date, '2026-11-03');
  assert.equal(normalizeRefundApproval(appr({ date: '2026/02/30' })), null);
  assert.equal(validRefundApprovalDate('2026/11/01'), false);
  assert.equal(approvalsForPeriod([appr()], { from: '2026.11.01', to: '2026/11/30' }).length, 1);
});
test('14 approval fullwidth/tatweel/Rs money; placeholder cents fall back', () => {
  const n = normalizeRefundApproval(appr({
    approver: 'Ownـer', amountCents: 'N/A', amount: 'Rs ５,０００',
  }));
  assert.equal(n.approver, 'Owner');
  assert.equal(n.amountCents, 500000);
});
test('15 voided/archived approval never counts; nahi still counts', () => {
  assert.equal(normalizeRefundApproval(appr({ voided: 'yes.' })), null);
  assert.equal(normalizeRefundApproval(appr({ status: 'منسوخ' })), null);
  assert.equal(normalizeRefundApproval(appr({ archived: true })), null);
  assert.notEqual(normalizeRefundApproval(appr({ voided: 'nahi' })), null);
  const refund = { refundRef: 'RF-100', amount: 9000, date: '2026-11-05' };
  assert.equal(refundApprovalStatus(refund, [appr({ voided: 'ہاں' })], 500000), 'missing-approval');
});
test('16 canonical approval id/ref matching; stored spelling kept; duplicate record refused', () => {
  const list = [appr({ id: '#RA-1' })];
  assert.equal(findRefundApproval(list, 'ra1').id, '#RA-1');
  assert.equal(approvalsForRefund(list, 'rf100').length, 1);
  assert.equal(removeRefundApproval(list, 'RA 1').length, 0);
  assert.equal(recordRefundApproval(list, appr({ id: 'ra1' })), null);
  assert.equal(normalizeRefundApprovalList([appr(), appr({ id: 'ra1' })]).length, 1);
});
test('17 throwing getter approval row and field isolated', () => {
  const badRow = {};
  Object.defineProperty(badRow, 'id', { get() { throw new Error('x'); } });
  const badField = appr({ id: 'RA-3' });
  Object.defineProperty(badField, 'approver', { get() { throw new Error('x'); } });
  const list = normalizeRefundApprovalList([badRow, appr(), badField]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'RA-1');
});
test('18 check fixture fallback fields and canonical prior approval; canonical missing dedupe', () => {
  const refund = { reference: 'rf100', refund_amount: 'Rs 9,000', refund_date: '2026/11/05' };
  assert.equal(refundApprovalStatus(refund, [appr({ date: '2026/11/01' })], 500000), 'approved');
  const flagged = refundsMissingApproval(
    [{ refundRef: 'RF-9', amount: 9000 }, { refundRef: 'rf9', amount: 9000 }], [], 500000,
  );
  assert.equal(flagged.length, 1);
});
test('19 approval tier stored forms: fullwidth grouped tier and cents amount', () => {
  const refund = { refundRef: 'RF-101', amountCents: '９００，０００', date: '2026-11-05' };
  assert.equal(refundNeedsApproval(refund, '５００，０００'), true);
  assert.equal(refundApprovalStatus(refund, [], '500,000'), 'missing-approval');
  assert.equal(refundApprovalStatus(refund, [], 'N/A'), 'unknown');
});
test('20 period fallback bound keys and placeholder bound open-ended', () => {
  assert.equal(approvalsForPeriod([appr()], { fromDate: '2026/11/01', toDate: '2026-11-30' }).length, 1);
  assert.equal(approvalsForPeriod([appr()], { from: 'N/A', to: '2026-11-30' }).length, 1);
  assert.equal(approvalsForPeriod([appr()], { from: '2026-12-01', to: '2026-11-01' }).length, 0);
});
