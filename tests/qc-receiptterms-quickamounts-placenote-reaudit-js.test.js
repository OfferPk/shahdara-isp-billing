// Slot 3 Quick Collect receipt-terms + one-screen-quick-amounts +
// collection-place-note re-audit pins (20 fixes). Pattern-fake only.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../receipt-terms.js';
import * as A from '../one-screen-quick-amounts.js';
import * as C from '../collection-place-note.js';
const F = (o) => A.oneScreenQuickAmountFigures(o);
const checks = [
['1 T flag words',()=>['TRUE',' true ','yes','ہاں','1',1].every(v=>T.receiptTermsNoteHtml({contactActions:v}).includes('wa.me'))&&['false','0','no','نہیں',0].every(v=>!T.receiptTermsNoteHtml({contactActions:v}).includes('wa.me'))],
['2 T throwing flag getter',()=>{const o=Object.defineProperty({},'contactActions',{get(){throw Error('x')}});const h=T.receiptTermsNoteHtml(o);return h.includes('receipt-urdu-notice')&&!h.includes('wa.me');}],
['3 T options bag true/string',()=>T.receiptTermsNoteHtml(true).includes('wa.me')&&T.receiptTermsNoteHtml('true').includes('wa.me')&&T.receiptTermsNoteHtml('ہاں').includes('wa.me')&&!T.receiptTermsNoteHtml('false').includes('wa.me')],
['4 T flag punctuation/Urdu no',()=>T.receiptTermsNoteHtml({contactActions:'ہاں۔'}).includes('wa.me')&&T.receiptTermsNoteHtml({contactActions:'yes.'}).includes('wa.me')&&!T.receiptTermsNoteHtml({contactActions:'نہیں۔'}).includes('wa.me')],
['5 A Rs:/PKR/روپے',()=>F({fullDues:'Rs: 1500'}).full===1500&&F({fullDues:'PKR 1500'}).full===1500&&F({fullDues:'1500 روپے'}).full===1500&&F({fullDues:'Rs.1500'}).full===1500],
['6 A lakh/hazar words',()=>F({fullDues:'1.5 lakh'}).full===150000&&F({fullDues:'2 ہزار'}).full===2000&&F({fullDues:'۲ لاکھ'}).full===200000&&F({fullDues:'1500lakh'}).full===null],
['7 A space grouping',()=>F({fullDues:'1 500'}).full===1500&&F({fullDues:'1 50 000'}).full===150000&&F({fullDues:'1 50 0'}).full===null&&F({fullDues:'1,500'}).full===null],
['8 A keycap/Devanagari',()=>F({fullDues:'1️⃣500'}).full===1500&&F({fullDues:'१५००'}).full===1500],
['9 A buttons typed Rs:/space',()=>{const h=A.oneScreenQuickAmountButtonsHtml({full:'Rs: 1 500',half:'750',package:'2 ہزار'});return h.includes('data-qab-amount="1500"')&&h.includes('data-qab-amount="2000"');}],
['10 A cents fields separate',()=>{const f=F({fullDues:'bad',fullDuesCents:150000,packagePriceCents:'200000'});return f.full===1500&&f.half===750&&f.package===2000;}],
['11 A buttons cents fields',()=>{const h=A.oneScreenQuickAmountButtonsHtml({fullCents:150000,halfCents:75000,packageCents:200000});return h.includes('data-qab-amount="1500"')&&h.includes('data-qab-amount="750"')&&h.includes('data-qab-amount="2000"');}],
['12 A 1500/- notation',()=>F({fullDues:'1500/-'}).full===1500&&F({fullDues:'Rs 1500/-'}).full===1500&&F({fullDues:'1500abc'}).full===null],
['13 C Urdu placeholder',()=>{const n=C.normalizeCollectionNote({collectedBy:'نامعلوم',place:'shop',mohalla:'نامعلوم۔',collectionMohalla:'Mohalla A'});return n&&!n.collectedBy&&n.place==='shop'&&n.mohalla==='Mohalla A';}],
['14 C compound placeholder',()=>{const n=C.normalizeCollectionNote({collectedBy:'unknown:',place:'field',mohalla:'unknown۔'});return n&&!n.collectedBy&&n.place==='field'&&!n.mohalla;}],
['15 C place Urdu/colon, counter stays dropped',()=>C.normalizeCollectionPlace('counter')===''&&C.normalizeCollectionPlace('دکان پر')==='shop'&&C.normalizeCollectionPlace('میدان')==='field'&&C.normalizeCollectionPlace('SHOP:')==='shop'&&C.normalizeCollectionPlace('field.')==='field'],
['16 C isCollectionPlace aliases',()=>C.isCollectionPlace('shop counter')&&C.isCollectionPlace('دکان')&&C.isCollectionPlace('field-visit')&&!C.isCollectionPlace('office')],
['17 C labels placeholder/throwing separate',()=>{const labels=Object.defineProperty({collectedBy:'نامعلوم',shop:'نامعلوم۔'},'field',{get(){throw Error('x')}});const t=C.collectionNoteLineText({collectedBy:'Collector One',place:'shop',mohalla:'Mohalla A'},labels);return t.includes('Collected by Collector One')&&t.includes('Shop');}],
['18 C numeric mohalla/collector',()=>{const n=C.normalizeCollectionNote({collectedBy:7,place:'shop',mohalla:13});return n&&n.collectedBy==='7'&&n.mohalla==='13';}],
['19 C slice combining/ZWJ safe',()=>{const name='A'.repeat(99)+'e\u0301'+'B'.repeat(10);const n=C.normalizeCollectionNote({collectedBy:name,place:'shop'});return n.collectedBy.length<=100&&!n.collectedBy.endsWith('e');}],
['20 C noteOf alternate keys separate',()=>{const p=Object.defineProperty({collectedBy:'Collector One',place:'field',mohalla:'Mohalla A'},'collectionPlace',{get(){throw Error('x')}});const n=C.collectionNoteOf(p);return n&&n.place==='field'&&n.mohalla==='Mohalla A';}],
];
for (const [name, fn] of checks) {
  test(name, () => assert.ok(fn()));
}
