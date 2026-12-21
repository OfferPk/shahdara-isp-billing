import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizePaymentFailure,
  normalizePaymentFailureList,
  findPaymentFailure,
  removePaymentFailure,
  paymentFailuresSorted,
  paymentFailuresForCustomer,
  paymentFailuresForChannel,
  paymentFailureCountsForCustomer,
  paymentFailureText,
  paymentFailureHtml,
  paymentFailureCsv,
} from '../payment-failure.js';

// Quick Collect payment-failure re-audit batch (clearance lane gated,
// failure taken alone). Pattern-fake fixtures only. Each test pins
// one numbered fix from the batch.

const failA = (o = {}) => ({
  id: 'PF-1', customer: 'Customer One', channel: 'Easypaisa',
  date: '2026-11-04', amountAttempted: 1500,
  reason: 'Insufficient balance', reference: 'TXN-101', ...o,
});

test('1 placeholder id/customer/channel refused, placeholder reason/reference empty', () => {
  assert.equal(normalizePaymentFailure(failA({ customer: 'N/A' })), null);
  assert.equal(normalizePaymentFailure(failA({ channel: 'unknown' })), null);
  assert.equal(normalizePaymentFailure(failA({ id: '-' })), null);
  assert.equal(normalizePaymentFailure(failA({ customer: 'N/A - unknown' })), null);
  const r = normalizePaymentFailure(failA({ reason: 'not recorded', reference: 'null' }));
  assert.equal(r.reason, '');
  assert.equal(r.reference, '');
  assert.ok(normalizePaymentFailure(failA({ customer: 'گاہک ایک' })));
  assert.equal(normalizePaymentFailure(failA({ reason: 'No balance' })).reason, 'No balance');
});

test('2 control marks and lone surrogates are stripped from text', () => {
  const r = normalizePaymentFailure(failA({
    customer: 'Cust\u0001omer\u0085 One\ud800', reason: 'Low\u0007 balance',
  }));
  assert.equal(r.customer, 'Customer One');
  assert.equal(r.reason, 'Low balance');
});

test('3 variation selectors, word joiners, soft hyphens, tatweel and fullwidth canonicalise', () => {
  const r = normalizePaymentFailure(failA({
    customer: 'Ｃｕｓｔｏｍｅｒ\ufe0f\u2060 One',
    channel: 'Easy\u00adpaisa', reference: 'TXN\u0640-101',
  }));
  assert.equal(r.customer, 'Customer One');
  assert.equal(r.channel, 'Easypaisa');
  assert.equal(r.reference, 'TXN-101');
});

test('4 length caps never split a surrogate pair', () => {
  const r = normalizePaymentFailure(failA({
    customer: `${'A'.repeat(99)}😀${'B'.repeat(50)}`,
    reason: 'R'.repeat(600), reference: 'X'.repeat(100),
  }));
  assert.ok(r.customer.length <= 100);
  assert.doesNotMatch(r.customer, /[\ud800-\udbff]$/);
  assert.equal(r.reason.length, 500);
  assert.equal(r.reference.length, 64);
});

test('5 throwing reason/reference getters never sink a sound note', () => {
  const rec = failA();
  Object.defineProperty(rec, 'reason', { get() { throw new Error('x'); } });
  Object.defineProperty(rec, 'reference', { get() { throw new Error('y'); } });
  const r = normalizePaymentFailure(rec);
  assert.equal(r.reason, '');
  assert.equal(r.reference, '');
  assert.equal(r.amountAttempted, 1500);
});

test('6 a throwing list element or revoked proxy never sinks later rows', () => {
  const list = [failA({ id: 'PF-9' }), failA({ id: 'PF-2' })];
  Object.defineProperty(list, '0', { get() { throw new Error('x'); } });
  assert.deepEqual(normalizePaymentFailureList(list).map((r) => r.id), ['PF-2']);
  const revoked = Proxy.revocable([], {});
  revoked.revoke();
  assert.deepEqual(normalizePaymentFailureList(revoked.proxy), []);
});

test('7 amount currency spellings parse, sub-paisa rounding unchanged', () => {
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: 'Rs. 1,500' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: 'PKR 1500' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '1500/-' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '+1500.' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '.50' })).amountAttempted, 0.5);
});

test('8 amount grouping is strict, western and lakh grouping both read', () => {
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: ',500' })), null);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '1,,500' })), null);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '15,00' })), null);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '1,50,000' })).amountAttempted, 150000);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '150,000' })).amountAttempted, 150000);
});

test('9 amount Indic digits and safe bigint read, damaged bigint refused', () => {
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '੧੫੦੦' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '१५००' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '১৫০০' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: 1500n })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: -5n })), null);
});

test('10 dot and slash dates canonicalise, impossible and single-digit stay refused', () => {
  assert.equal(normalizePaymentFailure(failA({ date: '2026.11.04' })).date, '2026-11-04');
  assert.equal(normalizePaymentFailure(failA({ date: '2026/11/04' })).date, '2026-11-04');
  assert.equal(normalizePaymentFailure(failA({ date: '2026.02.30' })), null);
  assert.equal(normalizePaymentFailure(failA({ date: '2026-1-02' })), null);
});

