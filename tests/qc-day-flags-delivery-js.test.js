// qc-day-flags-delivery-js.test.js — Quick Collect day/flags/delivery
// JS batch (20 fixes). Synthetic pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { qualifyingPaymentDays, habitCoversDay } from '../payment-day-advisor.js';
import {
  normalizePaymentRow, normalizeUnusualFlagSettings, normalizeClearedList,
  buildUnusualFlags, flagsFiltered, buildFlagSummary, flagsCsv,
} from '../unusual-payment-flags.js';
import {
  normalizeReceiptDelivery, createReceiptDelivery, markDeliverySent,
  markDeliveryFailed, markDeliveryRetry, deliveryFromSharedRecord,
  pendingDeliveryList, deliverySummary,
} from '../receipt-delivery.js';

const cust = (payments) => ({ id: 'c1', bills: [{ id: 'b1', payments }] });
const pay = (id, date, amount = 3000, extra = {}) => ({ id, date, amount, ...extra });
const bills = [{ billId: 'B-1', customerId: 'C-1', billAmountCents: 150000 }];
const base = (o = {}) => ({
  paymentId: 'P-1', customerId: 'C-1', customerName: 'Fake One', mohalla: 'Bani',
  billId: 'B-1', date: '2026-10-05', amountCents: 150000, ...o,
});

