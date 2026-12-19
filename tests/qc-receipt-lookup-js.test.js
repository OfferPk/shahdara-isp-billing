// Quick Collect receipt-lookup JS batch: the recent-receipts finder,
// the receipt-number search and the VER-code lookup read the same
// receipt whichever keyboard typed it, and damaged ledger shapes
// never crash the search or forge a line. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeReceiptNumber,
  receiptNumberOfRow,
  findTransactionByReceiptNumber,
  formatReceiptSearchAmount,
  receiptNumberSearchLineText,
  receiptNumberSearchRowMarkup,
} from '../receipt-number-search.js';
import {
  normalizeReceiptFinderQuery,
  receiptFinderMatches,
  findReceipts,
  customerPaymentHistory,
} from '../receipt-finder.js';
import {
  receiptVerificationCode,
  receiptVerificationInputs,
  normalizeVerificationCode,
  formatVerificationCode,
  verifyReceiptCode,
  receiptCodeForReceipt,
  receiptRefForPayment,
  lookupReceiptVerification,
} from '../receipt-verifier.js';

// ---- receipt-number search ----
test('number search: Urdu/Arabic digits and invisible paste marks fold', () => {
  assert.equal(normalizeReceiptNumber('۲۷۶'), '276');
  assert.equal(normalizeReceiptNumber('٢٧٦'), '276');
  assert.equal(normalizeReceiptNumber('REC-۲۷۶'), 'REC-276');
  assert.equal(normalizeReceiptNumber('REC\u200d-276'), 'REC-276');
  assert.equal(normalizeReceiptNumber('\ufeffREC\u00ad276'), 'REC276');
});

test('number search: damaged query/stored shapes never become a ref', () => {
  assert.equal(normalizeReceiptNumber({}), '');
  assert.equal(normalizeReceiptNumber(['276']), '');
  assert.equal(normalizeReceiptNumber(true), '');
  assert.equal(normalizeReceiptNumber(Symbol('x')), '');
  assert.equal(normalizeReceiptNumber(Object.create(null)), '');
  assert.equal(normalizeReceiptNumber(123), '123');
  assert.equal(receiptNumberOfRow({ receiptNumber: ['REC-1'], permanentReceiptNumber: 'REC-2' }), 'REC-2');
  assert.equal(receiptNumberOfRow({ receiptNumber: {}, permanentReceiptNumber: true }), '');
  assert.equal(receiptNumberOfRow({ receiptNumber: 12345 }), '12345');
});

test('number search: a throwing row is skipped, a string sequence still finds', () => {
  const bad = {};
  Object.defineProperty(bad, 'receiptSequence', { get() { throw new Error('x'); } });
  Object.defineProperty(bad, 'receiptNumber', { get() { throw new Error('x'); } });
  const good = { receiptNumber: 'REC-9' };
  assert.equal(findTransactionByReceiptNumber([bad, good], 'REC-9'), good);
  const sequenced = { receiptSequence: '276', receiptNumber: 'REC-1' };
  assert.equal(findTransactionByReceiptNumber([sequenced], '۲۷۶'), sequenced);
  assert.equal(findTransactionByReceiptNumber([{ receiptSequence: 276.5 }], '276'), null);
  assert.equal(findTransactionByReceiptNumber([{ receiptSequence: -3 }], '3'), null);
});

test('number search: amount prints only a plain figure', () => {
  assert.equal(formatReceiptSearchAmount('1,500'), 'PKR 1,500');
  assert.equal(formatReceiptSearchAmount('۱۵۰۰'), 'PKR 1,500');
  assert.equal(formatReceiptSearchAmount('1500abc'), 'Not set');
  assert.equal(formatReceiptSearchAmount('0x10'), 'Not set');
  assert.equal(formatReceiptSearchAmount([1500]), 'Not set');
  assert.equal(formatReceiptSearchAmount('1e3'), 'Not set');
  assert.equal(formatReceiptSearchAmount(1500.5), 'PKR 1,500.5');
});

test('number search: found line cannot be forged; voidedAt flags VOID', () => {
  const line = receiptNumberSearchLineText('REC-1', {
    receiptNumber: 'REC-1', customerNumber: {}, customerName: 'Ali\nVOID PKR 0',
    amount: 100, date: {}, method: ['Cash'], voidedAt: '2026-01-01',
  });
  assert.ok(!line.includes('\n'), line);
  assert.ok(line.includes('#?'), line);
  assert.ok(line.includes('no date'), line);
  assert.ok(line.includes('no method'), line);
  assert.ok(line.endsWith('· VOID'), line);
  const markup = receiptNumberSearchRowMarkup({ receiptNumber: `REC\n-1${'X'.repeat(100)}` });
  assert.ok(!markup.includes('\n') && markup.length < 90, markup);
});

