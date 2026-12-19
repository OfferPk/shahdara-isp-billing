// Quick Collect pkr-notes / split-total / pending-receipt-month JS batch.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { breakdownPkrNotes, pkrNoteChipsMarkup, sanitizePkrNoteCount, countPkrNotesTotal, noteCountDiscrepancy } from '../pkr-notes.js';
import { formatSplitTotalAmount, splitTotalLegAmount, splitTotalAmount, splitTotalLineText } from '../split-total.js';
import { isValidReceiptMonth, deriveReceiptSendMonth, formatReceiptMonthLong, formatReceiptMonthShort, pendingReceiptForShare } from '../pending-receipt-month.js';

test('1 pkr breakdown: Urdu-digit and comma amounts break into notes', () => {
  assert.deepEqual(breakdownPkrNotes('۱۵۰۰').notes, [{denomination:1000,count:1},{denomination:500,count:1}]);
  assert.equal(breakdownPkrNotes('1,500').notes.length, 2);
  assert.ok(pkrNoteChipsMarkup('۳۰۰۰').includes('×3'));
});
test('2 pkr breakdown: boolean/array/Infinity/hex/exponent never become money', () => {
  for (const v of [true, [1500], Infinity, '0x3e8', '1e3', {}]) assert.deepEqual(breakdownPkrNotes(v), {notes:[],remainder:0});
});
test('3 note count: Urdu-digit and comma counts parse', () => {
  assert.equal(sanitizePkrNoteCount('۳'), 3);
  assert.equal(countPkrNotesTotal({1000:'۲', 500:'1,0'}), 7000);
});
test('4 note count: boolean/array/hex counts are zero, fractions still floor', () => {
  for (const v of [true, [3], '0x3', '1e2']) assert.equal(sanitizePkrNoteCount(v), 0);
  assert.equal(sanitizePkrNoteCount(2.9), 2);
});
test('5 discrepancy: Urdu-digit and comma figures compare', () => {
  assert.equal(noteCountDiscrepancy('۱۵۰۰','۱۰۰۰'), 500);
  assert.equal(noteCountDiscrepancy('1,500','1,000'), 500);
});
test('6 discrepancy: boolean/array never count as cash', () => {
  assert.equal(noteCountDiscrepancy(true, 0), 0);
  assert.equal(noteCountDiscrepancy([1500], 1000), -1000);
});
test('7 split leg: Urdu and Arabic-Indic digit legs parse', () => {
  assert.equal(splitTotalLegAmount('۱۵۰۰'), 1500);
  assert.equal(splitTotalLegAmount('١٥٠٠'), 1500);
  assert.equal(splitTotalLineText('۲۰۰۰','۱۰۰۰'), 'Split total: PKR 3,000 (leg 1 + leg 2)');
});
test('8 split leg: hex/exponent/array/sub-paisa legs refused', () => {
  for (const v of ['0x3e8','1e3',[1500],'1500.505',{}]) assert.equal(splitTotalLegAmount(v), 0);
});
test('9 split total is paisa-exact', () => {
  assert.equal(splitTotalAmount(0.1, 0.2), 0.3);
  assert.equal(splitTotalAmount('100.10','200.20'), 300.3);
});
test('10 split format: boolean/null/empty/negative print nothing', () => {
  for (const v of [true, null, '', -500, undefined]) assert.equal(formatSplitTotalAmount(v), '');
});
test('11 split format: Urdu-digit and comma strings format', () => {
  assert.equal(formatSplitTotalAmount('۱۵۰۰'), 'PKR 1,500');
  assert.equal(formatSplitTotalAmount('1,500.5'), 'PKR 1,500.5');
});
test('12 receipt month: Urdu-digit month is valid and canonical', () => {
  assert.equal(isValidReceiptMonth('۲۰۲۶-۱۱'), true);
  assert.equal(deriveReceiptSendMonth({month:'۲۰۲۶-۱۱'}), '2026-11');
});
test('13 receipt month: Urdu-digit payment date derives the month', () => {
  assert.equal(deriveReceiptSendMonth({date:'۲۰۲۶-۱۱-۱۵'}), '2026-11');
  assert.equal(formatReceiptMonthLong('۲۰۲۶-۱۱'), 'November 2026');
  assert.equal(formatReceiptMonthShort('۲۰۲۶-۱۱'), 'Nov 2026');
});
test('14 receipt month: year 0000 is never a bill month', () => {
  assert.equal(isValidReceiptMonth('0000-11'), false);
  assert.equal(deriveReceiptSendMonth({month:'0000-11', date:'0000-11-15'}), '');
});
test('15 share amount: Urdu/comma parses, boolean/negative/Infinity zero', () => {
  assert.equal(pendingReceiptForShare({amount:'۱,۵۰۰'}, {}).amount, 1500);
  for (const v of [true, -500, Infinity, [1500]]) assert.equal(pendingReceiptForShare({amount:v}, {}).amount, 0);
});
test('16 share billAmount: Urdu parses, boolean/negative omitted', () => {
  assert.equal(pendingReceiptForShare({billAmount:'۳۰۰۰'}, {}).billAmount, 3000);
  assert.ok(!('billAmount' in pendingReceiptForShare({billAmount:true}, {})));
  assert.ok(!('billAmount' in pendingReceiptForShare({billAmount:-5}, {})));
});
test('17 share identity: object id/name/method never forge a receipt', () => {
  const out = pendingReceiptForShare({id:{x:1}, method:{x:1}}, {id:{x:1}, name:{x:1}, customerNumber:{x:1}});
  assert.deepEqual([out.id, out.customerId, out.customerName, out.method, out.customerNumber], ['', '', '', '', null]);
  const ok = pendingReceiptForShare({id:'pay-1', method:' Cash '}, {id:'cust-1', name:' Fake Customer ', customerNumber:7});
  assert.deepEqual([ok.id, ok.customerName, ok.method, ok.customerNumber], ['pay-1','Fake Customer','Cash',7]);
});
test('18 share date: invalid date blank, Urdu date canonical', () => {
  assert.equal(pendingReceiptForShare({date:'2026-02-30'}, {}).date, '');
  assert.equal(pendingReceiptForShare({date:'۲۰۲۶-۱۱-۱۵'}, {}).date, '2026-11-15');
});