test('1 advisor: non-array bills/payments never throw', () => {
  assert.deepEqual(qualifyingPaymentDays({ bills: {} }), []);
  assert.deepEqual(qualifyingPaymentDays({ bills: [{ payments: {} }] }), []);
  assert.deepEqual(qualifyingPaymentDays({ bills: 'x' }), []);
});
test('2 advisor: strict amount — boolean/array/hex/scientific refused, plain decimal string kept', () => {
  assert.deepEqual(qualifyingPaymentDays(cust([
    pay('a', '2026-07-11', true), pay('b', '2026-07-12', [3000]),
    pay('c', '2026-07-13', '0x10'), pay('d', '2026-07-14', '1e3'),
  ])), []);
  assert.deepEqual(qualifyingPaymentDays(cust([
    pay('a', '2026-07-11', '3000'), pay('b', '2026-08-12', '3000.50'),
  ])), [11, 12]);
});
test('3 advisor: same payment id duplicated across bills counts once', () => {
  const c = { bills: [
    { payments: [pay('p1', '2026-07-11')] },
    { payments: [pay('p1', '2026-07-11'), pay('p2', '2026-08-20')] },
  ] };
  assert.deepEqual(qualifyingPaymentDays(c), [11, 20]);
});
test('4 advisor: forged habit window refused', () => {
  assert.equal(habitCoversDay({ windowStart: '10', windowEnd: 12 }, 11), false);
  assert.equal(habitCoversDay({ windowStart: 12, windowEnd: 10 }, 11), false);
  assert.equal(habitCoversDay({ windowStart: 10.5, windowEnd: 12 }, 11), false);
  assert.equal(habitCoversDay({ windowStart: 0, windowEnd: 99 }, 11), false);
  assert.equal(habitCoversDay({ windowStart: 10, windowEnd: 12 }, 11), true);
});
test('5 advisor: getter-throwing payment row skipped, others count', () => {
  const bad = { id: 'x', date: '2026-07-25' };
  Object.defineProperty(bad, 'amount', { get() { throw new Error('boom'); } });
  assert.deepEqual(
    qualifyingPaymentDays(cust([bad, pay('a', '2026-07-11'), pay('b', '2026-08-12')])),
    [11, 12],
  );
});
test('6 flags: CSV formula guard, plain negative number exempt', () => {
  const flags = buildUnusualFlags({
    payments: [base({ customerName: '=2+2', amountCents: 100000 })], bills,
  });
  const csv = flagsCsv(flags);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(!csv.includes('\n2026-10-05,='));
});
test('7 flags: duplicate paymentId rows give one flag, same-day not inflated', () => {
  const rows = [base({ amountCents: 100000 }), base({ amountCents: 100000 }),
    base({ paymentId: 'P-2', amountCents: 150000 })];
  const flags = buildUnusualFlags({ payments: rows, bills });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].sameDayCount, null);
});
test('8 flags: bill of another customer is no_bill, not amount_differs', () => {
  const flags = buildUnusualFlags({
    payments: [base({ customerId: 'C-9', amountCents: 100000 })], bills,
  });
  assert.equal(flags.length, 1);
  assert.deepEqual(flags[0].reasons, ['no_bill']);
  assert.equal(flags[0].billAmountCents, null);
});
test('9 flags: duplicate billId — first bill wins', () => {
  const flags = buildUnusualFlags({
    payments: [base({ amountCents: 100000 })],
    bills: [...bills, { billId: 'B-1', customerId: 'C-1', billAmountCents: 100000 }],
  });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].billAmountCents, 150000);
});
test('10 flags: object id/name refused, control/bidi stripped', () => {
  assert.equal(normalizePaymentRow(base({ customerId: {}, customerName: {} })), null);
  const row = normalizePaymentRow(base({ customerName: 'Fake\u202eOne\u0007' }));
  assert.ok(row && !/[\u202e\u0007]/.test(row.customerName));
});
test('11 flags: strict string amount and boolean settings refused', () => {
  assert.equal(normalizePaymentRow(base({ amountCents: undefined, amount: '0x10' })), null);
  assert.equal(normalizePaymentRow(base({ amountCents: undefined, amount: '1e3' })), null);
  assert.equal(
    normalizePaymentRow(base({ amountCents: undefined, amount: '1500.50' })).amountCents,
    150050,
  );
  const s = normalizeUnusualFlagSettings({ tolerancePercent: true, sameDayThreshold: true });
  assert.equal(s.tolerancePercent, 10);
  assert.equal(s.sameDayThreshold, 3);
});
test('12 flags: cleared list dedupes last-wins and cleans date/amount', () => {
  const list = normalizeClearedList([
    { paymentId: 'P-1', reason: 'old', date: '2026-02-30', amountCents: -5 },
    { paymentId: 'P-1', reason: 'new', date: '2026-10-06', amountCents: 1000 },
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].reason, 'new');
  const cleaned = normalizeClearedList([{ paymentId: 'P-2', date: 'garbage', amountCents: -5 }]);
  assert.equal(cleaned[0].date, '');
  assert.equal(cleaned[0].amountCents, null);
});
test('13 flags: forged flag rows never crash filter/summary', () => {
  const forged = [null, { reasons: 'no_bill' }, { reasons: ['no_bill'], mohalla: 'Bani' }];
  assert.equal(flagsFiltered(forged, { reason: 'no_bill' }).length, 1);
  assert.equal(buildFlagSummary(forged).byReason.no_bill, 1);
  assert.equal(buildFlagSummary(forged).total, 1);
});
test('14 delivery: status case/space canonicalised, sent kept', () => {
  const e = normalizeReceiptDelivery({
    status: ' Sent ', sentAt: '2026-10-29T10:00:00Z', attempts: 1,
  });
  assert.equal(e.status, 'sent');
  assert.equal(e.sentAt, '2026-10-29T10:00:00Z');
});
test('15 delivery: garbage times refused, no invented sent time from shared record', () => {
  const e = normalizeReceiptDelivery({
    status: 'sent', sentAt: 'not-a-time', lastAttemptAt: '2026-13-99', attempts: 1,
  });
  assert.equal(e.status, 'sent');
  assert.equal(e.sentAt, null);
  assert.equal(e.lastAttemptAt, null);
  const bridged = deliveryFromSharedRecord('R-1', { shared: true, sharedAt: 'garbage' });
  assert.equal(bridged.status, 'sent');
  assert.equal(bridged.sentAt, null);
});
test('16 delivery: strict counts and retries capped', () => {
  const e = normalizeReceiptDelivery({ status: 'pending', attempts: true, retries: [3] });
  assert.equal(e.attempts, 0);
  assert.equal(e.retries, 0);
  const e2 = normalizeReceiptDelivery({ status: 'pending', attempts: '3', retries: '1' });
  assert.equal(e2.attempts, 3);
  assert.equal(e2.retries, 1);
  const sent = normalizeReceiptDelivery({
    status: 'sent', sentAt: '2026-10-29T10:00:00Z', attempts: 0, retries: 99,
  });
  assert.equal(sent.attempts, 0); // plan5 pin: bad counts clamp to 0, never repaired up
  assert.ok(sent.retries <= 1);
});
test('17 delivery: numeric refs kept as text, object refs refused', () => {
  const e = createReceiptDelivery({ receiptRef: 123, paymentId: 456 });
  assert.equal(e.receiptRef, '123');
  assert.equal(e.paymentId, '456');
  assert.equal(createReceiptDelivery({ receiptRef: {} }).receiptRef, '');
});
test('18 delivery: transitions preserve state — re-sent idempotent, missing time keeps lastAttemptAt', () => {
  const sent = markDeliverySent(createReceiptDelivery({ receiptRef: 'R-1' }), '2026-10-29T10:00:00Z');
  const again = markDeliverySent(sent, '2026-10-29T11:00:00Z');
  assert.equal(again.attempts, 1);
  assert.equal(again.sentAt, '2026-10-29T10:00:00Z');
  const failed = markDeliveryFailed(createReceiptDelivery({}), 'no answer', '2026-10-29T09:30:00Z');
  assert.equal(markDeliveryRetry(failed).lastAttemptAt, '2026-10-29T09:30:00Z');
});
test('19 delivery: duplicate entries counted once in pending list and summary', () => {
  const e = { receiptRef: 'R-1', paymentId: 'p1', status: 'failed' };
  assert.equal(pendingDeliveryList([e, { ...e }]).length, 1);
  assert.equal(deliverySummary([e, { ...e }]).total, 1);
});
test('20 delivery: overlong/control failure note capped and cleaned', () => {
  const e = normalizeReceiptDelivery({
    status: 'failed', lastFailure: `${'x'.repeat(500)}\u202e`,
  });
  assert.ok(e.lastFailure.length <= 200);
  assert.ok(!e.lastFailure.includes('\u202e'));
});
