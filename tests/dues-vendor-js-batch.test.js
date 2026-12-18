/**
 * dues-vendor-js-batch.test.js — Dues List vendor-payment-due +
 * vendor-bills JS batch (20 fixes). Pattern-fake data only.
 * Existing pins kept: plan296 status defaults (unknown word reads
 * due), grouped amount refused, exact summary/entry text, CSV
 * header; plan41 unknown expected stays null, 'done' status
 * refused, clamp, queue order, outflow pin figures.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validVendorPaymentDueDate, normalizeVendorPaymentDue, normalizeVendorPaymentDueList,
  findVendorPaymentDue, recordVendorPaymentDue, removeVendorPaymentDue,
  markVendorPaymentDueSeen, vendorPaymentDuesForVendor, vendorPaymentDueCsv,
} from '../vendor-payment-due.js';
import {
  isValidVendorDate, isValidVendorMonth, normalizeVendorSchedule, normalizeVendorSchedules,
  normalizeVendorOccurrence, normalizeVendorOccurrences, vendorDueDateForMonth,
  buildMonthOccurrences, vendorOccurrenceDisplayStatus, markVendorOccurrencePaid,
  cancelVendorOccurrence, buildVendorDueQueue, vendorMonthOutflow,
  vendorBillsSummaryText, vendorBillsHtml, vendorBillsCsv,
} from '../vendor-bills.js';

const note = { id: 'VD-1', vendor: 'Fibre House', amount: 12500, dueDate: '2026-11-10', scheduleRef: 'VB-1', status: 'due' };
const sched = { id: 'vb-1', vendor: 'Upstream ISP', billType: 'bandwidth', expectedAmount: 45000, dueDay: 5, note: '', active: true };

test('1 Urdu/Arabic digits read for amounts and due day', () => {
  assert.equal(normalizeVendorPaymentDue({ ...note, amount: '۱۲۵۰۰' }).amount, 12500);
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: '۴۵۰۰۰', dueDay: '۵' }).expectedAmount, 45000);
  assert.equal(normalizeVendorSchedule({ ...sched, dueDay: '۵' }).dueDay, 5);
  assert.equal(markVendorOccurrencePaid([sched], [], 'vb-1', '2026-11', { paidAmount: '۴۵۰۰۰', today: '2026-11-10' }).applied, true);
});

test('2 hex/scientific money strings refused', () => {
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: '0x10' }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: '1e5' }), null);
  assert.equal(markVendorOccurrencePaid([sched], [], 'vb-1', '2026-11', { paidAmount: '0x10', today: '2026-11-10' }).applied, false);
});

test('3 sub-cent, huge and unsafe amounts refused', () => {
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: 100.999 }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: '100.999' }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: 1e308 }), null);
  assert.equal(normalizeVendorPaymentDue({ ...note, amount: '9007199254740993' }), null);
  assert.equal(normalizeVendorPaymentDue({ ...note, amount: 2 ** 53 }), null);
});

test('4 deleted/cancelled/non-word status drops the note, unknown word still due', () => {
  for (const s of ['deleted', 'cancelled', 'void', true, {}]) {
    assert.equal(normalizeVendorPaymentDue({ ...note, status: s }), null);
  }
  assert.equal(normalizeVendorPaymentDue({ ...note, status: 'maybe' }).status, 'due');
});

test('5 identity guards: control, space and colon refused', () => {
  assert.equal(normalizeVendorPaymentDue({ ...note, id: 'VD\n1' }), null);
  assert.equal(normalizeVendorPaymentDue({ ...note, id: 'VD 1' }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, id: 'vb:1' }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, id: 'vb 1' }), null);
  assert.equal(normalizeVendorOccurrence({ scheduleId: 'vb:1', month: '2026-11', status: 'unpaid' }), null);
});

test('6 display words collapse whitespace and strip bidi marks', () => {
  const collapsed = normalizeVendorPaymentDue({ ...note, vendor: 'Fibre\u202E  House\tLahore', scheduleRef: 'VB  2026' });
  assert.equal(collapsed.vendor, 'Fibre House Lahore');
  assert.equal(collapsed.scheduleRef, 'VB 2026');
  assert.equal(vendorPaymentDuesForVendor([note], 'Fibre   House').length, 1);
  assert.equal(normalizeVendorSchedule({ ...sched, vendor: 'Upstream\u200F  ISP' }).vendor, 'Upstream ISP');
  assert.equal(normalizeVendorSchedule({ ...sched, note: 'a\n b' }).note, 'a b');
});

test('7 overlong identity/display refused, never truncated', () => {
  assert.equal(normalizeVendorPaymentDue({ ...note, id: 'V'.repeat(101) }), null);
  assert.equal(normalizeVendorPaymentDue({ ...note, vendor: 'V'.repeat(201) }), null);
  assert.equal(normalizeVendorPaymentDue({ ...note, scheduleRef: 'V'.repeat(201) }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, vendor: 'V'.repeat(201) }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, billType: 'V'.repeat(101) }), null);
  assert.equal(normalizeVendorSchedule({ ...sched, note: 'V'.repeat(501) }), null);
  assert.equal(cancelVendorOccurrence([sched], [], 'vb-1', '2026-11', 'V'.repeat(501)).applied, false);
});

test('8 due-note id identity is case-insensitive, first stays', () => {
  assert.equal(normalizeVendorPaymentDueList([note, { ...note, id: 'vd-1', amount: 1 }]).length, 1);
  assert.equal(findVendorPaymentDue([note], 'vd-1').id, 'VD-1');
  assert.equal(removeVendorPaymentDue([note], 'vd-1').length, 0);
  assert.equal(markVendorPaymentDueSeen([note], 'vd-1')[0].status, 'seen');
  assert.equal(recordVendorPaymentDue([note], { ...note, id: 'vd-1' }).length, 1);
});

test('9 pre-1000 dates/months refused, padded date trimmed', () => {
  assert.equal(validVendorPaymentDueDate('0999-12-31'), false);
  assert.equal(validVendorPaymentDueDate(' 2026-11-05 '), true);
  assert.equal(isValidVendorDate('0999-01-01'), false);
  assert.equal(isValidVendorMonth('0999-01'), false);
  assert.equal(vendorDueDateForMonth(5, '0999-01'), null);
});

test('10 CSV formula cells defused and bare CR quoted', () => {
  const csv1 = vendorPaymentDueCsv([{ ...note, vendor: '=cmd', scheduleRef: '@x' }]);
  assert.ok(csv1.includes('"\'=cmd"') && csv1.includes('"\'@x"') && !csv1.includes('"=cmd"'));
  const csv2 = vendorBillsCsv([], { rows: [{ vendor: '=cmd', billType: '+x', month: '2026-11', dueDate: '2026-11-05', expectedAmount: 100, status: 'unpaid', paidDate: null, paidAmount: null, cancelReason: 'a\rb' }] });
  assert.ok(csv2.includes("'=cmd") && csv2.includes("'+x") && csv2.includes('"a\rb"'));
});

test('11 duplicate schedule ids dedupe last-wins', () => {
  const dup = normalizeVendorSchedules([sched, { ...sched, expectedAmount: 200 }]);
  assert.equal(dup.length, 1);
  assert.equal(dup[0].expectedAmount, 200);
  assert.equal(vendorMonthOutflow([sched, { ...sched, expectedAmount: 200 }], [], '2026-11').expectedTotal, 200);
});

test('12 duplicate occurrence keys dedupe last-wins', () => {
  const dup = [{ scheduleId: 'vb-1', month: '2026-11', status: 'unpaid' },
    { scheduleId: 'vb-1', month: '2026-11', status: 'paid', paidDate: '2026-11-04', paidAmount: 45000 }];
  assert.equal(normalizeVendorOccurrences(dup).length, 1);
  assert.equal(buildMonthOccurrences([sched], dup, '2026-11')[0].status, 'paid');
  assert.equal(buildVendorDueQueue([sched], dup, { today: '2026-11-10' }).some((r) => r.scheduleId === 'vb-1'), false);
});

test('13 active spellings and deleted marks mean inactive', () => {
  for (const a of ['false', 0, 'no', '0']) assert.equal(normalizeVendorSchedule({ ...sched, active: a }).active, false);
  assert.equal(normalizeVendorSchedule({ ...sched, deleted: true }).active, false);
  assert.equal(normalizeVendorSchedule({ ...sched, status: 'deleted' }).active, false);
  assert.equal(normalizeVendorSchedule({ ...sched, active: 'true' }).active, true);
  assert.equal(normalizeVendorSchedule(sched).active, true);
});

test('14 occurrence status folds case, unknown still refused', () => {
  assert.equal(normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: 'PAID', paidDate: '2026-11-04', paidAmount: 10 }).status, 'paid');
  assert.equal(normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: ' Unpaid ' }).status, 'unpaid');
  assert.equal(normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: 'done' }), null);
});

test('15 stray paid/cancel fields cleared by status', () => {
  const u = normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: 'unpaid', paidDate: '2026-11-04', paidAmount: 10, cancelReason: 'x' });
  assert.deepEqual([u.paidDate, u.paidAmount, u.cancelReason], [null, null, '']);
  const p = normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: 'paid', paidDate: '2026-11-04', paidAmount: 10, cancelReason: 'x' });
  assert.equal(p.cancelReason, '');
  const c = normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: 'cancelled', paidDate: '2026-11-04', paidAmount: 10, cancelReason: 'waived' });
  assert.deepEqual([c.paidDate, c.paidAmount, c.cancelReason], [null, null, 'waived']);
});

test('16 whitespace-blank optional fields read as absent', () => {
  assert.equal(normalizeVendorSchedule({ ...sched, expectedAmount: ' ' }).expectedAmount, null);
  assert.equal(normalizeVendorOccurrence({ scheduleId: 'vb-1', month: '2026-11', status: 'paid', paidDate: ' ', paidAmount: ' ' }).paidAmount, null);
  assert.equal(markVendorOccurrencePaid([sched], [], 'vb-1', '2026-11', { paidDate: ' ', paidAmount: 100, today: '2026-11-10' }).occurrences[0].paidDate, '2026-11-10');
});

test('17 a paid date after today is refused', () => {
  assert.equal(markVendorOccurrencePaid([sched], [], 'vb-1', '2026-11', { paidDate: '2026-11-11', paidAmount: 100, today: '2026-11-10' }).applied, false);
  assert.equal(markVendorOccurrencePaid([sched], [], 'vb-1', '2026-11', { paidDate: '2026-11-10', paidAmount: 100, today: '2026-11-10' }).applied, true);
});

test('18 junk inputs never crash or print NaN/script', () => {
  assert.equal(markVendorOccurrencePaid([sched], [], 'vb-1', '2026-11', null).applied, false);
  assert.equal(buildVendorDueQueue([sched], [], null).length, 0);
  assert.ok(vendorBillsSummaryText(null, null).startsWith('0 vendor'));
  assert.equal(vendorBillsSummaryText([], { month: '2026-11', expectedTotal: NaN, paidTotal: 0, unpaidTotal: 0, unknownAmountCount: 0 }).includes('NaN'), false);
  assert.ok(vendorBillsHtml(null, null).includes('No vendor bills due soon'));
  assert.equal(vendorBillsCsv(null, null).split('\n').length, 1);
  const junkHtml = vendorBillsHtml([{ scheduleId: 'vb-1', vendor: 'V', billType: 'rent', month: '2026-11', dueDate: '2026-11-05', expectedAmount: '<script>1</script>', displayStatus: 'overdue', daysOverdue: '<b>5</b>', daysUntilDue: 0 }], null);
  assert.equal(junkHtml.includes('<script>'), false);
  assert.ok(junkHtml.includes('Amount not set'));
  const evil = {}; Object.defineProperty(evil, 'id', { get() { throw new Error('x'); } });
  assert.equal(normalizeVendorPaymentDueList([evil, note]).length, 1);
  assert.equal(normalizeVendorSchedules([evil, sched]).length, 1);
});

test('19 outflow: cancelled not expected, paid-known counted', () => {
  const sA = { ...sched, id: 'vb-a', expectedAmount: 10000, dueDay: 1 };
  const sB = { ...sched, id: 'vb-b', expectedAmount: null, dueDay: 2 };
  const sC = { ...sched, id: 'vb-c', expectedAmount: 7000, dueDay: 3 };
  const out = vendorMonthOutflow([sA, sB, sC], [
    { scheduleId: 'vb-a', month: '2026-11', status: 'cancelled', cancelReason: 'waived' },
    { scheduleId: 'vb-b', month: '2026-11', status: 'paid', paidDate: '2026-11-04', paidAmount: 5000 },
  ], '2026-11');
  assert.deepEqual([out.expectedTotal, out.paidTotal, out.unpaidTotal, out.unknownAmountCount], [7000, 5000, 7000, 0]);
});

test('20 dueSoonDays string honoured, 0 means today only', () => {
  assert.equal(vendorOccurrenceDisplayStatus({ status: 'unpaid', dueDate: '2026-11-11' }, '2026-11-10', '0'), 'due');
  assert.equal(vendorOccurrenceDisplayStatus({ status: 'unpaid', dueDate: '2026-11-10' }, '2026-11-10', '0'), 'due-soon');
  assert.equal(buildVendorDueQueue([{ ...sched, dueDay: 11 }], [], { today: '2026-11-10', dueSoonDays: '0' }).length, 0);
});
