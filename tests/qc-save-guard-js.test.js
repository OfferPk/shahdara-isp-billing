// qc-save-guard-js.test.js — Quick Collect save-safety JS batch:
// duplicate-payment-guard + double-tap-save-guard + quick-undo-toast.
// 20 numbered fixes, pattern-fake data only, no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as dup from '../duplicate-payment-guard.js';
import * as tap from '../double-tap-save-guard.js';
import * as undo from '../quick-undo-toast.js';
const ck = (name, cond) => test(name, () => assert.ok(cond));
const NOW=new Date('2026-12-19T10:00:00Z');
const pay=(o={})=>({id:'pay-1',amount:3000,method:'Cash',date:'2026-12-19',recordedAt:'2026-12-19T09:58:00Z',...o});
const state=(payments,cid='cust-1')=>({customers:[{id:cid,bills:[{month:'2026-12',payments}]}]});
const cand=(o={})=>({customerId:'cust-1',amount:3000,method:'Cash',...o});

// 1 strict cents: bool/hex/exp/array out, Urdu/grouped in (candidate + stored)
ck('1 strict-cents', [true,'0xBB8','3e3',[3000],'3000.005'].every(a=>!dup.findRecentDuplicate(state([pay()]),cand({amount:a}),NOW))
  && !!dup.findRecentDuplicate(state([pay()]),cand({amount:'۳۰۰۰'}),NOW)
  && !!dup.findRecentDuplicate(state([pay({amount:'3,000'})]),cand(),NOW));
// 2 method canonical
ck('2 method-canonical', !!dup.findRecentDuplicate(state([pay({method:'JazzCash'})]),cand({method:' jazz\u200bcash '}),NOW)
  && !!dup.findRecentDuplicate(state([pay({method:'Easypaisa'})]),cand({method:'EASY PAISA'}),NOW));
// 3 customer id canonical
ck('3 customer-canonical', !!dup.findRecentDuplicate(state([pay()]),cand({customerId:' cust-1\u200b '}),NOW)
  && !!dup.findRecentDuplicate(state([pay()],'cust-1'),cand({customerId:'ｃｕｓｔ-1'}),NOW));
// 4 exclude id type + deleted/archived/reversed twin never triggers
ck('4 exclude+deleted', !dup.findRecentDuplicate(state([pay({id:123})]),cand({excludePaymentId:'123'}),NOW)
  && ['deleted','archived','reversed'].every(k=>!dup.findRecentDuplicate(state([pay({[k]:true})]),cand(),NOW)));
// 5 malformed bills/payments no crash
ck('5 malformed-ledger', (()=>{try{
  const s={customers:[{id:'cust-1',bills:[{month:'x',payments:{}},null,{month:'2026-12',payments:[pay()]}]}]};
  const s2={customers:[{id:'cust-1',bills:{}}]};
  return !!dup.findRecentDuplicate(s,cand(),NOW) && !dup.findRecentDuplicate(s2,cand(),NOW);
}catch{return false}})());
// 6 recordedAt impossible date out, Urdu-digit stamp in, bool/array out
ck('6 recordedAt', dup.paymentRecordedAtMs({recordedAt:'2026-02-30T09:58:00Z'})===null
  && dup.paymentRecordedAtMs({recordedAt:true})===null && dup.paymentRecordedAtMs({recordedAt:[]})===null
  && dup.paymentRecordedAtMs({recordedAt:'۲۰۲۶-۱۲-۱۹T۰۹:۵۸:۰۰Z'})===Date.parse('2026-12-19T09:58:00Z'));
// 7 bypass keys: delimiter injection distinct, TID/method canonical same
ck('7 bypass-keys', dup.duplicatePaymentBypassKey('a|300000|Cash',1,'X',{paymentId:'p'})!==dup.duplicatePaymentBypassKey('a',3000,'Cash',{paymentId:'p'})
  && dup.duplicateTidBypassKey('cust-1',' tid-۱۲۳ ',3000,'Jazz Cash')===dup.duplicateTidBypassKey('cust-1','TID-123',3000,'jazzcash'));
// 8 ago cap + confirm forge strip
ck('8 ago+forge', !/Infinity|NaN/.test(dup.duplicatePaymentAgoText(Infinity,'en'))
  && !/[\n\u202e]/.test(JSON.stringify(dup.buildDuplicatePaymentConfirmOptions({amount:3000,method:'Cash\nFake\u202e',billMonth:'2026-12\nX',date:'2026-12-19\u202e',elapsedMs:60000},v=>'PKR '+v,'en'))));
