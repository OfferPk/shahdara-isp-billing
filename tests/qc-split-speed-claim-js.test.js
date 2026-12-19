// Quick Collect counter trio: split-tender-collect + speed-counter-entry
// + payment-claims. Counter-input hardening pins (pattern-fake data only):
// Urdu digits, comma amounts, placeholders, duplicates, formula CSV,
// strict amount/method parsing — money never coerces silently.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePaymentClaim, normalizePaymentClaimList, buildClaimSummary,
  validClaimDate, claimCsv, claimHtml
} from '../payment-claims.js';
import {
  methodForSpeedKey, speedKeyForMethod, resolveSpeedEntryCustomer,
  validateSpeedEntryRow, submitSpeedEntryBatch, summarizeSpeedEntryResults
} from '../speed-counter-entry.js';
import {
  validateSplitTender, splitTenderOf, splitPaymentsOf
} from '../split-tender-collect.js';

const claim = (o = {}) => ({
  id: 'C-1', customerId: 'cust-1', customerName: 'Fake One',
  dateClaimed: '2026-12-01', amount: 1500, channel: 'easypaisa',
  reference: 'TID123456', outcome: 'pending', mohalla: 'Bani', ...o
});
const speedState = { customers: [
  { id: 'a', customerNumber: 1, name: 'Fake Alpha', archived: false, bills: [] },
  { id: 'old', customerNumber: 2, name: 'Fake Old', archived: true, bills: [] },
  { id: 'b', customerNumber: 2, name: 'Fake Bravo', archived: false, bills: [] }
] };
const splitState = { customers: [{ id: 'a', customerNumber: 1, name: 'Fake Alpha', archived: false,
  bills: [{ month: '2026-12', payments: [
    { id: 'p1', amount: 2000, method: 'Cash', splitGroupId: 'split-x', splitLeg: 1 },
    { id: 'p1b', amount: 2000, method: 'Cash', splitGroupId: 'split-x', splitLeg: 1 },
    { id: 'p2', amount: 1000, method: 'Easypaisa', splitGroupId: 'split-x', splitLeg: 2 }
  ] }] }] };
const NOW = new Date('2026-12-19T12:00:00+05:00');
const spec = (o = {}) => ({ customerId: 'a', month: '2026-12', date: '2026-12-19',
  legs: [{ amount: 2000, method: 'Cash' }, { amount: 1000, method: 'Easypaisa', transactionId: 'EP123456' }], ...o });

