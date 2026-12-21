// Slot 3 Quick Collect re-audit pins: receipt-reprints + receipt-book +
// receipt-footer-studio trio. Pattern-fake fixtures only; no stored
// receipt number, schema, or counter is changed by any fix pinned here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validReprintDate, normalizeReceiptReprint, normalizeOriginalReceipt,
  reprintsForReceipt, reprintCountForReceipt, originalReceiptHtml,
} from '../receipt-reprints.js';
import {
  validReceiptBookDate, normalizeReceiptBook, findReceiptBook, removeReceiptBook,
  receiptBooksForHolder, doubleIssuedBooks, receiptBookText, receiptBookHtml,
  receiptBookSummaryText,
} from '../receipt-book.js';
import {
  sanitizeReceiptFooter, isReceiptFooterConfigured, buildReceiptFooterLines,
} from '../receipt-footer-studio.js';

test('1 reprint date year 0000 refused, bidi-wrapped date canonical', () => {
  assert.equal(validReprintDate('0000-01-01'), null);
  assert.equal(validReprintDate('\u202E2026-11-04\u2069'), '2026-11-04');
  assert.equal(validReprintDate('2026-11-04'), '2026-11-04');

});

test('2 absurd/sub-paisa reprint amount refused, string stays refused', () => {
  const base = { id: 'R1', receiptNumber: 'REC-1', reprintDate: '2026-11-04' };
  assert.equal(normalizeReceiptReprint({ ...base, amountCents: 1e15 }), null);
  assert.equal(normalizeReceiptReprint({ ...base, amount: 10.005 }), null);
  assert.equal(normalizeReceiptReprint({ ...base, amount: '100' }), null);
  assert.equal(normalizeReceiptReprint({ ...base, amount: 1500 }).amountCents, 150000);
  assert.equal(normalizeReceiptReprint({ ...base, amount: 2925.5 }).amountCents, 292550);

});

test('3 placeholder receipt number refused, tatweel spelling cleans', () => {
  const base = { id: 'R1', amount: 100, reprintDate: '2026-11-04' };
  assert.equal(normalizeReceiptReprint({ ...base, receiptNumber: 'null' }), null);
  assert.equal(normalizeReceiptReprint({ ...base, receiptNumber: 'N/A' }), null);
  assert.equal(normalizeOriginalReceipt({ receiptNumber: '-', amount: 100 }), null);
  const clean = normalizeReceiptReprint({ ...base, receiptNumber: 'REC-1\u0640', operator: 'Fake\u0640Op' });
  assert.equal(clean.receiptNumber, 'REC-1');
  assert.equal(clean.operator, 'FakeOp');

});

test('4 throwing getter never crashes, numeric reprint id canonical', () => {
  const evil = { receiptNumber: 'REC-1', amount: 100, reprintDate: '2026-11-04' };
  Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });
  assert.equal(normalizeReceiptReprint(evil), null);
  const numeric = normalizeReceiptReprint({ id: 123, receiptNumber: 'REC-1', amount: 100, reprintDate: '2026-11-04' });
  assert.equal(numeric.id, '123');

});

test('5 numeric receipt number lookup finds stored reprints', () => {
  const list = [{ id: 'R1', receiptNumber: '123', amount: 100, reprintDate: '2026-11-04' }];
  assert.equal(reprintsForReceipt(list, 123).length, 1);
  assert.equal(reprintCountForReceipt(list, 999), 0);

});

test('6 original html count pins to rows, throwing view never crashes', () => {
  const row = { id: 'R1', receiptNumber: 'REC-1', amount: 100, reprintDate: '2026-11-04' };
  const html = originalReceiptHtml({ receiptNumber: 'REC-1', amountCents: 10000, reprintCount: 1e9, lastReprintDate: '2026-11-04', reprints: [row] });
  assert.ok(html.includes('1 reprint(s)'));
  assert.ok(!html.includes('1000000000'));
  const evil = { amountCents: 10000 };
  Object.defineProperty(evil, 'receiptNumber', { get() { throw new Error('boom'); } });
  assert.equal(originalReceiptHtml(evil), '');

});

test('7 book fullwidth date canonical, tatweel book/holder cleans', () => {
  assert.equal(validReceiptBookDate('\uFF12\uFF10\uFF12\uFF16-\uFF11\uFF11-\uFF10\uFF13'), true);
  const row = normalizeReceiptBook({ id: 'RB-1', bookId: 'BOOK-7\u0640', issuedTo: 'Fake\u0640Holder', dateIssued: '\uFF12\uFF10\uFF12\uFF16-\uFF11\uFF11-\uFF10\uFF13' });
  assert.equal(row.dateIssued, '2026-11-03');
  assert.equal(row.bookId, 'BOOK-7');
  assert.equal(row.issuedTo, 'FakeHolder');

});

test('8 book throwing getter never crashes, placeholder condition clears', () => {
  const evil = { bookId: 'BOOK-7', issuedTo: 'Fake Holder', dateIssued: '2026-10-05' };
  Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });
  assert.equal(normalizeReceiptBook(evil), null);
  const row = normalizeReceiptBook({ id: 'RB-1', bookId: 'BOOK-7', issuedTo: 'Fake Holder', dateIssued: '2026-10-05', dateReturned: '2026-10-20', conditionOnReturn: 'null' });
  assert.equal(row.conditionOnReturn, '');
  const good = normalizeReceiptBook({ id: 'RB-1', bookId: 'BOOK-7', issuedTo: 'Fake Holder', dateIssued: '2026-10-05', dateReturned: '2026-10-20', conditionOnReturn: 'Good' });
  assert.equal(good.conditionOnReturn, 'Good');

});

