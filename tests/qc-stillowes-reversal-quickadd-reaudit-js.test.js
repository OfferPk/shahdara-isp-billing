import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../quick-collect-still-owes.js';
import * as R from '../quick-collect-reversal-undo.js';
import * as Q from '../quick-collect-new-customer-quick-add.js';
const alloc=(map)=>({forMonth:(id,m)=>map[m]});
const cust=(o={})=>({id:7,bills:[{month:'2026-12'}],...o});
const pay=(o={})=>({id:'p1',amount:1500,method:'Cash',...o});
const opt={date:'2026-12-22'};
const base={name:'Pattern Name',phone:'03012345678',mohalla:'Pattern Mohalla'};
const okQ=(v)=>Object.keys(v.errors).length===0;
const checks=[
['1 still-owes سو word figure',()=>S.formatStillOwesAmount('2 سو')==='200'&&S.formatStillOwesAmount('15 سو')==='1,500'&&S.formatStillOwesAmount('ڈیڑھ سو')==='150'],
['2 still-owes ڈھائی word figure',()=>S.formatStillOwesAmount('ڈھائی ہزار')==='2,500'&&S.formatStillOwesAmount('ڈھائی لاکھ')==='250,000'],
['3 still-owes rupees word + PKR/- prefix',()=>S.formatStillOwesAmount('1500 rupees')==='1,500'&&S.formatStillOwesAmount('2 lakh rupees')==='200,000'&&S.formatStillOwesAmount('rupees 1500')==='1,500'&&S.formatStillOwesAmount('PKR/- 1500')==='1,500'],
['4 still-owes customerId + billingMonth alternate',()=>S.stillOwesCents({customerId:7,bills:[{billingMonth:'2026-12'}]},alloc({'2026-12':{balanceDue:1500}}),0)===150000],
['5 still-owes gone is*/void flags',()=>S.stillOwesCents(cust({isArchived:true}),alloc({'2026-12':{balanceDue:1500}}),0)===null&&S.stillOwesCents(cust({voided:true}),alloc({'2026-12':{balanceDue:1500}}),0)===null&&S.stillOwesCents(cust({bills:[{month:'2026-12',isVoided:true}]}),alloc({'2026-12':{balanceDue:1500}}),0)===0&&S.stillOwesCents(cust({bills:[{month:'2026-12',void:true}]}),alloc({'2026-12':{balanceDue:1500}}),0)===0],
['6 still-owes line still_owed + empty cents alternate',()=>S.stillOwesLineText({still_owed:1500})==='Bill dues still owed PKR 1,500'&&S.stillOwesLineText({stillOwedCents:'',still_owed_cents:150000})==='Bill dues still owed PKR 1,500'],
['7 still-owes baqaya typed cents string',()=>S.stillOwesCents(cust({bills:[]}),alloc({}),'150000')===150000&&S.stillOwesCents(cust({bills:[]}),alloc({}),'১৫০০০০')===150000],
['8 reversal paymentId + paymentMethod alternate',()=>R.quickCollectReversalUndoFields({paymentId:'p1',amount:1500,paymentMethod:'Cash'},opt)?.reversalLink.reversesPaymentId==='p1'],
['9 reversal gone isVoided/void/is_reversal',()=>R.quickCollectReversalUndoFields(pay({isVoided:true}),opt)===null&&R.quickCollectReversalUndoFields(pay({void:true}),opt)===null&&R.quickCollectReversalUndoFields(pay({is_reversal:true}),opt)===null],
['10 reversal reverses_payment_id alternate guard',()=>R.quickCollectReversalUndoFields(pay({reverses_payment_id:'p0'}),opt)===null&&R.quickCollectReversalUndoFields(pay({reversalLink:{reverses_payment_id:'p0'}}),opt)===null],
['11 reversal cleared_waada alternate guard',()=>R.quickCollectReversalUndoFields(pay({cleared_waada:{promiseDate:'2026-12-20'}}),opt)===null],
['12 reversal plain alternate fact keys',()=>R.quickCollectReversalUndoIsPlainPayment({ticket_charges:[{amount:100}]})===false&&R.quickCollectReversalUndoIsPlainPayment({addon_charges:[{amount:100}]})===false&&R.quickCollectReversalUndoIsPlainPayment({has_waiver:true})===false&&R.quickCollectReversalUndoIsPlainPayment({has_waada_stamp:true})===false],
['13 reversal plain compound placeholder + zero entries',()=>R.quickCollectReversalUndoIsPlainPayment({ticketCharges:['نامعلوم / معلوم نہیں',0,'0']})===true],
['14 reversal date/reason alternate options',()=>{const f=R.quickCollectReversalUndoFields(pay(),{reversalDate:'2026-12-22',note:'Pattern reason'});return f?.date==='2026-12-22'&&f?.reversalLink.reason==='Pattern reason';}],
['15 quick-add سو/ڈھائی/ڈیڑھ word figure',()=>Q.formatQuickAddAmount('2 سو')==='PKR 200'&&Q.formatQuickAddAmount('ڈھائی ہزار')==='PKR 2,500'&&Q.formatQuickAddAmount('ڈیڑھ ہزار')==='PKR 1,500'],
['16 quick-add rupees/Arabic/PKR/-/Bengali figure',()=>Q.formatQuickAddAmount('1500 rupees')==='PKR 1,500'&&Q.formatQuickAddAmount('1500 روپيہ')==='PKR 1,500'&&Q.formatQuickAddAmount('1500 PKR/-')==='PKR 1,500'&&Q.formatQuickAddAmount('২৫০০ روپے')==='PKR 2,500'],
['17 quick-add empty primary alternate + Bengali phone',()=>{const v=Q.validateQuickAddCustomer({name:'',customerName:'Pattern Name',phone:'',phoneNumber:'০৩০১২৩৪৫৬৭৮',mohalla:'',mohallaName:'Pattern Mohalla',packageId:'',package_id:'pattern-unknown'});return v.values.name==='Pattern Name'&&v.values.phone==='03012345678'&&v.values.mohalla==='Pattern Mohalla'&&Boolean(v.errors.package);}],
['18 quick-add fullName + area_name + object mohalla',()=>okQ(Q.validateQuickAddCustomer({fullName:'Pattern Name',phone:base.phone,area_name:'Pattern Mohalla'}))&&Q.validateQuickAddCustomer({...base,mohalla:{name:'Pattern Mohalla'}}).values.mohalla==='Pattern Mohalla'],
['19 quick-add compound placeholder falls to alternate',()=>{const v=Q.validateQuickAddCustomer({...base,name:'نامعلوم / معلوم نہیں',customerName:'Pattern Name',mohalla:'نامعلوم / معلوم نہیں',area:'Pattern Mohalla'});return okQ(v)&&v.values.name==='Pattern Name'&&v.values.mohalla==='Pattern Mohalla';}],
['20 quick-add summary alternate keys',()=>Q.quickAddCustomerSummaryText({ok:true,customer:{customerNumber:7,fullName:'Pattern Name',area_name:'Pattern Mohalla'},package:{name:'Pattern Plan',monthlyFee:1500},billed:{dueAmountCents:'',due_amount_cents:150000}})==="New customer #7 Pattern Name (Pattern Mohalla) added · Pattern Plan — PKR 1,500/month · This month's bill PKR 1,500"],
];
for(const [name,fn] of checks) test(name,()=>assert.equal(fn(),true));