// ---- recent-receipts finder ----
const ENTRY = {
  customerName: 'Customer A', paidBy: '', customerNumber: 25, customerId: 'cust-25',
  customerPhone: '0301-2345678', receiptNumber: 'RCPT-25-202611-01',
  date: '2026-11-10', recordedAt: '10:00',
};

test('finder: Urdu-digit query and Arabic letter spellings match', () => {
  assert.ok(receiptFinderMatches(ENTRY, '۲۵'));
  assert.ok(receiptFinderMatches(ENTRY, '۵۶۷۸'));
  assert.ok(receiptFinderMatches({ ...ENTRY, customerName: 'علی رضا' }, 'علي‌رضا'));
  assert.ok(receiptFinderMatches({ ...ENTRY, customerName: 'احمد كريم' }, 'احمد کریم'));
});

test('finder: query sanitises controls, caps length, reads a numeric query', () => {
  assert.deepEqual(normalizeReceiptFinderQuery('  Al\u0007i  '), { query: 'Ali', active: true });
  assert.deepEqual(normalizeReceiptFinderQuery(25), { query: '25', active: true });
  assert.ok(normalizeReceiptFinderQuery('x'.repeat(500)).query.length <= 120);
});

test('finder: limits sanitise and damaged entries/dates never lead', () => {
  const rows = [1, 2, 3].map((i) => ({ ...ENTRY, paymentId: `p${i}`, date: `2026-11-1${i}` }));
  assert.equal(findReceipts(rows, '', { recentLimit: -1 }).rows.length, 3);
  assert.equal(findReceipts(rows, '', { recentLimit: NaN }).rows.length, 3);
  assert.equal(findReceipts(rows, 'Customer', { searchLimit: 0 }).rows.length, 3);
  assert.equal(findReceipts(rows, 'Customer', { searchLimit: 2.9 }).rows.length, 2);
  const mixed = [
    { ...ENTRY, paymentId: 'bad', date: '2026-99-99', recordedAt: '99:99' },
    { ...ENTRY, paymentId: 'real', date: '2026-11-10', recordedAt: '09:00' },
    null, 'junk',
    { ...ENTRY, paymentId: 'epoch', date: '2026-11-10', recordedAt: Date.parse('2026-11-10T12:00:00Z') },
  ];
  const recent = findReceipts(mixed, '');
  assert.equal(recent.rows.length, 3);
  assert.equal(recent.rows[0].paymentId, 'epoch');
  assert.equal(recent.rows[recent.rows.length - 1].paymentId, 'bad');
});

test('finder: customer number is exact; a throwing field does not crash', () => {
  const other = { ...ENTRY, customerNumber: 125, customerId: 'cust-125', customerPhone: '0300-1112222', receiptNumber: 'RCPT-99-202611-01' };
  assert.equal(receiptFinderMatches(other, '25'), false);
  assert.equal(receiptFinderMatches(ENTRY, '25'), true);
  assert.equal(receiptFinderMatches(ENTRY, '#25'), true);
  assert.equal(receiptFinderMatches(ENTRY, 'cust-25'), true);
  const throwing = { ...ENTRY };
  Object.defineProperty(throwing, 'customerName', { get() { throw new Error('x'); } });
  assert.equal(receiptFinderMatches(throwing, '5678'), true);
});

test('finder history: damaged months/figures merge and total in exact cents', () => {
  const customer = { bills: [
    { month: '2026-13', dueAmount: 1000, payments: [{ id: 'x', date: '2026-11-01', amount: 100 }] },
    { month: 'garbage', dueAmount: 1000, payments: [] },
    { month: '2026-11', dueAmount: true, payments: [
      { id: 'a', date: '2026-11-10', amount: '1,500' },
      { id: 'b', date: 'bad', amount: [500] },
      { id: 'c', date: '2026-11-11', amount: 200.2, voided: 'false' },
      null,
      { id: 'd', date: '2026-11-12', amount: 100.1 },
    ] },
    { month: '2026-11', dueAmount: '2,000', payments: [{ id: 'e', date: '2026-11-13', amount: '۳۰۰' }] },
  ] };
  const rows = customerPaymentHistory(customer, {
    statusForBill: () => { throw new Error('x'); },
    missingMonthDue: { month: '2026-12', amountCents: '100000', price: {} },
  });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].month, '2026-11');
  assert.equal(rows[1].paidTotal, 2100.3);
  assert.equal(rows[1].billAmount, 2000);
  assert.equal(rows[1].status, null);
  assert.equal(rows[1].payments[rows[1].payments.length - 1].date, null);
  assert.equal(rows[0].missingBill, true);
  assert.equal(rows[0].balanceDueCents, 100000);
  assert.equal(rows[0].billAmount, null);
});

