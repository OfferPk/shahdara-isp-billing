import test from 'node:test';
import assert from 'node:assert/strict';
import {
  downgradeCreditAmountCents, normalizeDowngradeCredit, normalizeDowngradeCreditList,
  findDowngradeCredit, removeDowngradeCredit, applyDowngradeCredit, creditsForCustomer,
  totalDowngradeCreditsCents, downgradeCreditCsv, validDowngradeCreditDate,
} from '../downgrade-credits.js';
import { liveLedgerSearchMatches, ledgerLiveSearchSummary } from '../ledger-live-search.js';
import {
  ledgerReferenceSearchMatches, ledgerReferenceSearchSummary, ledgerReferenceClearanceLabel,
} from '../ledger-reference-search.js';
import { unifiedLedgerSearchMatches, searchLedgerUnified } from '../ledger-unified-search.js';

// Dues downgrade-credit / ledger-search re-audit: damaged/imported
// shapes must not double a credit, hide a payment, or invent one.
// Pattern-fake data only.
const credit = (o = {}) => ({
  id: 'DC-101', customerId: 'CUST-76', customerName: 'Orient School',
  oldPackage: '20 Mbps', newPackage: '10 Mbps', downgradeDate: '2026-11-10',
  daysUnused: 10, dailyRateCents: 5000, paidForUnusedDaysCents: 60000, ...o,
});
const row = {
  paymentId: 'seed-17-01', customerNumber: 102, customerName: 'Raja Ahmed',
  customerPhone: '03012345678', paidBy: 'Raja Ahmed', amount: 1500,
  transactionId: 'TRF20261101AB',
};
const evil = (key, base) => {
  const e = { ...base };
  Object.defineProperty(e, key, { get() { throw new Error('x'); } });
  return e;
};

