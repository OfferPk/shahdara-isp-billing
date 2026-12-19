// Dues List JS batch (slot next37): export-pack + resume-queue +
// offline-queue-status — 20 counted guard fixes, probe-first
// (orig 0/20, patched 20/20). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validExportDate, buildExportPack, exportPackSummaryText,
  exportPackHtml, exportPackCsv, exportPackFilename,
} from '../export-pack.js';
import {
  validResumeDate, buildResumeQueue, resumeQueueFiltered,
  buildResumeSummary, resumeSummaryText, resumeHtml, resumeCsv,
} from '../resume-queue.js';
import {
  formatQueueAmount, queueEntryTime, todayQueueEntries,
  offlineQueueSummaryText, offlineQueueRowMarkup, offlineQueueSectionHtml,
} from '../offline-queue-status.js';


const cust = (o = {}) => ({
  id: 'c1', name: 'Pattern One', monthlySellingAmount: 1500,
  bills: [{ month: '2026-10', dueAmount: 1500, dueDate: '2026-10-05',
    payments: [{ amount: 1500, date: '2026-10-03', method: 'Cash' }] }],
  ...o,
});
test('export 1: money type-strict, Urdu digit amount counts', () => {
  const pack = buildExportPack({
    customers: [cust({ bills: [{ month: '2026-10', dueAmount: '0x10',
      payments: [{ amount: '3e3', date: '2026-10-03' }, { amount: '۱۵۰۰', date: '2026-10-04' }] }] })],
    expenses: [{ id: 'e1', amount: true, date: '2026-10-12' }],
  });
  assert.equal(pack.totals.billTotal, 0);
  assert.equal(pack.totals.paymentTotal, 1500);
  assert.equal(pack.totals.expenseTotal, 0);
});
test('export 2: voided/archived spellings honoured, false string stays alive', () => {
  const pack = buildExportPack({ customers: [cust({ archived: 'yes',
    bills: [{ month: '2026-10', dueAmount: 1500, payments: [
      { amount: 1000, date: '2026-10-03', voided: 'true' },
      { amount: 500, date: '2026-10-04', voided: 'false' }] }] })] });
  assert.equal(pack.totals.paymentTotal, 500);
  assert.equal(pack.totals.voidedPaymentTotal, 1000);
  assert.equal(pack.customers[0].archived, true);
});
test('export 3: duplicate customer id and duplicate bill month counted once', () => {
  const pack = buildExportPack({ customers: [
    cust(), cust({ id: 'C1', name: 'Dup' }),
    cust({ id: 'c2', bills: [
      { month: '2026-10', dueAmount: 100, payments: [] },
      { month: '2026-10', dueAmount: 100, payments: [] }] }),
  ] });
  assert.equal(pack.counts.customers, 2);
  assert.equal(pack.totals.billTotal, 1600);
  assert.equal(pack.counts.bills, 2);
});
test('export 4: placeholder id/name never exported as a real customer', () => {
  const pack = buildExportPack({
    customers: [cust({ id: '-' }), cust({ id: 'c9', name: 'Unknown', bills: [] })],
    snapshots: [{ month: '2026-10', closeDate: '2026-10-31', customers: [
      { customerId: 'unknown', customerName: 'Pattern', closing: 100 },
      { customerId: 'c1', customerName: '-', closing: 100 }] }],
  });
  assert.equal(pack.counts.customers, 1);
  assert.equal(pack.customers[0].customerName, '');
  assert.equal(pack.snapshotCount, 0);
});
test('export 5: Urdu-digit dates and bill months fold', () => {
  assert.equal(validExportDate('۲۰۲۶-۱۰-۰۵'), '2026-10-05');
  assert.equal(buildExportPack({ customers: [cust({ bills: [{ month: '۲۰۲۶-۱۰', dueAmount: 100, payments: [] }] })] }).bills[0].month, '2026-10');
  assert.equal(exportPackFilename('payments', '۲۰۲۶-۱۱-۰۴'), 'export-pack-payments-2026-11-04.csv');
});
test('export 6: CSV formula cells guarded and CR quoted', () => {
  const pack = buildExportPack({ customers: [cust({ name: '=2+5', mohalla: '@x\ry', bills: [] })] });
  const csv = exportPackCsv(pack, 'customers');
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes('"\'@x\ry"'));
});
test('export 7: null/partial pack never crashes summary, HTML, or CSV', () => {
  assert.ok(!exportPackSummaryText({}).includes('NaN'));
  assert.ok(!exportPackHtml({ counts: {}, totals: {} }).includes('NaN'));
  assert.equal(exportPackCsv({ counts: {}, totals: {} }, 'customers').split('\n').length, 1);
});

