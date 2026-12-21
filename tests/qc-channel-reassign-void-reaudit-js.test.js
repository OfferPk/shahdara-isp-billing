// Quick Collect channel/reassign/void re-audit JS batch pins (20 fixes).
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ch from '../payment-channel.js';
import * as ra from '../payment-method-reassign.js';
import * as vd from '../payment-void-audit.js';
const REF=new Date('2026-10-29T00:00:00Z');
const state=(pay={},cust={},bill={})=>({customers:[{id:'c1',customerNumber:11,name:'Customer One',...cust,bills:[{month:'2026-10',dueAmount:3000,...bill,payments:[{id:'p1',date:'2026-10-06',amount:1000,method:'Cash',...pay}]}]}]});
const getP=s=>s.customers[0].bills[0].payments[0];
const safe=f=>{try{return f()}catch(e){return e}};
const vrec=(o={})=>({id:'v1',customerId:'c1',customerNumber:11,customerName:'Customer One',billMonth:'2026-10',paymentId:'p1',paymentDate:'2026-10-06',amount:1000,method:'Cash',voidReason:'Duplicate',voidedAt:'2026-10-07T00:00:00.000Z',...o});

test('1 ch-alias-fold', () => { assert.ok((() => (ch.normalizePaymentChannel('ｃａｓｈ')==='cash'&&ch.normalizePaymentChannel('cásh')==='cash'&&ch.normalizePaymentChannel('cаsh')==='cash'&&ch.normalizePaymentChannel('easypaisа')==='wallet'))()); });

test('2 ch-urdu-variant', () => { assert.ok((() => (ch.normalizePaymentChannel('ايزي پيسه')==='wallet'&&ch.normalizePaymentChannel('ایزی‌پیسہ')==='wallet'&&ch.normalizePaymentChannel('نقــد')==='cash'&&ch.normalizePaymentChannel('وَالیٹ')==='wallet'))()); });

test('3 ch-wrapped-punct', () => { assert.ok((() => (ch.normalizePaymentChannel('(Cash).')==='cash'&&ch.normalizePaymentChannel('cash via collector!')==='cash'&&ch.normalizePaymentChannel('"easypaisa"')==='wallet'&&ch.normalizePaymentChannel('cash2')===null&&ch.normalizePaymentChannel('cash wallet')===null))()); });

test('4 ch-variant-urdu', () => { assert.ok((() => (ch.normalizePaymentChannelVariant('اردو')==='urdu'&&ch.normalizePaymentChannelVariant('ur')==='urdu'&&ch.normalizePaymentChannelVariant('urdu-script')==='urdu'&&ch.paymentChannelInstructions('cash','اردو').variant==='urdu'))()); });

test('5 ch-placeholder-id', () => { assert.ok((() => (ch.normalizePaymentChannelRecord({customerId:'null',channel:'cash'})===null&&ch.normalizePaymentChannelRecord({customerId:'-',channel:'cash'})===null&&ch.normalizePaymentChannelRecord({customerId:'n/a',channel:'wallet'})===null&&ch.findPaymentChannel([{customerId:'undefined',channel:'cash'}],'undefined')===null))()); });

test('6 ch-label-clean', () => { assert.ok((() => {const s=ch.paymentChannelSummaryText([{customerId:'c1',channel:'cash'}],{summaryOne:'null',noChannelYet:'x\ny\u202e'});const h=ch.paymentChannelHtml({customerId:'c1',channel:'cash'},{preferredLabel:'Bad\nLabel\u202e ',cash:'undefined'});return s.includes('1 customer')&&h.includes('Bad Label')&&h.includes('Cash via collector')&&!h.includes('undefined')&&!h.includes('\n')})()); });

test('7 ch-retailor', () => { assert.ok((() => {const cash=ch.withPaymentInstructions('Reminder.','cash');const wal=ch.withPaymentInstructions(cash,'wallet');const again=ch.withPaymentInstructions(wal+'  \n','wallet');return wal.includes('Easypaisa/wallet')&&!wal.includes('pay the collector')&&again===wal})()); });

test('8 ch-draft-getter', () => { assert.ok((() => {const d={text:'Hi.',variant:'urdu'};Object.defineProperty(d,'extra',{enumerable:true,get(){throw new Error('x')}});const out=safe(()=>ch.tailorDraftWithPaymentChannel(d,[{customerId:'c1',channel:'cash'}],'c1'));return !(out instanceof Error)&&out.channel==='cash'&&out.text.includes('نقد')})()); });

test('9 settled-indic', () => { assert.ok((() => (ra.paymentShopSettledAmount({amount:1000,shopSettledAmount:'੫੦੦'})===500&&ra.paymentShopSettledAmount({amount:1000,shopSettledAmount:'٥٠٠٫٥٠'})===500.5&&vd.sanitizeVoidPayments([vrec({amount:'੧੦੦੦'})])[0]?.amount===1000))()); });

test('10 settled-getter', () => { assert.ok((() => {const p={amount:1000,shopSettled:true};Object.defineProperty(p,'shopSettledAmount',{get(){throw new Error('x')}});const lock=ra.paymentChannelLock(p);const v=safe(()=>vd.voidPayment(state({shopSettled:true,shopSettledAmount:undefined}),'c1','2026-10','p1',{voidReason:'Dup'}));return lock?.reason==='shop-settled'&&ra.paymentShopSettledAmount(p)===1000&&String(v).includes('handed over')})()); });

