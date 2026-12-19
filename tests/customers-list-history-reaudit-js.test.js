import test from 'node:test';
import assert from 'node:assert/strict';
import { indexCustomers, resolveTransactionCustomer } from '../list-rendering.js';
import {
  contactedToday, filterQueueItemsNotContactedToday, formatContactTimestamp,
  pktDateString, sanitizeContactChannel, sanitizeContactTimestamp,
} from '../contact-cooldown-tracker.js';
import { fullHistoryEntries, isStrictHistoryDate } from '../full-history-list.js';

// Customers list rendering / reminded-today cooldown / full-history
// re-audit batch (refill2239). Pattern-fake data only; no real
// customer data. 20 counted fixes, each probed fail-first on the
// pre-batch modules.
const NOW = new Date('2026-10-29T13:00:00.000Z'); // 18:00 PKT 2026-10-29
const bill = (payments, extra = {}) => ({ month: '2026-10', dueAmount: 3000, payments, ...extra });

// list-rendering (6)
test('LR invalid ISO month/day resolves no bill', () => {
  const c = { id: 'c1', bills: [{ month: '2026-13', payments: [{ id: 'p1' }] }, { month: '2026-02', payments: [] }] };
  const idx = indexCustomers([c]);
  const bad = resolveTransactionCustomer({ customerId: 'c1', month: '2026-13', paymentId: 'p1' }, idx);
  assert.equal(bad.customer, c); assert.equal(bad.bill, null); assert.equal(bad.payment, null);
  assert.equal(resolveTransactionCustomer({ customerId: 'c1', month: '2026-02-30' }, idx).bill, null);
  assert.notEqual(resolveTransactionCustomer({ customerId: 'c1', month: '2026-02-28' }, idx).bill, null);
});
test('LR placeholder id never indexed or resolved', () => {
  const idx = indexCustomers([{ id: 'N/A' }, { id: 'unknown' }, { id: '-' }, { id: 'ok' }]);
  assert.equal(resolveTransactionCustomer({ customerId: 'N/A' }, idx).customer, null);
  assert.equal(resolveTransactionCustomer({ customerId: 'unknown' }, idx).customer, null);
  assert.equal(resolveTransactionCustomer({ customerId: 'ok' }, idx).customer.id, 'ok');
});
test('LR bidi/control-wrapped id resolves the same customer', () => {
  const c = { id: '42' };
  assert.equal(resolveTransactionCustomer({ customerId: '\u202E42\u200F' }, indexCustomers([c])).customer, c);
});
test('LR leading-zero id is the same numeric customer both ways', () => {
  const c = { id: 42 };
  assert.equal(resolveTransactionCustomer({ customerId: '0042' }, indexCustomers([c])).customer, c);
  const c2 = { id: '0042' };
  const idx2 = indexCustomers([c2]);
  assert.equal(resolveTransactionCustomer({ customerId: 42 }, idx2).customer, c2);
  assert.equal(resolveTransactionCustomer({ customerId: '42' }, idx2).customer, c2);
});
test('LR array record with an id is not a customer', () => {
  const arr = []; arr.id = 'c9';
  const idx = indexCustomers([arr, { id: 'c9', name: 'Real' }]);
  assert.equal(resolveTransactionCustomer({ customerId: 'c9' }, idx).customer.name, 'Real');
});
test('LR throwing index get resolves nulls, never throws', () => {
  const bad = { get() { throw new Error('boom'); } };
  assert.deepEqual(
    resolveTransactionCustomer({ customerId: 'c1', month: '2026-10', paymentId: 'p1' }, bad),
    { customer: null, bill: null, payment: null });
});

// contact-cooldown (5)
test('CC bidi-wrapped channel is recognised', () => {
  assert.equal(sanitizeContactChannel('\u202Ewhatsapp\u200F'), 'whatsapp');
});
test('CC stamp with seconds normalises to house format', () => {
  assert.equal(sanitizeContactTimestamp('2026-10-29T10:15:30'), '2026-10-29T10:15');
});
test('CC broken clock fabricates no date or stamp', () => {
  assert.equal(pktDateString('2026'), null);
  assert.equal(pktDateString('0'), null);
  assert.equal(pktDateString(0), null);
  assert.equal(formatContactTimestamp('2026'), null);
  assert.equal(formatContactTimestamp(0), null);
});
test('CC future stamp later today is not contacted-today', () => {
  const cust = { id: 'c1', lastContactedAt: '2026-10-29T23:59', lastContactChannel: 'call' };
  assert.equal(contactedToday(cust, NOW), false);
  const past = { id: 'c1', lastContactedAt: '2026-10-29T09:15', lastContactChannel: 'call' };
  assert.equal(contactedToday(past, NOW), true);
});
test('CC queue filter drops null/junk items', () => {
  const items = [null, undefined, 'junk', 42, { customer: { id: 'a' } },
    { customer: { id: 'b', lastContactedAt: '2026-10-29T10:00', lastContactChannel: 'call' } }];
  const out = filterQueueItemsNotContactedToday(items, NOW);
  assert.equal(out.length, 1);
  assert.equal(out[0].customer.id, 'a');
});

