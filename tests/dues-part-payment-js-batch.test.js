import test from 'node:test';
import assert from 'node:assert/strict';
import {
  partPaymentAmountCents, normalizePartPayment, normalizeAllocationBill,
  normalizeAllocationBillList, normalizePartPaymentAllocation,
  normalizePartPaymentAllocationList, allocatePartPayment,
  formatPartPaymentCents, partPaymentCsv,
  validPartPaymentDate, validPartPaymentMonth,
} from '../part-payment-rules.js';
import {
  splitPartAmountCents, normalizeSplitReceipt, normalizeSplitPart,
  normalizeSplitReceiptList, upsertSplitReceipt, findSplitReceipt,
  splitMethodGroup, splitReceiptCsv, validSplitReceiptDate,
} from '../split-payments.js';
import {
  normalizeReceiptNoteBill, normalizePartPaymentReceiptNote,
  normalizePartPaymentReceiptNoteList, recordPartPaymentReceiptNote,
  reconcileReceiptNote, receiptNoteCsv, formatReceiptNoteCents,
  validReceiptNoteDate,
} from '../part-payment-receipt-note.js';

// Pattern-fake fixtures only; no real customer data.
const pay = { id: 'PAY-1', customer: 'C-1', customerName: 'Fake One', date: '2026-11-05', amountCents: 150000 };
const bill = { id: 'B-1', month: '2026-10', amountCents: 200000 };
const rec = {
  id: 'SP-1', receiptNumber: 'REC-1', customer: 'C-1', customerName: 'Fake One',
  date: '2026-11-05',
  parts: [{ method: 'Cash', amount: 1000 }, { method: 'Easypaisa', amount: 500 }],
};
const note = {
  id: 'PPN-1', receiptNo: 'R-101', customer: 'C-1', date: '2026-11-05',
  bills: [{ billRef: 'B-1', month: '2026-10', dueCents: 100000, paidCents: 60000 }],
};

test('1 rules: strict money, Urdu digits convert, hex/exponent/3dp refused', () => {
  assert.equal(partPaymentAmountCents({ amount: '0x10' }), null);
  assert.equal(partPaymentAmountCents({ amount: '1e3' }), null);
  assert.equal(partPaymentAmountCents({ amount: '1,000' }), null);
  assert.equal(partPaymentAmountCents({ amount: '10.005' }), null);
  assert.equal(partPaymentAmountCents({ amount: 10.005 }), null);
  assert.equal(partPaymentAmountCents({ amount: '۱۵۰۰' }), 150000);
  assert.equal(partPaymentAmountCents({ amount: '1500.55' }), 150055);
});

test('2 rules: numeric identity refused, object name blanked', () => {
  assert.equal(normalizePartPayment({ ...pay, id: 123 }), null);
  assert.equal(normalizePartPayment({ ...pay, customer: 123 }), null);
  assert.equal(normalizeAllocationBill({ ...bill, id: true }), null);
  assert.equal(normalizePartPayment({ ...pay, customerName: {} }).customerName, '');
});

test('3 rules: duplicate target/record ids dedupe, first wins', () => {
  assert.equal(normalizeAllocationBillList([bill, { ...bill, amountCents: 999 }]).length, 1);
  assert.equal(normalizeAllocationBillList([bill, { ...bill, amountCents: 999 }])[0].amountCents, 200000);
  assert.equal(normalizePartPaymentAllocationList([
    { ...pay, order: [], lines: [] }, { ...pay, order: [], lines: [] },
  ]).length, 1);
});

test('4 rules: bill/instalment id collision keeps the bill only', () => {
  const out = allocatePartPayment(pay, [bill], [{ id: 'B-1', dueDate: '2026-11-10', amountCents: 50000 }]);
  assert.deepEqual(out.orderUsed, ['B-1']);
  assert.equal(out.lines.length, 1);
  assert.equal(out.lines[0].kind, 'bill');
});

test('5 rules: invalid paid/outstanding figures refused, not guessed', () => {
  assert.equal(normalizeAllocationBill({ ...bill, paidCents: 1.5 }), null);
  assert.equal(normalizeAllocationBill({ ...bill, outstandingCents: '500' }), null);
  assert.equal(normalizeAllocationBill({ ...bill, paidAmount: 'abc' }), null);
  assert.equal(normalizeAllocationBill({ ...bill, paidCents: 50000 }).outstandingCents, 150000);
});

test('6 rules: stored lines duplicate target / over-sum refused', () => {
  const base = { ...pay, order: [], orderReason: '' };
  assert.equal(normalizePartPaymentAllocation({
    ...base,
    lines: [{ targetId: 'B-1', kind: 'bill', month: '2026-10', amountCents: 200000, allocatedCents: 150000, remainingCents: 100000 }],
  }), null);
  const line = { targetId: 'B-1', kind: 'bill', month: '2026-10', amountCents: 200000, allocatedCents: 50000, remainingCents: 150000 };
  assert.equal(normalizePartPaymentAllocation({ ...base, lines: [line, line] }), null);
});

