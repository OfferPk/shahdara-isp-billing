// Dues credit/rollforward/vendor re-audit 2 JS batch — 20 counted fixes.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../credit-balance.js';
import * as R from '../balance-rollforward.js';
import * as V from '../vendor-payment-due.js';

const entry = (o = {}) => ({ id: 'CR-1', customerId: 'C-101', customerName: 'Pattern Fake', source: 'overpayment', sourcePaymentId: 'P-1', amountCents: 50000, date: '2026-11-01', ...o });
const app = (o = {}) => ({ id: 'A-1', creditEntryId: 'CR-1', customerId: 'C-101', billId: 'B-1', amountCents: 20000, ...o });
const roll = (o = {}) => R.buildCustomerRollForward({ customerId: 'C-101', customerName: 'Pattern Fake', mohalla: 'Pattern Mohalla', month: '2026-11', opening: 100, charges: [{ sourceId: 'B-1', label: 'Monthly package', amount: 500 }], payments: [{ sourceId: 'P-1', label: 'Cash', amount: 200 }], concessions: [], reportedClosing: 400, ...o });
const note = (o = {}) => ({ id: 'VD-1', vendor: 'Pattern Vendor', amount: 12500, dueDate: '2026-11-10', scheduleRef: 'VB-1', status: 'due', ...o });
const getter = (obj, key) => Object.defineProperty({ ...obj }, key, { get() { throw new Error('boom'); } });

