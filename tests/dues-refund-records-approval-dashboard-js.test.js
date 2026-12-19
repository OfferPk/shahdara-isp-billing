import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRefund, normalizeRefundList, checkRefundApproval, upsertRefund, refundCsv,
} from '../refund-records.js';
import {
  normalizeRefundApproval, refundApprovalStatus, refundsMissingApproval,
  refundApprovalText, refundApprovalCsv,
} from '../refund-approval.js';
import {
  calculateRefundsThisMonth, refundsCountText, renderDashboardRefunds,
} from '../dashboard-refunds.js';

const rec = (o = {}) => ({
  id: 'REF-1', customerId: 'CUST-1', customerName: 'Fake One', sourceKind: 'credit',
  sourceId: 'CRED-1', sourceAmountCents: 200000, amountCents: 150000,
  reason: 'Overpaid', method: 'cash', approvalId: '', refundDate: '2026-11-05', ...o,
});
const appr = (o = {}) => ({
  id: 'RA-1', refundRef: 'RF-100', approver: 'Owner', date: '2026-11-01', amount: 5000, ...o,
});

test('1 urdu-digit amount reads; hex/scientific refused', () => {
  assert.equal(normalizeRefund(rec({ amountCents: undefined, amount: '۱۵۰۰' })).amountCents, 150000);
  assert.equal(normalizeRefund(rec({ amountCents: undefined, amount: '0x10' })), null);
  assert.equal(normalizeRefund(rec({ amountCents: undefined, amount: '1e3' })), null);
});
test('2 unsafe cents refused', () => {
  assert.equal(normalizeRefund(rec({ amountCents: 9007199254740993, sourceAmountCents: 9007199254740993 })), null);
});
test('3 duplicate refund id deduped in stored list', () => {
  assert.equal(normalizeRefundList([rec(), rec()]).length, 1);
});
test('4 stored refunds never exceed or disagree on one source', () => {
  assert.equal(normalizeRefundList([rec(), rec({ id: 'REF-2', amountCents: 100000 })]).length, 1);
  assert.equal(normalizeRefundList([rec(), rec({ id: 'REF-2', amountCents: 10000, sourceAmountCents: 300000 })]).length, 1);
});
test('5 voided/reversed spellings never count; false spellings still do', () => {
  for (const v of [true, 'true', ' TRUE ', 'yes', 1, '1']) assert.equal(normalizeRefund(rec({ voided: v })), null);
  assert.equal(normalizeRefund(rec({ status: 'Reversed' })), null);
  assert.equal(normalizeRefund(rec({ status: ' cancelled ' })), null);
  assert.notEqual(normalizeRefund(rec({ voided: 'false' })), null);
  assert.notEqual(normalizeRefund(rec({ voided: false })), null);
});
test('6 method and source kind casing/separators canonical', () => {
  const n = normalizeRefund(rec({ method: 'Cash', sourceKind: ' CREDIT ' }));
  assert.equal(n.method, 'cash');
  assert.equal(n.sourceKind, 'credit');
  assert.equal(normalizeRefund(rec({ method: 'bank transfer' })).method, 'bank_transfer');
});
test('7 placeholder, bool and object ids refused', () => {
  assert.equal(normalizeRefund(rec({ id: 'N/A' })), null);
  assert.equal(normalizeRefund(rec({ customerId: true })), null);
  assert.equal(normalizeRefund(rec({ sourceId: {} })), null);
  assert.equal(normalizeRefund(rec({ id: '-' })), null);
});
test('8 placeholder or bool approval id never passes the tier gate', () => {
  assert.equal(checkRefundApproval(200000, 100000, 'N/A').allowed, false);
  assert.equal(checkRefundApproval(200000, 100000, true).allowed, false);
  assert.equal(checkRefundApproval(200000, 100000, '-').allowed, false);
});
test('9 damaged tier is not a silent no-gate; string tier reads', () => {
  assert.equal(upsertRefund([], rec({ amountCents: 200000 }), '100000').length, 0);
  assert.equal(checkRefundApproval(200000, true, 'APPR-1').allowed, false);
  assert.equal(refundApprovalStatus({ refundRef: 'RF-101', amount: 9000, date: '2026-11-05' }, [], '500000'), 'missing-approval');
});
test('10 CSV formula cells neutralised and CR removed, both modules', () => {
  const c = refundCsv([rec({ customerName: '=2+5', reason: 'x\ry' })]);
  assert.ok(c.includes("'=2+5"));
  assert.ok(!c.includes('\r'));
  assert.ok(refundApprovalCsv([appr({ approver: '=2+5' })]).includes("'=2+5"));
});
test('11 newline and bidi controls cannot forge a text line', () => {
  const n = normalizeRefund(rec({ customerName: 'Fake\nFORGED', reason: 'a\u202Eb' }));
  assert.ok(!n.customerName.includes('\n'));
  assert.ok(!n.reason.includes('\u202E'));
  assert.ok(!refundApprovalText(appr({ approver: 'Owner\nFORGED' })).includes('\n'));
});
test('12 float cents are refused, never inflated a hundredfold', () => {
  assert.equal(normalizeRefundApproval(appr({ amount: undefined, amountCents: 5000.5 })), null);
});
test('13 string and urdu-digit approval amount reads; hex refused', () => {
  assert.equal(normalizeRefundApproval(appr({ amount: '۵۰۰۰' })).amountCents, 500000);
  assert.equal(normalizeRefundApproval(appr({ amount: '0x10' })), null);
});
test('14 urdu-digit dates read in both modules', () => {
  assert.equal(normalizeRefund(rec({ refundDate: '۲۰۲۶-۱۱-۰۵' })).refundDate, '2026-11-05');
  assert.equal(normalizeRefundApproval(appr({ date: '۲۰۲۶-۱۱-۰۱' })).date, '2026-11-01');
});
test('15 placeholder or bool approver and refund ref refused', () => {
  assert.equal(normalizeRefundApproval(appr({ approver: 'N/A' })), null);
  assert.equal(normalizeRefundApproval(appr({ approver: true })), null);
  assert.equal(normalizeRefundApproval(appr({ refundRef: '-' })), null);
});
test('16 duplicate missing-approval fixture flagged once', () => {
  const flagged = refundsMissingApproval(
    [{ refundRef: 'RF-9', amount: 9000 }, { refundRef: 'RF-9', amount: 9000 }], [], 500000,
  );
  assert.equal(flagged.length, 1);
});
test('17 paisa amounts print with two decimals', () => {
  assert.ok(refundApprovalText(appr({ amount: undefined, amountCents: 150050 })).includes('PKR 1,500.50'));
});
test('18 future-dated refund this month is not counted yet', () => {
  const s = calculateRefundsThisMonth([rec({ refundDate: '2026-11-20' })], new Date('2026-11-08T07:00:00Z'));
  assert.deepEqual(s, { month: '2026-11', amountCents: 0, count: 0 });
});
test('19 damaged dashboard summary sanitised in text and render', () => {
  assert.equal(refundsCountText({ count: '1' }), '1 refund given');
  const els = {};
  const doc = { getElementById: (id) => (els[id] ??= { textContent: '', hidden: false }) };
  renderDashboardRefunds(doc, { month: '2026-11', amountCents: 'x', count: -2 });
  assert.equal(els.rfdRefundTotal.textContent, 'PKR 0');
  assert.equal(els.refundsSection.hidden, true);
});
test('20 invalid reference date yields zero, never throws', () => {
  assert.deepEqual(calculateRefundsThisMonth([rec()], new Date('bad')), { month: '', amountCents: 0, count: 0 });
});
