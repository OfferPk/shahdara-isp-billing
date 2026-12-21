// qc-duplicate-payment-guard-reaudit-js.test.js — Slot 3 Quick Collect
// duplicate-payment-guard re-audit: 20 counted fixes, pattern-fake only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as dup from '../duplicate-payment-guard.js';
const NOW=new Date('2026-12-19T10:00:00Z');
const pay=(o={})=>({id:'pay-1',amount:3000,method:'Cash',date:'2026-12-19',recordedAt:'2026-12-19T09:58:00Z',...o});
const state=(payments,cid='cust-1',month='2026-12')=>({customers:[{id:cid,bills:[{month,payments}]}]});
const cand=(o={})=>({customerId:'cust-1',amount:3000,method:'Cash',...o});
const ck=(name,fn)=>test(name,()=>assert.ok(fn()));

ck('1 invalid-now/epoch-now',()=>!dup.findRecentDuplicate(state([pay({recordedAt:'2020-01-01T00:00:00Z'})]),cand(),new Date('junk'))
  && !!dup.findRecentDuplicate(state([pay()]),cand(),Math.floor(NOW.getTime()/1000))
  && !!dup.findRecentDuplicate(state([pay()]),cand(),String(NOW.getTime())));
ck('2 recordedAt epoch sec/string',()=>dup.paymentRecordedAtMs({recordedAt:Math.floor(NOW.getTime()/1000)})===NOW.getTime()
  && dup.paymentRecordedAtMs({recordedAt:String(NOW.getTime())})===NOW.getTime()
  && dup.paymentRecordedAtMs({recordedAt:String(Math.floor(NOW.getTime()/1000))})===NOW.getTime()
  && dup.paymentRecordedAtMs({recordedAt:123})===null);
ck('3 recordedAt shapes',()=>['2026.12.19T09:58:00Z','2026/12/19 09:58:00Z','2026-12-19t09:58:00z','\ufeff2026-12-19T09:58:00Z','2026-12-19T09:58:00 +00:00']
  .every(s=>dup.paymentRecordedAtMs({recordedAt:s})===Date.parse('2026-12-19T09:58:00Z')));
ck('4 gone spellings',()=>['deleted','archived','reversed','voided'].every(k=>['yes','true',1].every(v=>!dup.findRecentDuplicate(state([pay({[k]:v})]),cand(),NOW))
  && !!dup.findRecentDuplicate(state([pay({[k]:'false'})]),cand(),NOW)));
ck('5 duplicate customer records',()=>{const s={customers:[
  {id:'cust-1',archived:'yes',bills:[{month:'2026-12',payments:[pay({id:'gone'})]}]},
  {id:'cust-1',bills:[{month:'2026-12',payments:[pay({id:'live'})]}]}]};
  return dup.findRecentDuplicate(s,cand(),NOW)?.paymentId==='live';});
ck('6 getter rows safe',()=>{const badPay={id:'bad',method:'Cash',recordedAt:'2026-12-19T09:59:00Z'};Object.defineProperty(badPay,'amount',{get(){throw new Error('x')}});
  const badBill={month:'2026-12'};Object.defineProperty(badBill,'payments',{get(){throw new Error('x')}});
  const s={customers:[{id:'cust-1',bills:[badBill,{month:'2026-12',payments:[badPay,pay()]}]}]};
  const badCand={customerId:'cust-1',method:'Cash'};Object.defineProperty(badCand,'amount',{get(){throw new Error('x')}});
  return dup.findRecentDuplicate(s,cand(),NOW)?.paymentId==='pay-1' && dup.findRecentDuplicate(s,badCand,NOW)===null;});
ck('7 placeholder identity',()=>!dup.findRecentDuplicate(state([pay()], 'N/A'),cand({customerId:'N/A'}),NOW)
  && !dup.findRecentDuplicate(state([pay({method:'-'})]),cand({method:'-'}),NOW)
  && !dup.findRecentDuplicate(state([pay({method:'- N/A -'})]),cand({method:'N/A'}),NOW));
ck('8 object/bool/numeric method',()=>!dup.findRecentDuplicate(state([pay({method:{}})]),cand({method:{}}),NOW)
  && !dup.findRecentDuplicate(state([pay({method:true})]),cand({method:true}),NOW)
  && !dup.findRecentDuplicate(state([pay({method:123})]),cand({method:123}),NOW));
ck('9 amount currency spellings',()=>['Rs. 3,000','PKR 3000','3000/-','Rs 3000'].every(a=>!!dup.findRecentDuplicate(state([pay()]),cand({amount:a}),NOW))
  && !!dup.findRecentDuplicate(state([pay({amount:'Rs. 3,000.00'})]),cand(),NOW));
ck('10 amount grouping/invisible/subcent-zero',()=>['3\u00a0000','3\u200b000','3\u0640000','3000.'].every(a=>!!dup.findRecentDuplicate(state([pay()]),cand({amount:a}),NOW))
  && !!dup.findRecentDuplicate(state([pay({amount:3000.5})]),cand({amount:'3000.500'}),NOW)
  && !dup.findRecentDuplicate(state([pay()]),cand({amount:'3000.501'}),NOW));
