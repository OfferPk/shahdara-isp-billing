import test from 'node:test';
import assert from 'node:assert/strict';
import { historyGapViewMonthOf, historyGapViewDelta, formatGapViewAmount, historyGapViewTotals, historyGapViewGapText, historyGapViewSummaryText, historyGapViewGaps } from '../history-gap-view.js';
import { formatDisputedFlagAmount, historyDisputedFlagCaseRefForEntry, historyDisputedFlagSummaryText, historyDisputedFlagListHtml, historyDisputedFlagCounts, filterHistoryEntriesByDisputedFlag } from '../history-disputed-flag.js';
import { historyEntryAnnotationKey, normalizeHistoryEntryAnnotations, formatHistoryEntryAnnotationAmount, historyEntryAnnotationRunningNote, historyEntryAnnotationOptionText, historyEntryAnnotationFormHtml, historyAnnotatedListHtml, recordHistoryEntryAnnotation } from '../history-entry-annotation.js';

const E = (o={}) => ({ type:'payment', date:'2026-11-06', month:'2026-11', amountCents:300000, runningBalanceCents:0, note:'', method:'Cash', ref:'PAY-1', voided:false, ...o });
const C = (o={}) => ({ id:'CASE-1', customerId:'CUST-1', billId:'BILL-1', billMonth:'2026-11', status:'open', ...o });

