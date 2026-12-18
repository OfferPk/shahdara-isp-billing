// Quick Collect channel-correction JS batch pins (20 fixes).
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ch from '../payment-channel.js';
import * as ra from '../payment-method-reassign.js';
import * as vd from '../payment-void-audit.js';

const REF = new Date('2026-10-29T00:00:00Z');
const state = (pay = {}) => ({ customers: [{ id: 'c1', customerNumber: 11, name: 'Customer One', bills: [{ month: '2026-10', dueAmount: 3000, payments: [{ id: 'p1', date: '2026-10-06', amount: 1000, method: 'Cash', ...pay }] }] }] });
const getP = (s) => s.customers[0].bills[0].payments[0];
const safe = (f) => { try { return f(); } catch (e) { return e; } };
const vrec = (o = {}) => ({ id: 'v1', customerId: 'c1', customerNumber: 11, customerName: 'Customer One', billMonth: '2026-10', paymentId: 'p1', paymentDate: '2026-10-06', amount: 1000, method: 'Cash', voidReason: 'Duplicate', voidedAt: '2026-10-07T00:00:00.000Z', ...o });

test('1 ch-alias', () => { assert.ok((() => ((ch.normalizePaymentChannel('Cash Via Collector')==='cash'
 && ch.normalizePaymentChannel('EASYPAISA WALLET')==='wallet'
 && ch.normalizePaymentChannel('Jazz Cash')==='wallet'
 && ch.normalizePaymentChannel('نقد')==='cash'
 && ch.normalizePaymentChannel('ایزی پیسہ')==='wallet'
 && ch.normalizePaymentChannel('bank')===null)))()); });

test('2 ch-variant-case', () => { assert.ok((() => ((ch.normalizePaymentChannelVariant('Urdu')==='urdu'
 && ch.normalizePaymentChannelVariant(' URDU ')==='urdu'
 && ch.paymentChannelInstructions('JazzCash','Urdu').channel==='wallet'
 && ch.paymentChannelInstructions('JazzCash','Urdu').variant==='urdu')))()); });

test('3 ch-dup-last-wins', () => { assert.ok((() => {const l=[{customerId:'c1',channel:'cash'},{customerId:'c1',channel:'wallet'}];
 return ch.findPaymentChannel(l,'c1')==='wallet' && ch.findPaymentChannelRecord(l,' c1 ')?.channel==='wallet'
 && ch.normalizePaymentChannelRecords(l)[0].channel==='wallet';})()); });

test('4 ch-forge-getter', () => { assert.ok((() => {const g={customerId:'c9',channel:'cash'};Object.defineProperty(g,'customerName',{get(){throw new Error('x')}});
 const r=ch.normalizePaymentChannelRecord({customerId:'c1',customerName:'A\nB\u202eC',channel:'cash',note:{x:1}});
 return r.customerName==='A B C' && r.note==='' && safe(()=>ch.normalizePaymentChannelRecords([g,{customerId:'c1',channel:'cash'}]).map(x=>x.customerId).join(','))==='c1';})()); });

test('5 ch-html-damaged', () => { assert.ok((() => ((ch.paymentChannelHtml({customerId:'c1',channel:'bank'}).includes('No preferred')
 && !ch.paymentChannelHtml({customerId:'c1',channel:'cash',note:{x:1}},{cash:{y:1}}).includes('[object')
 && ch.paymentChannelHtml({customerId:'c1',channel:'cash',note:{x:1}},{cash:{y:1}}).includes('Cash via collector'))))()); });

test('6 ch-csv-formula-cr', () => { assert.ok((() => {const csv=ch.paymentChannelCsv([{customerId:'c1',customerName:'=2+5',channel:'cash',note:'@cmd\rx'}]);
 return csv.includes("'=2+5") && csv.includes("'@cmd x") && !csv.includes(',=2+5') && !csv.includes('\r');})()); });

test('7 ch-idempotent-tailor', () => { assert.ok((() => {const once=ch.withPaymentInstructions('Reminder.','cash');
 return ch.withPaymentInstructions(once,'cash')===once
 && ch.tailorDraftWithPaymentChannel({text:{x:1},variant:'Urdu'},[],'c1').text===ch.paymentChannelInstructions(null,'urdu').text;})()); });

test('8 ra-settled-strict', () => { assert.ok((() => ((ra.paymentShopSettledAmount({amount:0,shopSettledAmount:500})===500
 && ra.paymentShopSettledAmount({amount:1000,shopSettledAmount:'۵۰۰'})===500
 && ra.paymentShopSettledAmount({amount:1000,shopSettledAmount:'0x1F4'})===0
 && ra.paymentShopSettledAmount({amount:1000,shopSettledAmount:true})===0
 && ra.paymentShopSettledAmount({amount:1000,shopSettled:'false'})===0
 && ra.paymentShopSettledAmount({amount:'۱٬۰۰۰',shopSettled:true})===1000)))()); });

test('9 ra-lock-variants', () => { assert.ok((() => ((ra.paymentChannelLock({voided:'true'})?.reason==='voided'
 && ra.paymentChannelLock({voided:1})?.reason==='voided'
 && ra.paymentChannelLock([])?.reason==='voided'
 && ra.paymentChannelLock({amount:0,shopSettledAmount:500})?.reason==='shop-settled')))()); });

test('10 ra-method-canonical', () => { assert.ok((() => {const n=ra.reassignPaymentMethod(state(),'c1','2026-10','p1',{method:' cash at hassan shop '}, REF);
 return getP(n).method==='Cash at Hassan shop'
 && safe(()=>ra.reassignPaymentMethod(state(),'c1','2026-10','p1',{method:'CASH'}, REF)).toString().includes('already');})()); });

