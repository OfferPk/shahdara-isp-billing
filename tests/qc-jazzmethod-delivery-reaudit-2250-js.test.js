import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJazzCashText, parseJazzCashTexts } from '../jazzcash-parser.js';
import {
  validReconMonth, validReconDate, amountToCents, methodGroupKey,
  buildMethodReconciliation,
} from '../method-reconciliation.js';
import {
  normalizeReceiptDelivery, createReceiptDelivery, deliverySummary,
} from '../receipt-delivery.js';

// Pattern-fake data only.
const sms = (amount, tid = '123456789') =>
  `JazzCash: Rs ${amount} received from 03011234567. Trx ID: ${tid}.`;
const kv = (extra) => `JazzCash\nTrx ID: 123456789\n${extra}\nFrom: 03011234567`;

test('1 fullwidth digits/comma amount, phone and TID parse', () => {
  const r = parseJazzCashText('JazzCash: Rs ３，０００ received from ０３０１１２３４５６７. Trx ID: １２３４５６７８９.');
  assert.equal(r.parsed, true);
  assert.equal(r.amount, 3000);
  assert.equal(r.senderNumber, '03011234567');
  assert.equal(r.txnId, '123456789');
});
test('2 fullwidth hyphen date and fullwidth decimal parse', () => {
  const r = parseJazzCashText(kv('Amount: 3000．50\nDate: 2026－11－02'));
  assert.equal(r.parsed, true);
  assert.equal(r.amount, 3000.5);
  assert.equal(r.date, '2026-11-02');
});
test('3 tatweel in the JazzCash label still parses', () => {
  assert.equal(parseJazzCashText('Jazz\u0640Cash: Rs 3,000 received from 03011234567. Trx ID: 123456789.').parsed, true);
});
test('4 placeholder sender name is dropped, never shown as a person', () => {
  const r = parseJazzCashText(kv('Amount: 3000\nSender Name: unknown'));
  assert.equal(r.parsed, true);
  assert.equal(r.senderName, '');
});
test('5 absurd amount over PKR 100,000,000 is refused', () => {
  assert.equal(parseJazzCashText(sms('999,999,999')).parsed, false);
});
test('6 throwing ownerNumber getter still parses without an owner', () => {
  const options = {};
  Object.defineProperty(options, 'ownerNumber', { get() { throw new Error('damaged'); } });
  assert.equal(parseJazzCashText(sms('3,000'), options).parsed, true);
});
test('7 duplicate TID case/hyphen variant is one transaction', () => {
  assert.equal(parseJazzCashTexts([sms('3,000', 'ABC123456'), sms('3,000', 'abc-123456')]).length, 1);
});
test('8 fullwidth hyphen month and date are canonical', () => {
  assert.equal(validReconMonth('2026－11'), '2026-11');
  assert.equal(validReconDate('2026－11－02'), '2026-11-02');
});
test('9 placeholder method variants are refused', () => {
  assert.equal(methodGroupKey('unk\u0640nown'), null);
  assert.equal(methodGroupKey('ｕｎｋｎｏｗｎ'), null);
  assert.equal(methodGroupKey('N / A'), null);
});
test('10 tatweel method aliases still group', () => {
  assert.equal(methodGroupKey('Jazz\u0640Cash'), 'mobile_wallet');
  assert.equal(methodGroupKey('جاز\u0640کیش'), 'mobile_wallet');
  assert.equal(methodGroupKey('Cash\u0640 at Fake Shop'), 'cash');
});
test('11 archived/gone/deleted-variant rows are dead, not money', () => {
  const r = buildMethodReconciliation([
    { id: 'a', method: 'Cash', amount: 100, date: '2026-11-02', status: 'archived' },
    { id: 'b', method: 'Cash', amount: 100, date: '2026-11-02', archived: true },
    { id: 'c', method: 'Cash', amount: 100, date: '2026-11-02', status: 'gone.' },
    { id: 'd', method: 'Cash', amount: 100, date: '2026-11-02' },
  ], [], '2026-11');
  assert.equal(r.ledgerTotalCents, 10000);
  assert.equal(r.voidedSkipped, 3);
});
test('12 absurd reconciliation figures are refused', () => {
  assert.equal(amountToCents('999999999'), null);
  assert.equal(amountToCents(100, 99999999999), null);
});
test('13 malformed grouping refused, lakh and fullwidth grouping read', () => {
  assert.equal(amountToCents('3,,000'), null);
  assert.equal(amountToCents('1,00,000'), 10000000);
  assert.equal(amountToCents('３，０００．５０'), 300050);
});
test('14 throwing getter row is unusable, good rows still total', () => {
  const damaged = { id: 'a', method: 'Cash', amount: 100, date: '2026-11-02' };
  Object.defineProperty(damaged, 'status', { get() { throw new Error('damaged'); } });
  const r = buildMethodReconciliation([
    damaged,
    { id: 'b', method: 'Cash', amount: 50, date: '2026-11-02' },
  ], [], '2026-11');
  assert.equal(r.ledgerTotalCents, 5000);
});
test('15 fullwidth/tatweel delivery status is canonical', () => {
  assert.equal(normalizeReceiptDelivery({ receiptRef: 'R1', status: 'ｓｅｎｔ', sentAt: '2026-11-02T10:00:00Z' }).status, 'sent');
  assert.equal(normalizeReceiptDelivery({ receiptRef: 'R1', status: 'se\u0640nt', sentAt: '2026-11-02T10:00:00Z' }).status, 'sent');
});
test('16 fullwidth sent time canonical, absurd offset/year refused', () => {
  assert.equal(normalizeReceiptDelivery({ status: 'sent', sentAt: '２０２６－１１－０２Ｔ１０：００：００Ｚ' }).sentAt, '2026-11-02T10:00:00Z');
  assert.equal(normalizeReceiptDelivery({ status: 'sent', sentAt: '2026-11-02T10:00:00+99:99' }).sentAt, null);
  assert.equal(normalizeReceiptDelivery({ status: 'sent', sentAt: '9999-11-02T10:00:00Z' }).sentAt, null);
});
test('17 placeholder receipt refs and channel are dropped', () => {
  const e = normalizeReceiptDelivery({ receiptRef: 'unknown', paymentId: 'N / A', channel: 'ｕｎｋｎｏｗｎ', status: 'pending' });
  assert.equal(e.receiptRef, '');
  assert.equal(e.paymentId, '');
  assert.equal(e.channel, '');
});
test('18 absurd attempt counts clamp to a finite safe count', () => {
  const e = normalizeReceiptDelivery({ status: 'failed', attempts: '9'.repeat(40), retries: 1e21 });
  assert.ok(Number.isSafeInteger(e.attempts) && e.attempts <= 1000000);
  assert.ok(Number.isSafeInteger(e.retries));
});
test('19 throwing getter entry still summarises beside good entries', () => {
  const damaged = { receiptRef: 'R1', status: 'pending' };
  Object.defineProperty(damaged, 'attempts', { get() { throw new Error('damaged'); } });
  const s = deliverySummary([damaged, { receiptRef: 'R2', status: 'sent', sentAt: '2026-11-02T10:00:00Z' }]);
  assert.equal(s.total, 2);
  assert.equal(s.pending, 1);
});
test('20 create with null argument is a fresh generated entry', () => {
  assert.equal(createReceiptDelivery(null).status, 'generated');
});
