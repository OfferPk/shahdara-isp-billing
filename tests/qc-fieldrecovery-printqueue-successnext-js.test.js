// QC field-recovery / print-queue / success-next-steps JS batch pins.
// Pattern-fake data only. Each test names one counted fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as PQ from '../print-queue-log.js';
import * as SN from '../success-next-steps.js';
import * as FR from '../dashboard-field-recovery.js';
import { createInitialState, saveBillMonth, addPayment } from '../core.js';

const A = { id: 'PQ-1', documentRef: 'RCPT-41', templateRef: 'T1', queuedDate: '2026-11-05', status: 'queued', printedDate: '', retryNote: '' };
const REF = new Date('2026-11-08T12:00:00Z');

test('1 print queue: Urdu/Arabic/fullwidth digit dates fold to ASCII', () => {
  assert.equal(PQ.validPrintQueueJobDay('۲۰۲۶-۱۱-۰۵'), true);
  assert.equal(PQ.validPrintQueueJobDay('２０２６-１１-０５'), true);
  assert.equal(PQ.normalizePrintQueueJob({ ...A, queuedDate: '۲۰۲۶-۱۱-۰۵' }).queuedDate, '2026-11-05');
  assert.equal(PQ.validPrintQueueJobDay(20261105), false);
});
test('2 print queue: status aliases and separators fold', () => {
  assert.equal(PQ.foldPrintQueueJobStatus('completed'), 'printed');
  assert.equal(PQ.foldPrintQueueJobStatus('print-done'), 'printed');
  assert.equal(PQ.foldPrintQueueJobStatus('jammed'), 'failed');
  assert.equal(PQ.foldPrintQueueJobStatus('retry'), 'failed');
});
test('3 print queue: duplicate id counts once, first wins', () => {
  assert.equal(PQ.normalizePrintQueueJobList([A, { ...A, documentRef: 'RCPT-99' }]).length, 1);
  assert.equal(PQ.printQueueJobCounts([A, A]).total, 1);
});
test('4 print queue: placeholder id/documentRef refused', () => {
  assert.equal(PQ.normalizePrintQueueJob({ ...A, id: '-' }), null);
  assert.equal(PQ.normalizePrintQueueJob({ ...A, documentRef: 'unknown' }), null);
  assert.equal(PQ.normalizePrintQueueJob({ ...A, documentRef: 'N/A' }), null);
});
test('5 print queue: numeric id/ref read as text, boolean refused', () => {
  assert.equal(PQ.normalizePrintQueueJob({ ...A, id: 41, documentRef: 9001 }).id, '41');
  assert.equal(PQ.normalizePrintQueueJob({ ...A, id: true }), null);
});
test('6 print queue: CSV formula cells are neutralised', () => {
  const csv = PQ.printQueueJobCsv([{ ...A, retryNote: '=cmd', templateRef: 'a\rb' }]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('\r'));
});
test('7 print queue: mark printed by numeric id with Urdu-digit date; refs collapse whitespace', () => {
  const marked = PQ.markPrintQueueJobPrinted([{ ...A, id: '41' }], 41, '۲۰۲۶-۱۱-۰۶');
  assert.equal(marked[0].status, 'printed');
  assert.equal(marked[0].printedDate, '2026-11-06');
  assert.equal(PQ.normalizePrintQueueJob({ ...A, documentRef: 'RCPT\n41' }).documentRef, 'RCPT 41');
});
test('8 success: figure cents plain/Urdu/comma numbers, hex/exp/array/huge refused', () => {
  assert.equal(SN.successNextStepsFigureCents('۲,۰۰۰'), 200000);
  assert.equal(SN.successNextStepsFigureCents('1500.5'), 150050);
  for (const bad of ['0x10', '1e3', [1500], true, '', '99999999999999999999']) {
    assert.equal(SN.successNextStepsFigureCents(bad), null, String(bad));
  }
});
test('9 success: strict date folds Urdu digits and returns ASCII', () => {
  assert.equal(SN.successNextStepsIsStrictDate('۲۰۲۶-۱۲-۰۵'), true);
  assert.equal(SN.successNextStepsNextDueDate({ id: 'c1' }, null, '۲۰۲۶-۱۲-۰۵'), '2026-12-05');
  assert.equal(SN.successNextStepsIsStrictDate('2026-12-05T10:00'), false);
});
test('10 success: split-tender pending charges flag; string charge stays not pending', () => {
  assert.equal(SN.successNextStepsChargesPending({ splitTender: { ticketChargesPending: 500 } }), true);
  assert.equal(SN.successNextStepsChargesPending({ ticketChargesPending: '500' }), false);
});
test('11 success: damaged payable/split figures fall through to the next source', () => {
  assert.equal(SN.successNextStepsFromReceipt({ amount: 2000, payableRemaining: 'abc', newTotalDues: 1000 }, null).stillOwed, 1000);
  assert.equal(SN.successNextStepsFromReceipt({ amount: 2000, payableRemaining: 500, splitTender: { totalReceived: 2500, balanceDueCents: 'y' } }, null).stillOwed, 500);
});
test('12 success: customer name placeholder blank, Urdu-digit number reads as number', () => {
  const next = SN.successNextStepsFromReceipt({ customerName: '-', customerNumber: '۴۱', amount: 2000, payableRemaining: 0 }, null);
  assert.equal(next.customerName, '');
  assert.equal(next.customerNumber, 41);
  assert.equal(SN.successNextStepsFromReceipt({ amount: 2000, payableRemaining: 0, customerNumber: '-' }, null).customerNumber, null);
});
test('13 success: line text sanitises damaged flag/date/owed figures', () => {
  assert.equal(
    SN.successNextStepsLineText({ amountPaid: '۲,۰۰۰', stillOwed: -5, fullyPaid: false, chargesPending: 'false', nextDueDate: 'bad' }),
    'Paid PKR 2,000 · Fully paid · Next due date not recorded',
  );
});
test('14 success: format amount folds Urdu digits, damaged reads zero', () => {
  assert.equal(SN.formatSuccessNextStepsAmount('۲۵۰۰'), '2,500');
  assert.equal(SN.formatSuccessNextStepsAmount(NaN), '0');
  assert.equal(SN.formatSuccessNextStepsAmount('abc'), '0');
  assert.equal(SN.formatSuccessNextStepsAmount(-0), '0');
});
function fakeDoc() {
  const els = {};
  const make = () => ({ textContent: '', style: {}, setAttribute(k, v) { this[k] = v; } });
  const card = { querySelector: (s) => els[s] ??= make() };
  return { els, querySelector: (s) => (s === '.qc5-field-recovery-card' ? card : null) };
}
test('15 field recovery render: Urdu-string figures show as figures', () => {
  const d = fakeDoc();
  FR.renderFieldRecoveryTodayCard(d, { todayCollectedCents: '۲۶۰۰۵۰', targetCents: 840000, todayPaymentCount: '۴', customersVisitedCount: 3, remainingCents: 579950, pendingCustomersCount: 5, progressPct: '۳۱', targetSource: 'pending' });
  assert.equal(d.els['.qc5-recovered'].textContent, 'PKR 2,600.50');
  assert.equal(d.els['.qc5-payments'].textContent, '4');
  assert.equal(d.els['.qc5-progress-fill'].style.width, '31%');
});
test('16 field recovery render: negative/NaN figures clamp, never negative', () => {
  const d = fakeDoc();
  FR.renderFieldRecoveryTodayCard(d, { todayCollectedCents: -500, targetCents: NaN, todayPaymentCount: -2, customersVisitedCount: 'x', remainingCents: -1, pendingCustomersCount: -3, progressPct: 250, targetSource: 'weird' });
  assert.equal(d.els['.qc5-recovered'].textContent, 'PKR 0');
  assert.equal(d.els['.qc5-payments'].textContent, '0');
  assert.equal(d.els['.qc5-progress-fill'].style.width, '100%');
  assert.equal(d.els['.qc5-pending'].textContent, '0');
});
test('17 field recovery render: throwing doc or style-less node never throws', () => {
  assert.doesNotThrow(() => FR.renderFieldRecoveryTodayCard({ querySelector() { throw new Error('x'); } }, { todayCollectedCents: 1 }));
  const els = {};
  const card = { querySelector: (s) => els[s] ??= { textContent: '', setAttribute() {} } };
  assert.doesNotThrow(() => FR.renderFieldRecoveryTodayCard({ querySelector: () => card }, { todayCollectedCents: 100, targetCents: 100, progressPct: 50 }));
});
test('18 field recovery: unusable reference date reads zero day, never throws', () => {
  const sum = FR.calculateFieldRecoveryToday({ customers: [] }, 'bad-date', null);
  assert.equal(sum.today, '');
  assert.equal(sum.targetCents, 0);
  assert.equal(sum.todayCollectedCents, 0);
});
test('19 field recovery: damaged/null state reads an empty day, never throws', () => {
  assert.equal(FR.calculateFieldRecoveryToday({ customers: [null, 42, { id: 41, bills: 'x' }] }, REF, null).pendingCustomersCount, 0);
  const empty = FR.calculateFieldRecoveryToday(null, REF, null);
  assert.equal(empty.today, '2026-11-08');
  assert.equal(empty.targetCents, 0);
});
test('20 field recovery: numeric customer id counts as visited once', () => {
  let state = createInitialState(['Cust A', 'Cust B']);
  const id0 = state.customers[0].id;
  state = saveBillMonth(state, id0, { month: '2026-11', dueAmount: 2000, status: 'pending', dueDate: '2026-11-08' }, REF);
  state = addPayment(state, id0, '2026-11', { amount: 500, date: '2026-11-08', method: 'Cash' }, REF);
  state.customers[0].id = 41;
  const sum = FR.calculateFieldRecoveryToday(state, REF, null);
  assert.equal(sum.customersVisitedCount, 1);
  assert.equal(sum.pendingDuesCents, 150000);
  assert.equal(sum.todayCollectedCents, 50000);
});
