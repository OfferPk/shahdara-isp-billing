import test from 'node:test';
import assert from 'node:assert/strict';
import { indexCustomers, resolveTransactionCustomer, resolveVisibleTransactions } from '../list-rendering.js';
import {
  contactedToday, contactTimeLabel, formatContactTimestamp, pktDateString,
  sanitizeContactChannel, sanitizeContactTimestamp, stampContact, stampContactInState,
} from '../contact-cooldown-tracker.js';
import {
  FULL_HISTORY_EMPTY_TEXT, formatHistoryAmount, fullHistoryEntries,
  fullHistoryListHtml, fullHistoryRunningNote, fullHistorySummaryText,
  isStrictHistoryDate,
} from '../full-history-list.js';

// Customers list rendering / reminded-today cooldown / full-history
// JS batch. Pattern-fake data only; no real customer data.
const LR = { indexCustomers, resolveTransactionCustomer, resolveVisibleTransactions };
const CC = { contactedToday, contactTimeLabel, formatContactTimestamp, pktDateString, sanitizeContactChannel, sanitizeContactTimestamp, stampContact, stampContactInState };
const FH = { FULL_HISTORY_EMPTY_TEXT, formatHistoryAmount, fullHistoryEntries, fullHistoryListHtml, fullHistoryRunningNote, fullHistorySummaryText, isStrictHistoryDate };
const NOW = new Date('2026-10-29T13:00:00.000Z'); // 18:00 PKT

// list-rendering
test('LR non-array roster is empty map, never throws', () => {
  assert.equal(LR.indexCustomers({}).size, 0);
  assert.equal(LR.indexCustomers(123).size, 0);
  assert.equal(LR.indexCustomers('abc').size, 0);
  assert.equal(LR.indexCustomers(null).size, 0);
});
test('LR blank/boolean ids skipped, blank tx id resolves nulls', () => {
  const idx = LR.indexCustomers([{ id: '   ' }, { id: true }, { id: 'ok' }]);
  assert.equal(idx.size, 1);
  assert.equal(LR.resolveTransactionCustomer({ customerId: '  ' }, idx).customer, null);
  assert.equal(LR.resolveTransactionCustomer({ customerId: true }, idx).customer, null);
});
test('LR numeric/string id cross-resolve, first wins across types', () => {
  const a = { id: 42, name: 'Num' }; const b = { id: '42', name: 'Str' };
  const idx = LR.indexCustomers([a, b]);
  assert.equal(LR.resolveTransactionCustomer({ customerId: '42' }, idx).customer, a);
  assert.equal(LR.resolveTransactionCustomer({ customerId: 42 }, idx).customer, a);
  assert.equal(idx.get(42), a); assert.equal(idx.get('42'), a);
  const idx2 = LR.indexCustomers([{ id: '7', name: 'S' }]);
  assert.equal(LR.resolveTransactionCustomer({ customerId: 7 }, idx2).customer.name, 'S');
});
test('LR non-array bills/payments never throw', () => {
  const idx = LR.indexCustomers([{ id: 'c1', bills: 'junk' }, { id: 'c2', bills: [{ month: '2026-10', payments: { id: 'p1' } }] }]);
  assert.equal(LR.resolveTransactionCustomer({ customerId: 'c1', month: '2026-10' }, idx).bill, null);
  const r = LR.resolveTransactionCustomer({ customerId: 'c2', month: '2026-10', paymentId: 'p1' }, idx);
  assert.equal(r.bill.month, '2026-10'); assert.equal(r.payment, null);
});
test('LR month Urdu/trim/full-date and paymentId type match', () => {
  const pay = { id: 9, amount: 100 };
  const idx = LR.indexCustomers([{ id: 'c1', bills: [{ month: '2026-10', payments: [pay] }] }]);
  const r = LR.resolveTransactionCustomer({ customerId: 'c1', month: ' ۲۰۲۶-۱۰ ', paymentId: '9' }, idx);
  assert.equal(r.payment, pay);
  const r2 = LR.resolveTransactionCustomer({ customerId: 'c1', month: '2026-10-01', paymentId: 9 }, idx);
  assert.equal(r2.payment, pay);
});
test('LR resolveVisibleTransactions non-array is empty', () => {
  assert.deepEqual(LR.resolveVisibleTransactions(null, new Map()), []);
  assert.deepEqual(LR.resolveVisibleTransactions('x', new Map()), []);
  assert.deepEqual(LR.resolveVisibleTransactions(5, new Map()), []);
});

