// Quick Collect receipt-lookup re-audit: finder / number search /
// VER verifier. Pattern-fake dummy data only; no stored receipt
// number, schema or counter is changed by any fix pinned here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeReceiptFinderQuery, receiptFinderMatches, findReceipts, customerPaymentHistory,
} from '../receipt-finder.js';
import {
  normalizeReceiptNumber, receiptNumberOfRow, findTransactionByReceiptNumber,
  formatReceiptSearchAmount, receiptNumberSearchLineText,
} from '../receipt-number-search.js';
import {
  normalizeVerificationCode, formatVerificationCode, receiptVerificationInputs,
  receiptVerificationCode, receiptCodeForReceipt, receiptRefForPayment, lookupReceiptVerification,
} from '../receipt-verifier.js';

const E = {
  customerName: 'Customer A', paidBy: '', customerNumber: 25, customerId: 'cust-25',
  customerPhone: '0301-2345678', receiptNumber: 'RCPT-25-202611-01',
  date: '2026-11-10', recordedAt: '10:00',
};

test('finder: one emoji / invisible-only query stays inactive, cap keeps whole characters', () => {
  assert.equal(normalizeReceiptFinderQuery('\u{1F600}').active, false);
  assert.equal(normalizeReceiptFinderQuery('\u200b\u200b').active, false);
  assert.equal(normalizeReceiptFinderQuery('\u202e\u202e').active, false);
  const q = normalizeReceiptFinderQuery(`${'a'.repeat(119)}\u{1F600}b`).query;
  assert.ok([...q].length <= 120);
  assert.ok(!/[\uD800-\uDBFF]$/.test(q));
});
test('finder: bidi/invisible marks in a stored name fold for matching', () => {
  assert.ok(receiptFinderMatches({ ...E, customerName: 'Ali\u202e Raza\u034f\ufe0f' }, 'Ali Raza'));
  assert.ok(receiptFinderMatches({ ...E, customerName: 'Ali\u2066Raza' }, 'aliraza'));
});
test('finder: an impossible clock never outranks a real same-day stamp', () => {
  const r = findReceipts([
    { ...E, paymentId: 'bad', recordedAt: '99:99' },
    { ...E, paymentId: 'iso-bad', recordedAt: '2026-11-10T99:99:00Z' },
    { ...E, paymentId: 'real', recordedAt: '09:00' },
  ], '');
  assert.equal(r.rows[0].paymentId, 'real');
});
test('finder: +92 / 0092 phone finds the stored local number and back', () => {
  assert.ok(receiptFinderMatches(E, '+92 301 2345678'));
  assert.ok(receiptFinderMatches(E, '00923012345678'));
  assert.ok(receiptFinderMatches({ ...E, customerPhone: '+92-301-2345678' }, '03012345678'));
});
test('finder history: voidedAt false-spellings are not voided', () => {
  const h = customerPaymentHistory({ bills: [{ month: '2026-11', dueAmount: 1000, payments: [
    { id: 'a', date: '2026-11-01', amount: 100, voidedAt: 'false' },
    { id: 'b', date: '2026-11-02', amount: 200, voidedAt: '0' },
    { id: 'c', date: '2026-11-03', amount: 400, voidedAt: '2026-11-04' },
  ] }] });
  assert.equal(h[0].paidTotal, 300);
  assert.equal(h[0].payments.find((p) => p.id === 'c').voided, true);
});
test('finder history: a negative payment/bill figure never reduces the paid total', () => {
  const h = customerPaymentHistory({ bills: [{ month: '2026-11', dueAmount: -1000, payments: [
    { id: 'a', date: '2026-11-01', amount: -500 },
    { id: 'b', date: '2026-11-02', amount: 300 },
  ] }] });
  assert.equal(h[0].paidTotal, 300);
  assert.equal(h[0].billAmount, null);
  assert.equal(h[0].payments.find((p) => p.id === 'a').amount, 0);
});
test('finder history: placeholder method/status read as none, cents are whole', () => {
  const h = customerPaymentHistory(
    { bills: [{ month: '2026-11', dueAmount: 1000, payments: [{ id: 'a', date: '2026-11-01', amount: 100, method: 'N/A' }] }] },
    { statusForBill: () => ({ status: 'null', balanceDueCents: 1050.6 }) },
  );
  assert.equal(h[0].payments[0].method, null);
  assert.equal(h[0].status, null);
  assert.equal(h[0].balanceDueCents, 1051);
});
test('finder: slash/dot dates sort and read as the same day', () => {
  const r = findReceipts([
    { ...E, paymentId: 'old', date: '2026-11-09' },
    { ...E, paymentId: 'new', date: '2026/11/10' },
  ], '');
  assert.equal(r.rows[0].paymentId, 'new');
  const h = customerPaymentHistory({ bills: [{ month: '2026-11', dueAmount: 100, payments: [{ id: 'a', date: '2026.11.05', amount: 100 }] }] });
  assert.equal(h[0].payments[0].date, '2026-11-05');
});

