// Dues List JS batch: price notices, transaction category tag,
// daily entry summary, transaction payer name — 20 counted fixes.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePriceNotice, normalizePriceNoticeList, priceNoticeSummaryText,
  normalizePriceNoticeSend, normalizePriceNoticeSendList, findPriceNoticeSends,
  filterPriceNotices, priceNoticeCsv, buildNoticeDrafts, buildNoticeText,
  priceNoticeDraftHtml,
} from '../price-notices.js';
import {
  normalizeTransactionCategoryTag, filterTransactionsByCategoryTag,
  transactionCategoryTagCounts, transactionCategoryTagSelectOptions,
} from '../transaction-category-tag.js';
import {
  dailyEntrySummary, dailyEntrySummaryText, formatSummaryAmount,
} from '../daily-entry-summary.js';
import {
  normalizeTransactionPayerName, transactionPayerReceiptField,
  transactionPayerReceiptFieldHtml,
} from '../transaction-payer-name.js';

const notice = (o = {}) => ({
  id: 'N-1', packageKey: '5mbps-500gb', packageLabel: '5Mbps / 500GB',
  oldCents: 200000, newCents: 250000, effectiveDate: '2026-12-01',
  reason: 'Network upgrade costs', status: 'draft', ...o,
});

test('P1: Urdu/Arabic digit amount and date fold', () => {
  const n = normalizePriceNotice(notice({
    oldCents: undefined, newCents: undefined,
    oldAmount: '۲۰۰۰', newAmount: '٢٥٠٠', effectiveDate: '۲۰۲۶-۱۲-۰۱',
  }));
  assert.equal(n.oldCents, 200000);
  assert.equal(n.newCents, 250000);
  assert.equal(n.effectiveDate, '2026-12-01');
});

test('P2: placeholder id/package/reason refused, label falls back', () => {
  assert.equal(normalizePriceNotice(notice({ id: 'N/A' })), null);
  assert.equal(normalizePriceNotice(notice({ packageKey: 'Not set' })), null);
  assert.equal(normalizePriceNotice(notice({ reason: '-' })), null);
  assert.equal(normalizePriceNotice(notice({ packageLabel: 'N/A' })).packageLabel, '5mbps-500gb');
});