test('1 downgrade money: currency/grouped/fullwidth read, hex/bool refused', () => {
  assert.equal(downgradeCreditAmountCents({ dailyRate: 'Rs. 1,500' }, 'dailyRateCents', 'dailyRate'), 150000);
  assert.equal(downgradeCreditAmountCents({ dailyRate: 'PKR ۵۰' }, 'dailyRateCents', 'dailyRate'), 5000);
  assert.equal(downgradeCreditAmountCents({ dailyRate: '５０' }, 'dailyRateCents', 'dailyRate'), 5000);
  assert.equal(downgradeCreditAmountCents({ dailyRate: '1 500' }, 'dailyRateCents', 'dailyRate'), 150000);
  assert.equal(downgradeCreditAmountCents({ dailyRate: '0x10' }, 'dailyRateCents', 'dailyRate'), null);
  assert.equal(downgradeCreditAmountCents({ dailyRate: true }, 'dailyRateCents', 'dailyRate'), null);
});
test('2 downgrade gone: status/state/voided/deletedAt out, false/nahi live', () => {
  assert.equal(normalizeDowngradeCredit(credit({ status: 'voided' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ state: 'Cancelled.' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ voided: 'haan' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ deletedAt: '2026-11-12' })), null);
  assert.notEqual(normalizeDowngradeCredit(credit({ voided: 'nahi', status: 'active' })), null);
  assert.equal(totalDowngradeCreditsCents([credit(), credit({ id: 'DC-102', status: 'void' })]), 50000);
});
test('3 downgrade compound placeholder: id/customer/package refused, bill/name/note empty', () => {
  assert.equal(normalizeDowngradeCredit(credit({ id: 'N/A.' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ customerId: '(unknown)' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ oldPackage: 'not-set!' })), null);
  const n = normalizeDowngradeCredit(credit({ appliedBillId: 'N/A.', customerName: 'Unknown.', note: '- -' }));
  assert.equal(n.appliedBillId, '');
  assert.equal(n.customerName, '');
  assert.equal(n.note, '');
});
test('4 downgrade canonical id/customer: duplicate once, find/remove/apply match', () => {
  assert.equal(normalizeDowngradeCreditList([credit(), credit({ id: 'dc-0101.' })]).length, 1);
  assert.equal(findDowngradeCredit([credit()], 'DC-0101').id, 'DC-101');
  assert.equal(removeDowngradeCredit([credit()], 'dc.101').length, 0);
  assert.equal(applyDowngradeCredit([credit()], 'DC-0101', 'BILL-9')[0].appliedBillId, 'BILL-9');
  assert.equal(creditsForCustomer([credit()], 'cust-076').length, 1);
});
test('5 downgrade getter guard: damaged row drops, list survives', () => {
  assert.equal(normalizeDowngradeCreditList([evil('id', credit()), credit({ id: 'DC-102' })]).length, 1);
  assert.equal(normalizeDowngradeCredit(evil('dailyRateCents', credit())), null);
});
test('6 downgrade stored date: dot/slash/datetime canonical, impossible refused, validator strict', () => {
  assert.equal(normalizeDowngradeCredit(credit({ downgradeDate: '2026.11.10' })).downgradeDate, '2026-11-10');
  assert.equal(normalizeDowngradeCredit(credit({ downgradeDate: '2026/11/10' })).downgradeDate, '2026-11-10');
  assert.equal(normalizeDowngradeCredit(credit({ downgradeDate: '2026-11-10T09:30:00' })).downgradeDate, '2026-11-10');
  assert.equal(normalizeDowngradeCredit(credit({ downgradeDate: '2026.02.30' })), null);
  assert.equal(validDowngradeCreditDate('2026.11.10'), false);
});
test('7 downgrade daysUnused: Urdu/fullwidth string reads, bool/fraction refused', () => {
  assert.equal(normalizeDowngradeCredit(credit({ daysUnused: '۱۰' })).daysUnused, 10);
  assert.equal(normalizeDowngradeCredit(credit({ daysUnused: '１０' })).creditCents, 50000);
  assert.equal(normalizeDowngradeCredit(credit({ daysUnused: true })), null);
  assert.equal(normalizeDowngradeCredit(credit({ daysUnused: '10.5' })), null);
});
test('8 downgrade package: fullwidth/Urdu speed upgrade and tatweel same-package refused', () => {
  assert.equal(normalizeDowngradeCredit(credit({ oldPackage: '１０ Mbps', newPackage: '20 Mbps' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ oldPackage: '20 Mbps', newPackage: '２０ Mbps' })), null);
  assert.equal(normalizeDowngradeCredit(credit({ oldPackage: 'Gold\u0640', newPackage: 'gold' })), null);
});
test('9 downgrade apply: placeholder bill refused, double-apply idempotent, re-point refused', () => {
  assert.equal(applyDowngradeCredit([credit()], 'DC-101', 'N/A.')[0].appliedBillId, '');
  const once = applyDowngradeCredit([credit()], 'DC-101', 'BILL-9');
  assert.equal(applyDowngradeCredit(once, 'dc-0101', 'BILL-9')[0].appliedBillId, 'BILL-9');
  assert.equal(applyDowngradeCredit(once, 'DC-101', 'BILL-10')[0].appliedBillId, 'BILL-9');
});
test('10 downgrade text: tatweel/VS clean, fullwidth CSV formula neutralised', () => {
  assert.equal(normalizeDowngradeCredit(credit({ customerName: 'Orient\u0640 School\uFE0F' })).customerName, 'Orient School');
  assert.match(downgradeCreditCsv([credit({ customerName: '\uFF1Dcmd' })]), /'/);
});
test('11 live amount: currency stored matches and sums, hex/bool never', () => {
  assert.equal(liveLedgerSearchMatches({ ...row, amount: 'Rs. 1,500' }, '1500'), true);
  assert.equal(ledgerLiveSearchSummary([{ amount: 'PKR 500' }, { amount: 'Rs 250' }]).total, 750);
  assert.equal(ledgerLiveSearchSummary([{ amount: '0x10' }, { amount: true }]).total, 0);
});
test('12 live summary gone: status/state/voidedAt/haan out, nahi/active live', () => {
  assert.deepEqual(ledgerLiveSearchSummary([
    { amount: 100, status: 'voided' }, { amount: 100, state: 'Cancelled.' },
    { amount: 100, voidedAt: '2026-11-12' }, { amount: 100, voided: 'haan' },
    { amount: 100, voided: 'nahi' }, { amount: 100, status: 'active' },
  ]), { count: 2, total: 200 });
});
test('13 live compound placeholder name/payer never matches', () => {
  assert.equal(liveLedgerSearchMatches(
    { ...row, customerName: 'N/A.', paidBy: '(unknown)', amount: 500, customerPhone: '03099998888' }, 'n/a'), false);
  assert.equal(liveLedgerSearchMatches({ ...row, customerName: 'Not-Set!', paidBy: '', amount: 500 }, 'not-set'), false);
});
test('14 live amount slash-dash/suffix stored matches and sums', () => {
  assert.equal(liveLedgerSearchMatches({ ...row, amount: '1500/-' }, '1500'), true);
  assert.equal(ledgerLiveSearchSummary([{ amount: '1500/-' }, { amount: '500 Rs' }]).total, 2000);
});
test('15 live compound placeholder phone/name never matches unknown', () => {
  assert.equal(liveLedgerSearchMatches(
    { ...row, customerName: 'Zed Q', paidBy: '', customerPhone: 'unknown.', amount: 500 }, 'unknown'), false);
  assert.equal(liveLedgerSearchMatches({ ...row, customerName: 'Unknown.', paidBy: '', amount: 500 }, 'unknown'), false);
});
test('16 live summary deletedAt and punctuated voided out, false. live', () => {
  assert.deepEqual(ledgerLiveSearchSummary([
    { amount: 100, deletedAt: '2026-11-12' }, { amount: 100, voided: 'Voided.' },
    { amount: 100, voided: 'false.' },
  ]), { count: 1, total: 100 });
});
test('17 reference canonical leading-zero: same reference, neighbour refused', () => {
  assert.equal(ledgerReferenceSearchMatches({ ...row, transactionId: 'TRF-0101' }, 'trf101'), true);
  assert.equal(ledgerReferenceSearchMatches({ ...row, transactionId: 'TRF-101' }, 'TRF-0101'), true);
  assert.equal(ledgerReferenceSearchMatches({ ...row, transactionId: 'TRF-0102' }, 'trf101'), false);
});
test('18 reference summary gone both fields and currency amount', () => {
  assert.deepEqual(ledgerReferenceSearchSummary([
    { amount: 'Rs. 100', status: 'voided' }, { amount: 100, state: 'deleted' },
    { amount: 100, voided: 'nahi' },
  ]), { count: 1, total: 100 });
});
test('19 clearance label: punctuated status, state field, canonical payment id', () => {
  assert.equal(ledgerReferenceClearanceLabel([{ paymentId: 'p1', status: 'Cleared.' }], 'p1'), 'Cleared');
  assert.equal(ledgerReferenceClearanceLabel([{ paymentId: 'p1', state: 'pending' }], 'p1'), 'Pending clearance');
  assert.equal(ledgerReferenceClearanceLabel([{ paymentId: 'P-01', status: 'bounced!' }], 'p1'), 'Bounced');
});
test('20 unified: placeholder query nobody, Urdu/labelled receipt exact, gone still listed', () => {
  assert.equal(unifiedLedgerSearchMatches(
    { ...row, customerName: 'N/A.', paidBy: '', transactionId: 'N/A.' }, 'n/a'), false);
  const a = { customerName: 'Alpha One', amount: 700, receiptSequence: 276, status: 'voided' };
  assert.equal(searchLedgerUnified([a], '۲۷۶').length, 1);
  assert.equal(searchLedgerUnified([a], 'receipt 276').length, 1);
  assert.equal(unifiedLedgerSearchMatches(a, 'alpha'), true);
  const rcpt = { customerName: 'Beta Two', amount: 500, receiptNumber: 'RCPT-103-202611-01' };
  assert.equal(searchLedgerUnified([rcpt], 'RCPT-103-202611-01').length, 1);
  assert.equal(searchLedgerUnified([rcpt], 'RCPT-103').length, 0);
});