test('11 voided-variants', () => { assert.ok((() => (ra.paymentChannelLock({voided:'yes'})?.reason==='voided'&&ra.paymentChannelLock({voided:'VOID'})?.reason==='voided'&&vd.isVoidedPayment({voided:'1'})&&vd.isVoidedPayment({voided:'voided'})&&vd.voidBadgeMarkup({voided:'yes',voidReason:'Dup'}).includes('VOID')&&ra.channelActionMarkup({id:'p1',method:'Cash',voided:'yes'},{customerId:'c1',month:'2026-10'})===''))()); });

test('12 ra-method-sep', () => { assert.ok((() => {const n=ra.reassignPaymentMethod(state(),'c1','2026-10','p1',{method:'cash-at-hassan-shop'},REF);const m=safe(()=>ra.reassignPaymentMethod(state(),'c1','2026-10','p1',{method:'Ｃａｓｈ ａｔ Ｈａｓｓａｎ ｓｈｏｐ.'},REF));return getP(n).method==='Cash at Hassan shop'&&!(m instanceof Error)&&getP(m).method==='Cash at Hassan shop'})()); });

test('13 ra-markup-month', () => { assert.ok((() => (ra.channelActionMarkup({id:'p1',method:'Cash'},{customerId:'c1',month:'2026-13'})===''&&ra.channelActionMarkup({id:'p1',method:'Cash'},{customerId:'c1',month:'garbage'})===''&&ra.channelActionMarkup({id:'p1',method:'Cash'},{customerId:'c1',month:' 2026-10 '}).includes('data-month="2026-10"')))()); });

test('14 ra-numeric-ids', () => { assert.ok((() => {const s={customers:[{id:11,customerNumber:11,name:'Customer One',bills:[{month:'2026-10',dueAmount:3000,payments:[{id:99,date:'2026-10-06',amount:1000,method:'Cash'}]}]}]};const n=safe(()=>ra.reassignPaymentMethod(s,'11','2026-10','99',{method:'Cash at Hassan shop'},REF));return !(n instanceof Error)&&n.customers[0].bills[0].payments[0].method==='Cash at Hassan shop'})()); });

test('15 ra-tid-placeholder', () => { assert.ok((() => {const keep=ra.reassignPaymentMethod(state({method:'Easypaisa',transactionId:12345678}),'c1','2026-10','p1',{method:'JazzCash'},REF);const junk=safe(()=>ra.reassignPaymentMethod(state(),'c1','2026-10','p1',{method:'Easypaisa',transactionId:'n/a',referenceOverrideReason:'-'},REF));return String(getP(keep).transactionId)==='12345678'&&String(junk).toLowerCase().includes('transaction')})()); });

test('16 vd-sanitize-ids', () => { assert.ok((() => {const out=vd.sanitizeVoidPayments([vrec({customerId:'null',customerNumber:11.5}),vrec({id:'v2',paymentId:'p2',customerId:0,customerNumber:-5}),vrec({id:'v3',paymentId:'p3',customerNumber:'۱۱'})]);return out[0].customerId===null&&out[0].customerNumber===null&&out[1].customerId===null&&out[1].customerNumber===null&&out[2].customerNumber===11&&vd.voidBadgeMarkup({voided:true,voidReason:'null'}).includes('No reason')})()); });

test('17 vd-oversized', () => { assert.ok((() => {const out=vd.sanitizeVoidPayments([vrec({customerName:'A'.repeat(5000),voidReason:'R'.repeat(5000),method:'M'.repeat(5000)})])[0];return out.customerName.length<=200&&out.voidReason.length<=500&&out.method.length<=100})()); });

test('18 vd-find-trim-numeric', () => { assert.ok((() => {const a=safe(()=>vd.voidPayment(state(),' c1 ',' ۲۰۲۶-۱۰ ',' p1 ',{voidReason:'Dup'}));const s={customers:[{id:11,customerNumber:11,name:'Customer One',bills:[{month:'2026-10',payments:[{id:99,date:'2026-10-06',amount:1000,method:'Cash'}]}]}]};const b=safe(()=>vd.voidPayment(s,'11','2026-10','99',{voidReason:'Dup'}));return vd.sanitizeVoidPayments([vrec({paymentDate:'۲۰۲۶-۱۰-۰۶',billMonth:'۲۰۲۶-۱۰'})])[0].paymentDate==='2026-10-06'&&!(a instanceof Error)&&a.voidRecord.paymentId==='p1'&&!(b instanceof Error)&&String(b.voidRecord.paymentId)==='99'})()); });

test('19 vd-promise-damaged-current', () => { assert.ok((() => {const s=state({clearedWaada:{promiseDate:'2026-11-01',promiseAmount:500}},{promiseDate:'null'});const r=vd.voidPayment(s,'c1','2026-10','p1',{voidReason:'Dup'});const s2=state({clearedWaada:{promiseDate:'2026-11-01',promiseAmount:500}},{promiseDate:'2026-02-30'});const eff=vd.describeVoidUndo(s2.customers[0],s2.customers[0].bills[0],getP(s2));return r.voidRecord.promiseRestored===true&&r.state.customers[0].promiseDate==='2026-11-01'&&eff.some(e=>e.kind==='waada-restore')})()); });

test('20 vd-latefee-existing', () => { assert.ok((() => {const pay={lateFeeWaived:true,waivedLateFee:{month:'2026-10',lateFee:200,lateFeeAppliedAt:null,lateFeeReason:'Late'}};const s=state(pay,{},{lateFee:'۵۰۰'});const r=vd.voidPayment(s,'c1','2026-10','p1',{voidReason:'Dup'});const eff=vd.describeVoidUndo(s.customers[0],s.customers[0].bills[0],getP(s));return r.state.customers[0].bills[0].lateFee==='۵۰۰'&&!r.voidRecord.lateFeeRestored&&!eff.some(e=>e.kind==='late-fee-restore')})()); });