test('P3: duplicate notice id is one notice, last wins', () => {
  const list = normalizePriceNoticeList([notice(), notice({ newCents: 260000, status: 'sent' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].newCents, 260000);
  assert.equal(priceNoticeSummaryText([notice(), notice()]), '1 notice (0 sent, 1 draft)');
});

test('P4: status/channel/filter fold, null filters safe', () => {
  assert.equal(normalizePriceNotice(notice({ status: ' Sent ' })).status, 'sent');
  assert.equal(normalizePriceNoticeSend({ noticeId: 'N-1', date: '2026-11-20', channel: ' WhatsApp ' }).channel, 'whatsapp');
  assert.equal(filterPriceNotices([notice({ status: 'sent' })], { status: 'SENT' }).length, 1);
  assert.equal(filterPriceNotices([notice()], null).length, 1);
});

test('P5: CSV formula guard on string cells, amounts untouched', () => {
  const csv = priceNoticeCsv([notice({ id: '=N-1', reason: '@SUM(A1:A9)', packageLabel: '+Pack' })]);
  assert.ok(csv.includes("'=N-1"));
  assert.ok(csv.includes("'@SUM"));
  assert.ok(csv.includes("'+Pack"));
  assert.ok(csv.includes('2000.00,2500.00'));
});

test('P6: duplicate history row is one draft, null reasons safe', () => {
  const h = [
    { packageKey: 'p1', amount: 2000, effectiveDate: '2026-12-01' },
    { packageKey: 'p1', amount: 2000, effectiveDate: '2026-12-01' },
  ];
  assert.equal(buildNoticeDrafts(h, [{ packageKey: 'p1', amount: 1500 }], null).length, 1);
});

test('P7: notice text refuses a damaged draft', () => {
  assert.equal(buildNoticeText({ packageLabel: 'Pack', oldCents: 200000, effectiveDate: '2026-12-01', reason: 'x' }), '');
  assert.equal(buildNoticeText({ packageLabel: 'Pack', oldCents: 200000, newCents: 250000, reason: 'x' }), '');
  const t = buildNoticeText({ packageLabel: { x: 1 }, packageKey: 'p1', oldCents: null, newCents: 250000, effectiveDate: '2026-12-01', reason: 'N/A' });
  assert.ok(!t.includes('[object Object]'));
  assert.ok(t.includes('Wajah darj nahi hai.'));
});

test('P8: draft html survives damaged rows; send dedupe + numeric id', () => {
  const html = priceNoticeDraftHtml([null, { packageLabel: 'Pack', newCents: 250000, effectiveDate: '2026-12-01', reason: '' }]);
  assert.ok(html.includes('Not recorded'));
  const sends = normalizePriceNoticeSendList([
    { noticeId: 123, date: '2026-11-20', channel: 'whatsapp', sentBy: 'Owner' },
    { noticeId: '123', date: '2026-11-20', channel: 'whatsapp', sentBy: 'Owner' },
  ]);
  assert.equal(sends.length, 1);
  assert.equal(sends[0].noticeId, '123');
  assert.equal(findPriceNoticeSends(sends, 123).length, 1);
});

test('C1: bidi/zero-width tag fold', () => {
  assert.equal(normalizeTransactionCategoryTag('\u202erefund\u200b'), 'refund');
  assert.equal(filterTransactionsByCategoryTag([{ categoryTag: 'refund' }], '\u200bREFUND').length, 1);
  assert.ok(transactionCategoryTagSelectOptions('\u202erefund').includes('value="refund" selected'));
});

test('C2: non-object rows are not transactions', () => {
  const rows = [null, 'x', 42, [], { categoryTag: 'refund' }, {}];
  assert.deepEqual(transactionCategoryTagCounts(rows),
    { collection: 0, advance: 0, refund: 1, adjustment: 0, other: 1, total: 2 });
  assert.equal(filterTransactionsByCategoryTag(rows, 'all').length, 2);
  assert.equal(filterTransactionsByCategoryTag(rows, 'other').length, 1);
});

test('C3: all-filter returns a copy', () => {
  const rows = [{ categoryTag: 'refund' }];
  const out = filterTransactionsByCategoryTag(rows, 'all');
  out.push({ categoryTag: 'advance' });
  assert.equal(rows.length, 1);
});

test("D1: voided spellings skip, 'false' stays live", () => {
  const s = dailyEntrySummary([
    { paymentId: 'a', date: '2026-11-07', amount: 3000, voided: 'true' },
    { paymentId: 'b', date: '2026-11-07', amount: 2000, voided: 1 },
    { paymentId: 'c', date: '2026-11-07', amount: 1000, voided: 'false' },
    { paymentId: 'd', date: '2026-11-07', amount: 500, voided: 'yes' },
  ], '2026-11-07');
  assert.deepEqual(s, { date: '2026-11-07', count: 1, total: 1000 });
});

test('D2: amount strict, Urdu/comma string parses', () => {
  const s = dailyEntrySummary([
    { paymentId: 'a', date: '2026-11-07', amount: true },
    { paymentId: 'b', date: '2026-11-07', amount: '۳٬۰۰۰' },
    { paymentId: 'c', date: '2026-11-07', amount: '1,500.5' },
  ], '2026-11-07');
  assert.equal(s.total, 4500.5);
  assert.equal(formatSummaryAmount('۳٬۰۰۰'), 'PKR 3,000');
});

test('D3: blank string is not a fake zero', () => {
  assert.equal(formatSummaryAmount('   '), 'Not set');
  assert.equal(formatSummaryAmount('N/A'), 'Not set');
  assert.equal(formatSummaryAmount(0), 'PKR 0');
});

test('D4: duplicate payment id counted once, canonical', () => {
  const s = dailyEntrySummary([
    { paymentId: 123, date: '2026-11-07', amount: 3000 },
    { paymentId: '123', date: '2026-11-07', amount: 3000 },
    { date: '2026-11-07', amount: 1000 },
    { date: '2026-11-07', amount: 1000 },
  ], '2026-11-07');
  assert.deepEqual(s, { date: '2026-11-07', count: 3, total: 5000 });
});

test('D5: summary text damaged count/total, Urdu date folds', () => {
  assert.equal(dailyEntrySummaryText({ count: 2.9, total: undefined }), 'Today: 2 payments · Not set');
  assert.equal(dailyEntrySummaryText({ count: 1, total: Infinity }), 'Today: 1 payment · Not set');
  const s = dailyEntrySummary([{ paymentId: 'a', date: '۲۰۲۶-۱۱-۰۷', amount: 3000 }], '۲۰۲۶-۱۱-۰۷');
  assert.deepEqual(s, { date: '2026-11-07', count: 1, total: 3000 });
});

test('Y1: placeholder payer prints no line', () => {
  for (const v of ['N/A', 'Not set', '-', 'unknown', 'نامعلوم']) {
    assert.equal(normalizeTransactionPayerName(v), '', v);
  }
  assert.deepEqual(transactionPayerReceiptField({ paidBy: 'N/A' }), []);
});

test('Y2: bidi/invisible payer stripped', () => {
  assert.equal(normalizeTransactionPayerName('\u202e\u200b'), '');
  assert.equal(normalizeTransactionPayerName('\u202ePayer One\u202c'), 'Payer One');
});

test('Y3: whitespace fold and surrogate-safe cap', () => {
  assert.equal(normalizeTransactionPayerName('Payer\t\u00a0  One'), 'Payer One');
  const capped = normalizeTransactionPayerName(`${'a'.repeat(99)}\u{1F600}extra`);
  assert.ok(!/[\uD800-\uDBFF]$/.test(capped));
  assert.equal(normalizeTransactionPayerName(`${'a'.repeat(99)} b`).endsWith(' '), false);
});

test('Y4: receipt label falls back, never blank or object', () => {
  assert.ok(transactionPayerReceiptFieldHtml({ paidBy: 'Payer One' }, '').includes('<dt>Paid by:</dt>'));
  assert.ok(transactionPayerReceiptFieldHtml({ paidBy: 'Payer One' }, { x: 1 }).includes('<dt>Paid by:</dt>'));
  assert.ok(!transactionPayerReceiptFieldHtml({ paidBy: 'Payer One' }, 'N/A').includes('N/A'));
});
