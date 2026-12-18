import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validClearanceDate,
  normalizeClearance,
  normalizeClearanceList,
  findClearance,
  markCleared,
  markBounced,
  clearanceHtml,
  clearanceCsv,
} from '../payment-clearance.js';
import {
  normalizePaymentFailure,
  normalizePaymentFailureList,
  paymentFailureCountsForCustomer,
  paymentFailureText,
  paymentFailureCsv,
} from '../payment-failure.js';
import {
  formatSuspensePKR,
  buildSuspenseFields,
  sanitizeSuspensePayments,
  deleteSuspensePayment,
  suggestSuspenseMatches,
  claimSuspensePayment,
  buildSuspenseReceipt,
} from '../suspense-payments.js';

// Quick Collect atki-payment batch: cheque/transfer clearance, wallet
// failure notes and the be-naami suspense register. Pattern-fake
// fixtures only. Each test pins one numbered fix from the batch.

const pend = (o = {}) => ({
  id: 'C1', paymentId: 'P1', customer: 'Customer One', billId: 'B1',
  method: 'cheque', status: 'pending', dateRecorded: '2026-11-01', ...o,
});
const failA = (o = {}) => ({
  id: 'PF-1', customer: 'Customer One', channel: 'Easypaisa',
  date: '2026-11-04', amountAttempted: 1500,
  reason: 'Insufficient balance', reference: 'TXN-101', ...o,
});
const susp = (o = {}) => ({
  suspenseId: 'SUS-101', amount: 3000, wallet: 'Easypaisa',
  senderName: 'Sender One', senderMobile: '03009998887',
  tid: 'TXN9001', date: '2026-11-04', claimed: false, ...o,
});

test('1 clearance method/status variants canonicalise, wallet methods still refused', () => {
  assert.equal(normalizeClearance(pend({ method: ' Cheque ' })).method, 'cheque');
  assert.equal(normalizeClearance(pend({ method: 'BANK TRANSFER' })).method, 'bank_transfer');
  assert.equal(normalizeClearance(pend({ method: 'bank-transfer', status: ' Pending ' })).status, 'pending');
  assert.equal(normalizeClearance(pend({ method: 'JazzCash' })), null);
});

test('2 a clearance decision dated before recording is refused everywhere', () => {
  assert.equal(normalizeClearance(pend({ status: 'cleared', decisionDate: '2026-10-31' })), null);
  assert.equal(markCleared([pend()], 'P1', '2026-10-31')[0].status, 'pending');
  assert.equal(markBounced([pend()], 'P1', '2026-10-31', 'Returned')[0].status, 'pending');
  assert.equal(markCleared([pend()], 'P1', '2026-11-01')[0].status, 'cleared');
});

test('3 clearance dates read Urdu and fullwidth digits as the same date', () => {
  assert.equal(validClearanceDate('۲۰۲۶-۱۱-۰۴'), '2026-11-04');
  assert.equal(validClearanceDate('２０２６-１１-０４'), '2026-11-04');
  assert.equal(validClearanceDate(' 2026-11-04\u200b '), '2026-11-04');
  assert.equal(validClearanceDate('2026-02-30'), null);
});

test('4 clearance HTML renders damaged rows as nothing, quotes escaped', () => {
  assert.equal(clearanceHtml(null), '');
  assert.equal(clearanceHtml(pend({ method: 'cash' })), '');
  assert.ok(clearanceHtml(pend({ customer: "A'b" })).includes('A&#39;b'));
});

test('5 clearance CSV quotes spreadsheet formulas off', () => {
  const csv = clearanceCsv([pend({
    customer: '=2+5', note: '@cmd', status: 'bounced', decisionDate: '2026-11-05',
  })]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'@cmd"));
  assert.ok(!csv.includes(',=2+5'));
});

test('6 clearance find trims the id and one payment keeps one record in a damaged list', () => {
  assert.equal(findClearance([pend()], ' C1 ').id, 'C1');
  assert.equal(normalizeClearanceList([
    pend(),
    pend({ id: 'C2', status: 'cleared', decisionDate: '2026-11-05' }),
  ]).length, 1);
});

test('7 a throwing clearance row drops alone and recordedDate is a real fallback', () => {
  const bad = pend({ id: 'C9', paymentId: 'P9' });
  Object.defineProperty(bad, 'customer', { get() { throw new Error('x'); } });
  assert.deepEqual(normalizeClearanceList([bad, pend()]).map((r) => r.id), ['C1']);
  assert.equal(
    normalizeClearance(pend({ dateRecorded: 'bad', recordedDate: '2026-11-02' })).dateRecorded,
    '2026-11-02',
  );
});

test('8 failure amount is strict rupees: Urdu/grouped digits in, tricks out', () => {
  for (const a of [true, '0x5DC', '1.5e3', [1500], { valueOf: () => 1500 }, '1_500']) {
    assert.equal(normalizePaymentFailure(failA({ amountAttempted: a })), null);
  }
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '۱٬۵۰۰' })).amountAttempted, 1500);
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: '1,500.50' })).amountAttempted, 1500.5);
});

test('9 failure date reads Urdu digits and the amount is exact to the paisa', () => {
  assert.equal(normalizePaymentFailure(failA({ date: '۲۰۲۶-۱۱-۰۴' })).date, '2026-11-04');
  assert.equal(normalizePaymentFailure(failA({ amountAttempted: 1500.456 })).amountAttempted, 1500.46);
  assert.equal(normalizePaymentFailure(failA({ date: '2026-02-30' })), null);
});