test('claims: Urdu-digit amount and date parse like ASCII', () => {
  const c = normalizePaymentClaim(claim({ amount: '۱۵۰۰', dateClaimed: '۲۰۲۶-۱۲-۰۱' }));
  assert.equal(c.amount, 1500);
  assert.equal(c.dateClaimed, '2026-12-01');
});
test('claims: comma-grouped Rs amount parses', () => {
  assert.equal(normalizePaymentClaim(claim({ amount: 'Rs 1,500' })).amount, 1500);
});
test('claims: placeholder id/reference/link refused', () => {
  assert.equal(normalizePaymentClaim(claim({ reference: '—' })), null);
  assert.equal(normalizePaymentClaim(claim({ id: 'null' })), null);
  assert.equal(normalizePaymentClaim(claim({ outcome: 'matched_payment', linkedId: 'N/A' })), null);
});
test('claims: duplicate id dedupes first, summary never double-counts', () => {
  assert.equal(normalizePaymentClaimList([claim(), claim({ amount: 999 })]).length, 1);
  assert.equal(buildClaimSummary([claim(), claim()]).total, 1);
});
test('claims: CSV formula guard and CR normalisation', () => {
  const csv = claimCsv([claim({ customerName: '=2+2', reference: '@SUM(A1)', followUpNote: 'a\rb' })]);
  assert.ok(csv.includes("'=2+2") && csv.includes("'@SUM"));
  assert.ok(!csv.includes('\r') && csv.includes('a b'));
});
test('claims: HTML link escapes once, never double', () => {
  const html = claimHtml([claim({ outcome: 'matched_payment', linkedId: 'PAY<1>' })]);
  assert.ok(html.includes('Linked: PAY&lt;1&gt;'));
  assert.ok(!html.includes('&amp;lt;'));
});
test('claims: channel/outcome case and spacing variants canonicalise', () => {
  const c = normalizePaymentClaim(claim({ channel: 'Bank Transfer', outcome: 'Not Found' }));
  assert.equal(c.channel, 'bank_transfer');
  assert.equal(c.outcome, 'not_found');
  assert.equal(normalizePaymentClaim(claim({ channel: 'Easypaisa' })).channel, 'easypaisa');
});
test('claims: garbage date suffix and sub-paisa amount refused', () => {
  assert.equal(validClaimDate('2026-10-05XYZ'), null);
  assert.equal(normalizePaymentClaim(claim({ amount: 0.001 })), null);
});
test('speed: a method word never maps by first letter', () => {
  assert.equal(methodForSpeedKey('Bank'), null);
  assert.equal(methodForSpeedKey('Wallet'), null);
  assert.equal(methodForSpeedKey(' c '), 'Cash');
});
test('speed: method-to-letter trims and ignores case', () => {
  assert.equal(speedKeyForMethod(' cash '), 'C');
  assert.equal(speedKeyForMethod('EASYPAISA'), 'E');
});
test('speed: Urdu-digit customer number and comma amount resolve', () => {
  assert.equal(resolveSpeedEntryCustomer(speedState, '۱').customer.id, 'a');
  assert.equal(validateSpeedEntryRow(speedState, { customerQuery: '1', amount: '۱,۵۰۰', methodKey: 'C' }).amount, 1500);
});
test('speed: boolean/hex/exponent/sub-paisa amounts refused', () => {
  for (const amount of ['0x10', '1e3', true, '1500.555']) {
    assert.equal(validateSpeedEntryRow(speedState, { customerQuery: '1', amount, methodKey: 'C' }).ok, false);
  }
});
test('speed: same row id twice in a batch records once only', () => {
  let calls = 0;
  const execute = (s) => { calls += 1; return { nextState: s, receipt: {} }; };
  const row = { id: 'r1', customerQuery: '1', amount: '100', methodKey: 'C' };
  const r = submitSpeedEntryBatch(speedState, [row, { ...row }], { execute, month: '2026-12', date: '2026-12-01' });
  assert.equal(calls, 1);
  assert.equal(r.results[1].status, 'error');
  assert.equal(r.results[1].errors[0].code, 'duplicate-row');
});
test('speed: archived holder never blocks the active holder of a number', () => {
  assert.equal(resolveSpeedEntryCustomer(speedState, '2').customer.id, 'b');
});
test('speed: totals skip negative, method-less and prototype rows', () => {
  const r = summarizeSpeedEntryResults([
    { status: 'recorded', amount: -5, method: 'Cash' },
    { status: 'recorded', amount: 100, method: '__proto__' },
    { status: 'recorded', amount: 50, method: 'Cash' }
  ]);
  assert.equal(r.count, 1);
  assert.equal(r.amount, 50);
});
test('split: Urdu/comma leg amounts parse, boolean leg refused', () => {
  const v = validateSplitTender(splitState, spec({ legs: [
    { amount: '۲,۰۰۰', method: 'Cash' },
    { amount: '1,000', method: 'Easypaisa', transactionId: 'EP1' }
  ] }), NOW);
  assert.equal(v.totalAmount, 3000);
  assert.throws(() => validateSplitTender(splitState, spec({ legs: [
    { amount: true, method: 'Cash' },
    { amount: 1000, method: 'Easypaisa', transactionId: 'EP1' }
  ] }), NOW), /Leg 1: enter a valid amount/);
});
test('split: method case canonicalises to the recorded string', () => {
  const v = validateSplitTender(splitState, spec({ legs: [
    { amount: 2000, method: 'cash' },
    { amount: 1000, method: 'EASYPAISA', transactionId: 'EP1' }
  ] }), NOW);
  assert.equal(v.legs[0].method, 'Cash');
  assert.equal(v.legs[1].method, 'Easypaisa');
});
test('split: placeholder TID/group/leg never count as proof', () => {
  assert.throws(() => validateSplitTender(splitState, spec({ strictDigitalReference: true, legs: [
    { amount: 2000, method: 'Cash' },
    { amount: 1000, method: 'Easypaisa', transactionId: '—' }
  ] }), NOW), /Transaction ID/);
  assert.equal(splitTenderOf({ splitGroupId: 'null', splitLeg: 1 }), null);
  assert.equal(splitTenderOf({ splitGroupId: 'split-x', splitLeg: true }), null);
});
test('split: customer id trims, Urdu month/date fold', () => {
  const v = validateSplitTender(splitState, spec({ customerId: ' a ', month: '۲۰۲۶-۱۲', date: '۲۰۲۶-۱۲-۱۹' }), NOW);
  assert.equal(v.customerId, 'a');
  assert.equal(v.month, '2026-12');
  assert.equal(v.date, '2026-12-19');
});
test('split: duplicated leg stamp dedupes on the combined receipt', () => {
  assert.equal(splitPaymentsOf(splitState, 'a', 'split-x').length, 2);
});
