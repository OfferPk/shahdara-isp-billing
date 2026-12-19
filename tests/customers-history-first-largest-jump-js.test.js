// Customers history first-dates / largest-payment / jump-to-bill /
// jump-to-receipt JS batch pins. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  historyFirstDates, historyFirstDatesText, historyFirstDatesIsCharge,
  historyFirstDatesIsPayment,
} from '../history-first-dates.js';
import {
  historyLargestPayment, historyLargestPaymentText, formatLargestPaymentAmount,
  historyLargestPaymentIsPayment,
} from '../history-largest-payment.js';
import {
  historyJumpToBillTarget, historyJumpToBillIsPaymentEntry,
  historyJumpToBillShownEntry, HISTORY_JUMP_TO_BILL_PAYMENT_TYPES,
  isStrictHistoryJumpMonth,
} from '../history-jump-to-bill.js';
import {
  historyJumpToReceiptTarget, historyJumpToReceiptNumber,
  historyJumpToReceiptButtonText, historyJumpToReceiptIsPaymentEntry,
  historyJumpToReceiptShownEntry, historyJumpToReceiptReprintCount,
} from '../history-jump-to-receipt.js';

const pay = (o = {}) => ({ type: 'payment', date: '2026-10-06', amountCents: 100000, method: 'Cash', ref: 'PAY-1', ...o });
const charge = (o = {}) => ({ type: 'charge', date: '2026-10-01', amountCents: 100000, ...o });

test('1 calendar-impossible dates never win first bill/payment, leap day stands', () => {
  const r = historyFirstDates([
    charge({ date: '2026-02-31' }), charge({ date: '2026-04-31' }),
    pay({ date: '2025-02-29' }), pay({ date: '2026-13-01' }),
  ]);
  assert.deepEqual(r, { firstBillDate: '', firstPaymentDate: '', hasBill: true, hasPayment: true });
  assert.equal(historyFirstDates([pay({ date: '2024-02-29' })]).firstPaymentDate, '2024-02-29');
  assert.equal(historyFirstDatesText(r), 'First bill: date not recorded · First payment: date not recorded');
});

test('2 Urdu-digit dates fold for first dates and largest tie ordering', () => {
  assert.equal(historyFirstDates([charge({ date: '۲۰۲۶-۰۹-۰۱' }), charge({ date: '2026-10-01' })]).firstBillDate, '2026-09-01');
  const a = pay({ ref: 'PAY-A', date: '۲۰۲۶-۰۹-۰۶' });
  const b = pay({ ref: 'PAY-B', date: '2026-10-06' });
  assert.equal(historyLargestPayment([b, a]), a);
});

test('3 type spellings fold: case, trim, invisible and fullwidth', () => {
  assert.equal(historyFirstDatesIsCharge(charge({ type: ' CHARGE ' })), true);
  assert.equal(historyFirstDatesIsPayment(pay({ type: 'pay\u200bment' })), true);
  assert.equal(historyLargestPaymentIsPayment(pay({ type: 'ｐayment' })), true);
  assert.equal(historyLargestPaymentIsPayment(pay({ type: 'Advance' })), true);
});

test('4 voided spellings never count as first or largest payment', () => {
  for (const voided of ['true', 'yes', 1, 'VOIDED']) {
    assert.equal(historyFirstDatesIsPayment(pay({ voided })), false, String(voided));
    assert.equal(historyLargestPayment([pay({ voided, amountCents: 900000 }), pay({ ref: 'PAY-2' })]).ref, 'PAY-2');
  }
});

test('5 absurd and fractional-cent amounts never count', () => {
  assert.equal(historyLargestPaymentIsPayment(pay({ amountCents: 1.2e20 })), false);
  assert.equal(historyFirstDatesIsCharge(charge({ amountCents: 100000.5 })), false);
  assert.equal(historyFirstDatesIsPayment(pay({ amountCents: 9999999999999999 })), false);
});