// ---- VER-code verification ----
const PIN = { receiptId: 'REC-2601-0042-1001', customerId: '42', amountPaid: 3000, date: '2026-01-05' };
const CODE = receiptVerificationCode(PIN);

test('verifier: the whole stamp, Urdu digits and null inputs read safely', () => {
  assert.equal(formatVerificationCode(`VER: ${CODE}`), CODE);
  assert.equal(formatVerificationCode(`ver ${CODE.replace('-', '').toLowerCase()}`), CODE);
  assert.equal(normalizeVerificationCode(CODE.replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])), CODE.replace('-', ''));
  assert.equal(typeof receiptVerificationCode(null), 'string');
  assert.equal(verifyReceiptCode(receiptVerificationCode(null), null), true);
  assert.equal(receiptVerificationInputs(null).receiptId, '');
});

test('verifier: canonical facts agree across shapes, damaged figures do not', () => {
  assert.equal(receiptVerificationCode({ ...PIN, amountPaid: '3,000' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, amountPaid: '۳۰۰۰' }), CODE);
  assert.notEqual(receiptVerificationCode({ ...PIN, amountPaid: true }), receiptVerificationCode({ ...PIN, amountPaid: 1 }));
  assert.notEqual(receiptVerificationCode({ ...PIN, amountPaid: [3000] }), CODE);
  assert.notEqual(receiptVerificationCode({ ...PIN, amountPaid: '0xBB8' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, amountPaid: -3000 }), receiptVerificationCode({ ...PIN, amountPaid: 'abc' }));
  assert.equal(receiptVerificationCode({ ...PIN, customerId: '042' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, customerId: 42 }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, customerId: '۴۲' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, receiptId: 'rec-2601-0042-1001' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, receiptId: 'REC -2601-0042-1001' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, date: '۲۰۲۶-۰۱-۰۵' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, date: '2026-01-05T10:00:00.000Z' }), CODE);
  assert.equal(receiptVerificationCode({ ...PIN, date: '2026-02-30' }), receiptVerificationCode({ ...PIN, date: '' }));
});

test('verifier: lookup skips damaged rows and returns unforgeable facts', () => {
  const bad = {};
  Object.defineProperty(bad, 'bills', { get() { throw new Error('x'); } });
  const customer = {
    id: 'c1', customerNumber: '42', name: 'Ali\nVOID',
    bills: [{ month: '2026-01', payments: [{ id: 'p1', amount: [3000], date: '2026-01-05', method: {}, receiptNumber: 'REC-2601-0042-1001' }] }],
  };
  const result = lookupReceiptVerification([bad, customer], 'rec -2601-0042-1001');
  assert.equal(result.status, 'verified');
  assert.equal(result.amountPaid, null);
  assert.ok(!result.customerName.includes('\n'));
  assert.equal(result.method, '');
  assert.equal(lookupReceiptVerification([], Object.create(null)).status, 'invalid');
  assert.equal(lookupReceiptVerification([], Symbol('x')).status, 'invalid');
  assert.equal(lookupReceiptVerification([], 'x'.repeat(500)).status, 'not_found');
});

test('verifier: a damaged stored ref falls through to the derived ref', () => {
  assert.equal(
    receiptRefForPayment({ customerNumber: 42 }, { month: '2026-01' },
      { receiptNumber: ['REC-1'], permanentReceiptNumber: {}, date: '2026-01-05', id: 'p1' },
      () => 'REC-DERIVED'),
    'REC-DERIVED',
  );
  assert.equal(
    receiptCodeForReceipt({ receiptNumber: 'REC-1', customerId: '42', paidAmount: true, paymentDate: '2026-01-05' }),
    receiptVerificationCode({ receiptId: 'REC-1', customerId: '42', amountPaid: 'abc', date: '2026-01-05' }),
  );
});