test('7 rules: CSV formula guard and format guard', () => {
  const csv = partPaymentCsv([{ ...pay, customerName: '=2+5', order: [], orderReason: '+cmd', lines: [] }]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'+cmd"));
  assert.equal(formatPartPaymentCents(NaN), '—');
  assert.equal(formatPartPaymentCents(10.5), '—');
});

test('8 split: strict money, Urdu digits convert, hex total refused', () => {
  assert.equal(splitPartAmountCents({ method: 'Cash', amount: '0x10' }), null);
  assert.equal(splitPartAmountCents({ method: 'Cash', amount: '1e3' }), null);
  assert.equal(splitPartAmountCents({ method: 'Cash', amount: 10.005 }), null);
  assert.equal(splitPartAmountCents({ method: 'Cash', amount: '۱۰۰۰' }), 100000);
  assert.equal(normalizeSplitReceipt({ ...rec, total: '0x249f0' }), null);
});

test('9 split: numeric identity/method refused', () => {
  assert.equal(normalizeSplitReceipt({ ...rec, id: 1 }), null);
  assert.equal(normalizeSplitReceipt({ ...rec, receiptNumber: 101 }), null);
  assert.equal(normalizeSplitPart({ method: 123, amount: 100 }), null);
});

test('10 split: receipt number duplicate is case-insensitive', () => {
  assert.equal(normalizeSplitReceiptList([rec, { ...rec, id: 'SP-2', receiptNumber: 'rec-1' }]).length, 1);
  assert.equal(upsertSplitReceipt([rec], { ...rec, id: 'SP-2', receiptNumber: 'rec-1' }).length, 1);
  assert.equal(findSplitReceipt([rec], 'rec-1').id, 'SP-1');
});

test('11 split: spaced wallet aliases group as mobile wallet', () => {
  assert.equal(splitMethodGroup('Jazz Cash'), 'mobile_wallet');
  assert.equal(splitMethodGroup('Easy Paisa'), 'mobile_wallet');
  assert.equal(splitMethodGroup('Naya Pay'), 'mobile_wallet');
  assert.equal(splitMethodGroup('Bank-Transfer'), 'bank_transfer');
});

test('12 split: CSV formula guard', () => {
  const csv = splitReceiptCsv([{ ...rec, customerName: '=2+5', note: '@cmd' }]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'@cmd"));
});

test('13 year-0000 dates and months refused in all three modules', () => {
  assert.equal(validSplitReceiptDate('0000-01-01'), null);
  assert.equal(validPartPaymentDate('0000-01-01'), false);
  assert.equal(validPartPaymentMonth('0000-10'), false);
  assert.equal(validReceiptNoteDate('0000-01-01'), false);
});

test('14 split: text fields are string-only', () => {
  const clean = normalizeSplitReceipt({ ...rec, customerName: {}, note: 123 });
  assert.equal(clean.customerName, '');
  assert.equal(clean.note, '');
});

test('15 receipt note: strict money, Urdu digits convert', () => {
  assert.equal(normalizeReceiptNoteBill({ billRef: 'B-1', due: '0x10', paid: 5 }), null);
  assert.equal(normalizeReceiptNoteBill({ billRef: 'B-1', due: '10.005', paid: 5 }), null);
  assert.equal(normalizeReceiptNoteBill({ billRef: 'B-1', due: '۱۰۰۰', paid: '۲۵۰' }).remainingCents, 75000);
});

test('16 receipt note: numeric identity and invalid month refused', () => {
  assert.equal(normalizePartPaymentReceiptNote({ ...note, id: 1 }), null);
  assert.equal(normalizePartPaymentReceiptNote({ ...note, bills: [{ ...note.bills[0], month: '2026-13' }] }), null);
  assert.equal(normalizePartPaymentReceiptNote({ ...note, bills: [{ ...note.bills[0], month: 'garbage' }] }), null);
  assert.equal(normalizePartPaymentReceiptNote({ ...note, bills: [{ ...note.bills[0], month: '' }] }).bills[0].month, '');
});

test('17 receipt note: list duplicate id/receipt dedupe', () => {
  assert.equal(normalizePartPaymentReceiptNoteList([note, note]).length, 1);
  assert.equal(normalizePartPaymentReceiptNoteList([note, { ...note, id: 'PPN-2', receiptNo: 'r-101' }]).length, 1);
});

test('18 receipt note: recording a second note for one receipt refused', () => {
  const list = recordPartPaymentReceiptNote([], note);
  assert.equal(recordPartPaymentReceiptNote(list, { ...note, id: 'PPN-2', receiptNo: 'R-101' }).length, 1);
});

test('19 receipt note: reconcile reports duplicate/malformed dues', () => {
  assert.equal(reconcileReceiptNote(note, [
    { billRef: 'B-1', dueCents: 90000 }, { billRef: 'B-1', dueCents: 100000 },
  ]).ok, false);
  assert.equal(reconcileReceiptNote(note, [
    { billRef: 'B-1', dueCents: 100000 }, { billRef: 'B-2', dueCents: 'x' },
  ]).ok, false);
  assert.equal(reconcileReceiptNote(note, [{ billRef: 'B-1', dueCents: 100000 }]).ok, true);
});

test('20 receipt note: CSV formula guard and format guard', () => {
  const csv = receiptNoteCsv([{ ...note, customer: '=2+5' }]);
  assert.ok(csv.includes("'=2+5"));
  assert.equal(formatReceiptNoteCents(NaN), '—');
  assert.equal(formatReceiptNoteCents(10.5), '—');
});
