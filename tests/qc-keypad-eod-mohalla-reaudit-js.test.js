import test from 'node:test';
import assert from 'node:assert/strict';
import { amountKeypadApplyKey, amountKeypadAppendDigit, amountKeypadDigitsOf, amountKeypadIsDigit, amountKeypadLabel } from '../quick-collect-amount-keypad.js';
import { formatEndOfDaySummaryAmount, isEndOfDayCashMethod, isStrictEndOfDaySummaryDate, quickCollectEndOfDaySummary } from '../quick-collect-end-of-day-summary.js';
import { filterQuickCollectByMohalla, quickCollectMohallaFilterKey, quickCollectMohallaFilterMatches, quickCollectMohallaFilterOptionsHtml, quickCollectMohallaPendingCounts, resolveQuickCollectMohallaFilter } from '../quick-collect-mohalla-filter.js';

const D = '2026-12-20';

test('1 keypad second decimal refused, paisa tail still drops', () => {
  assert.equal(amountKeypadDigitsOf('1500.50.25'), '');
  assert.equal(amountKeypadDigitsOf('1500..50'), '');
  assert.equal(amountKeypadDigitsOf('1500.50'), '1500');
});
test('2 keypad space grouping validated western and lakh', () => {
  assert.equal(amountKeypadDigitsOf('1 500'), '1500');
  assert.equal(amountKeypadDigitsOf('1 50 000'), '150000');
  assert.equal(amountKeypadDigitsOf('1 50 0'), '');
  assert.equal(amountKeypadDigitsOf('1 500'), '1500');
});
test('3 keypad Urdu letters refuse, singular currency and Rs colon read', () => {
  assert.equal(amountKeypadDigitsOf('نامعلوم 1500'), '');
  assert.equal(amountKeypadDigitsOf('1500 روپیہ'), '1500');
  assert.equal(amountKeypadDigitsOf('Rs: 1500'), '1500');
});
test('4 keypad Urdu control phrases clear and erase', () => {
  assert.equal(amountKeypadApplyKey('1500', 'صاف کریں'), '');
  assert.equal(amountKeypadApplyKey('1500', 'مٹائیں'), '150');
  assert.equal(amountKeypadApplyKey('1500', 'حذف'), '150');
  assert.equal(amountKeypadApplyKey('1500', 'clear:'), '');
  assert.equal(amountKeypadLabel('مٹائیں'), '⌫');
});
test('5 keypad keycap and Devanagari digit enter the figure', () => {
  assert.equal(amountKeypadIsDigit('5️⃣'), true);
  assert.equal(amountKeypadAppendDigit('15', '५'), '155');
  assert.equal(amountKeypadDigitsOf('१५००'), '1500');
});
test('6 keypad lakh and hazar word figures read whole', () => {
  assert.equal(amountKeypadDigitsOf('1.5 lakh'), '150000');
  assert.equal(amountKeypadDigitsOf('۲ لاکھ'), '200000');
  assert.equal(amountKeypadDigitsOf('2 ہزار'), '2000');
  assert.equal(amountKeypadDigitsOf('1.5 lakhx'), '');
});
test('7 eod Urdu voided and status rows never count', () => {
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: 100, method: 'Cash', voided: 'ہاں' },
    { date: D, amount: 200, method: 'Cash', status: 'منسوخ' },
    { date: D, amount: 300, method: 'Cash', archived: 'yes.' },
  ], D);
  assert.equal(s.count, 0); assert.equal(s.total, 0);
});
test('8 eod Urdu method labels merge into one row each', () => {
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: 100, method: 'نقد' },
    { date: D, amount: 200, method: 'Cash' },
    { date: D, amount: 300, method: 'ایزی پیسہ' },
    { date: D, amount: 400, method: 'Easypaisa' },
    { date: D, amount: 500, method: 'جاز کیش' },
  ], D);
  assert.equal(s.methods.length, 3);
  assert.equal(s.methods.find((m) => m.method === 'Cash').total, 300);
  assert.equal(s.methods.find((m) => m.method === 'Easypaisa').total, 700);
  assert.equal(s.methods.find((m) => m.method === 'JazzCash').total, 500);
});
test('9 eod currency amount reads, damaged grouping refuses', () => {
  assert.equal(quickCollectEndOfDaySummary([{ date: D, amount: 'Rs. 1,500/-', method: 'Cash' }], D).total, 1500);
  assert.equal(formatEndOfDaySummaryAmount('۱۵۰۰ روپے'), 'PKR 1,500');
  assert.equal(formatEndOfDaySummaryAmount('Rs. 1,0,00'), 'Not set');
});
test('10 eod amountCents read separately past damaged amount', () => {
  const row2 = { date: D, amountCents: '200000', method: 'Cash' };
  Object.defineProperty(row2, 'amount', { get() { throw new Error('x'); } });
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: 'bad', amountCents: 150000, method: 'Cash' }, row2,
  ], D);
  assert.equal(s.count, 2); assert.equal(s.total, 3500); assert.equal(s.cashTotal, 3500);
});
test('11 eod compound placeholder method is unrecorded cash', () => {
  const s = quickCollectEndOfDaySummary([
    { date: D, amount: 100, method: 'N/A / نامعلوم' },
    { date: D, amount: 200, method: 'unknown.' },
  ], D);
  assert.equal(s.methods.length, 1);
  assert.equal(s.methods[0].method, 'Method not recorded');
  assert.equal(s.cashTotal, 300);
});
test('12 eod hash id dedupes, compound placeholder id never dedupes', () => {
  const s = quickCollectEndOfDaySummary([
    { id: '#12', date: D, amount: 100, method: 'Cash' },
    { id: '12', date: D, amount: 100, method: 'Cash' },
    { id: 'N/A / نامعلوم', date: D, amount: 50, method: 'Cash' },
    { id: 'N/A / نامعلوم', date: D, amount: 50, method: 'Cash' },
  ], D);
  assert.equal(s.count, 3); assert.equal(s.total, 200);
});
test('13 eod slash and dot dates canonicalise, impossible refuses', () => {
  assert.equal(isStrictEndOfDaySummaryDate('2026/12/20'), true);
  assert.equal(quickCollectEndOfDaySummary([{ date: '2026.12.20', amount: 100, method: 'Cash' }], '2026/12/20').total, 100);
  assert.equal(isStrictEndOfDaySummaryDate('2026/02/30'), false);
});
test('14 eod Urdu negated digital is cash', () => {
  assert.equal(isEndOfDayCashMethod('آن لائن نہیں، نقد'), true);
  assert.equal(isEndOfDayCashMethod('آن لائن'), false);
});
test('15 mohalla compound placeholder is unassigned, never an option', () => {
  assert.equal(quickCollectMohallaFilterKey('N/A / نامعلوم'), 'unassigned');
  assert.equal(quickCollectMohallaFilterKey('unknown.'), 'unassigned');
  assert.equal(quickCollectMohallaFilterKey('نامعلوم۔'), 'unassigned');
  assert.ok(!quickCollectMohallaFilterOptionsHtml(['N/A / نامعلوم', 'Bani'], '').includes('نامعلوم'));
});
test('16 mohalla Arabic-script variants match the Urdu spelling', () => {
  assert.equal(quickCollectMohallaFilterMatches({ mohalla: 'بني' }, 'بنی'), true);
  assert.equal(quickCollectMohallaFilterMatches({ mohalla: 'محله كشتى' }, 'کشتی'), true);
});
test('17 mohalla totalDuesCents read separately past damaged dues', () => {
  const e = { id: '1', name: 'A', mohalla: 'Bani', totalDuesCents: 150000 };
  Object.defineProperty(e, 'totalDues', { get() { throw new Error('x'); } });
  const c = quickCollectMohallaPendingCounts([
    e, { id: '2', name: 'B', mohalla: 'Bani', totalDues: 'bad', totalDuesCents: '50000' },
  ], ['Bani']);
  assert.equal(c.totalPendingPkr, 2000);
  assert.equal(c.rows[0].pendingPkr, 2000);
});
test('18 mohalla hash and prefix ids dedupe to one customer', () => {
  assert.equal(filterQuickCollectByMohalla([
    { id: '#12', name: 'A', mohalla: 'Bani' },
    { id: '12', name: 'A', mohalla: 'Bani' },
    { id: 'CUST-013', name: 'B', mohalla: 'Bani' },
    { id: 'cust_13', name: 'B', mohalla: 'Bani' },
  ], 'Bani').length, 2);
});
test('19 mohalla punctuation key and numeric list entry resolve', () => {
  assert.equal(quickCollectMohallaFilterKey('(Bani)'), 'banii');
  assert.equal(quickCollectMohallaFilterKey('Bani.'), 'banii');
  assert.equal(resolveQuickCollectMohallaFilter('2', [2, 'Bani']), '2');
  assert.ok(quickCollectMohallaFilterOptionsHtml([2, 'Bani'], '2').includes('value="2" selected'));
});
test('20 mohalla throwing getter entry never crashes filter or counts', () => {
  const e = { id: '1', name: 'A', mohalla: 'Bani', totalDues: 1500 };
  Object.defineProperty(e, 'note', { enumerable: true, get() { throw new Error('x'); } });
  const f = filterQuickCollectByMohalla([e], 'Bani');
  const c = quickCollectMohallaPendingCounts([e], ['Bani']);
  assert.equal(f.length, 1); assert.equal(f[0].id, '1');
  assert.equal(c.totalPendingPkr, 1500);
});