test('11 ra-change-tid', () => { assert.ok((() => {const n=ra.reassignPaymentMethod(state({method:'Easypaisa',transactionId:'  ',reference:'REF-9'}),'c1','2026-10','p1',{method:'JazzCash',transactionId:' JC\n 44 '}, REF);
 return getP(n).transactionId==='JC 44'
 && safe(()=>ra.reassignPaymentMethod(state(),'c1','2026-10','p1',null, REF)).toString().includes('valid payment method');})()); });

test('12 ra-markup-damaged', () => { assert.ok((() => ((ra.channelActionMarkup({id:{x:1},method:'Cash'},{customerId:'c1',month:'2026-10'})===''
 && ra.channelActionMarkup({id:' p1 ',method:'Cash'},{customerId:' c1 ',month:'2026-10'}).includes('data-reassign-channel="p1"')
 && !ra.channelActionMarkup({id:'p1',method:{x:1}},{customerId:'c1',month:'2026-10'}).includes('[object'))))()); });

test('13 ra-find-trim', () => { assert.ok((() => {const n=ra.reassignPaymentMethod(state(),' c1 ',' 2026-10 ',' p1 ',{method:'Cash at Hassan shop'}, REF);
 return getP(n).method==='Cash at Hassan shop';})()); });

test('14 vd-sanitize-amount-dup', () => { assert.ok((() => {const out=vd.sanitizeVoidPayments([vrec({amount:'۱٬۰۰۰.۵۰'}),vrec({id:'v2'}),vrec({id:'v3',paymentId:'p2',amount:'0x3E8'}),vrec({id:'v4',paymentId:'p3',amount:true})]);
 return out.length===1 && out[0].amount===1000.5;})()); });

test('15 vd-sanitize-dates-forge', () => { assert.ok((() => {const out=vd.sanitizeVoidPayments([vrec({paymentId:' p1 ',billMonth:'2026-13',paymentDate:'2026-02-30',voidedAt:'garbage',customerId:{x:1},customerNumber:[11],customerName:'A\nB\u202e',voidReason:'Dup\nentry\u202e'})])[0];
 return out.paymentId==='p1' && out.billMonth==='' && out.paymentDate==='' && out.voidedAt==='' && out.customerId===null && out.customerNumber===null && out.customerName==='A B' && out.voidReason==='Dup entry';})()); });

test('16 vd-promise-calendar-strict', () => { assert.ok((() => {const bad=state({clearedWaada:{promiseDate:'2026-02-30',promiseAmount:500}});
 const good=state({clearedWaada:{promiseDate:'2026-11-01',promiseAmount:'۵۰۰',promiseNote:'Pay\nsoon\u202e'}});
 const r1=vd.voidPayment(bad,'c1','2026-10','p1',{voidReason:'Dup'});
 const r2=vd.voidPayment(good,'c1','2026-10','p1',{voidReason:'Dup'});
 return r1.voidRecord.promiseRestored===false && !r1.state.customers[0].promiseDate
 && r2.state.customers[0].promiseAmount===500 && r2.state.customers[0].promiseNote==='Pay soon'
 && vd.describeVoidUndo(bad.customers[0],bad.customers[0].bills[0],getP(bad)).length===0;})()); });

test('17 vd-reason-voidedat-amount', () => { assert.ok((() => {const r=vd.voidPayment(state(),'c1','2026-10','p1',{voidReason:'Dup\nentry\u202e',voidedAt:'garbage'});
 return r.voidRecord.voidReason==='Dup entry' && r.voidRecord.voidedAt!=='garbage' && !Number.isNaN(Date.parse(r.voidRecord.voidedAt))
 && safe(()=>vd.voidPayment(state({amount:0}),'c1','2026-10','p1',{voidReason:'Dup'})).toString().includes('amount');})()); });

test('18 vd-shop-word-boundary', () => { assert.ok((() => {const a=vd.voidPayment(state({method:'Cash at Waseemuddin shop'}),'c1','2026-10','p1',{voidReason:'Dup'});
 const b=vd.voidPayment(state({method:'Cash',paidBy:{x:1}}),'c1','2026-10','p1',{voidReason:'Dup'});
 const c=vd.voidPayment(state({method:'Cash at Waseem Abbasi shop'}),'c1','2026-10','p1',{voidReason:'Dup'});
 return a.voidRecord.shop==='Waseemuddin Shop' && b.voidRecord.shop==='' && c.voidRecord.shop==='Waseem Abbasi Shop';})()); });

test('19 vd-save-sanitizes', () => { assert.ok((() => {let saved='';const store={getItem:()=>saved,setItem:(k,v)=>{saved=v}};
 vd.saveVoidPayments([vrec(),vrec({id:'v2'}),{junk:1}],store);
 return JSON.parse(saved).length===1 && vd.loadVoidPayments(store).length===1;})()); });

test('20 vd-describe-badge', () => { assert.ok((() => {const cust=state().customers[0];const pay={id:'p1',amount:1000,method:'Cash',ticketCharges:[{ticketId:'TKT-1'}],clearedWaada:{promiseDate:'2026-11-01',promiseAmount:'0x1F4'}};
 const eff=vd.describeVoidUndo(cust,cust.bills[0],pay,{tickets:[{id:'TKT-1',customerId:'c1',chargePaid:true,chargePaymentId:' p1 '},{id:'TKT-1',customerId:'c1',chargePaid:true,chargePaymentId:'p1'}]});
 return eff.find(e=>e.kind==='ticket-reopen')?.count===1
 && !eff.some(e=>e.text.includes('PKR 500'))
 && vd.voidBadgeMarkup({voided:true,voidReason:'Dup\nentry\u202e'}).includes('Dup entry')
 && !vd.voidBadgeMarkup({voided:true,voidReason:'Dup\nentry'}).includes('\n');})()); });