test('6 array entries are refused by all four modules', () => {
  const arr = []; arr.type = 'payment'; arr.amountCents = 100000; arr.date = '2026-10-06'; arr.ref = 'PAY-1'; arr.month = '2026-10';
  assert.equal(historyFirstDatesIsPayment(arr), false);
  assert.equal(historyLargestPaymentIsPayment(arr), false);
  assert.equal(historyJumpToBillIsPaymentEntry(arr), false);
  assert.equal(historyJumpToReceiptIsPaymentEntry(arr), false);
  assert.equal(historyJumpToBillShownEntry([arr], 0), null);
  assert.equal(historyJumpToReceiptShownEntry([arr], 0), null);
});

test('7 first-dates text cannot be forged by damaged flags or dates', () => {
  assert.equal(
    historyFirstDatesText({ hasBill: 'false', firstBillDate: '2026-01-01\nHacked', hasPayment: 1, firstPaymentDate: { x: 1 } }),
    'First bill: No bill yet · First payment: no payment yet',
  );
  assert.equal(
    historyFirstDatesText({ hasBill: true, firstBillDate: '2026-02-31', hasPayment: true, firstPaymentDate: 'garbage' }),
    'First bill: date not recorded · First payment: date not recorded',
  );
});

test('8 largest amount formatter invents no money from damaged figures', () => {
  for (const v of ['0x10', '1e5', '300000', [300000], { valueOf: () => 300000 }, 1.2e20, true]) {
    assert.equal(formatLargestPaymentAmount(v), 'PKR 0', String(v));
  }
  assert.equal(formatLargestPaymentAmount(150050), 'PKR 1,500.5');
});

test('9 largest text sanitises damaged date and method', () => {
  assert.equal(
    historyLargestPaymentText(pay({ date: '2026-02-31', method: { x: 1 } })),
    'Largest payment · PKR 1,000 · date not recorded · method not recorded',
  );
  assert.equal(
    historyLargestPaymentText(pay({ method: 'Jazz\u202eCash\nHacked' })),
    'Largest payment · PKR 1,000 · 2026-10-06 · JazzCash Hacked',
  );
});

test('10 jump-to-bill folds Urdu month, fullwidth month and invisible type', () => {
  const bills = [{ month: '۲۰۲۶-۱۰', payments: [{ id: 'PAY-1' }] }];
  assert.deepEqual(
    historyJumpToBillTarget({ type: 'pay\u200bment', month: '２０２６-１０', ref: 'PAY-1' }, bills),
    { month: '2026-10', paymentId: 'PAY-1' },
  );
  assert.equal(isStrictHistoryJumpMonth('۲۰۲۶-۱۰'), true);
  assert.equal(isStrictHistoryJumpMonth('2026-13'), false);
});

test('11 jump-to-bill matches numeric ids and refuses duplicate payment ids', () => {
  assert.deepEqual(
    historyJumpToBillTarget({ type: 'payment', month: '2026-10', ref: 123 }, [{ month: '2026-10', payments: [{ id: 123 }] }]),
    { month: '2026-10', paymentId: '123' },
  );
  assert.equal(
    historyJumpToBillTarget({ type: 'payment', month: '2026-10', ref: 'PAY-1' },
      [{ month: '2026-10', payments: [{ id: 'PAY-1' }, { id: ' PAY-1 ' }] }]),
    null,
  );
});

test('12 jump-to-bill payment types list cannot be mutated', () => {
  assert.equal(Object.isFrozen(HISTORY_JUMP_TO_BILL_PAYMENT_TYPES), true);
  assert.deepEqual([...HISTORY_JUMP_TO_BILL_PAYMENT_TYPES].sort(), ['adjustment', 'advance', 'payment', 'refund']);
});

test('13 receipt derived number uses only real calendar dates and months', () => {
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-02-31' }, 36, '2026-10'), 'REC-2610-0036-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-13-01' }, 36, '2026-13'), 'REC-2601-0036-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '۲۰۲۶-۱۰-۰۶' }, 36, ''), 'REC-2610-0036-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1' }, 36, '۲۰۲۶-۰۹'), 'REC-2609-0036-PAY1');
});