test('9 book numeric/tatweel id find and remove', () => {
  const list = [{ id: '123', bookId: 'BOOK-7', issuedTo: 'Fake Holder', dateIssued: '2026-10-05' }];
  assert.equal(findReceiptBook(list, 123).bookId, 'BOOK-7');
  assert.equal(findReceiptBook(list, '123\u0640').bookId, 'BOOK-7');
  assert.equal(removeReceiptBook(list, 123).length, 0);
  assert.equal(removeReceiptBook(list, 999).length, 1);

});

test('10 placeholder holder filter inactive, tatweel holder query matches', () => {
  const list = [
    { id: 'RB-1', bookId: 'BOOK-7', issuedTo: 'Fake Holder', dateIssued: '2026-10-05' },
    { id: 'RB-2', bookId: 'BOOK-8', issuedTo: 'Other Fake', dateIssued: '2026-10-06' },
  ];
  assert.equal(receiptBooksForHolder(list, 'null').length, 2);
  assert.equal(receiptBooksForHolder(list, 'Fake\u0640 Holder').length, 1);

});

test('11 double issue flags tatweel/fullwidth book variant, stored ids unchanged', () => {
  const list = [
    { id: 'RB-1', bookId: 'B-1', issuedTo: 'Fake One', dateIssued: '2026-10-05' },
    { id: 'RB-2', bookId: '\uFF22-\uFF11', issuedTo: 'Fake Two', dateIssued: '2026-10-06' },
    { id: 'RB-3', bookId: 'B-2', issuedTo: 'Fake Three', dateIssued: '2026-10-07' },
  ];
  const flagged = doubleIssuedBooks(list);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].count, 2);
  assert.equal(list[1].bookId, '\uFF22-\uFF11');

});

test('12 placeholder condition display fallback, summary book id display clean', () => {
  const row = { id: 'RB-1', bookId: 'BOOK-7', issuedTo: 'Fake Holder', dateIssued: '2026-10-05', dateReturned: '2026-10-20', conditionOnReturn: 'null' };
  assert.ok(receiptBookText(row).includes('(No condition noted.)'));
  assert.ok(!receiptBookHtml(row).includes('(null)'));
  const list = [
    { id: 'RB-1', bookId: 'B-1\u0640', issuedTo: 'Fake One', dateIssued: '2026-10-05' },
    { id: 'RB-2', bookId: 'B-1', issuedTo: 'Fake Two', dateIssued: '2026-10-06' },
  ];
  const summary = receiptBookSummaryText(list);
  assert.ok(summary.includes('issued to two holders at once: B-1.'));
  assert.ok(!summary.includes('\u0640'));

});

test('13 footer fullwidth digits fold, tatweel number cleans', () => {
  const clean = sanitizeReceiptFooter({ easypaisaNumber: '\uFF10\uFF13\uFF14\uFF15\uFF10\uFF10\uFF10\uFF11\uFF11\uFF12\uFF12', helplineWhatsapp: '0300\u06401112233' });
  assert.equal(clean.easypaisaNumber, '03450001122');
  assert.equal(clean.helplineWhatsapp, '03001112233');

});

test('14 footer bound never cuts a grapheme in half', () => {
  const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
  const cut = sanitizeReceiptFooter({ footerText: 'a'.repeat(598) + family }).footerText;
  assert.equal(cut, 'a'.repeat(598));
  const urdu = sanitizeReceiptFooter({ footerText: 'a'.repeat(599) + '\u0628\u064B' }).footerText;
  assert.equal(urdu, 'a'.repeat(599));
  assert.equal(sanitizeReceiptFooter({ footerText: 'Shukriya' }).footerText, 'Shukriya');

});

test('15 placeholder footer line drops, placeholder-only footer unconfigured', () => {
  assert.equal(sanitizeReceiptFooter({ footerText: 'null\nN/A' }).footerText, '');
  assert.equal(isReceiptFooterConfigured({ footerText: 'null' }), false);
  assert.equal(sanitizeReceiptFooter({ footerText: 'Owner line stays.\nnull' }).footerText, 'Owner line stays.');

});

test('16 letter helpline never becomes a number line, account letters keep', () => {
  assert.equal(sanitizeReceiptFooter({ helplineWhatsapp: 'call-me' }).helplineWhatsapp, '');
  assert.deepEqual(buildReceiptFooterLines({ helplineWhatsapp: 'call-me' }), []);
  assert.equal(sanitizeReceiptFooter({ helplineWhatsapp: '+92 300 1112233' }).helplineWhatsapp, '+92 300 1112233');
  assert.equal(sanitizeReceiptFooter({ easypaisaNumber: 'PK36FAKE1234' }).easypaisaNumber, 'PK36FAKE1234');
  assert.equal(sanitizeReceiptFooter({ helplineWhatsapp: '0'.repeat(60) }).helplineWhatsapp.length, 24);

});

test('17 footer throwing getter never crashes, safe default returns', () => {
  const evil = {};
  Object.defineProperty(evil, 'footerText', { get() { throw new Error('boom'); } });
  assert.deepEqual(sanitizeReceiptFooter(evil), {
    footerText: '', easypaisaNumber: '', nayapayNumber: '', helplineWhatsapp: '', shopsText: '',
  });
  assert.equal(isReceiptFooterConfigured(evil), false);

});

test('18 tatweel-only footer line drops, Urdu owner line verbatim', () => {
  assert.equal(sanitizeReceiptFooter({ footerText: '\u0640\u0640\u0640' }).footerText, '');
  assert.equal(isReceiptFooterConfigured({ footerText: '\u0640\u0640\u0640' }), false);
  assert.equal(sanitizeReceiptFooter({ footerText: '\u0634\u06A9\u0631\u06CC\u06C1' }).footerText, '\u0634\u06A9\u0631\u06CC\u06C1');

});
