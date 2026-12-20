// Dues credit/rollforward/vendor re-audit JS batch — 20 counted fixes.
// Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../credit-balance.js';
import * as R from '../balance-rollforward.js';
import * as V from '../vendor-payment-due.js';

const entry = (o = {}) => ({ id: 'CR-1', customerId: 'C-101', customerName: 'Fake One', source: 'overpayment', sourcePaymentId: 'P-1', amountCents: 50000, date: '2026-11-01', ...o });
const app = (o = {}) => ({ id: 'A-1', creditEntryId: 'CR-1', customerId: 'C-101', billId: 'B-2026-11', amountCents: 20000, ...o });
const roll = (o = {}) => R.buildCustomerRollForward({ customerId: 'C-101', customerName: 'Fake One', mohalla: 'Fake Mohalla', month: '2026-11', opening: 100, charges: [{ sourceId: 'B-1', label: 'Monthly package', amount: 500 }], payments: [{ sourceId: 'P-1', label: 'Cash received', amount: 200 }], concessions: [], reportedClosing: 400, ...o });
const note = (o = {}) => ({ id: 'VD-1', vendor: 'Fibre House', amount: 12500, dueDate: '2026-11-10', scheduleRef: 'VB-1', status: 'due', ...o });
const getter = (obj, key) => Object.defineProperty({ ...obj }, key, { get() { throw new Error('boom'); } });