// 9 ask: throwing/rejecting confirmer resolves false
globalThis.window={appConfirm:()=>{throw new Error('boom')}};
let r9a; try{r9a=await dup.askDuplicatePayment({amount:1,method:'Cash'},v=>String(v))}catch{r9a='threw'}
globalThis.window={appConfirm:()=>Promise.reject(new Error('no'))};
let r9b; try{r9b=await dup.askDuplicatePayment({amount:1,method:'Cash'},v=>String(v))}catch{r9b='threw'}
ck('9 ask-safe', r9a===false && r9b===false);
delete globalThis.window;
// 10 double-tap cents strict
const K=a=>tap.doubleTapSaveGuardKey({customerId:'c1',amount:a,method:'Cash',month:'2026-12',date:'2026-12-19'});
ck('10 tap-cents', K('۳۰۰۰')===K(3000) && K('3,000')===K(3000) && ['0xBB8','3e3',[3000],true].every(a=>/\|none\|/.test(K(a))));
// 11 double-tap key canonical + delimiter distinct
ck('11 tap-key', tap.doubleTapSaveGuardKey({customerId:' c1\u200b',amount:3000,method:'Jazz Cash',month:'2026-9',date:'۲۰۲۶-۹-۵'})
    ===tap.doubleTapSaveGuardKey({customerId:'c1',amount:3000,method:'jazzcash',month:'2026-09',date:'2026-09-05'})
  && tap.doubleTapSaveGuardKey({customerId:'a|300000',amount:1,method:'Cash',month:'2026-12',date:'2026-12-19'})
    !==tap.doubleTapSaveGuardKey({customerId:'a',amount:3000,method:'Cash',month:'2026-12',date:'2026-12-19'}));
// 12 guard frozen/array + isSaving strict + setDisabled throwing setter
ck('12 guard-safe', (()=>{try{
  const frozen=Object.freeze({saving:false,key:null});
  const btn={}; Object.defineProperty(btn,'disabled',{set(){throw new Error('x')}});
  tap.doubleTapSaveGuardSetDisabled(btn,true);
  return tap.doubleTapSaveGuardTryStart(frozen,'k')===false
    && tap.doubleTapSaveGuardTryStart([],'k')===false
    && tap.doubleTapSaveGuardIsSaving({saving:'yes'})===false;
}catch{return false}})());
// 13 receipt ref placeholder/object/forge
ck('13 receipt-ref', undo.quickUndoReceiptRef({receiptNumber:'—',permanentReceiptNumber:'PR-7'})==='PR-7'
  && undo.quickUndoReceiptRef({receiptNumber:{}})===''
  && undo.quickUndoReceiptRef({receiptNumber:'RCP\n9\u202e'})==='RCP 9'
  && undo.quickUndoReceiptRef({receiptNumber:123})==='123');
// 14 findCollected numeric ids + malformed + deleted skip
ck('14 find-collected', (()=>{try{
  const s={customers:[{id:7,bills:[{month:'2026-12',payments:[{id:9,amount:1},{id:'p2',deleted:true}]}]},null,{id:'x',bills:{}}]};
  return undo.findCollectedPayment(s,'7','9')?.month==='2026-12'
    && undo.findCollectedPayment(s,'x','p2')===null
    && undo.findCollectedPayment({customers:{}},'7','9')===null;
}catch{return false}})());
// 15 message amount strict + name forge
ck('15 message', undo.buildQuickUndoMessage({amount:'۳۰۰۰',customerName:'Test\nFake\u202e'}).includes('3,000')
  && !undo.buildQuickUndoMessage({amount:'۳۰۰۰',customerName:'Test\nFake\u202e'}).includes('\n')
  && undo.buildQuickUndoMessage({amount:true,customerName:'A'}).includes('PKR 0'));
// 16 countdown finite
ck('16 countdown', !/Infinity|NaN/.test(undo.quickUndoCountdownLabel(Infinity))
  && undo.quickUndoCountdownLabel('۱۰')==='↩ Undo (10s)');
// 17 controller id 0 + invalid window/tick fallback
ck('17 offer-zero', (()=>{let t=1000;const c=undo.createQuickUndoController({present:()=>({dismiss(){},setUndoLabel(){}}),reverse(){},now:()=>t,setIntervalFn:()=>1,clearIntervalFn:()=>{},windowMs:NaN,tickMs:-5});
  return c.offer({customerId:0,paymentId:0,amount:3000,customerName:'A'})===true && c.pending()?.paymentId===0;})());
// 18 undo after deadline refused even if tick never fired
ck('18 undo-expired', (()=>{let t=0,reversed=0;const c=undo.createQuickUndoController({present:()=>({dismiss(){},setUndoLabel(){}}),reverse:()=>reversed++,now:()=>t,setIntervalFn:()=>1,clearIntervalFn:()=>{}});
  c.offer({customerId:'c1',paymentId:'p1',amount:3000,customerName:'A'}); t=60000;
  return c.undo()===false && reversed===0 && c.pending()===null;})());
// 19 onReversed throw is not a failure
ck('19 onReversed', (()=>{let failed=0,reversed=0;const c=undo.createQuickUndoController({present:()=>({dismiss(){},setUndoLabel(){}}),reverse:()=>reversed++,onReversed:()=>{throw new Error('ui')},onFailure:()=>failed++,now:()=>0,setIntervalFn:()=>1,clearIntervalFn:()=>{}});
  c.offer({customerId:'c1',paymentId:'p1',amount:3000,customerName:'A'});
  try{c.undo()}catch{}
  return reversed===1 && failed===0;})());
// 20 timer failure: offer fails clean, no pending leak, handle dismissed
ck('20 timer-fail', (()=>{let dismissed=0;const c=undo.createQuickUndoController({present:()=>({dismiss(){dismissed++},setUndoLabel(){}}),reverse(){},now:()=>0,setIntervalFn:()=>{throw new Error('timer')},clearIntervalFn:()=>{}});
  let r; try{r=c.offer({customerId:'c1',paymentId:'p1',amount:3000,customerName:'A'})}catch{r='threw'}
  return r===false && c.pending()===null && dismissed===1;})());