test('14 receipt customer number is sanitised to plain digits', () => {
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06' }, 36.9, ''), 'REC-2610-0036-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06' }, -5, ''), 'REC-2610-0000-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06' }, '۳۶', ''), 'REC-2610-0036-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06' }, { x: 1 }, ''), 'REC-2610-0000-PAY1');
  assert.equal(historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06' }, '36x', ''), 'REC-2610-0000-PAY1');
});

test('15 receipt id part is always four characters', () => {
  assert.equal(historyJumpToReceiptNumber({ id: '---', date: '2026-10-06' }, 36, ''), 'REC-2610-0036-1001');
  assert.equal(historyJumpToReceiptNumber({ id: 'ab', date: '2026-10-06' }, 36, ''), 'REC-2610-0036-00AB');
  assert.equal(historyJumpToReceiptNumber({ id: 123, date: '2026-10-06' }, 36, ''), 'REC-2610-0036-0123');
});

test('16 forged stored receipt numbers fall back to the derived number', () => {
  assert.equal(
    historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06', receiptNumber: 'REC 1\nHacked' }, 36, ''),
    'REC-2610-0036-PAY1',
  );
  assert.equal(
    historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06', receiptNumber: { x: 1 }, permanentReceiptNumber: 'REC-KEPT-2' }, 36, ''),
    'REC-KEPT-2',
  );
  assert.equal(
    historyJumpToReceiptNumber({ id: 'PAY-1', date: '2026-10-06', receiptNumber: 'REC\u202e-1' }, 36, ''),
    'REC-2610-0036-PAY1',
  );
});

test('17 receipt jump refuses duplicate payments and sanitises bill month', () => {
  const entry = { type: 'payment', ref: 'PAY-1' };
  assert.equal(historyJumpToReceiptTarget(entry, [
    { month: '2026-09', payments: [{ id: 'PAY-1', date: '2026-09-06' }] },
    { month: '2026-10', payments: [{ id: 'PAY-1', date: '2026-10-06' }] },
  ], [], 36), null);
  assert.deepEqual(
    historyJumpToReceiptTarget(entry, [{ month: 'garbage\nHacked', payments: [{ id: 'PAY-1', date: '2026-10-06' }] }], [], 36),
    { month: '', paymentId: 'PAY-1', receiptNumber: 'REC-2610-0036-PAY1', reprintCount: 0 },
  );
});

test('18 reprint button and count refuse damaged figures and entries', () => {
  for (const reprintCount of ['2', [2], 2.9, 1e21, true]) {
    assert.equal(historyJumpToReceiptButtonText({ reprintCount }), 'Receipt', String(reprintCount));
  }
  const arr = []; arr.receiptNumber = 'REC-1';
  assert.equal(historyJumpToReceiptReprintCount([arr, { receiptNumber: 'REC-1' }], 'REC-1'), 1);
  assert.equal(historyJumpToReceiptReprintCount([{ receiptNumber: 'REC-1' }], { x: 1 }), 0);
});

test('19 receipt jump folds invisible type and numeric reference', () => {
  assert.deepEqual(
    historyJumpToReceiptTarget({ type: 'ｐayment', ref: 123 },
      [{ month: '۲۰۲۶-۱۰', payments: [{ id: 123, date: '2026-10-06' }] }], [], 36),
    { month: '2026-10', paymentId: '123', receiptNumber: 'REC-2610-0036-0123', reprintCount: 0 },
  );
});

test('20 largest tie: invalid date loses, numeric ref breaks a true tie', () => {
  const bad = pay({ ref: 'PAY-A', date: '2026-02-31' });
  const good = pay({ ref: 'PAY-B', date: '2026-10-06' });
  assert.equal(historyLargestPayment([bad, good]), good);
  const n1 = pay({ ref: 2 }); const n2 = pay({ ref: 10 });
  assert.equal(historyLargestPayment([n2, n1]), n1);
});
