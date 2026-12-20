// QC re-audit batch (slot3-qc-1346-20261220): save-confirmation
// summary, success next steps and end-of-day summary guards.
// Pattern-fake only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSaveConfirmationSummary, saveConfirmationSummaryLines,
  saveConfirmationMonthLabel,
} from '../save-confirmation-summary.js';
import {
  successNextStepsFigureCents, formatSuccessNextStepsAmount,
  successNextStepsIsStrictDate, successNextStepsNextDueDate,
  successNextStepsChargesPending, successNextStepsFromReceipt,
  successNextStepsLineText, successNextStepsHtml,
} from '../success-next-steps.js';
import {
  quickCollectEndOfDaySummary, quickCollectEndOfDaySummaryHtml,
  isEndOfDayCashMethod, isStrictEndOfDaySummaryDate,
} from '../quick-collect-end-of-day-summary.js';

const entry = (o = {}) => ({
  customerId: 'C12', customerName: 'Pattern Fake', mohalla: 'Mohalla A',
  amount: 2000, amountWords: 'Two thousand', method: 'Cash',
  billMonth: '2026-12', legs: [], ...o,
});
const D = '2026-12-20';

test('1 scs: placeholder text fields confirm nothing, however disguised', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ customerName: 'ｕｎｋ\u0640nown' })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ customerName: 'نامعلوم' })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ method: 'n/a' })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs: [{ amount: 500, method: 'unknown' }] })), null);
  const s = normalizeSaveConfirmationSummary(entry({ mohalla: 'unknown', customerId: 'n/a', amountWords: '-' }));
  assert.equal(s.mohalla, 'Unassigned');
  assert.equal(s.customerId, '');
  assert.equal(s.amountWords, '');
  assert.deepEqual(saveConfirmationSummaryLines({ customerName: 'unknown', amount: 2000, method: 'Cash', billLabel: 'December 2026 bill' }), []);
});

test('2 scs: sub-paisa and absurd amounts confirm nothing', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: 100.005 })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: '100.005' })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: 999999999 })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs: [{ amount: 999999999, method: 'Cash' }] })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: 60000000, legs: [{ amount: 60000000, method: 'Cash' }] })), null);
});

test('3 scs: lakh grouping reads, malformed grouping refuses', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: '1,00,000' })).amount, 100000);
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: '1,0,00' })), null);
});

test('4 scs: a gone record has no confirmation summary', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ status: 'void\u0640ed' })), null);
  assert.equal(normalizeSaveConfirmationSummary(entry({ customerStatus: 'archived' })), null);
  assert.deepEqual(saveConfirmationSummaryLines({ customerName: 'Pattern Fake', amount: 2000, method: 'Cash', billLabel: 'December 2026 bill', status: 'gone' }), []);
});

test('5 scs: a throwing leg element is damaged, never a crash', () => {
  const legs = [];
  Object.defineProperty(legs, '0', { get() { throw new Error('damaged'); } });
  legs.length = 1;
  assert.equal(normalizeSaveConfirmationSummary(entry({ legs })), null);
  assert.ok(saveConfirmationSummaryLines({ customerName: 'Pattern Fake', amount: 2000, method: 'Cash', billLabel: 'December 2026 bill', legs }).length > 0);
});

test('6 scs: month canonical folds marks, absurd years have no label', () => {
  assert.equal(saveConfirmationMonthLabel('0001-12'), '');
  assert.equal(saveConfirmationMonthLabel('9999-12'), '');
  assert.equal(saveConfirmationMonthLabel('2026-\u064012'), 'December 2026');
});

