import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSplitReceipt, normalizeSplitPart, normalizeSplitReceiptList,
  upsertSplitReceipt, findSplitReceipt, splitReceiptsForCustomer,
  splitMethodGroup, validSplitReceiptDate,
} from '../split-payments.js';
import {
  normalizeReceiptNoteBill, normalizePartPaymentReceiptNote,
  normalizePartPaymentReceiptNoteList, recordPartPaymentReceiptNote,
  removePartPaymentReceiptNote, findPartPaymentReceiptNote,
  receiptNotesForCustomer, receiptsMissingReceiptNotes,
  reconcileReceiptNote, validReceiptNoteDate,
} from '../part-payment-receipt-note.js';

// Pattern-fake fixtures only; no real customer data.
const rec = {
  id: 'SP-1', receiptNumber: 'REC-1', customer: 'C-1', customerName: 'Fake One',
  date: '2026-11-05',
  parts: [{ method: 'Cash', amount: 1000 }, { method: 'Easypaisa', amount: 500 }],
};
const note = {
  id: 'PPN-1', receiptNo: 'R-101', customer: 'C-1', date: '2026-11-05',
  bills: [{ billRef: 'B-1', month: '2026-10', dueCents: 100000, paidCents: 60000 }],
};

test('1 split: compound placeholder identity/method refused, pure Urdu name kept', () => {
  assert.equal(normalizeSplitReceipt({ ...rec, customer: 'N/A - C-1' }), null);
  assert.equal(normalizeSplitReceipt({ ...rec, receiptNumber: 'unknown: REC-1' }), null);
  assert.equal(normalizeSplitPart({ method: 'unknown - cash', amount: 100 }), null);
  assert.equal(normalizeSplitReceipt({ ...rec, customerName: 'احمد' }).customerName, 'احمد');
});

test('2 split: fallback fields rescue a stored record', () => {
  const out = normalizeSplitReceipt({
    splitId: 'SP-9', receiptNo: 'REC-9', customerId: 'C-9', name: 'Fake Nine',
    receiptDate: '2026-11-06', remarks: 'stored note',
    parts: [
      { paymentMethod: 'Cash', amountCents: 'n/a', amount: 700 },
      { paymentMethod: 'Raast', partAmount: 300 },
    ],
  });
  assert.equal(out.id, 'SP-9');
  assert.equal(out.receiptNumber, 'REC-9');
  assert.equal(out.customer, 'C-9');
  assert.equal(out.customerName, 'Fake Nine');
  assert.equal(out.note, 'stored note');
  assert.equal(out.totalCents, 100000);
});

test('3 split: dot/slash/datetime dates canonical, strict validator stays', () => {
  assert.equal(normalizeSplitReceipt({ ...rec, date: '2026.11.05' }).date, '2026-11-05');
  assert.equal(normalizeSplitReceipt({ ...rec, date: '2026/11/5' }).date, '2026-11-05');
  assert.equal(normalizeSplitReceipt({ ...rec, date: '2026-11-05T10:30:00' }).date, '2026-11-05');
  assert.equal(normalizeSplitReceipt({ ...rec, date: '2026.02.30' }), null);
  assert.equal(validSplitReceiptDate('2026.11.05'), null);
});

test('4 split: fullwidth amount digits and tatweel cleaning', () => {
  const out = normalizeSplitReceipt({
    ...rec, customerName: 'Fakeـ One',
    parts: [{ method: 'Cash', amount: '５００' }, { method: 'Easypaiـsa', amount: 500 }],
  });
  assert.equal(out.totalCents, 100000);
  assert.equal(out.parts[1].method, 'Easypaisa');
  assert.equal(out.parts[1].group, 'mobile_wallet');
  assert.equal(out.customerName, 'Fake One');
});

