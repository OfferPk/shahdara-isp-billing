import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../quick-collect-one-screen.js';
import * as R from '../quick-collect-reversal-undo.js';
import * as S from '../quick-collect-still-owes.js';
const thrower=(pairs)=>{const o={};for(const [k,v] of Object.entries(pairs)){if(v==='THROW')Object.defineProperty(o,k,{get(){throw new Error('x')}});else o[k]=v;}return o;};
const pay=(o={})=>({id:'p1',amount:1500,method:'Cash',...o});
const opt={date:'2026-12-22'};
const alloc=(map)=>({forMonth:(id,m)=>map[m]});
const cust=(o={})=>({id:7,bills:[{month:'2026-12'}],...o});
const checks=[

['1 one-screen word figure plural/Arabic',()=>O.quickCollectOneScreenAmountCents('2 lakhs')===20000000&&O.quickCollectOneScreenAmountCents('2 thousands')===200000&&O.quickCollectOneScreenAmountCents('2 لاكھ')===20000000&&O.quickCollectOneScreenAmountCents('2 هزار')===200000],
['2 one-screen ڈیڑھ word figure',()=>O.quickCollectOneScreenAmountCents('ڈیڑھ ہزار')===150000&&O.quickCollectOneScreenAmountCents('ڈیڑھ لاکھ')===15000000],
['3 one-screen currency tail colon/Arabic/combo',()=>O.quickCollectOneScreenAmountCents('1500 روپے:')===150000&&O.quickCollectOneScreenAmountCents('1500 روپيہ')===150000&&O.quickCollectOneScreenAmountCents('روپيہ 1500')===150000&&O.quickCollectOneScreenAmountCents('1500 روپے۔')===150000&&O.quickCollectOneScreenAmountCents('1500 PKR/-')===150000&&O.quickCollectOneScreenAmountCents('معلوم نہیں')===null],
['4 one-screen Arabic-variant placeholder',()=>O.quickCollectOneScreenComboboxChoices([{id:1,name:'A',mohalla:'معلوم نهيں',area:'Bani',totalDues:100}])[0]?.mohalla==='Bani'&&O.quickCollectOneScreenCustomerOptions([{id:1,name:'معلوم نهيں',customerName:'Real Name'}])[0]?.label==='Real Name'],
['5 one-screen gone cancelled/state/flag',()=>O.quickCollectOneScreenCustomerOptions([{id:1,name:'A',cancelled:true}]).length===0&&O.quickCollectOneScreenCustomerOptions([{id:1,name:'A',state:'منسوخ'}]).length===0&&O.quickCollectOneScreenCustomerOptions([{id:1,name:'A',archived:'منسوخ'}]).length===0&&O.quickCollectOneScreenCustomerOptions([{id:1,name:'A',deleted:'نہیں'}]).length===1],
['6 one-screen alternate keys throwing',()=>{const c=O.quickCollectOneScreenComboboxChoices([thrower({id:'THROW',customer_id:9,name:'THROW',customer_name:'Alt Name',mohalla:'THROW',mohalla_name:'Bani',totalDues:'THROW',total_dues_cents:150000})]);return c[0]?.value==='9'&&c[0]?.name==='Alt Name'&&c[0]?.mohalla==='Bani'&&c[0]?.totalDues===1500;}],
['7 one-screen draft alternate keys throwing',()=>{const d=O.quickCollectOneScreenDraft(thrower({customerId:'THROW',customer_id:'7',amountText:'THROW',amount:'1500',method:'THROW',payment_method:'Cash',dateText:'THROW',payment_date:'2026-12-22',month:'THROW',bill_month:'2026-12'}));return d.ok&&d.draft.customerId==='7'&&d.draft.amountCents===150000&&d.draft.method==='Cash'&&d.draft.date==='2026-12-22'&&d.draft.month==='2026-12';}],
['8 reversal معلوم نہیں/not recorded id+method',()=>R.quickCollectReversalUndoFields(pay({id:'معلوم نہیں'}),opt)===null&&R.quickCollectReversalUndoFields(pay({id:'not recorded'}),opt)===null&&R.quickCollectReversalUndoFields(pay({method:'not recorded'}),opt)===null&&R.quickCollectReversalUndoFields(pay({method:'معلوم نہیں'}),opt)===null],
['9 reversal Arabic-variant method',()=>R.quickCollectReversalUndoFields(pay({method:'ايزي پيسہ'}),opt)?.method==='Easypaisa'&&R.quickCollectReversalUndoFields(pay({method:'جاز كيش'}),opt)?.method==='JazzCash'&&R.quickCollectReversalUndoFields(pay({method:'نقدی'}),opt)?.method==='Cash'],
['10 reversal gone ہاں۔/cancelled/state/حذف۔',()=>R.quickCollectReversalUndoFields(pay({deleted:'ہاں۔'}),opt)===null&&R.quickCollectReversalUndoFields(pay({cancelled:true}),opt)===null&&R.quickCollectReversalUndoFields(pay({state:'منسوخ'}),opt)===null&&R.quickCollectReversalUndoFields(pay({status:'حذف۔'}),opt)===null&&R.quickCollectReversalUndoFields(pay({deleted:'نہیں'}),opt)?.amount===-1500],
['11 reversal Devanagari/keycap cents+date',()=>R.quickCollectReversalUndoFields(pay({amount:'x',amountCents:'१५००००'}),opt)?.amount===-1500&&R.quickCollectReversalUndoFields(pay({amount:'x',amountCents:'1️⃣50000'}),opt)?.amount===-1500&&R.quickCollectReversalUndoFields(pay(),{date:'२०२६-१२-२२'})?.date==='2026-12-22'],
['12 reversal alternate keys throwing',()=>{const f=R.quickCollectReversalUndoFields(thrower({id:'THROW',payment_id:'p9',amount:'x',amountCents:'THROW',amount_cents:150000,method:'THROW',payment_method:'Cash'}),opt);return f?.amount===-1500&&f?.method==='Cash'&&f?.reversalLink.reversesPaymentId==='p9';}],
['13 reversal placeholder reason/plain/link',()=>R.quickCollectReversalUndoFields(pay(),{date:'2026-12-22',reason:'معلوم نہیں'})?.reversalLink.reason==='Undone within sixty seconds'&&R.quickCollectReversalUndoIsPlainPayment({ticketCharges:['معلوم نہیں','not recorded']})===true&&R.quickCollectReversalUndoFields(pay({reversalLink:{reversesPaymentId:'معلوم نہیں'}}),opt)?.reversalLink.reversesPaymentId==='p1'],
['14 reversal waada alternate/Devanagari stamp',()=>R.quickCollectReversalUndoFields(pay({clearedWaada:{promise_date:'2026-12-22'}}),opt)===null&&R.quickCollectReversalUndoFields(pay({clearedWaada:{promiseDate:'२०२६-१२-२२'}}),opt)===null],
['15 still-owes معلوم نہیں/not recorded/Arabic id',()=>S.stillOwesCents(cust({id:'معلوم نہیں'}),alloc({'2026-12':{balanceDueCents:150000}}),0)===null&&S.stillOwesCents(cust({id:'not recorded'}),alloc({'2026-12':{balanceDueCents:150000}}),0)===null&&S.stillOwesCents(cust({id:'معلوم نهيں'}),alloc({'2026-12':{balanceDueCents:150000}}),0)===null],
['16 still-owes Devanagari/keycap id+month',()=>S.stillOwesCents(cust({id:'१२'}),{forMonth:(id,m)=>({balanceDueCents:id==='12'?150000:0})},0)===150000&&S.stillOwesCents(cust({bills:[{month:'२०२६-१२'}]}),alloc({'2026-12':{balanceDueCents:150000}}),0)===150000&&S.stillOwesCents(cust({id:'1️⃣2️⃣'}),{forMonth:(id)=>({balanceDueCents:id==='12'?150000:0})},0)===150000],
['17 still-owes typed format',()=>S.formatStillOwesAmount('१५००')==='1,500'&&S.formatStillOwesAmount('1️⃣500')==='1,500'&&S.formatStillOwesAmount('Rs: 1500')==='1,500'&&S.formatStillOwesAmount('2 ہزار')==='2,000'&&S.formatStillOwesAmount('1,500')==='0'],
['18 still-owes typed summary dues',()=>S.stillOwesCents(cust(),alloc({'2026-12':{balanceDue:'Rs: 1,500'}}),0)===150000&&S.stillOwesCents(cust(),alloc({'2026-12':{balanceDue:'2 ہزار'}}),0)===200000],
['19 still-owes alternate keys throwing',()=>{const c=thrower({id:'THROW',customer_id:7,bills:[thrower({month:'THROW',bill_month:'2026-12'})]});const a={forMonth:()=>thrower({balanceDueCents:'THROW',balance_due_cents:150000})};return S.stillOwesCents(c,a,0)===150000;}],
['20 still-owes gone + line cents typed/alternate',()=>S.stillOwesCents(cust({state:'منسوخ'}),alloc({'2026-12':{balanceDueCents:150000}}),0)===null&&S.stillOwesCents(cust({status:'حذف'}),alloc({'2026-12':{balanceDueCents:150000}}),0)===null&&S.stillOwesCents(cust({bills:[{month:'2026-12',status:'حذف'}]}),alloc({'2026-12':{balanceDueCents:150000}}),0)===0&&S.stillOwesLineText({stillOwedCents:'१५००००'})==='Bill dues still owed PKR 1,500'&&S.stillOwesLineText({still_owed_cents:150000})==='Bill dues still owed PKR 1,500'],

];
for (const [name, fn] of checks) {
  test(name, () => { assert.equal(fn(), true); });
}