test('7 scs: overpayment extra is whole cents within the payment', () => {
  assert.equal(normalizeSaveConfirmationSummary(entry({ overpaymentExtraCents: 100.5, overpaymentChoice: 'advance' })).overpaymentExtraCents, 0);
  assert.equal(normalizeSaveConfirmationSummary(entry({ amount: 100, overpaymentExtraCents: 99999900, overpaymentChoice: 'advance' })).overpaymentExtraCents, 0);
  assert.equal(normalizeSaveConfirmationSummary(entry({ overpaymentExtraCents: 50000, overpaymentChoice: 'adv\u0640ance' })).overpaymentChoice, 'advance');
});

test('8 sns: throwing fields are no panel, never a crash', () => {
  const customer = {};
  Object.defineProperty(customer, 'id', { get() { throw new Error('damaged'); } });
  assert.equal(successNextStepsNextDueDate(customer, null, '2026-12-05'), null);
  const receipt = { payableRemaining: 0 };
  Object.defineProperty(receipt, 'amount', { get() { throw new Error('damaged'); } });
  assert.equal(successNextStepsFromReceipt(receipt, null), null);
  const charges = {};
  Object.defineProperty(charges, 'ticketChargesPending', { get() { throw new Error('damaged'); } });
  assert.equal(successNextStepsChargesPending(charges), false);
  const panel = { stillOwed: 0 };
  Object.defineProperty(panel, 'amountPaid', { get() { throw new Error('damaged'); } });
  assert.equal(successNextStepsHtml(panel), '');
});

test('9 sns: placeholder names and ids show nothing', () => {
  assert.equal(successNextStepsFromReceipt({ customerName: 'ｕｎｋ\u0640nown', amount: 2000, payableRemaining: 0 }, null).customerName, '');
  assert.equal(successNextStepsFromReceipt({ customerName: 'نامعلوم', amount: 2000, payableRemaining: 0 }, null).customerName, '');
  assert.equal(successNextStepsFromReceipt({ customerName: 'Pattern\u202eFake', amount: 2000, payableRemaining: 0 }, null).customerName, 'PatternFake');
  assert.equal(successNextStepsNextDueDate({ id: 'not set' }, null, '2026-12-05'), null);
  assert.equal(successNextStepsNextDueDate({ id: 0 }, null, '2026-12-05'), null);
});

test('10 sns: sub-paisa and absurd figures are not money', () => {
  assert.equal(successNextStepsFigureCents(100.005), null);
  assert.equal(successNextStepsFigureCents('100.005'), null);
  assert.equal(successNextStepsFigureCents(999999999), null);
  assert.equal(formatSuccessNextStepsAmount(999999999), '0');
});

test('11 sns: lakh grouping and Arabic decimal read, malformed refuses', () => {
  assert.equal(successNextStepsFigureCents('1,00,000'), 10000000);
  assert.equal(successNextStepsFigureCents('1,0,00'), null);
  assert.equal(successNextStepsFigureCents('١٥٠٠٫٥'), 150050);
  assert.equal(successNextStepsFigureCents('1500．5'), 150050);
});

test('12 sns: date canonical folds marks, absurd years refuse', () => {
  assert.equal(successNextStepsIsStrictDate('2026－12－05'), true);
  assert.equal(successNextStepsNextDueDate({ id: 'c1' }, null, '2026-\u064012-05'), '2026-12-05');
  assert.equal(successNextStepsIsStrictDate('0001-12-05'), false);
  assert.equal(successNextStepsIsStrictDate('9999-12-05'), false);
});

test('13 sns: a gone receipt or customer has no success panel', () => {
  assert.equal(successNextStepsFromReceipt({ amount: 2000, payableRemaining: 0, status: 'void\u0640ed' }, null), null);
  assert.equal(successNextStepsNextDueDate({ id: 'c1', status: 'archived' }, null, '2026-12-05'), null);
  assert.equal(successNextStepsChargesPending({ status: 'voided', ticketChargesPending: 500 }), false);
});