test('1 credit placeholder id/customer/source-payment/note/bill refused', () => {
  assert.equal(C.normalizeCreditEntry(entry({ id: 'n/a' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ customerId: '-' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ sourcePaymentId: 'TBD' })), null);
  assert.equal(C.normalizeCreditEntry(entry({ source: 'adjustment', note: 'unknown' })), null);
  assert.equal(C.normalizeCreditApplication(app({ billId: 'null' })), null);
});
test('2 credit canonical id/customer duplicate and lookup counted once', () => {
  const b = C.creditBalanceForCustomer([entry(), entry({ id: 'cr-1', amountCents: 60000 })], [app({ customerId: 'c-۱۰۱' })], 'C-101');
  assert.equal(b.entries.length, 1); assert.equal(b.totalInCents, 60000); assert.equal(b.totalAppliedCents, 20000);
});
test('3 credit gone entry/application excluded', () => {
  const b = C.creditBalanceForCustomer([entry({ status: 'deleted' }), entry({ id: 'CR-2', amountCents: 10000 })], [app({ creditEntryId: 'CR-2', deleted: true })], 'C-101');
  assert.equal(b.totalInCents, 10000); assert.equal(b.totalAppliedCents, 0);
});
test('4 credit getter-safe and newline forge collapses', () => {
  assert.equal(C.normalizeCreditEntry(getter(entry(), 'id')), null);
  assert.equal(C.normalizeCreditEntry(entry({ customerName: 'Fake\nOne' })).customerName, 'Fake One');
  assert.equal(C.creditBalanceForCustomer([getter(entry(), 'amountCents')], [], 'C-101').totalInCents, 0);
});
test('5 credit lakh/Arabic-separator amount reads, sub-cent refused', () => {
  assert.equal(C.creditAmountCents({ amount: '1,50,000' }), 15000000);
  assert.equal(C.creditAmountCents({ amount: '۱٬۵۰۰٫۵۰' }), 150050);
  assert.equal(C.creditAmountCents({ amount: '1.005' }), null);
  assert.equal(C.creditAmountCents({ amount: 1.005 }), null);
});
test('6 credit year 0000 refused, source synonyms fold', () => {
  assert.equal(C.validCreditDate('0000-01-01'), false);
  assert.equal(C.normalizeCreditEntry(entry({ source: 'over-payment' })).source, 'overpayment');
  assert.equal(C.normalizeCreditEntry(entry({ source: 'approved adjustment', note: 'ok' })).source, 'adjustment');
});
test('7 credit forged balance CSV/HTML/summary never crashes', () => {
  const csv = C.creditCsv({ entries: [entry()], applications: [null, { creditEntryId: 'CR-1', billId: '=x' }] });
  assert.ok(csv.includes("'=x"));
  assert.doesNotMatch(C.creditHtml({ entries: [{ ...entry(), amountCents: 'x' }], applications: [null] }), /NaN/);
  assert.equal(typeof C.creditSummaryText(getter({ totalInCents: 1 }, 'totalInCents')), 'string');
});
test('8 roll placeholder customer/source/label and month 0000 refused', () => {
  assert.equal(roll({ customerId: 'n/a' }), null);
  assert.equal(R.normalizeRollLine({ sourceId: '-', label: 'x', amount: 5 }, 'charge'), null);
  assert.equal(R.normalizeRollLine({ sourceId: 'B-1', label: 'unknown', amount: 5 }, 'charge'), null);
  assert.equal(R.validRollMonth('0000-11'), false);
});
test('9 roll canonical duplicate line counted once', () => {
  const r = roll({ charges: [{ sourceId: 'B-1', label: 'Monthly package', amount: 500 }, { sourceId: 'b-۱', label: ' monthly  package ', amount: 500 }] });
  assert.equal(r.charges.length, 1); assert.equal(r.chargesCents, 50000);
});
test('10 roll gone lines excluded from totals', () => {
  const r = roll({ charges: [{ sourceId: 'B-1', label: 'Monthly package', amount: 500, status: 'voided' }], payments: [{ sourceId: 'P-1', label: 'Cash', amount: 200, deleted: true }] });
  assert.equal(r.chargesCents, 0); assert.equal(r.paymentsCents, 0); assert.equal(r.computedCents, 10000);
});
test('11 roll getter-safe input and line', () => {
  assert.equal(R.buildCustomerRollForward(getter({ customerId: 'C-101' }, 'month')), null);
  assert.equal(R.normalizeRollLine(getter({ sourceId: 'B-1', label: 'x', amount: 5 }, 'amount'), 'charge').amountCents, null);
});
test('12 roll lakh/Arabic amount, sub-cent unusable, amountCents read', () => {
  assert.equal(R.toRollCents('1,50,000'), 15000000);
  assert.equal(R.toRollCents('۱٬۵۰۰٫۵۰'), 150050);
  assert.equal(R.toRollCents('1.005'), null);
  assert.equal(R.normalizeRollLine({ sourceId: 'B-1', label: 'x', amountCents: 12345 }, 'charge').amountCents, 12345);
});
test('13 roll totals canonical duplicate, gone variants, fractional cents refused', () => {
  const row = roll();
  const tot = R.buildRollForwardTotals([row, { ...row, customerId: 'c-۱۰۱' }, { ...row, customerId: 'C-102', status: 'archived' }, { ...row, customerId: 'C-103', computedCents: 1.5 }]);
  assert.equal(tot.customerCount, 2); assert.equal(tot.computedCents, null);
});
test('14 roll forged summary/HTML/CSV never crashes or prints object', () => {
  assert.doesNotMatch(R.rollForwardSummaryText({ customerName: {}, month: '2026-11', openingCents: 1.5, unusableLines: 'x' }), /\[object/);
  assert.equal(typeof R.rollForwardHtml({ customerName: 'Fake', month: '2026-11', unusableLines: 'x', charges: [null] }), 'string');
  assert.doesNotMatch(R.rollForwardCsv([{ customerName: {}, mohalla: 'x' }], null), /\[object/);
});
test('15 vendor placeholder id/vendor/schedule-ref refused', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ id: 'n/a' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ vendor: 'unknown' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ scheduleRef: '-' })), null);
});
test('16 vendor Urdu/fullwidth date and overdue as-of fold', () => {
  assert.equal(V.validVendorPaymentDueDate('۲۰۲۶-۱۱-۱۰'), true);
  assert.equal(V.normalizeVendorPaymentDue(note({ dueDate: '２０２６-１１-１０' })).dueDate, '2026-11-10');
  assert.equal(V.vendorPaymentDuesOverdue([note()], '۲۰۲۶-۱۱-۱۱').length, 1);
});
test('17 vendor gone variants dropped, status punctuation/synonyms fold', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ status: 'voided.' })), null);
  assert.equal(V.normalizeVendorPaymentDue(note({ deleted: true })), null);
  assert.equal(V.foldVendorPaymentDueStatus('paid in full'), 'settled');
  assert.equal(V.foldVendorPaymentDueStatus('acknowledged.'), 'seen');
  assert.equal(V.foldVendorPaymentDueStatus('not paid'), 'due');
});
test('18 vendor canonical numeric/Urdu id duplicate and find', () => {
  assert.equal(V.normalizeVendorPaymentDueList([note({ id: 'VD-101' }), note({ id: 'vd-۱۰۱', amount: 1 })]).length, 1);
  assert.equal(V.findVendorPaymentDue([note({ id: 'VD-101' })], 'vd-۱۰۱').id, 'VD-101');
  assert.equal(V.normalizeVendorPaymentDue(note({ id: 101 })).id, '101');
});
test('19 vendor fullwidth amount reads, getter-safe record', () => {
  assert.equal(V.normalizeVendorPaymentDue(note({ amount: '１２５００' })).amount, 12500);
  assert.equal(V.normalizeVendorPaymentDue(getter(note(), 'vendor')), null);
  assert.equal(V.recordVendorPaymentDue([], getter(note(), 'amount')).length, 0);
});
test('20 vendor canonical vendor match and natural id sort', () => {
  assert.equal(V.vendorPaymentDuesForVendor([note({ vendor: 'Fibre House ۲' })], 'fibre house 2').length, 1);
  assert.equal(V.vendorPaymentDuesSorted([note({ id: 'VD-10' }), note({ id: 'VD-2' })])[0].id, 'VD-2');
});