// contact-cooldown
test('CC blank/null/undefined id stamps nobody, same state', () => {
  const state = { customers: [{ name: 'NoId' }, { id: '', name: 'Blank' }, { id: null, name: 'Null' }] };
  for (const id of [undefined, null, '', '   ', true]) {
    assert.equal(CC.stampContactInState(state, id, 'call', NOW), state);
  }
});
test('CC duplicate ids stamp first only, second reused', () => {
  const second = { id: 'dup', name: 'Second' };
  const state = { customers: [{ id: 'dup', name: 'First' }, second] };
  const next = CC.stampContactInState(state, 'dup', 'call', NOW);
  assert.equal(next.customers[0].lastContactChannel, 'call');
  assert.equal(next.customers[1], second);
});
test('CC stampContact array customer returned unchanged, not object-ified', () => {
  const arr = [{ id: 'c1' }];
  assert.equal(CC.stampContact(arr, 'call', NOW), arr);
});
test('CC boolean/array/object clock fabricates no epoch date', () => {
  for (const v of [true, false, [], {}, ['2026-10-29']]) {
    assert.equal(CC.pktDateString(v), null, String(v));
    assert.equal(CC.formatContactTimestamp(v), null, String(v));
  }
});
test('CC channel spelling and Urdu-label variants canonical', () => {
  assert.equal(CC.sanitizeContactChannel('whats-app'), 'whatsapp');
  assert.equal(CC.sanitizeContactChannel('Whats App'), 'whatsapp');
  assert.equal(CC.sanitizeContactChannel('واٹس ایپ'), 'whatsapp');
  assert.equal(CC.sanitizeContactChannel('کال'), 'call');
  assert.equal(CC.sanitizeContactChannel('ایس ایم ایس'), 'sms');
  assert.equal(CC.sanitizeContactChannel('وزٹ'), 'visit');
});
test('CC Urdu-digit stamp normalizes and badges today', () => {
  assert.equal(CC.sanitizeContactTimestamp('۲۰۲۶-۱۰-۲۹T۰۹:۱۵'), '2026-10-29T09:15');
  const c = { id: 'c1', lastContactedAt: '۲۰۲۶-۱۰-۲۹T۰۹:۱۵', lastContactChannel: 'کال' };
  assert.equal(CC.contactedToday(c, NOW), true);
  assert.equal(CC.contactTimeLabel(c), '09:15');
});

