// QC easypaisa/daily-method/history-method re-audit pin (Slot 3,
// 2026-12-21 00:53 PKT): 20 counted fixes. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseEasypaisaEmail, parseEasypaisaCsv, parseEasypaisaAmount,
  parsePakistanDateTime, findReceiptDate, splitLabelValueLine,
  splitReceiptSections, cleanReceiptName, sectionName, sectionPhone,
  normalizeReceiptPhone, normalizeReceiptTid, looksLikePhone,
} from '../easypaisa-parser.js';
import {
  validDailyMatrixMonth, lastDayOfDailyMatrixMonth,
  classifyDailyMatrixPayment, buildDailyMethodMatrix,
  dailyMatrixTableHtml, dailyMatrixCsvHeaders, dailyMatrixCsvFilename,
} from '../daily-method-matrix.js';
import {
  historyMethodGroup, normalizeHistoryMethodFilter,
  filterHistoryEntriesByMethod, historyMethodCounts,
  historyMethodSubtotalCents, formatMethodAmount,
  historyMethodFilterSummaryText,
} from '../history-method-filter.js';

const T = 'ـ'; // tatweel
const kv = (lines) => parseEasypaisaEmail(['Easypaisa Transaction Successful', ...lines].join('\n'));
const state = (payments) => ({ customers: [{ customerNumber: 1, bills: [{ payments }] }] });