const hold = (o = {}) => ({
  id: 'h1', customerId: 'c1', customerName: 'Ayesha',
  expectedReturnDate: '2026-01-25', status: 'active',
  treatment: 'no_bill', mohalla: 'BANII', ...o,
});
test('resume 8: Urdu-digit return and today dates fold', () => {
  assert.equal(validResumeDate('۲۰۲۶-۰۱-۲۵'), '2026-01-25');
  assert.equal(buildResumeQueue([hold({ expectedReturnDate: '۲۰۲۶-۰۱-۲۵' })], [], { today: '۲۰۲۶-۰۱-۲۰' }).length, 1);
});
test('resume 9: status/treatment case and hyphen variants are canonical', () => {
  assert.equal(buildResumeQueue([hold({ status: 'Active', treatment: 'No-Bill' })], [], { today: '2026-01-20' }).length, 1);
  assert.equal(buildResumeQueue([], [{ id: 'r1', customerId: 'c9', returnDate: '2026-01-23', status: 'Pending' }], { today: '2026-01-20' }).length, 1);
  assert.equal(buildResumeQueue([hold({ status: 'ENDED' })], [], { today: '2026-01-20' }).length, 0);
});
test('resume 10: duplicate id (any case, across kinds) queues once', () => {
  const queue = buildResumeQueue(
    [hold(), hold({ id: 'H1', customerName: 'Dup' })],
    [{ id: 'h1', customerId: 'c2', returnDate: '2026-01-24', status: 'pending' }],
    { today: '2026-01-20' });
  assert.equal(queue.length, 1);
});
test('resume 11: placeholder name falls back to customer id, placeholder ids refused', () => {
  const queue = buildResumeQueue([hold({ customerName: 'Unknown' })], [], { today: '2026-01-20' });
  assert.ok(resumeHtml(queue).includes('c1'));
  assert.ok(!resumeHtml(queue).includes('Unknown'));
  assert.equal(buildResumeQueue([hold({ id: '-' })], [], { today: '2026-01-20' }).length, 0);
  assert.equal(buildResumeQueue([hold({ customerId: 'unknown' })], [], { today: '2026-01-20' }).length, 0);
});
test('resume 12: windowDays is type-strict, Urdu digit string counts', () => {
  assert.equal(buildResumeQueue([hold({ expectedReturnDate: '2026-01-22' })], [], { today: '2026-01-20', windowDays: '۲' }).length, 1);
  assert.equal(buildResumeQueue([hold({ expectedReturnDate: '2026-01-23' })], [], { today: '2026-01-20', windowDays: '۲' }).length, 0);
  assert.equal(buildResumeQueue([hold({ expectedReturnDate: '2026-01-28' })], [], { today: '2026-01-20', windowDays: true }).length, 0);
});
test('resume 13: CSV formula cells guarded and CR quoted', () => {
  const queue = buildResumeQueue([hold({ customerName: '=2+5', mohalla: '@x\ry' })], [], { today: '2026-01-20' });
  const csv = resumeCsv(queue);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes('"\'@x\ry"'));
});
test('resume 14: null/partial rows never crash html, csv, summary, or filter', () => {
  assert.equal(resumeHtml([null, undefined]), '');
  assert.equal(resumeCsv([null]).split('\n').length, 1);
  assert.equal(buildResumeSummary([null]).total, 0);
  assert.ok(!resumeSummaryText({ total: 'x', dueSoon: 1, overdue: 1 }).includes('NaN'));
  assert.equal(resumeQueueFiltered([null], { status: 'overdue' }).length, 0);
});

const row = (o = {}) => ({
  paymentId: 'pay-001', customerNumber: 36, customerName: 'Customer One',
  amount: 3000, date: '2026-11-07', method: 'Cash', receiptNumber: 'RCPT-1',
  recordedAt: '2026-11-07T04:00:00.000Z', voided: false, ...o,
});
test('queue 15: voided spellings honoured, false string stays alive', () => {
  assert.equal(todayQueueEntries([row({ voided: 'true' })], '2026-11-07')[0].voided, true);
  assert.equal(todayQueueEntries([row({ voided: 'false' })], '2026-11-07')[0].voided, false);
  assert.ok(offlineQueueRowMarkup({ customerName: 'A', amount: 100, voided: 'yes' }).includes('VOID'));
});
test('queue 16: amount formatting is type-strict, Urdu digits count', () => {
  assert.equal(formatQueueAmount('0x10'), 'Not set');
  assert.equal(formatQueueAmount([3000]), 'Not set');
  assert.equal(formatQueueAmount('  '), 'Not set');
  assert.equal(formatQueueAmount('۳۰۰۰'), 'PKR 3,000');
  assert.equal(formatQueueAmount(true), 'Not set');
});
test('queue 17: duplicate payment id listed once, garbage stamp sorts last', () => {
  assert.equal(todayQueueEntries([row(), row({ paymentId: ' PAY-001 ' })], '2026-11-07').length, 1);
  const entries = todayQueueEntries(
    [row({ paymentId: 'pay-garbage', recordedAt: 'zzz' }), row({ paymentId: 'pay-real' })], '2026-11-07');
  assert.equal(entries[0].paymentId, 'pay-real');
});
test('queue 18: placeholder name and zero number never shown as real', () => {
  const html = offlineQueueRowMarkup({ customerName: 'Unknown', customerNumber: 0, amount: 100 });
  assert.ok(html.includes('Unknown customer'));
  assert.ok(!html.includes('#0'));
});
test('queue 19: impossible calendar stamp shows no time', () => {
  assert.equal(queueEntryTime('2026-02-30T10:00:00Z'), '');
  assert.equal(queueEntryTime('2026-02-29T10:00:00Z'), '');
  assert.equal(queueEntryTime('2028-02-29T10:00:00Z'), '15:00');
});
test('queue 20: summary excludes voided, strict amounts, null entries ignored', () => {
  assert.equal(
    offlineQueueSummaryText([{ amount: 3000 }, { amount: 1000, voided: true }, { amount: true }, null]),
    '2 payments · PKR 3,000');
  assert.ok(!offlineQueueSectionHtml([null]).includes('1 payment'));
});
