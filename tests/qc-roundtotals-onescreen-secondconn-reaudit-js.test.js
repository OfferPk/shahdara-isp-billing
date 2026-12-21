// Quick Collect round-totals / one-screen / second-connection
// re-audit pins (20 fixes). Pattern-fake figures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../quick-collect-round-totals.js';
import * as O from '../quick-collect-one-screen.js';
import * as S from '../quick-collect-second-connection.js';
const START = Date.parse('2026-12-20T08:00:00.000Z');
const AT = '2026-12-20T08:30:00.000Z';
const link = { customer: 'c1', primaryConnection: 'House', linkedConnection: 'Shop', dateUnlinked: '' };
const getter = (obj, key) => Object.defineProperty(obj, key, { get() { throw new Error('damaged'); } });
const checks = [
['1 R amount currency+lakh', () => R.formatRoundTotalsAmount('Rs. 1,50,000/-') === 'PKR 150,000' && R.formatRoundTotalsAmount('۱۵۰۰ روپے') === 'PKR 1,500' && R.formatRoundTotalsAmount('1,0,00') === 'Not set' && R.formatRoundTotalsAmount('1.5e3') === 'Not set'],
['2 R voided urdu/punct', () => { const t = R.quickCollectRoundTotals([
  { id:'a', amount:100, recordedAt:AT, voided:'ہاں' }, { id:'b', amount:100, recordedAt:AT, status:'cancelled!' },
  { id:'c', amount:100, recordedAt:AT, archived:'yes.' }, { id:'d', amount:50, recordedAt:AT }], START);
  return t.count === 1 && t.total === 50; }],
['3 R id hash/urdu dedupe, urdu placeholder no identity', () => { const t = R.quickCollectRoundTotals([
  { id:'#12', amount:100, recordedAt:AT }, { id:'۱۲', amount:100, recordedAt:AT },
  { id:'نامعلوم', amount:10, recordedAt:AT }, { id:'نامعلوم', amount:10, recordedAt:AT }], START);
  return t.count === 3 && t.total === 120; }],
['4 R amountCents separate fallback + amount getter', () => { const row = getter({ id:'a', amountCents:150000, recordedAt:AT }, 'amount');
  const t = R.quickCollectRoundTotals([row, { id:'b', amount:'garbage', amountCents:50000, recordedAt:AT }], START);
  return t.count === 2 && t.total === 2000; }],
['5 R stamp epoch/slash/impossible', () => R.roundStampMs(START + 1000) === START + 1000 && R.roundStampMs(0) === null
  && R.roundStampMs('2026/12/20T08:30:00.000Z') === Date.parse(AT) && R.roundStampMs('2026/02/30T08:00:00.000Z') === null],
['6 R text currency total + getter isolation, string count pin', () => R.quickCollectRoundTotalsText({ count:3, total:'Rs. 9000/-' }) === 'Round: 3 · PKR 9,000'
  && R.quickCollectRoundTotalsText(getter({ total:100 }, 'count')) === 'Round: 0'
  && R.quickCollectRoundTotalsText(getter({ count:2 }, 'total')) === 'Round: 2 · Not set'
  && R.quickCollectRoundTotalsText({ count:'2', total:100 }) === 'Round: 0'],
['7 R row getter isolation', () => { const a = getter({ id:'a', amount:100, recordedAt:AT }, 'voided');
  const b = getter({ id:'b', amount:100 }, 'recordedAt'); const c = getter({ amount:50, recordedAt:AT }, 'id');
  const t = R.quickCollectRoundTotals([a, b, c], START); return t.count === 2 && t.total === 150; }],
['8 O amount currency/arabic-decimal/tatweel, ascii comma pin', () => O.quickCollectOneScreenAmountCents('Rs. 1500/-') === 150000
  && O.quickCollectOneScreenAmountCents('۱۵۰۰٫۵ روپے') === 150050 && O.quickCollectOneScreenAmountCents('15ـ00') === 150000
  && O.quickCollectOneScreenAmountCents('1,500') === null && O.quickCollectOneScreenAmountCents('1.5e3') === null],
['9 O customer urdu archived/placeholder/hash number', () => { const opts = O.quickCollectOneScreenCustomerOptions([
  { id:'a', name:'Fake A', archived:'ہاں' }, { id:'b', name:'نامعلوم' }, { id:'نامعلوم', name:'Fake C' },
  { id:'d', name:'Fake D', customerNumber:'#12' }]);
  return opts.length === 1 && opts[0].label === 'Fake D (#12)'; }],
['10 O method case/urdu/punct dedupe+resolve', () => O.quickCollectOneScreenMethodOptions(['Cash','cash','CASH.','نقد']).length === 1
  && O.quickCollectOneScreenResolveMethod('EASYPAISA', ['Cash','Easypaisa']) === 'Easypaisa'
  && O.quickCollectOneScreenResolveMethod('نقد', ['Cash','Easypaisa']) === 'Cash'
  && O.quickCollectOneScreenMethodKind('ایزی پیسہ') === 'easypaisa'],
['11 O date/month separators normalize', () => { const d = O.quickCollectOneScreenDraft({ customerId:'c1', amountText:'100', method:'Cash', methods:['Cash'], dateText:'2026/12/20', month:'2026.12' });
  return O.quickCollectOneScreenIsStrictDate('2026/12/20') === true && O.quickCollectOneScreenIsStrictDate('2026/02/30') === false
    && d.ok === true && d.draft.date === '2026-12-20' && d.draft.month === '2026-12'; }],
['12 O combobox dues currency/cents/mohalla-urdu', () => { const row = getter({ id:'b', name:'Fake B', mohalla:'نامعلوم', totalDuesCents:200000 }, 'totalDues');
  const ch = O.quickCollectOneScreenComboboxChoices([
    { id:'a', name:'Fake A', mohalla:'Fake Mohalla', totalDues:'Rs. 1,50,000/-' }, row,
    { id:'c', name:'Fake C', totalDues:100, archived:'ہاں' }]);
  return ch.length === 2 && ch[0].totalDues === 150000 && ch[1].totalDues === 2000 && ch[1].mohalla === 'Not recorded'; }],
['13 O filter arabic variants/tatweel/hash-urdu', () => { const ch = [{ name:'بنیادی Fake', number:'12', mohalla:'Fake Mohalla' }];
  return O.quickCollectOneScreenComboboxFilter(ch, 'بنيادي').length === 1
    && O.quickCollectOneScreenComboboxFilter(ch, '#۱۲').length === 1
    && O.quickCollectOneScreenComboboxFilter(ch, 'بنیـادی').length === 1; }],
['14 O draft method urdu/punct canonical, urdu placeholder customer', () => { const d = O.quickCollectOneScreenDraft({ customerId:'c1', amountText:'100', method:'نقد', methods:['Cash','Easypaisa'] });
  const e = O.quickCollectOneScreenDraft({ customerId:'c1', amountText:'100', method:'Easypaisa.', methods:['Cash','Easypaisa'] });
  return d.ok && d.draft.method === 'Cash' && e.ok && e.draft.method === 'Easypaisa'
    && O.quickCollectOneScreenDraft({ customerId:'نامعلوم', amountText:'100', method:'Cash' }).field === 'customer'; }],
['15 S amount currency/lakh/bad-grouping/cents-string/getter', () => S.secondConnectionAmountCents({ amount:'Rs. 1,50,000/-' }) === 15000000
  && S.secondConnectionAmountCents({ amount:'1,0,00' }) === null
  && S.secondConnectionAmountCents({ amountCents:'۱۵۰۰۰۰' }) === 150000
  && S.secondConnectionAmountCents(getter({ amount:100 }, 'amountCents')) === 10000],
['16 S link urdu placeholder unlink/archived/status', () => S.secondConnectionActiveLink([{ ...link, dateUnlinked:'نامعلوم' }], 'c1')?.linkedConnection === 'Shop'
  && S.secondConnectionActiveLink([{ ...link, archived:'ہاں' }], 'c1') === null
  && S.secondConnectionActiveLink([{ ...link, status:'منسوخ' }], 'c1') === null],
['17 S link hash/urdu customer, arabic-variant same connection', () => S.secondConnectionActiveLink([{ ...link, customer:'۱۲' }], '#12')?.linkedConnection === 'Shop'
  && S.secondConnectionActiveLink([{ customer:'c1', primaryConnection:'بنیادی', linkedConnection:'بنيادي' }], 'c1') === null
  && S.secondConnectionActiveLink([{ customer:'c1', primaryConnection:'بنیادی', linkedConnection:'Shop' }, { customer:'c1', primaryConnection:'بنيادي', linkedConnection:'Shop' }], 'c1') !== null],
['18 S step remaining-string/voided-urdu/arabic connection/method placeholder', () => { const links = [{ customer:'c1', primaryConnection:'بنیادی', linkedConnection:'Shop' }];
  const step = S.secondConnectionStep({ links, customerId:'c1', firstPayment:{ connection:'بنيادي', amountCents:10000, method:'نامعلوم' }, remainingDuesCents:'۱۵۰۰۰۰' });
  return step?.secondConnection === 'Shop' && step.suggestedCents === 150000 && step.method === ''
    && S.secondConnectionStep({ links:[link], customerId:'c1', firstPayment:{ amountCents:10000, method:'Cash', voided:'ہاں' }, remainingDuesCents:5000 }) === null; }],
['19 S format/total/summary typed', () => S.formatSecondConnectionAmount('Rs. 1500/-') === 'PKR 1,500'
  && S.secondConnectionTotalCents('150000', '۵۰۰۰۰') === 200000
  && S.secondConnectionSummaryText({ firstConnection:'House', secondConnection:'Shop', firstPaymentCents:10000, suggestedCents:5000 }, '۶۰۰۰').includes('PKR 60')
  && S.secondConnectionSummaryText({ firstConnection:'نامعلوم', secondConnection:'Shop', firstPaymentCents:10000, suggestedCents:5000 }) === ''],
['20 S html suggested-string/method-urdu-placeholder/getter', () => { const h = S.secondConnectionStepHtml({ firstConnection:'House', secondConnection:'Shop', firstPaymentCents:10000, suggestedCents:'150000', method:'نامعلوم' });
  return h.includes('value="1500.00"') && !h.includes('Method:')
    && S.secondConnectionStepHtml(getter({ secondConnection:'Shop', suggestedCents:5000 }, 'firstConnection')) === ''; }],
];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(fn(), true); });
}
