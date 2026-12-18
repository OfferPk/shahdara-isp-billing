// Dues balance JS batch — 20 verified fixes, pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../credit-balance.js';
import * as R from '../balance-rollforward.js';
import * as B from '../balance-confirmations.js';

const entry = (o = {}) => ({ id: 'CR-1', customerId: 'C-101', customerName: 'Fake One', source: 'overpayment', sourcePaymentId: 'P-1', amountCents: 50000, date: '2026-11-01', ...o });
const app = (o = {}) => ({ id: 'A-1', creditEntryId: 'CR-1', customerId: 'C-101', billId: 'B-2026-11', amountCents: 20000, ...o });
const roll = (o = {}) => R.buildCustomerRollForward({ customerId: 'C-101', customerName: 'Fake One', mohalla: 'Fake Mohalla', month: '2026-11', opening: 100, charges: [{ sourceId: 'B-1', label: 'Monthly package', amount: 500 }], payments: [{ sourceId: 'P-1', label: 'Cash received', amount: 200 }], concessions: [], reportedClosing: 400, ...o });
const conf = (o = {}) => ({ id: 'BC-1', customer: 'C-101', customerName: 'Fake One', balance: 1500, date: '2026-11-05', method: 'message', ...o });

test('1 credit text guards: boolean/object/array refused, numeric id kept, bidi stripped, source case read', () => {
  assert.equal(C.normalizeCreditEntry(entry({ id: true })), null);
  assert.equal(C.normalizeCreditEntry(entry({ customerId: {} })), null);
  assert.equal(C.normalizeCreditEntry(entry({ sourcePaymentId: ['P-1'] })), null);
  assert.equal(C.normalizeCreditEntry(entry({ id: 101 })).id, '101');
  assert.equal(C.normalizeCreditEntry(entry({ customerName: 'Fake\u202EOne' })).customerName, 'FakeOne');
  assert.equal(C.normalizeCreditEntry(entry({ source: ' Overpayment ' })).source, 'overpayment');
});
test('2 credit amount plain-decimal: Urdu/grouped read, hex/exponent/bool/array/absurd never money', () => {
  assert.equal(C.creditAmountCents({ amount: '۵۰۰' }), 50000);
  assert.equal(C.creditAmountCents({ amount: '1,500.50' }), 150050);
  assert.equal(C.creditAmountCents({ amountCents: '۵۰۰۰۰' }), 50000);
  for (const v of [{ amount: '0x10' }, { amount: '1e3' }, { amount: true }, { amount: [500] }, { amountCents: 2 ** 60 }, { amount: 'Infinity' }]) assert.equal(C.creditAmountCents(v), null);
});
test('3 duplicate credit entry/application id in stored list counted once, last wins', () => {
  const bal = C.creditBalanceForCustomer([entry(), entry({ amountCents: 60000 })], [app(), app({ amountCents: 30000 })], 'C-101');
  assert.equal(bal.totalInCents, 60000); assert.equal(bal.totalAppliedCents, 30000); assert.equal(bal.remainingCents, 30000);
});
test('4 balance applied total only counts applications naming own entries, totals sum exact', () => {
  const bal = C.creditBalanceForCustomer([entry()], [app(), app({ id: 'A-2', creditEntryId: 'XX', amountCents: 100 }), app({ id: 'A-3', customerId: 'C-999', amountCents: 100 })], 'C-101');
  assert.equal(bal.totalAppliedCents, 20000); assert.equal(bal.applications.length, 1);
  assert.equal(bal.totalInCents, bal.totalAppliedCents + bal.remainingCents);
});
test('5 re-saving same application id at full remaining works, over-remaining still refused', () => {
  const full = [app({ amountCents: 50000 })];
  assert.equal(C.applyCredit([entry()], full, app({ amountCents: 50000 })).length, 1);
  assert.equal(C.applyCredit([entry()], full, app({ amountCents: 50001 })), null);
});
test('6 credit Urdu-digit date reads and stores ASCII, impossible refused', () => {
  assert.equal(C.normalizeCreditEntry(entry({ date: '۲۰۲۶-۱۱-۰۱' })).date, '2026-11-01');
  assert.equal(C.normalizeCreditEntry(entry({ date: '۲۰۲۶-۰۲-۳۰' })), null);
});
test('7 credit CSV formula/CR defused, HTML bill not double-escaped, corrupt balance no NaN/crash', () => {
  const bal = C.creditBalanceForCustomer([entry()], [app({ billId: '=cmd' })], 'C-101');
  assert.match(C.creditCsv(bal), /'=cmd/);
  const html = C.creditHtml(C.creditBalanceForCustomer([entry()], [app({ billId: '<b>1</b>' })], 'C-101'));
  assert.match(html, /&lt;b&gt;1&lt;\/b&gt;/); assert.doesNotMatch(html, /&amp;lt;/);
  assert.doesNotMatch(C.creditSummaryText({}), /NaN/);
  assert.match(C.creditHtml({ entries: 'x' }), /No credit recorded/);
});
test('8 roll amount plain-decimal: Urdu/grouped read, hex/exponent/array/absurd unusable', () => {
  assert.equal(R.toRollCents('۵۰۰'), 50000); assert.equal(R.toRollCents('1,500'), 150000);
  for (const v of ['0x10', '1e3', [5], true, 2 ** 60]) assert.equal(R.toRollCents(v), null);
});
test('9 roll line numeric source/label kept, boolean/object refused, bidi stripped', () => {
  assert.deepEqual(R.normalizeRollLine({ sourceId: 101, label: 'Nov\u202E bill', amount: 5 }, 'charge'), { sourceId: '101', label: 'Nov bill', kind: 'charge', amountCents: 500 });
  assert.equal(R.normalizeRollLine({ sourceId: true, label: 'x', amount: 5 }, 'charge'), null);
  assert.equal(R.normalizeRollLine({ sourceId: 'B-1', label: {}, amount: 5 }, 'charge'), null);
});
test('10 roll exact duplicate line counted once, same-bill components kept', () => {
  const row = roll({ charges: [{ sourceId: 'B-1', label: 'Monthly package', amount: 500 }, { sourceId: 'B-1', label: 'Monthly package', amount: 500 }, { sourceId: 'B-1', label: 'Late fee', amount: 100 }], reportedClosing: 500 });
  assert.equal(row.chargesCents, 60000); assert.equal(row.reconciles, true);
});
test('11 roll customer bool/object refused, numeric kept, Urdu month stores ASCII', () => {
  assert.equal(roll({ customerId: true }), null); assert.equal(roll({ customerId: {} }), null);
  assert.equal(roll({ customerId: 101 }).customerId, '101');
  assert.equal(roll({ month: '۲۰۲۶-۱۱' }).month, '2026-11');
  assert.equal(R.rollForwardFilename('۲۰۲۶-۱۱'), 'balance-roll-forward-2026-11.csv');
});
test('12 roll totals duplicate customer/month once, archived excluded, NaN never total', () => {
  const row = roll(); const totals = R.buildRollForwardTotals([row, row, { ...row, customerId: 'C-102', archived: true }]);
  assert.equal(totals.customerCount, 1); assert.equal(totals.computedCents, 40000);
  const corrupt = R.buildRollForwardTotals([{ customerId: 'C-1', month: '2026-11', computedCents: NaN, reportedCents: NaN }]);
  assert.equal(corrupt.computedCents, null); assert.equal(corrupt.uncheckableCount, 1);
});
test('13 roll corrupt figures render not-recorded, never NaN or crash', () => {
  assert.doesNotMatch(R.rollForwardSummaryText({ customerName: 'Fake', month: '2026-11' }), /NaN/);
  assert.doesNotMatch(R.rollForwardEquationHtml({}), /NaN/);
  assert.doesNotMatch(R.rollForwardTableHtml([null, roll()]), /NaN/);
});
test('14 roll CSV formula defused and CR quoted, negative difference stays numeric', () => {
  const csv = R.rollForwardCsv([{ ...roll(), customerName: '=cmd', mohalla: 'a\rb', difference: -100 }], null);
  assert.match(csv, /'=cmd/); assert.match(csv, /"a\rb"/); assert.match(csv, /,-100$/m);
});
test('15 confirmation text guards, method case read, prototype label safe', () => {
  assert.equal(B.normalizeBalanceConfirmation(conf({ id: true })), null);
  assert.equal(B.normalizeBalanceConfirmation(conf({ customer: {} })), null);
  assert.equal(B.normalizeBalanceConfirmation(conf({ method: ' Message ' })).method, 'message');
  assert.equal(B.balanceConfirmationMethodLabel('toString'), 'Not recorded');
  assert.equal(B.normalizeBalanceConfirmation(conf({ customerName: 'Fake\u202EOne' })).customerName, 'FakeOne');
});
test('16 confirmation amount Urdu/grouped/negative read, hex/exponent/absurd refused', () => {
  assert.equal(B.balanceConfirmationAmountCents({ balance: '۱,۵۰۰' }), 150000);
  assert.equal(B.balanceConfirmationAmountCents({ balance: '-۲۵۰' }), -25000);
  assert.equal(B.balanceConfirmationAmountCents({ balanceCents: '۵۰۰۰۰' }), 50000);
  for (const v of [{ balance: '0x10' }, { balance: '1e3' }, { balance: [5] }, { balanceCents: 2 ** 60 }]) assert.equal(B.balanceConfirmationAmountCents(v), null);
});
test('17 confirmation Urdu-digit date stores ASCII, impossible refused', () => {
  assert.equal(B.normalizeBalanceConfirmation(conf({ date: '۲۰۲۶-۱۱-۰۵' })).date, '2026-11-05');
  assert.equal(B.normalizeBalanceConfirmation(conf({ date: '۲۰۲۶-۰۲-۳۰' })), null);
});
test('18 confirmation duplicate customer/date and numeric/string customer counted once', () => {
  const list = B.normalizeBalanceConfirmationList([conf({ customer: 101 }), conf({ id: 'BC-2', customer: '101', balance: 1200 })]);
  assert.equal(list.length, 1); assert.equal(list[0].balanceCents, 120000);
  assert.equal(B.confirmationsForCustomer(list, 101).length, 1);
  assert.deepEqual(B.confirmationsForCustomer(list, true), []);
});
test('19 confirmation HTML single quotes escaped', () => {
  assert.match(B.balanceConfirmationHtml([conf({ customerName: "O'Brien <b>" })]), /O&#39;Brien &lt;b&gt;/);
});
test('20 confirmation CSV formula/CR defused, absurd cents dash, negative cents numeric', () => {
  const csv = B.balanceConfirmationCsv([conf({ customerName: '=cmd', note: 'a\rb', balance: -250 })]);
  assert.match(csv, /'=cmd/); assert.match(csv, /"a\rb"/); assert.match(csv, /,-25000,/);
  assert.equal(B.formatBalanceConfirmationCents(2 ** 60), '—');
});