test('1 credit gone state behind status, haan/1 flag, trashed refused', () => {
  assert.equal(C.normalizeCreditEntry(entry({ status: 'active', state: 'deleted' })), null);
  assert.equal(C.normalizeCreditApplication(app({ status: 'active', state: 'voided' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ archived: 'haan' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ deleted: '1', status: 'trashed' })), null);
});
test('2 credit punctuated and Urdu placeholder refused or cleared', () => {
  assert.equal(C.normalizeCreditEntry(entry({ id: '(unknown)' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ customerId: '[n/a]' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ sourcePaymentId: 'unknown!' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ source: 'adjustment', note: '(نامعلوم)' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ customerName: '(unknown)' })).customerName, '');
});
test('3 credit dot/slash/space-datetime date canonical, bad time refused', () => {
  assert.equal(C.validCreditDate('2026.11.01'), true);
  assert.equal(C.normalizeCreditEntry(entry({ date: '2026/11/01' })).date, '2026-11-01');
  assert.equal(C.normalizeCreditEntry(entry({ date: '2026-11-01 10:30' })).date, '2026-11-01');
  assert.equal(C.normalizeCreditEntry(entry({ date: '2026-11-01t25:00' })), null);
});
test('4 credit currency/plus/unicode-minus amount reads', () => {
  assert.equal(C.creditAmountCents({ amount: 'Rs. 1,000' }), 100000);
  assert.equal(C.creditAmountCents({ amount: '+1000' }), 100000);
  assert.equal(C.creditAmountCents({ amount: '1000 PKR' }), 100000);
  assert.equal(C.creditAmountCents({ amount: '−100' }), -10000);
});
test('5 credit placeholder never hides a real fallback field', () => {
  assert.equal(C.normalizeCreditEntry(entry({ customerId: 'n/a', customer: 'C-101' })).customerId, 'C-101');
  assert.equal(C.normalizeCreditEntry(entry({ sourcePaymentId: '-', paymentId: 'P-9' })).sourcePaymentId, 'P-9');
  assert.equal(C.normalizeCreditApplication(app({ billId: 'unknown', bill: 'B-9' })).billId, 'B-9');
  assert.equal(C.normalizeCreditApplication(app({ creditEntryId: '-', entryId: 'CR-1' })).creditEntryId, 'CR-1');
});
test('6 credit canonical trailing-dot id once, CSV pipe/percent defused', () => {
  assert.equal(C.creditBalanceForCustomer([entry(), entry({ id: 'cr-1.', amountCents: 60000 })], [], 'C-101').entries.length, 1);
  assert.equal(C.removeCreditEntry([entry()], [], 'CR-1.').length, 0);
  assert.ok(C.creditCsv({ entries: [entry()], applications: [{ creditEntryId: 'CR-1', billId: '|calc' }] }).includes("'|calc"));
  assert.ok(C.creditCsv({ entries: [entry()], applications: [{ creditEntryId: 'CR-1', billId: '%calc' }] }).includes("'%calc"));
});
test('7 credit getter-safe forged balance HTML and CSV', () => {
  assert.equal(typeof C.creditHtml(getter({ entries: [entry()] }, 'entries')), 'string');
  assert.equal(typeof C.creditCsv(getter({ entries: [entry()] }, 'entries')), 'string');
});
test('8 roll gone state behind status, haan flag, line and totals row', () => {
  assert.equal(R.normalizeRollLine({ sourceId: 'B-1', label: 'x', amount: 5, status: 'active', state: 'deleted' }, 'charge'), null);
  assert.equal(roll({ charges: [{ sourceId: 'B-1', label: 'x', amount: 500, archived: 'haan' }] }).chargesCents, 0);
  assert.equal(R.buildRollForwardTotals([{ ...roll(), status: 'active', state: 'trashed' }]).customerCount, 0);
});
test('9 roll punctuated and Urdu placeholder refused or cleared', () => {
  assert.equal(roll({ customerId: '(unknown)' }), null);
  assert.equal(R.normalizeRollLine({ sourceId: '[n/a]', label: 'x', amount: 5 }, 'charge'), null);
  assert.equal(R.normalizeRollLine({ sourceId: 'B-1', label: 'unknown!', amount: 5 }, 'charge'), null);
  assert.equal(roll({ mohalla: '(نامعلوم)' }).mohalla, '');
});
test('10 roll dot/slash/full-date month canonical', () => {
  assert.equal(R.validRollMonth('2026.11'), true);
  assert.equal(roll({ month: '2026/11' }).month, '2026-11');
  assert.equal(roll({ month: '2026-11-01' }).month, '2026-11');
  assert.equal(R.rollForwardFilename('2026.11'), 'balance-roll-forward-2026-11.csv');
});
test('11 roll currency/plus amount reads', () => {
  assert.equal(R.toRollCents('Rs. 1,000'), 100000);
  assert.equal(R.toRollCents('+1000'), 100000);
  assert.equal(R.toRollCents('1000 PKR'), 100000);
});
test('12 roll openingCents and reportedClosingCents read as cents', () => {
  const r = R.buildCustomerRollForward({ customerId: 'C-101', month: '2026-11', openingCents: 10000, charges: [{ sourceId: 'B-1', label: 'x', amountCents: 50000 }], payments: [], concessions: [], reportedClosingCents: 60000 });
  assert.equal(r.openingCents, 10000); assert.equal(r.reportedCents, 60000); assert.equal(r.reconciles, true);
});
test('13 roll totals invalid row skipped, last duplicate wins', () => {
  const a = roll(); const b = roll({ customerId: 'C-102' });
  const tot = R.buildRollForwardTotals([a, b, { ...a, computedCents: 111 }, { customerId: '(unknown)', month: '2026-11', computedCents: 5 }]);
  assert.equal(tot.customerCount, 2); assert.equal(tot.computedCents, 111 + b.computedCents);
});
test('14 roll CSV pipe/percent defused, fractional cents blank', () => {
  const csv = R.rollForwardCsv([{ customerName: '|calc', mohalla: '%x', month: '2026-11', opening: 1.005, chargesTotal: 2 }], null);
  assert.ok(csv.includes("'|calc")); assert.ok(csv.includes("'%x")); assert.ok(!csv.includes('1.005'));
});
test('15 vendor gone and status read from both status and state', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ status: 'due', state: 'deleted' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ archived: 'haan' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ status: undefined, state: 'settled' })).status, 'settled');
  assert.equal(V.normalizeVendorPaymentDue(note({ status: 'seen', state: 'settled' })).status, 'settled');
});
test('16 vendor punctuated and Urdu placeholder refused', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ id: '(unknown)' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ vendor: '[n/a]' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ scheduleRef: 'unknown!' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ vendor: '(نامعلوم)' })), null);
});
test('17 vendor dot/slash/space-datetime date canonical, overdue folds', () => {
  assert.equal(V.validVendorPaymentDueDate('2026.11.10'), true);
  assert.equal(V.normalizeVendorPaymentDue(note({ dueDate: '2026/11/10' })).dueDate, '2026-11-10');
  assert.equal(V.normalizeVendorPaymentDue(note({ dueDate: '2026-11-10 09:00' })).dueDate, '2026-11-10');
  assert.equal(V.vendorPaymentDuesOverdue([note()], '2026.11.11').length, 1);
});
test('18 vendor currency/plus amount reads, grouped still refused', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ amount: 'Rs. 12500' })).amount, 12500);
  assert.equal(V.normalizeVendorPaymentDue(note({ amount: '+12500' })).amount, 12500);
  assert.equal(V.normalizeVendorPaymentDue(note({ amount: '12500 PKR' })).amount, 12500);
  assert.equal(V.normalizeVendorPaymentDue(note({ amount: '12,500' })), null);
});
test('19 vendor placeholder fallback and canonical trailing-dot id', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ vendor: 'unknown', name: 'Pattern Vendor' })).vendor, 'Pattern Vendor');
  assert.equal(V.normalizeVendorPaymentDue(note({ scheduleRef: '-', ref: 'VB-9' })).scheduleRef, 'VB-9');
  assert.equal(V.findVendorPaymentDue([note()], 'VD-1.').id, 'VD-1');
  assert.equal(V.normalizeVendorPaymentDueList([note(), note({ id: 'vd-1.', amount: 1 })]).length, 1);
});
test('20 vendor absurd amount capped, status synonyms, trashed refused', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ amount: 2000000000000 })), null);
  assert.equal(V.foldVendorPaymentDueStatus('payment received'), 'settled');
  assert.equal(V.foldVendorPaymentDueStatus('acknowledge'), 'seen');
  assert.equal(V.normalizeVendorPaymentDue(note({ status: 'trashed' })), null);
});