test('number: doubled hash/hyphen reads as the printed number, hashes alone ask', () => {
  assert.equal(normalizeReceiptNumber('##276'), '#276');
  assert.equal(normalizeReceiptNumber('##'), '');
  assert.equal(normalizeReceiptNumber('REC--1'), 'REC-1');
  assert.equal(receiptNumberSearchLineText('##', null), 'Type a receipt number.');
});
test('number: a placeholder stored number falls through to permanent/derived', () => {
  assert.equal(receiptNumberOfRow({ receiptNumber: 'null', permanentReceiptNumber: 'REC-2' }), 'REC-2');
  assert.equal(receiptNumberOfRow({ receiptNumber: 'N/A', permanentReceiptNumber: '-' }, () => 'REC-3'), 'REC-3');
  assert.equal(receiptNumberOfRow({ receiptNumber: '-' }, () => 'unknown'), '');
});
test('number: sequence plus/decimal/BigInt shapes find the same receipt', () => {
  const a = { receiptSequence: '+276' };
  const b = { receiptSequence: '276.0' };
  const c = { receiptSequence: 276n };
  assert.equal(findTransactionByReceiptNumber([a], '+276'), a);
  assert.equal(findTransactionByReceiptNumber([b], '276'), b);
  assert.equal(findTransactionByReceiptNumber([c], '#0276'), c);
});
test('number: a negative amount prints Not set, -0 prints PKR 0', () => {
  assert.equal(formatReceiptSearchAmount(-500), 'Not set');
  assert.equal(formatReceiptSearchAmount('-500'), 'Not set');
  assert.equal(formatReceiptSearchAmount(-0), 'PKR 0');
});
test('number: found line refuses impossible date, placeholders and false void', () => {
  const line = receiptNumberSearchLineText('REC-1', {
    receiptNumber: 'REC-1', customerNumber: 25, customerName: 'null',
    amount: 100, date: '2026-99-99', method: 'N/A', voidedAt: 'false',
  });
  assert.ok(line.includes('Customer') && line.includes('no date') && line.includes('no method'));
  assert.ok(!line.includes('VOID'));
  const slash = receiptNumberSearchLineText('REC-1', {
    receiptNumber: 'REC-1', customerNumber: 25, customerName: 'Customer A',
    amount: 100, date: '2026/11/10', method: 'Cash',
  });
  assert.ok(slash.includes('2026-11-10'));
});
test('number: bidi marks cannot forge the found line or the typed number', () => {
  const line = receiptNumberSearchLineText('REC-1', {
    receiptNumber: 'REC-1', customerNumber: 25, customerName: 'Ali\u202eVOID',
    amount: 100, date: '2026-11-10', method: 'Cash',
  });
  assert.ok(!line.includes('\u202e'));
  assert.equal(normalizeReceiptNumber('REC\u202e-1'), 'REC-1');
});

test('verifier: a hand-copied U folds to V (Crockford decoding)', () => {
  assert.equal(normalizeVerificationCode('AB3F-9U'), 'AB3F9V');
  assert.equal(formatVerificationCode('ab3f9u'), 'AB3F-9V');
});
test('verifier: zero/placeholder customer id agrees in every shape, bracket/plus reads', () => {
  assert.equal(receiptVerificationInputs({ customerId: '0' }).customerId, '');
  assert.equal(receiptVerificationInputs({ customerId: 0 }).customerId, '');
  assert.equal(receiptVerificationInputs({ customerId: 'null' }).customerId, '');
  assert.equal(receiptVerificationInputs({ customerId: '(42)' }).customerId, '42');
  assert.equal(receiptVerificationInputs({ customerId: '+42' }).customerId, '42');
});
test('verifier: a sub-cent amount is damaged, lakh grouping reads', () => {
  assert.equal(receiptVerificationInputs({ amountPaid: 10.001 }).amountCents, '');
  assert.equal(receiptVerificationInputs({ amountPaid: '10.005' }).amountCents, '');
  assert.equal(receiptVerificationInputs({ amountPaid: 10.5 }).amountCents, '1050');
  assert.equal(receiptVerificationInputs({ amountPaid: '1,50,000' }).amountCents, '15000000');
});
test('verifier: long refs differing past character 64 keep separate identities', () => {
  const a = `${'R'.repeat(64)}A`;
  const b = `${'R'.repeat(64)}B`;
  assert.notEqual(receiptVerificationInputs({ receiptId: a }).receiptId, receiptVerificationInputs({ receiptId: b }).receiptId);
});
test('verifier: a placeholder stored ref falls through to permanent/derived', () => {
  assert.equal(receiptRefForPayment({ customerNumber: 42 }, { month: '2026-01' },
    { receiptNumber: 'null', permanentReceiptNumber: 'REC-2', date: '2026-01-05', id: 'p1' }), 'REC-2');
  assert.equal(receiptRefForPayment({ customerNumber: 42 }, { month: '2026-01' },
    { receiptNumber: 'N/A', date: '2026-01-05', id: 'p1' }, () => 'REC-3'), 'REC-3');
  assert.equal(
    receiptCodeForReceipt({ receiptNumber: 'null', permanentReceiptNumber: 'REC-2', customerId: '42', paidAmount: 100, paymentDate: '2026-01-05' }),
    receiptVerificationCode({ receiptId: 'REC-2', customerId: '42', amountPaid: 100, date: '2026-01-05' }),
  );
});
test('verifier: lookup facts refuse placeholders/impossible month, slash date reads', () => {
  const customers = [{ id: 'c1', customerNumber: '42', name: 'null', bills: [{ month: '2026-99', payments: [
    { id: 'p1', amount: 100, date: '2026/01/05', method: 'N/A', receiptNumber: 'REC-1' },
  ] }] }];
  const r = lookupReceiptVerification(customers, 'REC-1');
  assert.equal(r.status, 'verified');
  assert.equal(r.customerName, '');
  assert.equal(r.method, '');
  assert.equal(r.billMonth, '');
  assert.equal(r.paymentDate, '2026-01-05');
});