test('1 easypaisa TID fullwidth/Urdu digits canonical', () => {
  assert.equal(normalizeReceiptTid('５７２５５２８３６０９'), '57255283609');
  assert.equal(normalizeReceiptTid('۵۷۲۵۵۲۸۳۶۰۹'), '57255283609');
});
test('2 placeholder TID refused, placeholder names blank', () => {
  assert.equal(kv(['Transaction ID: N/A', 'Transfer amount: Rs. 1500']).parsed, false);
  const named = kv(['Transaction ID: 57255283609', 'Sender Name: N/A', 'Receiver Name: -', 'Transfer amount: Rs. 1500']);
  assert.equal(named.parsed, true);
  assert.equal(named.senderName, '');
  assert.equal(named.receiverName, '');
});
test('3 tatweel/fullwidth-colon labels and section headers read', () => {
  assert.equal(splitLabelValueLine(`Amou${T}nt Rs. 1500`)?.key, 'amount');
  assert.equal(splitLabelValueLine('Amount：1500')?.value, '1500');
  assert.ok(splitReceiptSections(`Received${T} by\nPattern Fake\n03001234567`).received.includes('Pattern Fake'));
});
test('4 absurd and zero amounts need review, never parsed money', () => {
  assert.equal(kv(['Transaction ID: 57255283609', 'Transfer amount: Rs. 999999999']).parsed, false);
  assert.equal(kv(['Transaction ID: 57255283609', 'Transfer amount: Rs. 0']).parsed, false);
});
test('5 receipt phone Urdu/fullwidth digits canonical', () => {
  assert.equal(normalizeReceiptPhone('۰۳۰۰۱۲۳۴۵۶۷'), '03001234567');
  assert.equal(looksLikePhone('０３００１２３４５６７'), true);
  assert.equal(sectionPhone('Number ۰۳۰۰۱۲۳۴۵۶۷'), '03001234567');
});
test('6 clean name strips tatweel/bidi/Urdu digits, placeholder is nobody', () => {
  assert.equal(cleanReceiptName(`Pattern${T} Fake‪ ۱۲۳`), 'Pattern Fake');
  assert.equal(cleanReceiptName('N/A'), '');
  assert.equal(sectionName('N/A'), '');
});
test('7 tatweel month date reads canonical', () => {
  assert.equal(parsePakistanDateTime(`13-Oc${T}t-2026 14:20:38`).date, '2026-10-13');
  assert.equal(findReceiptDate(`on 13-Oc${T}t-2026`).date, '2026-10-13');
});
test('8 CSV placeholder TID mints review key, fullwidth direction reads', () => {
  const rows = parseEasypaisaCsv('Transaction ID,Date,Amount,Direction\nN/A,2026-10-13,1500,Ｓｅｎｔ');
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].txnId, 'N/A');
  assert.equal(rows[0].direction, 'Sent');
});
test('9 daily month fullwidth/Urdu canonical, placeholder month invalid', () => {
  assert.equal(validDailyMatrixMonth('２０２６-１０'), true);
  assert.equal(validDailyMatrixMonth('۲۰۲۶-۱۰'), true);
  assert.equal(validDailyMatrixMonth('0000-10'), false);
  assert.equal(lastDayOfDailyMatrixMonth('２０２６-１０'), 31);
});
test('10 fullwidth/Urdu payment date and amount counted', () => {
  const matrix = buildDailyMethodMatrix(state([
    { id: 'a1', date: '２０２６-１０-０５', amount: 1000, method: 'Cash' },
    { id: 'a2', date: '۲۰۲۶-۱۰-۰۶', amount: 2000, method: 'JazzCash' },
    { id: 'a3', date: '2026-10-07', amount: '۱,۵۰۰', method: 'Cash' },
    { id: 'a4', date: '2026-10-08', amount: '2,500', method: 'Cash' },
  ]), '2026-10');
  assert.equal(matrix.grandTotalCents, 700000);
  assert.equal(matrix.totals.receiptCount, 4);
});
test('11 duplicate, deleted and absurd payments never counted', () => {
  const matrix = buildDailyMethodMatrix(state([
    { id: 'b1', date: '2026-10-05', amount: 1000, method: 'Cash' },
    { id: 'b1', date: '2026-10-05', amount: 1000, method: 'Cash' },
    { id: 'b2', date: '2026-10-05', amount: 5000, method: 'Cash', deleted: true },
    { id: 'b3', date: '2026-10-05', amount: 999999999, method: 'Cash' },
  ]), '2026-10');
  assert.equal(matrix.grandTotalCents, 100000);
  assert.equal(matrix.totals.receiptCount, 1);
});
test('12 throwing-getter payment skipped, good collection kept', () => {
  const evil = { id: 'c2', date: '2026-10-05', amount: 1000 };
  Object.defineProperty(evil, 'method', { get() { throw new Error('x'); } });
  const matrix = buildDailyMethodMatrix(state([
    { id: 'c1', date: '2026-10-05', amount: 1000, method: 'Cash' }, evil,
  ]), '2026-10');
  assert.equal(matrix.grandTotalCents, 100000);
  assert.equal(matrix.totals.receiptCount, 1);
});
test('13 cash spellings classify direct, never digital', () => {
  assert.equal(classifyDailyMatrixPayment({ method: 'Ｃａｓｈ' }).bucket, 'direct');
  assert.equal(classifyDailyMatrixPayment({ method: `Ca${T}sh` }).bucket, 'direct');
  assert.equal(classifyDailyMatrixPayment({ method: 'Cash.' }).bucket, 'direct');
  assert.equal(classifyDailyMatrixPayment({ method: 'نقد' }).bucket, 'direct');
});
test('14 export hardening: formula headers, filename, escaped counts', () => {
  const headers = dailyMatrixCsvHeaders({ shopNames: ['  =cmd', '\t@cmd', '＝cmd'] });
  assert.ok(headers.slice(2, 5).every((h) => h.label.startsWith("'")));
  assert.ok(!dailyMatrixCsvFilename({ month: '../../etc/passwd' }).includes('/'));
  assert.ok(dailyMatrixCsvFilename({ month: '２０２６-１０' }).includes('2026-10'));
  const html = dailyMatrixTableHtml({
    month: '2026-10', shopNames: [],
    days: [{ day: 1, directCashCents: 100, shops: {}, digitalCents: 0, receiptCount: '<img src=x onerror=alert(1)>', totalCents: 100 }],
    totals: { directCashCents: 100, shops: {}, digitalCents: 0, receiptCount: '<script>x</script>', totalCents: 100 },
  });
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('<script>'));
});
test('15 tatweel method labels group canonical', () => {
  assert.equal(historyMethodGroup(`Jazz${T}Cash`), 'mobile_wallet');
  assert.equal(historyMethodGroup(`Ca${T}sh`), 'cash');
  assert.equal(historyMethodGroup(`Bank${T} Transfer`), 'bank_transfer');
});
test('16 Urdu method names group canonical', () => {
  assert.equal(historyMethodGroup('نقد'), 'cash');
  assert.equal(historyMethodGroup('جاز کیش'), 'mobile_wallet');
  assert.equal(historyMethodGroup('ایزی پیسہ'), 'mobile_wallet');
  assert.equal(historyMethodGroup('بینک ٹرانسفر'), 'bank_transfer');
  assert.equal(historyMethodGroup('راست'), 'bank_transfer');
});
test('17 duplicate, deleted and voided history entries excluded', () => {
  const entries = [
    { id: 'e1', method: 'Cash', amountCents: 10000 },
    { id: 'e1', method: 'Cash', amountCents: 10000 },
    { id: 'e2', method: 'Cash', amountCents: 50000, deleted: true },
    { id: 'e3', method: 'JazzCash', amountCents: 20000, voided: true },
    { id: 'e4', method: 'JazzCash', amountCents: 30000 },
  ];
  assert.equal(historyMethodCounts(entries).total, 2);
  assert.equal(historyMethodSubtotalCents(entries), 40000);
  assert.equal(filterHistoryEntriesByMethod(entries, 'cash').length, 1);
});
test('18 throwing-getter history entry skipped, good kept', () => {
  const evil = { id: 'x1', amountCents: 100 };
  Object.defineProperty(evil, 'method', { get() { throw new Error('x'); } });
  const counts = historyMethodCounts([{ id: 'x0', method: 'Cash', amountCents: 100 }, evil]);
  assert.equal(counts.total, 1);
  assert.equal(counts.cash, 1);
});
test('19 absurd cents never subtotal or format', () => {
  assert.equal(historyMethodSubtotalCents([{ id: 'y1', method: 'Cash', amountCents: 9007199254740991 }]), 0);
  assert.equal(formatMethodAmount(9007199254740991), 'PKR 0');
});
test('20 filter/type canonical and bank/wallet aliases', () => {
  assert.equal(normalizeHistoryMethodFilter(`mob${T}ile wallet`), 'mobile_wallet');
  assert.equal(historyMethodGroup('IBFT'), 'bank_transfer');
  assert.equal(historyMethodGroup('Online Transfer'), 'bank_transfer');
  assert.equal(historyMethodGroup('JazzCash Account'), 'mobile_wallet');
  const shown = [{ id: 'z1', method: 'Cash', amountCents: 100 }];
  assert.ok(historyMethodFilterSummaryText(shown, shown, 'cash', '', '', `pay${T}ment`).includes('Payment only'));
  assert.equal(parseEasypaisaAmount('Rs. ۱٬۵۰۰٫۵۰'), 1500.5);
});
