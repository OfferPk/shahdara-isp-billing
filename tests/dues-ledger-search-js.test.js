import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLiveLedgerSearch, liveLedgerSearchMatches, ledgerLiveSearchSummary,
} from '../ledger-live-search.js';
import {
  normalizeLedgerReferenceSearch, ledgerReferenceSearchMatches, ledgerReferenceSearchSummary,
} from '../ledger-reference-search.js';
import { unifiedLedgerSearchMatches, searchLedgerUnified } from '../ledger-unified-search.js';

// Dues ledger search batch: damaged/imported shapes must not hide a
// payment, invent one, or break the search. Fixtures are invented
// and pattern-fake only (seed ids, 03012345678-family phones).
const row = {
  paymentId: 'seed-17-01', customerNumber: 102, customerName: 'Raja Ahmed',
  customerPhone: '03012345678', paidBy: 'Raja Ahmed', amount: 1500,
  transactionId: 'TRF20261101AB',
};
const other = { ...row, customerName: 'Zed Q', paidBy: 'Zed Q', customerPhone: '03099998888', customerNumber: 777 };

test('1 urdu/arabic digit query folds (amount, phone, customer number)', () => {
  assert.equal(liveLedgerSearchMatches(row, '۱۵۰۰'), true);
  assert.equal(liveLedgerSearchMatches(row, '٥٦٧٨'), true);
  assert.equal(liveLedgerSearchMatches(row, '۱۰۲'), true);
});
test('2 stored urdu digits fold (phone, amount, customer number)', () => {
  assert.equal(liveLedgerSearchMatches({ ...row, customerPhone: '۰۳۰۱۲۳۴۵۶۷۸' }, '5678'), true);
  assert.equal(liveLedgerSearchMatches({ ...row, amount: '۱۵۰۰' }, '1500'), true);
  assert.equal(liveLedgerSearchMatches({ ...row, customerNumber: '۱۰۲' }, '102'), true);
});
test('3 blank/null amount is missing, never a fake PKR 0; measured zero still matches', () => {
  assert.equal(liveLedgerSearchMatches({ ...other, amount: '' }, 'pkr 0'), false);
  assert.equal(liveLedgerSearchMatches({ ...other, amount: null }, 'pkr 0'), false);
  assert.equal(liveLedgerSearchMatches({ ...row, amount: 0 }, 'pkr 0'), true);
});
test('4 boolean/array amount never matches and never sums', () => {
  assert.equal(liveLedgerSearchMatches({ ...other, amount: true }, 'true'), false);
  assert.equal(liveLedgerSearchMatches({ ...other, amount: [1500] }, '1500'), false);
  assert.deepEqual(ledgerLiveSearchSummary([{ amount: true }, { amount: [1000] }, { amount: 500 }]), { count: 3, total: 500 });
});
test('5 voided spellings excluded from summary; written false/no/0 stay live', () => {
  assert.deepEqual(ledgerLiveSearchSummary([
    { amount: 100, voided: 'true' }, { amount: 100, voided: 'yes' },
    { amount: 100, voided: 1 }, { amount: 100, voided: 'voided' },
    { amount: 100, voided: 'false' }, { amount: 100, voided: 'no' }, { amount: 100, voided: 0 },
  ]), { count: 3, total: 300 });
});
test('6 summary reads comma/urdu amount strings; junk strings contribute nothing', () => {
  assert.deepEqual(ledgerLiveSearchSummary([{ amount: '1,500' }, { amount: '۱۵۰۰' }, { amount: ' 500 ' }]), { count: 3, total: 3500 });
  assert.deepEqual(ledgerLiveSearchSummary([{ amount: '1500abc' }, { amount: '0x10' }]), { count: 2, total: 0 });
});
test('7 placeholder name/payer never matches', () => {
  assert.equal(liveLedgerSearchMatches({ ...other, customerName: 'N/A', paidBy: '-', amount: 500 }, 'n/a'), false);
  assert.equal(liveLedgerSearchMatches({ ...other, paidBy: 'Unknown', amount: 500 }, 'unknown'), false);
});
test('8 customer number: hash and zero-padding are the same number', () => {
  assert.equal(liveLedgerSearchMatches({ ...row, customerNumber: '0102' }, '#102'), true);
  assert.equal(liveLedgerSearchMatches({ ...row, customerNumber: '#102' }, '102'), true);
});
test('9 summary skips damaged rows (null, array, string)', () => {
  assert.deepEqual(ledgerLiveSearchSummary([null, [1], 'x', { amount: 500 }]), { count: 1, total: 500 });
});
test('10 a throwing getter never breaks search or summary', () => {
  const evil = { amount: 500, customerPhone: '03012345678' };
  Object.defineProperty(evil, 'customerName', { get() { throw new Error('x'); } });
  assert.equal(liveLedgerSearchMatches(evil, '5678'), true);
  const evil2 = {};
  Object.defineProperty(evil2, 'amount', { get() { throw new Error('x'); } });
  assert.deepEqual(ledgerLiveSearchSummary([evil2, { amount: 500 }]), { count: 2, total: 500 });
});
test('11 zero-width-only query is inactive', () => {
  assert.deepEqual(normalizeLiveLedgerSearch('\u200b\u200c\u200d'), { query: '', active: false });
});
test('12 summary total rounds to paisa, no float dust', () => {
  assert.equal(ledgerLiveSearchSummary([{ amount: 0.1 }, { amount: 0.2 }]).total, 0.3);
});
test('13 +92 and 03 phone forms find each other', () => {
  assert.equal(liveLedgerSearchMatches({ ...row, customerPhone: '+92 301 2345678' }, '0301234'), true);
  assert.equal(liveLedgerSearchMatches(row, '+92301234'), true);
});
test('14 non-text name/payer fields never match as fake text', () => {
  assert.equal(liveLedgerSearchMatches({ ...other, customerName: ['Raja'], amount: 500 }, 'raja'), false);
  assert.equal(liveLedgerSearchMatches({ ...other, paidBy: true }, 'true'), false);
});
test('15 reference match ignores separators and folds urdu digits', () => {
  assert.equal(ledgerReferenceSearchMatches(row, 'TRF-2026 1101'), true);
  assert.equal(ledgerReferenceSearchMatches(row, '۲۰۲۶۱۱۰۱'), true);
  assert.equal(ledgerReferenceSearchMatches({ ...row, transactionId: 'TRF-2026/1101-AB' }, 'trf20261101ab'), true);
});
test('16 placeholder reference never matches', () => {
  assert.equal(ledgerReferenceSearchMatches({ ...row, transactionId: 'N/A' }, 'n/a'), false);
  assert.equal(ledgerReferenceSearchMatches({ ...row, transactionId: '---' }, '---'), false);
});
test('17 reference summary: voided spellings, damaged rows, urdu/comma amounts', () => {
  assert.deepEqual(ledgerReferenceSearchSummary([
    { amount: '1,500', voided: 'true' }, null,
    { amount: '۱۵۰۰', voided: 'false' }, { amount: true },
  ]), { count: 2, total: 1500 });
});
test('18 reference zero-width query inactive; zero-width inside ignored', () => {
  assert.deepEqual(normalizeLedgerReferenceSearch('\u200b\u200c\u200d'), { query: '', active: false });
  assert.equal(ledgerReferenceSearchMatches(row, 'TRF\u200b2026'), true);
});
test('19 unified receipt hit is exact: missing/duplicate payment id pulls in nobody else', () => {
  const a = { customerName: 'Alpha One', customerPhone: '03011112222', amount: 700, receiptSequence: 276 };
  const b = { customerName: 'Beta Two', customerPhone: '03033334444', amount: 800 };
  const c = { customerName: 'Gamma Three', customerPhone: '03055556666', amount: 900, paymentId: undefined };
  assert.deepEqual(searchLedgerUnified([a, b, c], '276').map((e) => e.customerName), ['Alpha One']);
  const d1 = { paymentId: 'seed-dup', customerName: 'Alpha One', amount: 700, receiptSequence: 277 };
  const d2 = { paymentId: 'seed-dup', customerName: 'Beta Two', amount: 800 };
  assert.deepEqual(searchLedgerUnified([d1, d2], '277').map((e) => e.customerName), ['Alpha One']);
});
test('20 unified search survives damaged (null) options', () => {
  assert.equal(unifiedLedgerSearchMatches(row, 'raja', null), true);
  assert.equal(searchLedgerUnified([row], 'raja', null).length, 1);
});
