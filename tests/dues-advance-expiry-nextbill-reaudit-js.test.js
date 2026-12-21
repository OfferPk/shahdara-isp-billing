// Dues re-audit: advance-expiry + next-bill-projector stored-form
// rescue. Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validExpiryDate, normalizeExpiryNote, normalizeExpiryList, findExpiryNote,
  recordExpiryNote, removeExpiryNote, expiryNotesForAdvance,
  expiryNotesNearing, expiryNotesOverdue, expiryDaysLeft,
} from '../advance-expiry.js';
import { nextMonthKey, projectNextMonthInvoice, splitAdvanceCredit } from '../next-bill-projector.js';

const note = (o = {}) => ({ id: 'AE-1', advanceRef: 'ADV-101', remainingAmount: 'Rs 2,000', termDate: '2026-12-31', ...o });
const cust = (o = {}) => ({
  id: 'c1', customerNumber: 11, name: 'Pattern Fake', archived: false, billingStartMonth: null,
  monthlyPriceSchedule: [{ effectiveMonth: '2026-08', amount: 3000 }], bills: [], ...o,
});
const bill = (month, o = {}) => ({
  id: `bill-${month}`, month, dueAmount: 3000, dueDate: '2026-11-05', status: 'pending',
  payments: [], generated: true, priceSnapshot: 3000, amountHistory: [], ...o,
});

// ---- advance-expiry (10) ----

test('E1 compound placeholder id/ref/amount refused, pure Urdu ref kept', () => {
  assert.equal(normalizeExpiryNote(note({ id: 'N/A - AE-1' })), null);
  assert.equal(normalizeExpiryNote(note({ advanceRef: 'unknown: ADV-101' })), null);
  assert.equal(normalizeExpiryNote(note({ remainingAmount: 'none - Rs 2,000' })), null);
  assert.equal(normalizeExpiryNote(note({ advanceRef: 'پیشگی' })).advanceRef, 'پیشگی');
});

test('E2 fallback fields rescue, placeholder primary skipped', () => {
  const clean = normalizeExpiryNote({
    id: 'N/A', noteId: 'AE-9', reference: 'ADV-9', balance: 'Rs 900',
    reviewDate: '2026-12-31', remarks: 'یاد دہانی',
  });
  assert.deepEqual(clean, {
    id: 'AE-9', advanceRef: 'ADV-9', remainingAmount: 'Rs 900',
    termDate: '2026-12-31', note: 'یاد دہانی',
  });
});

test('E3 dot/slash/datetime term dates read, strict validator stays ISO', () => {
  assert.equal(normalizeExpiryNote(note({ termDate: '2026/12/31' })).termDate, '2026-12-31');
  assert.equal(normalizeExpiryNote(note({ termDate: '2026.12.31' })).termDate, '2026-12-31');
  assert.equal(normalizeExpiryNote(note({ termDate: '2026-12-31T10:00:00' })).termDate, '2026-12-31');
  assert.equal(validExpiryDate('2026/12/31'), false);
  assert.equal(normalizeExpiryNote(note({ termDate: '2026/02/30' })), null);
  assert.equal(expiryNotesOverdue([note()], '2027/01/01').length, 1);
});

test('E4 fullwidth fields and tatweel cleaned', () => {
  const clean = normalizeExpiryNote(note({
    id: 'ＡＥ-１', advanceRef: 'ＡＤＶ-１０１', remainingAmount: 'Ｒｓ ２,０００',
    termDate: '２０２６-１２-３１', note: 'یاد\u0640 دہانی',
  }));
  assert.equal(clean.id, 'AE-1');
  assert.equal(clean.advanceRef, 'ADV-101');
  assert.equal(clean.remainingAmount, 'Rs 2,000');
  assert.equal(clean.termDate, '2026-12-31');
  assert.equal(clean.note, 'یاد دہانی');
});