test('10 failure non-string fields are damaged data, never [object Object]', () => {
  assert.equal(normalizePaymentFailure(failA({ customer: {} })), null);
  assert.equal(normalizePaymentFailure(failA({ customer: ['A'] })), null);
  const bad = failA({ id: 'PF-9' });
  Object.defineProperty(bad, 'customer', { get() { throw new Error('x'); } });
  assert.deepEqual(normalizePaymentFailureList([bad, failA()]).map((r) => r.id), ['PF-1']);
});

test('11 failure CSV quotes spreadsheet formulas off', () => {
  const csv = paymentFailureCsv([failA({ customer: '=2+5', reason: '+cmd', reference: '@x' })]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes("'+cmd"));
  assert.ok(csv.includes("'@x"));
});

test('12 failure text cannot forge lines and a dots-only reason falls back', () => {
  const text = paymentFailureText(failA({
    customer: 'A\nFake\u202e', reason: 'Line\nFake', reference: 'R\nFake',
  }));
  assert.ok(!/\n|\u202e/.test(text));
  assert.ok(paymentFailureText(failA({ reason: '...' })).includes('No reason noted.'));
});

test('13 failure channel counts merge case variants under the first casing', () => {
  const counts = paymentFailureCountsForCustomer([
    failA(),
    failA({ id: 'PF-2', channel: 'easypaisa' }),
    failA({ id: 'PF-3', channel: 'JazzCash' }),
  ], 'Customer One');
  assert.deepEqual(counts, { total: 3, byChannel: { Easypaisa: 2, JazzCash: 1 } });
});

test('14 suspense amount is strict rupees in the form and in sanitize', () => {
  for (const a of ['0xBB8', true, [3000], { valueOf: () => 3000 }]) {
    assert.throws(
      () => buildSuspenseFields({ amount: a, wallet: 'Easypaisa', date: '2026-11-04' }),
      /Amount is required/,
    );
  }
  assert.equal(buildSuspenseFields({ amount: '۳٬۰۰۰', wallet: 'Easypaisa', date: '2026-11-04' }).amount, 3000);
  assert.equal(buildSuspenseFields({ amount: '3,000.50', wallet: 'Easypaisa', date: '2026-11-04' }).amount, 3000.5);
  assert.equal(sanitizeSuspensePayments([susp({ amount: '0xBB8' })]).length, 0);
});

test('15 suspense wallet separators are spelling, not a different wallet', () => {
  assert.equal(buildSuspenseFields({ amount: 100, wallet: 'easy-paisa', date: '2026-11-04' }).wallet, 'Easypaisa');
  assert.equal(buildSuspenseFields({ amount: 100, wallet: 'JAZZ_CASH', date: '2026-11-04' }).wallet, 'JazzCash');
  assert.equal(buildSuspenseFields({ amount: 100, wallet: 'bank_transfer', date: '2026-11-04' }).wallet, 'Bank Transfer');
  assert.throws(
    () => buildSuspenseFields({ amount: 100, wallet: 'Cash', date: '2026-11-04' }),
    /Wallet is required/,
  );
});

test('16 sanitize keeps one row per suspense id and per TID, empty TIDs never collide', () => {
  assert.equal(sanitizeSuspensePayments([susp(), susp({ amount: 500, tid: 'OTHER' })]).length, 1);
  assert.equal(sanitizeSuspensePayments([susp(), susp({ suspenseId: 'SUS-102', tid: 'txn-9001' })]).length, 1);
  assert.equal(sanitizeSuspensePayments([
    susp({ tid: '' }),
    susp({ suspenseId: 'SUS-102', tid: '' }),
  ]).length, 2);
});

test('17 suspense PKR formatting guards damaged figures and reads Urdu digits', () => {
  assert.equal(formatSuspensePKR(Infinity), 'Rs. 0');
  assert.equal(formatSuspensePKR(-500), 'Rs. 0');
  assert.equal(formatSuspensePKR('۳٬۰۰۰'), 'Rs. 3,000');
  assert.equal(formatSuspensePKR(1500.5), 'Rs. 1,500.50');
});

test('18 a suspense claim refuses a garbage month or impossible date before recording', () => {
  let called = 0;
  const state = { customers: [{ id: 'a', name: 'Customer One' }] };
  const execute = () => { called += 1; return { nextState: state, receipt: null }; };
  assert.throws(
    () => claimSuspensePayment(state, [susp()], 'SUS-101', {
      customerId: 'a', month: 'garbage', date: '2026-11-04', execute,
    }),
    /Billing month/,
  );
  assert.throws(
    () => claimSuspensePayment(state, [susp()], 'SUS-101', {
      customerId: 'a', month: '2026-11', date: '2026-02-30', execute,
    }),
    /calendar date/,
  );
  assert.equal(called, 0);
});

test('19 a suspense receipt cannot forge lines through name, TID or month', () => {
  const receipt = buildSuspenseReceipt({
    entry: susp({ tid: 'T\nFake\u202e' }),
    customerName: 'A\nFake\u202e',
    customerNumber: 1,
    month: '2026-11\nFake',
    receiptNumber: '',
    receiptSequence: null,
  });
  assert.ok(!/\u202e/.test(receipt.text + receipt.whatsappText));
  assert.ok(!receipt.text.includes('\nFake'));
  assert.ok(receipt.text.includes('Rs. 3,000'));
});

test('20 suggestions name a real customer once and delete trims the id', () => {
  const customers = [
    { name: 'No Id', phone: '03009998887' },
    { id: 'a', customerNumber: 1, name: 'Customer One', phone: '03009998887' },
    { id: 'a', customerNumber: 1, name: 'Customer One', phone: '03009998887' },
  ];
  const suggestions = suggestSuspenseMatches(susp(), customers, () => Infinity);
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].customerId, 'a');
  assert.equal(suggestions[0].pendingBalanceCents, null);
  assert.equal(deleteSuspensePayment([susp()], ' SUS-101 ').length, 0);
});