// full-history
const bill = (o = {}) => ({ id: 'B1', month: '2026-11', dueDate: '2026-11-05', dueAmount: 3000, payments: [], ...o });
test('FH null input and boolean customerId are empty, never throw/ghost', () => {
  assert.deepEqual(FH.fullHistoryEntries(null), []);
  assert.deepEqual(FH.fullHistoryEntries({ customerId: true, creditEntries: [{ customerId: 'true', amountCents: 100 }] }), []);
});
test('FH grouped/Urdu/PKR money in, hex/exp money out', () => {
  const e = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill({ dueAmount: 'PKR 3,000', payments: [{ id: 'P1', date: '2026-11-06', amount: '۱٬۵۰۰' }, { id: 'P2', date: '2026-11-07', amount: '0x10' }, { id: 'P3', date: '2026-11-08', amount: '1e3' }] })] });
  assert.equal(e[0].amountCents, 300000);
  assert.equal(e.length, 2);
  assert.equal(e[1].amountCents, 150000);
  assert.equal(e[1].runningBalanceCents, 150000);
});
test('FH grouped/Urdu credit and refund cents', () => {
  const e = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill()],
    creditEntries: [{ id: 'CR1', customerId: 'c1', date: '2026-11-06', amountCents: '50,000', source: 'adjustment' }],
    refundRecords: [{ id: 'R1', customerId: 'c1', refundDate: '2026-11-07', amountCents: '۲۵٬۰۰۰' }] });
  const credit = e.find(x => x.type === 'credit'); const refund = e.find(x => x.type === 'refund');
  assert.equal(credit.amountCents, 50000); assert.equal(refund.amountCents, 25000);
  assert.equal(e[e.length - 1].runningBalanceCents, 300000 - 50000 + 25000);
});
test('FH datetime/Urdu payment date keeps day, full-date bill month normalizes', () => {
  const e = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill({ month: '2026-11-01', dueDate: '۲۰۲۶-۱۱-۰۵', payments: [{ id: 'P1', date: '2026-11-20T10:15:00', amount: 100 }] })] });
  assert.equal(e[0].month, '2026-11'); assert.equal(e[0].date, '2026-11-05');
  assert.equal(e[1].date, '2026-11-20');
  assert.equal(FH.isStrictHistoryDate(' ۲۰۲۶-۱۱-۰۵ '), true);
});
test('FH voided string/number flags listed void and move nothing', () => {
  for (const v of ['true', 1, 'yes', 'VOID']) {
    const e = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill({ payments: [{ id: 'P1', date: '2026-11-06', amount: 3000, voided: v }] })] });
    assert.equal(e[1].voided, true, String(v));
    assert.equal(e[1].runningBalanceCents, 300000, String(v));
  }
  const ok = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill({ payments: [{ id: 'P1', date: '2026-11-06', amount: 3000, voided: 'false' }] })] });
  assert.equal(ok[1].voided, false); assert.equal(ok[1].runningBalanceCents, 0);
});
test('FH running note never fabricates Settled; amount grouped/Urdu parses, array dash', () => {
  for (const v of [null, undefined, '', '  ', true, [], {}]) assert.equal(FH.fullHistoryRunningNote(v), '—', String(v));
  assert.equal(FH.formatHistoryAmount('150,000'), 'PKR 1,500');
  assert.equal(FH.formatHistoryAmount('۱۵۰۰۰۰'), 'PKR 1,500');
  assert.equal(FH.formatHistoryAmount([150000]), '—');
  assert.equal(FH.formatHistoryAmount({}), '—');
});
test('FH null entries skipped in html/summary, never throw', () => {
  const e = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill()] });
  assert.ok(FH.fullHistoryListHtml([null, ...e, 'junk']).includes('Charge'));
  assert.equal(FH.fullHistorySummaryText([null, ...e]), '1 entry · Still owed PKR 3,000');
  assert.equal(FH.fullHistorySummaryText([null]), FH.FULL_HISTORY_EMPTY_TEXT);
  assert.equal(FH.fullHistoryListHtml([null]), '');
});
test('FH object/boolean text never prints; receipt sequence string/Urdu parses', () => {
  const e = FH.fullHistoryEntries({ customerId: 'c1', bills: [bill({ connection: true, payments: [{ id: { x: 1 }, date: '2026-11-06', amount: 100, note: {}, method: true, receiptSequence: '۲۷۶' }] })] });
  assert.equal('connection' in e[0], false);
  const pay = e.find(x => x.type === 'payment');
  assert.equal(pay.note, ''); assert.equal(pay.method, ''); assert.equal(pay.ref, '');
  assert.equal(pay.receiptSequence, 276);
  assert.ok(!FH.fullHistoryListHtml(e).includes('[object Object]'));
});