test('5 split: canonical id/receipt dedupe and find, stored spelling kept', () => {
  const list = normalizeSplitReceiptList([rec, { ...rec, id: '#sp-001', receiptNumber: 'REC-99' }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'SP-1');
  assert.equal(upsertSplitReceipt([rec], { ...rec, id: 'SP-2', receiptNumber: '#rec-001' }).length, 1);
  assert.equal(findSplitReceipt([rec], 'rec1').id, 'SP-1');
});

test('6 split: throwing getter row/field isolated, amount fallback used', () => {
  const bad = { ...rec, id: 'SP-BAD' };
  Object.defineProperty(bad, 'receiptNumber', { get() { throw new Error('x'); } });
  const shy = { ...rec, id: 'SP-2', receiptNumber: 'REC-2' };
  Object.defineProperty(shy, 'customerName', { get() { throw new Error('x'); } });
  shy.parts = [{ method: 'Cash', amount: 1000 }, { method: 'Raast', amount: 500 }];
  Object.defineProperty(shy.parts[0], 'amountCents', { get() { throw new Error('x'); } });
  const list = normalizeSplitReceiptList([bad, shy]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'SP-2');
  assert.equal(list[0].totalCents, 150000);
});

test('7 split: archived variants retired, nahi stays alive', () => {
  assert.equal(normalizeSplitReceiptList([{ ...rec, status: 'Cancelled.' }]).length, 0);
  assert.equal(normalizeSplitReceiptList([{ ...rec, status: 'منسوخ' }]).length, 0);
  assert.equal(normalizeSplitReceiptList([{ ...rec, archived: 'ہاں' }]).length, 0);
  assert.equal(normalizeSplitReceiptList([{ ...rec, archived: 'nahi' }]).length, 1);
});

test('8 split: placeholder note/name blanked, Urdu note kept', () => {
  const out = normalizeSplitReceipt({ ...rec, customerName: 'unknown', note: 'N/A - paid' });
  assert.equal(out.customerName, '');
  assert.equal(out.note, '');
  assert.equal(normalizeSplitReceipt({ ...rec, note: 'ادائیگی مکمل' }).note, 'ادائیگی مکمل');
});

test('9 split: canonical customer search and canonical same-method refused', () => {
  assert.equal(splitReceiptsForCustomer([rec], '#c-001').length, 1);
  assert.equal(normalizeSplitReceipt({
    ...rec, parts: [{ method: 'JazzCash', amount: 100 }, { method: 'jazz-cash', amount: 100 }],
  }), null);
  assert.equal(normalizeSplitReceipt({
    ...rec, parts: [{ method: 'Cash', amount: 100 }, { method: 'Cash.', amount: 100 }],
  }), null);
});

test('10 split: method label forms group correctly, placeholder group null', () => {
  assert.equal(splitMethodGroup('Bank Transfer (Raast)'), 'bank_transfer');
  assert.equal(splitMethodGroup('JazzCash wallet'), 'mobile_wallet');
  assert.equal(splitMethodGroup('Easypaisa account'), 'mobile_wallet');
  assert.equal(splitMethodGroup('Cash - shop'), 'cash');
  assert.equal(splitMethodGroup('n/a'), null);
});

test('11 note: compound placeholder identity/bill refused, pure Urdu customer kept', () => {
  assert.equal(normalizePartPaymentReceiptNote({ ...note, customer: 'N/A - C-1' }), null);
  assert.equal(normalizePartPaymentReceiptNote({ ...note, receiptNo: 'unknown: R-101' }), null);
  assert.equal(normalizeReceiptNoteBill({ billRef: 'n/a - B-1', dueCents: 100, paidCents: 50 }), null);
  assert.equal(normalizePartPaymentReceiptNote({ ...note, customer: 'احمد' }).customer, 'احمد');
});

test('12 note: fallback fields rescue a stored note', () => {
  const out = normalizePartPaymentReceiptNote({
    noteId: 'PPN-9', receiptNumber: 'R-9', customerId: 'C-9', noteDate: '2026-11-06',
    billLines: [{ ref: 'B-9', billMonth: '2026-10', dueCents: 'n/a', due: 1000, paidAmount: 600 }],
    unallocated: 20,
  });
  assert.equal(out.id, 'PPN-9');
  assert.equal(out.receiptNo, 'R-9');
  assert.equal(out.bills[0].billRef, 'B-9');
  assert.equal(out.bills[0].remainingCents, 40000);
  assert.equal(out.unallocatedCents, 2000);
});

test('13 note: dot/slash/datetime date and slash month canonical, strict validator stays', () => {
  const out = normalizePartPaymentReceiptNote({
    ...note, date: '2026.11.05',
    bills: [{ ...note.bills[0], month: '2026/10' }],
  });
  assert.equal(out.date, '2026-11-05');
  assert.equal(out.bills[0].month, '2026-10');
  assert.equal(normalizePartPaymentReceiptNote({ ...note, date: '2026/02/30' }), null);
  assert.equal(validReceiptNoteDate('2026.11.05'), false);
});

test('14 note: fullwidth amount/month digits and tatweel cleaning', () => {
  const out = normalizePartPaymentReceiptNote({
    ...note, customer: 'Cـ-1',
    bills: [{ billRef: 'Bـ-1', month: '２０２６-１０', due: '１０００', paid: 600 }],
  });
  assert.equal(out.customer, 'C-1');
  assert.equal(out.bills[0].billRef, 'B-1');
  assert.equal(out.bills[0].month, '2026-10');
  assert.equal(out.bills[0].remainingCents, 40000);
});

test('15 note: canonical id/receipt/bill dedupe, find/remove canonical, stored kept', () => {
  assert.equal(normalizePartPaymentReceiptNoteList([note, { ...note, id: '#ppn-001', receiptNo: 'R-99' }]).length, 1);
  assert.equal(recordPartPaymentReceiptNote([note], { ...note, id: 'PPN-2', receiptNo: '#r-101' }).length, 1);
  assert.equal(findPartPaymentReceiptNote([note], 'ppn1').receiptNo, 'R-101');
  assert.equal(removePartPaymentReceiptNote([note], '#PPN-001').length, 0);
  assert.equal(normalizePartPaymentReceiptNote({
    ...note, bills: [note.bills[0], { ...note.bills[0], billRef: '#b-001' }],
  }), null);
});

test('16 note: throwing getter row/field isolated, due fallback used', () => {
  const bad = { ...note, id: 'PPN-BAD' };
  Object.defineProperty(bad, 'receiptNo', { get() { throw new Error('x'); } });
  const shy = { ...note, id: 'PPN-2', receiptNo: 'R-2' };
  shy.bills = [{ billRef: 'B-1', due: 1000, paidCents: 60000 }];
  Object.defineProperty(shy.bills[0], 'dueCents', { get() { throw new Error('x'); } });
  Object.defineProperty(shy.bills[0], 'month', { get() { throw new Error('x'); } });
  const list = normalizePartPaymentReceiptNoteList([bad, shy]);
  assert.equal(list.length, 1);
  assert.equal(list[0].bills[0].remainingCents, 40000);
  assert.equal(list[0].bills[0].month, '');
});

test('17 note: archived variants retired, nahi stays alive', () => {
  assert.equal(normalizePartPaymentReceiptNoteList([{ ...note, status: 'Cancelled.' }]).length, 0);
  assert.equal(normalizePartPaymentReceiptNoteList([{ ...note, status: 'منسوخ' }]).length, 0);
  assert.equal(normalizePartPaymentReceiptNoteList([{ ...note, archived: 'ہاں' }]).length, 0);
  assert.equal(normalizePartPaymentReceiptNoteList([{ ...note, archived: 'nahi' }]).length, 1);
});

test('18 note: placeholder month blanked and placeholder unallocated is zero', () => {
  const out = normalizePartPaymentReceiptNote({
    ...note, unallocatedCents: 'n/a',
    bills: [{ ...note.bills[0], month: 'N/A' }],
  });
  assert.equal(out.bills[0].month, '');
  assert.equal(out.unallocatedCents, 0);
});

test('19 note: canonical customer search and missing-receipt coverage', () => {
  assert.equal(receiptNotesForCustomer([note], '#c-001').length, 1);
  assert.deepEqual(receiptsMissingReceiptNotes(['#R-101', 'r101', 'R-102', 'n/a'], [note]), ['R-102']);
});

test('20 note: reconcile canonical bill matching with fallback dues fields', () => {
  assert.equal(reconcileReceiptNote(note, [{ ref: '#b-001', dueAmount: 1000 }]).ok, true);
  assert.equal(reconcileReceiptNote(note, [
    { billRef: 'B-1', dueCents: 100000 }, { billRef: '#b-001', dueCents: 100000 },
  ]).ok, false);
});