test('1 gap: calendar-impossible date has no month, leap day does', () => {
  assert.equal(historyGapViewMonthOf(E({month:'',date:'2026-02-31'})), '');
  assert.equal(historyGapViewMonthOf(E({month:'',date:'2026-04-31'})), '');
  assert.equal(historyGapViewMonthOf(E({month:'',date:'2024-02-29'})), '2024-02');
});
test('2 gap: hex/exponent/array figures are not money, grouped figure is', () => {
  assert.equal(formatGapViewAmount('0x10'), 'PKR 0');
  assert.equal(formatGapViewAmount('1e5'), 'PKR 0');
  assert.equal(formatGapViewAmount([150000]), 'PKR 0');
  assert.equal(historyGapViewDelta(E({type:'charge',amountCents:'0x10'})), 0);
  assert.equal(formatGapViewAmount('PKR 1,500'), 'PKR 15');
});
test('3 gap: negative amount moves nothing', () => {
  assert.equal(historyGapViewDelta(E({type:'charge',amountCents:-200000})), 0);
  assert.equal(historyGapViewDelta(E({type:'payment',amountCents:-200000})), 0);
});
test('4 gap: totals dedupe months and ignore invalid gaps', () => {
  const g={month:'2026-10',billedCents:200000,paidCents:0,stillOwedCents:200000};
  assert.deepEqual(historyGapViewTotals([g,{...g},{month:'bad',billedCents:999},null]), {gapCount:1,billedCents:200000,paidCents:0,stillOwedCents:200000});
});
test('5 gap: forged label ignored, label derived from month', () => {
  assert.equal(historyGapViewGapText({month:'2026-10',label:'Forged Month',entryCount:1,billedCents:200000,stillOwedCents:200000}), 'October 2026 · No payment · Billed PKR 2,000 · Still owed PKR 2,000');
  assert.equal(historyGapViewGapText({month:'bad',label:'Forged',entryCount:1,billedCents:1,stillOwedCents:1}), '');
});
test('6 gap: same-length different full history still shows full line', () => {
  const shown=[E({type:'charge',month:'2026-10',date:'2026-10-01',amountCents:200000}),E({month:'2026-11',date:'2026-11-05'})];
  const full=[E({type:'charge',month:'2026-09',date:'2026-09-01',amountCents:200000}),E({type:'charge',month:'2026-10',date:'2026-10-01',amountCents:200000})];
  assert.match(historyGapViewSummaryText(shown,full), /Full history: 2 missing months/);
});
test('7 disputed: bool/hex/array figures are not money', () => {
  assert.equal(formatDisputedFlagAmount(true), 'PKR 0');
  assert.equal(formatDisputedFlagAmount('0x10'), 'PKR 0');
  assert.equal(formatDisputedFlagAmount([150000]), 'PKR 0');
  assert.match(historyDisputedFlagSummaryText([E({amountCents:true})],[E()],'disputed','','','','all','all'), /Subtotal PKR 0/);
});
test('8 disputed: case id with whitespace or bidi never flags', () => {
  assert.equal(historyDisputedFlagCaseRefForEntry(E(),[C({id:'CASE 1'})],'CUST-1'), '');
  assert.equal(historyDisputedFlagCaseRefForEntry(E(),[C({id:'CASE\u202e1'})],'CUST-1'), '');
  assert.equal(historyDisputedFlagCaseRefForEntry(E(),[C()],'CUST-1'), 'CASE-1');
});
test('9 disputed: bill month must be strict YYYY-MM', () => {
  assert.equal(historyDisputedFlagCaseRefForEntry(E({ref:'',month:'2026-13'}),[C({billId:'',billMonth:'2026-13'})],'CUST-1'), '');
  assert.equal(historyDisputedFlagCaseRefForEntry(E({ref:'',month:'Nov 2026'}),[C({billId:'',billMonth:'Nov 2026'})],'CUST-1'), '');
});
test('10 disputed: type label folds case and ignores prototype keys', () => {
  assert.match(historyDisputedFlagListHtml([E({type:'CHARGE'})]), /Charge ·/);
  assert.match(historyDisputedFlagListHtml([E({type:'constructor'})]), /Payment ·/);
  assert.doesNotMatch(historyDisputedFlagListHtml([E({type:'constructor'})]), /function/);
});
test('11 disputed: summary type/method prototype labels ignored', () => {
  const s=historyDisputedFlagSummaryText([E()],[E()],'disputed','','','','constructor','constructor');
  assert.doesNotMatch(s,/function/); assert.equal(s,'1 entry of 1 · Disputed only · Subtotal PKR 3,000');
});
test('12 disputed: object method/note cleaned and credit source shown', () => {
  const html=historyDisputedFlagListHtml([E({type:'credit',source:'adjustment',method:{},note:true,date:{}})]);
  assert.doesNotMatch(html,/\[object|true/); assert.match(html,/Source: adjustment/); assert.match(html,/date not recorded/);
});
test('13 disputed: spaced stored ref counts nowhere and shows nowhere', () => {
  const rows=[E({disputedCaseRef:'   '}),E({ref:'PAY-2',disputedCaseRef:'CASE 1'})];
  assert.deepEqual(historyDisputedFlagCounts(rows),{total:2,disputed:0});
  assert.equal(filterHistoryEntriesByDisputedFlag(rows,'disputed').length,0);
  assert.doesNotMatch(historyDisputedFlagListHtml(rows),/Disputed/);
});
test('14 annotation: ref must be one plain token string', () => {
  assert.equal(historyEntryAnnotationKey({type:'payment',ref:'PAY 1'}),'');
  assert.equal(historyEntryAnnotationKey({type:'payment',ref:'PAY\u202e1'}),'');
  assert.equal(historyEntryAnnotationKey({type:'payment',ref:123}),'');
  assert.equal(historyEntryAnnotationKey({type:'payment',ref:'PAY-1'}),'payment:PAY-1');
});
test('15 annotation: non-string customer/text/by/id never become text', () => {
  assert.deepEqual(normalizeHistoryEntryAnnotations([{id:{},customerId:{},entryType:'payment',entryRef:'PAY-1',text:'note',date:'2026-11-07',by:{}}]),[]);
  const list=normalizeHistoryEntryAnnotations([{id:'bad id',customerId:'CUST-1',entryType:'payment',entryRef:'PAY-1',text:{},date:'2026-11-07',by:true}]);
  assert.deepEqual(list,[]);
  const ok=normalizeHistoryEntryAnnotations([{id:'bad id',customerId:'CUST-1',entryType:'payment',entryRef:'PAY-1',text:'note',date:'2026-11-07',by:{}}]);
  assert.equal(ok[0].id,'hea-1'); assert.equal(ok[0].by,'');
});
test('16 annotation: cap is surrogate-safe and bidi stripped', () => {
  const list=recordHistoryEntryAnnotation([],{customerId:'CUST-1',entry:E(),text:'a'.repeat(299)+'\u{1F600}tail\u202e',date:'2026-11-07',by:'Op\u202e'});
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(list[0].text));
  assert.doesNotMatch(list[0].text+list[0].by,/\u202e/);
});
test('17 annotation: hex/exponent/array figures are not money', () => {
  assert.equal(formatHistoryEntryAnnotationAmount('0x10'),'PKR 0');
  assert.equal(formatHistoryEntryAnnotationAmount([150000]),'PKR 0');
  assert.equal(historyEntryAnnotationRunningNote('1e5'),'Settled');
});
test('18 annotation: option label prototype-safe and forged date cleaned', () => {
  assert.match(historyEntryAnnotationOptionText(E({type:'constructor',date:{}})),/date not recorded · Payment/);
  assert.doesNotMatch(historyEntryAnnotationOptionText(E({type:'constructor'})),/function/);
});
test('19 annotation: form offers duplicate entry key once', () => {
  const html=historyEntryAnnotationFormHtml([E(),E()],[],'CUST-1','2026-11-07');
  assert.equal((html.match(/value="payment:PAY-1"/g)||[]).length,1);
});
test('20 annotation: credit source shown, object details and spaced disputed ref cleaned', () => {
  const html=historyAnnotatedListHtml([E({type:'credit',source:'adjustment',method:{},note:true,date:{},disputedCaseRef:'CASE 1'})],[],'CUST-1');
  assert.match(html,/Source: adjustment/); assert.doesNotMatch(html,/\[object|Disputed/);
});