ck('11 method canonical marks',()=>!!dup.findRecentDuplicate(state([pay({method:'JazzCash'})]),cand({method:'Jazz\u0640Cash'}),NOW)
  && !!dup.findRecentDuplicate(state([pay()]),cand({method:'Cásh'}),NOW)
  && !!dup.findRecentDuplicate(state([pay({method:'JazzCash'})]),cand({method:'Jazz.Cash'}),NOW));
ck('12 id canonical marks',()=>!!dup.findRecentDuplicate(state([pay()]),cand({customerId:'cust\u0640-1'}),NOW)
  && !!dup.findRecentDuplicate(state([pay()]),cand({customerId:'\ufeffcúst-1'}),NOW)
  && !dup.findRecentDuplicate(state([pay({id:'pay\u0640-1'})]),cand({excludePaymentId:'pay-1'}),NOW));
ck('13 result fields canonical',()=>{const d=dup.findRecentDuplicate(state([pay({id:'N/A',date:'2026.12.19'})],'cust-1','2026-9'),cand(),NOW);
  const d2=dup.findRecentDuplicate(state([pay({date:'2026-02-30'})],'cust-1',{}),cand(),NOW);
  return d?.billMonth==='2026-09'&&d?.date==='2026-12-19'&&d?.paymentId===null&&d2?.billMonth===''&&d2?.date==='';});
ck('14 bypass missing parts none',()=>{const k=dup.duplicatePaymentBypassKey('N/A','junk','-',{});const k2=dup.duplicatePaymentBypassKey('cust-1',3000,'Cash',{paymentId:{}});
  return k==='none|none|none|none'&&k2.endsWith('|none')&&dup.duplicatePaymentBypassKey('cust-1',3000,'Cash',{paymentId:'pay-1'})==='cust-1|300000|cash|pay-1';});
ck('15 tid key canonical/none',()=>dup.duplicateTidBypassKey('cust-1','TID\u0640-123',3000,'Cash')===dup.duplicateTidBypassKey('cust-1','TID-123',3000,'Cash')
  && dup.duplicateTidBypassKey('cust-1',{},'junk','-')==='cust-1|none|none|none'
  && dup.duplicateTidBypassKey('cust-1','N/A',3000,'Cash').includes('|none|'));
ck('16 ago strict/comma',()=>dup.duplicatePaymentAgoText([120000],'en')==='just now'
  && dup.duplicatePaymentAgoText('120,000','en')==='2 min ago'
  && dup.duplicatePaymentAgoText('۱۲۰۰۰۰','en')==='2 min ago');
ck('17 confirm formatter safe',()=>{const d={amount:3000,method:'Cash',billMonth:'2026-12',date:'2026-12-19',elapsedMs:60000};
  const a=dup.buildDuplicatePaymentConfirmOptions(d,()=>{throw new Error('x')},'en');
  const b=dup.buildDuplicatePaymentConfirmOptions(d,()=>'PKR\nFake\u202e','en');
  const c=dup.buildDuplicatePaymentConfirmOptions(d,()=>({}),'en');
  return a.subject.includes('3000')&&!/\n|\u202e/.test(JSON.stringify(b))&&!JSON.stringify(c).includes('[object');});
ck('18 confirm damaged duplicate',()=>{const g={};Object.defineProperty(g,'method',{get(){throw new Error('x')}});
  const a=dup.buildDuplicatePaymentConfirmOptions(g,v=>String(v??''),'en');
  const b=dup.buildDuplicatePaymentConfirmOptions({amount:{},method:'N/A',billMonth:'-',date:'null',elapsedMs:60000},v=>String(v??''),'en');
  return !JSON.stringify(a).includes('[object')&&!b.message.includes('N/A')&&!b.subject.includes('N/A');});
test('19 ask confirm spellings',async()=>{globalThis.window={appConfirm:async()=>' CONFIRM '};const r1=await dup.askDuplicatePayment({amount:1,method:'Cash'},v=>String(v));
  globalThis.window={appConfirm:async()=>'cancel'};const r2=await dup.askDuplicatePayment({amount:1,method:'Cash'},v=>String(v));
  delete globalThis.window;assert.equal(r1,true);assert.equal(r2,false);});
ck('20 array rows skipped',()=>{const arrPay=Object.assign([],pay({id:'arr',recordedAt:'2026-12-19T09:59:00Z'}));
  const s=state([arrPay,pay()]);const arrCand=Object.assign([],cand());
  return dup.findRecentDuplicate(s,cand(),NOW)?.paymentId==='pay-1'&&dup.findRecentDuplicate(s,arrCand,NOW)===null
  && dup.paymentRecordedAtMs(Object.assign([],{recordedAt:'2026-12-19T09:58:00Z'}))===null;});
