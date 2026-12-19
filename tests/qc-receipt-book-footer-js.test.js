import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validReceiptBookDate, normalizeReceiptBook, recordReceiptBook,
  returnReceiptBook, receiptBooksForHolder, doubleIssuedBooks,
  receiptBookAgeDays, receiptBookHtml, receiptBookCsv,
} from '../receipt-book.js';
import {
  normalizeLedgerReceiptBookFilter, ledgerReceiptBookOfEntry,
  ledgerReceiptBookSummary, formatLedgerReceiptBookPkrTotal,
  ledgerReceiptBookRangeEmptyText,
} from '../ledger-receipt-book.js';
import {
  sanitizeReceiptFooter, isReceiptFooterConfigured,
  initReceiptFooterStudioModal,
} from '../receipt-footer-studio.js';

// Pattern-fake fixtures only.
const base = { id: 'RB-1', bookId: 'BOOK-7', issuedTo: 'Saad', dateIssued: '2026-10-05' };
const SERIES = [{ id: 'RS-1', collector: 'Saad', startNumber: 1, endNumber: 50, dateIssued: '2026-11-01' }];

test('1 Urdu-digit issue/return dates are valid and canonicalise to ASCII', () => {
  assert.equal(validReceiptBookDate('۲۰۲۶-۱۰-۰۵'), true);
  assert.equal(normalizeReceiptBook({ ...base, dateIssued: '۲۰۲۶-۱۰-۰۵' }).dateIssued, '2026-10-05');
  assert.equal(returnReceiptBook([base], 'RB-1', '۲۰۲۶-۱۰-۲۰', 'Good')[0].dateReturned, '2026-10-20');
  assert.equal(receiptBookAgeDays(base, '۲۰۲۶-۱۰-۱۵'), 10);
});
test('2 year 0000 refused and negative age is null, never a guessed age', () => {
  assert.equal(validReceiptBookDate('0000-01-01'), false);
  assert.equal(recordReceiptBook([], { ...base, dateIssued: '0000-01-01' }), null);
  assert.equal(receiptBookAgeDays(base, '2026-10-01'), null);
});
test('3 placeholder identity refused; bidi stripped, whitespace collapsed', () => {
  assert.equal(recordReceiptBook([], { ...base, issuedTo: 'Not set' }), null);
  assert.equal(recordReceiptBook([], { ...base, bookId: 'N/A' }), null);
  assert.equal(recordReceiptBook([], { ...base, id: '-' }), null);
  const row = normalizeReceiptBook({ ...base, issuedTo: 'Sa\u202Ead  Ahmed', bookId: 'BOOK\u2066-7' });
  assert.equal(row.issuedTo, 'Saad Ahmed');
  assert.equal(row.bookId, 'BOOK-7');
  assert.equal(receiptBooksForHolder([row], 'saad ahmed').length, 1);
});
test('4 condition without a return date is cleared', () => {
  assert.equal(normalizeReceiptBook({ ...base, conditionOnReturn: 'Good' }).conditionOnReturn, '');
});
test('5 double issue flags case-variant book, holders deduped', () => {
  const flagged = doubleIssuedBooks([base, { ...base, id: 'RB-2', bookId: 'book-7' }]);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].count, 2);
  assert.deepEqual(flagged[0].holders, ['Saad']);
});
test('6 CSV formula guard and CR cannot forge a row; HTML quote escaped', () => {
  const csv = receiptBookCsv([{ ...base, issuedTo: '=cmd', dateReturned: '2026-10-20', conditionOnReturn: 'x\ry' }]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(!csv.includes('\r'));
  assert.equal(csv.split('\n').length, 2);
  assert.ok(receiptBookHtml({ ...base, issuedTo: "O'Brien" }).includes('O&#39;Brien'));
});
test('7 voided spelling variants are history, not collected cash', () => {
  assert.deepEqual(
    ledgerReceiptBookSummary([{ amount: 1000, voided: 'true' }, { amount: 500, voided: 1 }, { amount: 250 }]),
    { count: 1, total: 250 },
  );
});
test('8 Urdu-digit and comma amounts parse into the book total', () => {
  assert.equal(ledgerReceiptBookSummary([{ amount: '۱,۵۰۰' }, { amount: '2,000' }]).total, 3500);
});
test('9 boolean/array/hex/exponent/Infinity amounts never become money', () => {
  assert.equal(ledgerReceiptBookSummary([
    { amount: true }, { amount: [1500] }, { amount: '0x10' }, { amount: '1e3' }, { amount: Infinity },
  ]).total, 0);
});
test('10 book total is paisa-exact and a duplicate payment counts once', () => {
  assert.equal(ledgerReceiptBookSummary([{ amount: 0.1 }, { amount: 0.2 }]).total, 0.3);
  assert.equal(ledgerReceiptBookSummary([
    { paymentId: 'p1', amount: 1000 }, { paymentId: 'p1', amount: 1000 }, { amount: 500 },
  ]).total, 1500);
});
test('11 total formatter and range bounds are type-first and read Urdu digits', () => {
  assert.equal(formatLedgerReceiptBookPkrTotal(true), 'PKR 0');
  assert.equal(formatLedgerReceiptBookPkrTotal(Infinity), 'PKR 0');
  assert.equal(formatLedgerReceiptBookPkrTotal('۱,۵۰۰'), 'PKR 1,500');
  assert.ok(ledgerReceiptBookRangeEmptyText(SERIES, 'RS-1', '۱۰۰۰', '۲۰۰۰').includes('Rs 1,000'));
});
test('12 Urdu receipt number belongs; blank/placeholder falls back to permanent', () => {
  assert.equal(ledgerReceiptBookOfEntry({ receiptNumber: '۱۲' }, SERIES)?.id, 'RS-1');
  assert.equal(ledgerReceiptBookOfEntry({ receiptNumber: '', permanentReceiptNumber: '12' }, SERIES)?.id, 'RS-1');
  assert.equal(ledgerReceiptBookOfEntry({ receiptNumber: 'Not set', permanentReceiptNumber: '12' }, SERIES)?.id, 'RS-1');
});
test('13 placeholder filter is inactive and bidi cannot forge a chosen book', () => {
  assert.equal(normalizeLedgerReceiptBookFilter('Not set'), '');
  assert.equal(normalizeLedgerReceiptBookFilter('\u202ERS-1'), 'RS-1');
});
test('14 footer CR-only lines split; bidi stripped; invisible-only line dropped', () => {
  assert.equal(sanitizeReceiptFooter({ footerText: 'Line one\rLine two' }).footerText, 'Line one\nLine two');
  assert.equal(sanitizeReceiptFooter({ footerText: 'Shuk\u202Eriya\n\u200B\u2066' }).footerText, 'Shukriya');
});
test('15 placeholder footer numbers and shop lines render nothing', () => {
  assert.equal(isReceiptFooterConfigured({ easypaisaNumber: 'Not set', helplineWhatsapp: 'N/A', shopsText: '-' }), false);
});
test('16 duplicate shop lines are listed once', () => {
  assert.equal(sanitizeReceiptFooter({ shopsText: 'Shop A\nshop a\nShop B' }).shopsText, 'Shop A\nShop B');
});
test('17 account numbers canonicalise: Urdu digits, stored number, inner spaces', () => {
  assert.equal(sanitizeReceiptFooter({ easypaisaNumber: '۰۳۴۵۰۰۰۱۱۲۲' }).easypaisaNumber, '03450001122');
  assert.equal(sanitizeReceiptFooter({ easypaisaNumber: 3450001122 }).easypaisaNumber, '3450001122');
  assert.equal(sanitizeReceiptFooter({ easypaisaNumber: '0345  000   1122' }).easypaisaNumber, '0345 000 1122');
});
test('18 bounding leaves no lone surrogate; modal null options cannot crash', () => {
  const helpline = sanitizeReceiptFooter({ helplineWhatsapp: 'x'.repeat(23) + '\u{1F600}' }).helplineWhatsapp;
  assert.ok(!/[\uD800-\uDBFF]$/.test(helpline));
  assert.equal(initReceiptFooterStudioModal(null), null);
});