test('11 date Indic digits fold and absurd years are refused', () => {
  assert.equal(normalizePaymentFailure(failA({ date: '੨੦੨੬-੧੧-੦੪' })).date, '2026-11-04');
  assert.equal(normalizePaymentFailure(failA({ date: '1899-11-04' })), null);
  assert.equal(normalizePaymentFailure(failA({ date: '2200-11-04' })), null);
});

test('12 date-time strings canonicalise to the date, impossible time refused', () => {
  assert.equal(normalizePaymentFailure(failA({ date: '2026-11-04T10:30:00Z' })).date, '2026-11-04');
  assert.equal(normalizePaymentFailure(failA({ date: '2026-11-04 10:30' })).date, '2026-11-04');
  assert.equal(normalizePaymentFailure(failA({ date: '2026-11-04T25:99' })), null);
});

test('13 id case, tatweel and separator variants are one id everywhere', () => {
  const list = [failA(), failA({ id: 'pf 1', amountAttempted: 9999 }), failA({ id: 'PF-2' })];
  assert.deepEqual(normalizePaymentFailureList(list).map((r) => r.id), ['PF-1', 'PF-2']);
  assert.equal(findPaymentFailure(list, 'PF\u0640-1').id, 'PF-1');
  assert.deepEqual(removePaymentFailure(list, 'pf-1').map((r) => r.id), ['PF-2']);
});

test('14 numeric integer id and reference canonicalise, damaged numeric refused', () => {
  const r = normalizePaymentFailure(failA({ id: 101, reference: 9001 }));
  assert.equal(r.id, '101');
  assert.equal(r.reference, '9001');
  assert.equal(normalizePaymentFailure(failA({ id: 1.5 })), null);
  assert.equal(normalizePaymentFailure(failA({ reference: -3 })).reference, '');
});

test('15 channel separator and case variants fold in filter and counts, stored casing kept', () => {
  const list = [failA(), failA({ id: 'PF-2', channel: 'easy-paisa' }), failA({ id: 'PF-3', channel: 'JazzCash' })];
  assert.equal(paymentFailuresForChannel(list, 'EASY_PAISA').length, 2);
  const counts = paymentFailureCountsForCustomer(list, 'Customer One');
  assert.equal(counts.total, 3);
  assert.equal(counts.byChannel.Easypaisa, 2);
  assert.equal(normalizePaymentFailure(failA({ channel: 'easy-paisa' })).channel, 'easy-paisa');
});

test('16 Urdu channel aliases fold with Easypaisa and JazzCash', () => {
  const list = [failA(), failA({ id: 'PF-2', channel: 'ایزی پیسہ' }), failA({ id: 'PF-3', channel: 'جاز کیش' })];
  assert.equal(paymentFailuresForChannel(list, 'Easypaisa').length, 2);
  assert.equal(paymentFailuresForChannel(list, 'jazzcash').length, 1);
  assert.equal(paymentFailureCountsForCustomer(list, 'Customer One').byChannel.Easypaisa, 2);
});

test('17 customer search folds diacritics and hyphen-space, placeholder query is empty', () => {
  const list = [failA({ customer: 'Customer-One' }), failA({ id: 'PF-2', customer: 'Ahmed' })];
  assert.equal(paymentFailuresForCustomer(list, 'customer one').length, 1);
  assert.equal(paymentFailuresForCustomer([failA({ customer: 'Ahméd' })], 'ahmed').length, 1);
  assert.deepEqual(paymentFailuresForCustomer(list, 'N/A'), []);
});

test('18 channel counts are prototype-safe', () => {
  const counts = paymentFailureCountsForCustomer([
    failA({ channel: '__proto__' }),
    failA({ id: 'PF-2', channel: 'constructor' }),
    failA({ id: 'PF-3', channel: '__proto__' }),
  ], 'Customer One');
  assert.equal(counts.byChannel['__proto__'], 2);
  assert.equal(counts.byChannel.constructor, 1);
  assert.equal(counts.total, 3);
});

test('19 sort uses natural id order', () => {
  assert.deepEqual(
    paymentFailuresSorted([failA({ id: 'PF-10' }), failA({ id: 'PF-2' }), failA({ id: 'PF-1' })]).map((r) => r.id),
    ['PF-1', 'PF-2', 'PF-10'],
  );
});

test('20 text, HTML and CSV stay honest on fractions, punctuation and fullwidth formulas', () => {
  const text = paymentFailureText(failA({ amountAttempted: 1500.5, reason: 'Wallet blocked!' }));
  assert.ok(text.includes('Rs 1500.50'));
  assert.ok(text.includes('Wallet blocked! Reference'));
  assert.ok(!text.includes('!.'));
  const html = paymentFailureHtml(failA({ amountAttempted: 1500.5, reason: 'Wallet blocked?' }));
  assert.ok(html.includes('Rs 1500.50'));
  assert.ok(!html.includes('?.'));
  const csv = paymentFailureCsv([failA({ customer: '＝2+5' })]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(!csv.includes(',=2+5'));
});