test('14 sns: a forged panel figure is no panel', () => {
  assert.equal(successNextStepsLineText({ amountPaid: 0, stillOwed: 0, nextDueDate: null }), '');
  assert.equal(successNextStepsHtml({ amountPaid: 2000, stillOwed: 999999999, nextDueDate: null }), '');
  assert.equal(successNextStepsFromReceipt({ amount: 2000, payableRemaining: 500, splitTender: { totalReceived: 2500, balanceDueCents: 100.5 } }, null).stillOwed, 500);
  assert.equal(successNextStepsFromReceipt({ customerNumber: 999999999, amount: 2000, payableRemaining: 0 }, null).customerNumber, null);
});

test('15 eod: a throwing row field skips the row, never the day', () => {
  const damaged = { date: D, method: 'Cash' };
  Object.defineProperty(damaged, 'amount', { get() { throw new Error('damaged'); } });
  const s = quickCollectEndOfDaySummary([damaged, { date: D, amount: 100, method: 'Cash' }], D);
  assert.equal(s.count, 1);
  assert.equal(s.total, 100);
  const summary = { methods: [{ method: 'Cash', count: 1, total: 100 }], cashTotal: 100 };
  Object.defineProperty(summary, 'count', { get() { throw new Error('damaged'); } });
  assert.equal(typeof quickCollectEndOfDaySummaryHtml(summary), 'string');
  const part = { count: 1, total: 100 };
  Object.defineProperty(part, 'method', { get() { throw new Error('damaged'); } });
  assert.equal(typeof quickCollectEndOfDaySummaryHtml({ count: 1, total: 100, cashTotal: 100, methods: [part] }), 'string');
});

test('16 eod: method canonical — disguised digital is digital, one label', () => {
  assert.equal(isEndOfDayCashMethod('Jazz\u0640Cash'), false);
  assert.equal(isEndOfDayCashMethod('ＪａｚｚＣａｓｈ'), false);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 100, method: 'unknown' }], D).methods[0].method, 'Method not recorded');
  assert.equal(quickCollectEndOfDaySummary([
    { date: D, amount: 100, method: 'Jazz Cash' },
    { date: D, amount: 50, method: 'jazzcash' },
  ], D).methods.length, 1);
});

test('17 eod: date canonical folds digit scripts, absurd years refuse', () => {
  assert.equal(quickCollectEndOfDaySummary([{ date: '۲۰۲۶-۱۲-۲۰', amount: 100, method: 'Cash' }], D).count, 1);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 100, method: 'Cash' }], '２０２６-１２-２０').count, 1);
  assert.equal(isStrictEndOfDaySummaryDate('0001-12-20'), false);
});

test('18 eod: amount guards — Arabic decimal, grouping, absurd', () => {
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: '١٥٠٠٫٥', method: 'Cash' }], D).total, 1500.5);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: '1,0,00', method: 'Cash' }], D).total, 0);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 999999999, method: 'Cash' }], D).total, 0);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: '1,00,000', method: 'Cash' }], D).total, 100000);
});

test('19 eod: duplicate id canonical, placeholder id never dedupes', () => {
  assert.equal(quickCollectEndOfDaySummary([
    { id: 'P-01', date: D, amount: 100, method: 'Cash' },
    { id: 'p-1', date: D, amount: 100, method: 'Cash' },
  ], D).count, 1);
  assert.equal(quickCollectEndOfDaySummary([
    { id: 'Ｐ１', date: D, amount: 100, method: 'Cash' },
    { id: 'p1', date: D, amount: 100, method: 'Cash' },
  ], D).count, 1);
  assert.equal(quickCollectEndOfDaySummary([
    { id: 'unknown', date: D, amount: 100, method: 'Cash' },
    { id: 'unknown', date: D, amount: 50, method: 'Cash' },
  ], D).count, 2);
});

test('20 eod: gone status rows never count, however spelled', () => {
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 100, method: 'Cash', status: 'gone' }], D).count, 0);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 100, method: 'Cash', status: 'void\u0640ed' }], D).count, 0);
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 100, method: 'Cash', inactive: 'true' }], D).count, 0);
});