// full-history (9)
test('FH grouped negative payment is a refund, balance adds', () => {
  const e = fullHistoryEntries({ customerId: 'c1', bills: [bill([{ id: 'p1', amount: '-3,000', date: '2026-10-05' }])] });
  const p = e.find(x => x.ref === 'p1');
  assert.equal(p.type, 'refund');
  assert.equal(p.runningBalanceCents, 600000);
});
test('FH voided "1"/"y" string is voided and moves nothing', () => {
  const e = fullHistoryEntries({ customerId: 'c1', bills: [bill([
    { id: 'p1', amount: 3000, date: '2026-10-05', voided: '1' },
    { id: 'p2', amount: 1000, date: '2026-10-06', voided: 'y' }])] });
  assert.equal(e.find(x => x.ref === 'p1').voided, true);
  assert.equal(e.find(x => x.ref === 'p2').voided, true);
  assert.equal(e[e.length - 1].runningBalanceCents, 300000);
});
test('FH duplicate payment/credit/refund id counted once', () => {
  const e = fullHistoryEntries({ customerId: 'c1', bills: [bill([
    { id: 'p1', amount: 3000, date: '2026-10-05' },
    { id: 'p1', amount: 3000, date: '2026-10-05' }])],
    creditEntries: [{ id: 'cr1', customerId: 'c1', amountCents: 50000, source: 'adjustment', date: '2026-10-06' },
                    { id: 'cr1', customerId: 'c1', amountCents: 50000, source: 'adjustment', date: '2026-10-06' }],
    refundRecords: [{ id: 'r1', customerId: 'c1', amountCents: 10000, refundDate: '2026-10-07' },
                    { id: 'r1', customerId: 'c1', amountCents: 10000, refundDate: '2026-10-07' }] });
  assert.equal(e.filter(x => x.ref === 'p1').length, 1);
  assert.equal(e.filter(x => x.ref === 'cr1').length, 1);
  assert.equal(e.filter(x => x.ref === 'r1').length, 1);
  assert.equal(e[e.length - 1].runningBalanceCents, -40000);
});
test('FH baqaya adjustments clamp to the baqaya amount', () => {
  const e = fullHistoryEntries({ customerId: 'c1', manualBaqayaEntries: [
    { id: 'b1', amount: 1500, date: '2026-10-01', adjustments: [
      { amount: 1000, date: '2026-10-02' }, { amount: 1000, date: '2026-10-03' }] }] });
  assert.equal(e[e.length - 1].runningBalanceCents, 0);
});
test('FH suffix-currency and plus-sign money is parsed', () => {
  const e = fullHistoryEntries({ customerId: 'c1', bills: [bill([
    { id: 'p1', amount: '3000 PKR', date: '2026-10-05' },
    { id: 'p2', amount: '+500', date: '2026-10-06' }])] });
  assert.equal(e.find(x => x.ref === 'p1').amountCents, 300000);
  assert.equal(e.find(x => x.ref === 'p2').amountCents, 50000);
});
test('FH placeholder/bidi text hygiene: no ghost match, clean notes', () => {
  const ghost = fullHistoryEntries({ customerId: 'N/A',
    creditEntries: [{ id: 'cr1', customerId: 'N/A', amountCents: 50000, source: 'adjustment', date: '2026-10-06' }] });
  assert.equal(ghost.length, 0);
  const e = fullHistoryEntries({ customerId: 'c1', bills: [bill([
    { id: 'p1', amount: 100, date: '2026-10-05', note: '\u202Ehello\u200F' },
    { id: 'p2', amount: 100, date: '2026-10-06', note: 'N/A' }])] });
  assert.equal(e.find(x => x.ref === 'p1').note, 'hello');
  assert.equal(e.find(x => x.ref === 'p2').note, '');
});
test('FH datetime with Z/offset keeps its real day', () => {
  const e = fullHistoryEntries({ customerId: 'c1', bills: [bill([
    { id: 'p1', amount: 100, date: '2026-10-05T10:15:30.000Z' },
    { id: 'p2', amount: 100, date: '2026-10-06T10:15+05:00' }])] });
  assert.equal(e.find(x => x.ref === 'p1').date, '2026-10-05');
  assert.equal(e.find(x => x.ref === 'p2').date, '2026-10-06');
});
test('FH year-0000 is not a strict history date', () => {
  assert.equal(isStrictHistoryDate('0000-01-01'), false);
  assert.equal(isStrictHistoryDate('2026-01-01'), true);
});
test('FH negative dueAmount creates no negative charge', () => {
  const e = fullHistoryEntries({ customerId: 'c1', bills: [{ month: '2026-10', dueAmount: -3000, payments: [] }] });
  assert.equal(e.length, 0);
});