test('E5 canonical id duplicate/find/remove/record, stored spelling kept', () => {
  const list = normalizeExpiryList([note({ id: '#AE-001' }), note({ id: 'ae1' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '#AE-001');
  assert.equal(findExpiryNote(list, '#ae-1').id, '#AE-001');
  assert.equal(removeExpiryNote(list, 'ae001').length, 0);
  assert.equal(recordExpiryNote(list, note({ id: 'AE1' })).length, 1);
});

test('E6 throwing getter row and field isolated', () => {
  const badRow = { advanceRef: 'ADV-2', remainingAmount: 'Rs 1', termDate: '2026-12-31' };
  Object.defineProperty(badRow, 'id', { get() { throw new Error('boom'); } });
  assert.equal(normalizeExpiryList([badRow, note()]).length, 1);
  const badNote = note();
  Object.defineProperty(badNote, 'note', { get() { throw new Error('boom'); } });
  assert.equal(normalizeExpiryNote(badNote).note, '');
});

test('E7 archived variants retire, nahi stays alive', () => {
  assert.equal(normalizeExpiryNote(note({ status: 'منسوخ' })), null);
  assert.equal(normalizeExpiryNote(note({ archived: 'ہاں' })), null);
  assert.equal(normalizeExpiryNote(note({ archived: 'yes.' })), null);
  assert.equal(normalizeExpiryNote(note({ status: 'Cancelled.' })), null);
  assert.ok(normalizeExpiryNote(note({ archived: 'nahi' })));
});

test('E8 placeholder note emptied, Urdu note kept', () => {
  assert.equal(normalizeExpiryNote(note({ note: 'N/A - no note' })).note, '');
  assert.equal(normalizeExpiryNote(note({ note: 'نامعلوم' })).note, '');
  assert.equal(normalizeExpiryNote(note({ note: 'ادائیگی باقی' })).note, 'ادائیگی باقی');
});

test('E9 canonical advance search, placeholder search empty', () => {
  assert.equal(expiryNotesForAdvance([note()], '#adv-0101').length, 1);
  assert.equal(expiryNotesForAdvance([note()], 'n/a').length, 0);
});

test('E10 nearing window fullwidth and slash reference date', () => {
  const list = [note({ termDate: '2026-12-20' })];
  assert.equal(expiryNotesNearing(list, '2026/11/01', '５０').length, 1);
  assert.equal(expiryDaysLeft(note(), '2026/12/01'), 30);
});

// ---- next-bill-projector (10) ----

test('P1 month slash/dot/datetime/fullwidth forms, impossible refused', () => {
  assert.equal(nextMonthKey('2026/12'), '2027-01');
  assert.equal(nextMonthKey('2026.11'), '2026-12');
  assert.equal(nextMonthKey('2026-11-05'), '2026-12');
  assert.equal(nextMonthKey('２０２６-１２'), '2027-01');
  assert.equal(nextMonthKey('2026/13'), null);
});

test('P2 archived variants refuse, nahi projects', () => {
  assert.equal(projectNextMonthInvoice(cust({ archived: 'ہاں' }), { currentMonth: '2026-10' }), null);
  assert.equal(projectNextMonthInvoice(cust({ status: 'Cancelled.' }), { currentMonth: '2026-10' }), null);
  assert.equal(projectNextMonthInvoice(cust({ archived: 'yes.' }), { currentMonth: '2026-10' }), null);
  assert.equal(projectNextMonthInvoice(cust({ archived: 'nahi' }), { currentMonth: '2026-10' }).status, 'projected');
});

test('P3 fallback context fields, placeholder primary skipped', () => {
  const a = projectNextMonthInvoice(cust(), { month: '2026/10', referralCreditQueued: '500' });
  assert.equal(a.targetMonth, '2026-11');
  assert.equal(a.referralCredit, 500);
  const b = projectNextMonthInvoice(cust(), {
    currentMonth: 'N/A', current: '2026-10', referralQueued: 'unknown', queuedReferral: 250,
  });
  assert.equal(b.targetMonth, '2026-11');
  assert.equal(b.referralCredit, 250);
});

test('P4 money fullwidth/Rs forms parsed, exponent and hex refused', () => {
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: 'Rs ５００' }).referralCredit, 500);
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: '1e3' }).referralCredit, 0);
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: '0x10' }).referralCredit, 0);
  const billed = projectNextMonthInvoice(
    cust({ bills: [bill('2026-11', { concessionAmount: 'Rs ５００' })] }), { currentMonth: '2026-10' });
  assert.equal(billed.stampedCredits, 500);
});

test('P5 canonical bill month already-billed, stored month not rewritten', () => {
  const b = bill('2026/11');
  const proj = projectNextMonthInvoice(cust({ bills: [b] }), { currentMonth: '2026-10' });
  assert.equal(proj.status, 'already-billed');
  assert.equal(proj.projectedDue, 3000);
  assert.equal(b.month, '2026/11');
});

test('P6 fallback bill amount and stamped-credit fields', () => {
  const proj = projectNextMonthInvoice(cust({
    bills: [bill('2026-11', { dueAmount: 'N/A', amount: 3000, referralCredit: 200, concession: 100 })],
  }), { currentMonth: '2026-10' });
  assert.equal(proj.status, 'already-billed');
  assert.equal(proj.stampedCredits, 300);
  assert.equal(proj.projectedDue, 2700);
});

test('P7 throwing getters isolated in customer, context and bill row', () => {
  const c = cust();
  Object.defineProperty(c, 'customerNumber', { get() { throw new Error('boom'); } });
  const proj = projectNextMonthInvoice(c, { currentMonth: '2026-10' });
  assert.equal(proj.status, 'projected');
  assert.equal(proj.customerNumber, null);
  const ctx = { currentMonth: '2026-10', queuedReferral: 250 };
  Object.defineProperty(ctx, 'referralQueued', { get() { throw new Error('boom'); } });
  assert.equal(projectNextMonthInvoice(cust(), ctx).referralCredit, 250);
  const badBill = bill('2026-11');
  Object.defineProperty(badBill, 'month', { get() { throw new Error('boom'); } });
  assert.equal(projectNextMonthInvoice(cust({ bills: [badBill] }), { currentMonth: '2026-10' }).status, 'projected');
});

test('P8 customerNumber compound placeholder refused, fullwidth/tatweel cleaned', () => {
  assert.equal(projectNextMonthInvoice(cust({ customerNumber: 'N/A - 11' }), { currentMonth: '2026-10' }).customerNumber, null);
  assert.equal(projectNextMonthInvoice(cust({ customerNumber: '１１' }), { currentMonth: '2026-10' }).customerNumber, '11');
  assert.equal(projectNextMonthInvoice(cust({ customerNumber: '1\u06401' }), { currentMonth: '2026-10' }).customerNumber, '11');
});

test('P9 splitAdvanceCredit canonical bill month included', () => {
  const c = cust({ bills: [bill('2026/09', { payments: [{ id: 'p1', date: '2026-09-06', amount: 4000, method: 'Cash' }] })] });
  assert.equal(splitAdvanceCredit(c, '2026-11').walletCents, 100000);
  assert.equal(splitAdvanceCredit(c, '2026/11').walletCents, 100000);
});

test('P10 today string honoured and customerId fallback identity', () => {
  const proj = projectNextMonthInvoice(
    cust({ id: undefined, customerId: 'C-9' }), { today: '2026/10/15' });
  assert.equal(proj.currentMonth, '2026-10');
  assert.equal(proj.targetMonth, '2026-11');
  assert.equal(proj.customerId, 'C-9');
});
