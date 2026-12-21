// Slot 3 Quick Collect second-connection/remembered-method/collect-setup re-audit pin (20 fixes).
// Pattern-fake data only; receipt reference stored-only, money fields read separately,
// a throwing cents getter with no rupees twin stays silent per the old pin.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../quick-collect-second-connection.js';
import * as R from '../remembered-method.js';
import * as C from '../collect-setup.js';
const link={customer:'cust_13',primaryConnection:'House',linkedConnection:'Shop'};
const fp={amountCents:100000,method:'Cash'};
const M=['Cash','JazzCash','Easypaisa'];
const P=(date,id,method,o={})=>({date,id,method,amount:1000,...o});
const cust=(o={})=>({id:'c1',name:'Fake One',customerNumber:1,bills:[],...o});
const checks=[
['1 S amount space/Rs:/lakh',()=>S.secondConnectionAmountCents({amount:'1 500'})===150000&&S.secondConnectionAmountCents({amount:'Rs: 1,500'})===150000&&S.secondConnectionAmountCents({amount:'1.5 lakh'})===15000000&&S.secondConnectionAmountCents({amount:'۲ لاکھ'})===20000000&&S.secondConnectionAmountCents({amount:'1 50 0'})===null&&S.secondConnectionAmountCents({amount:'1500lakh'})===null],
['2 S compound placeholder',()=>S.secondConnectionActiveLink([{...link,linkedConnection:'unknown:'}],'cust_13')===null&&S.secondConnectionActiveLink([{...link,dateUnlinked:'نامعلوم۔'}],'cust_13')?.linkedConnection==='Shop'&&S.secondConnectionStep({links:[link],customerId:'cust_13',firstPayment:{...fp,method:'unknown:'},remainingDuesCents:50000})?.method===''],
['3 S Urdu gone flags',()=>S.secondConnectionActiveLink([{...link,archived:'ہاں۔'}],'cust_13')===null&&S.secondConnectionActiveLink([{...link,status:'منسوخ۔'}],'cust_13')===null&&S.secondConnectionStep({links:[link],customerId:'cust_13',firstPayment:{...fp,voided:'ہاں۔'},remainingDuesCents:50000})===null],
['4 S prefixed id',()=>S.secondConnectionActiveLink([link],'CUST-013')?.linkedConnection==='Shop'&&S.secondConnectionStep({links:[link],customerId:'CUST-013',firstPayment:fp,remainingDuesCents:50000})?.secondConnection==='Shop'],
['5 S cents space/keycap separate',()=>S.secondConnectionAmountCents({amountCents:'1 50 000'})===150000&&S.secondConnectionAmountCents({amountCents:'bad',amount:'1️⃣500'})===150000&&S.secondConnectionAmountCents({amount:'१५००'})===150000],
['6 S figure/format space Rs: absurd',()=>S.secondConnectionFigure('1 500')===1500&&S.formatSecondConnectionAmount('Rs: 1 500')==='PKR 1,500'&&S.formatSecondConnectionAmount(1e21)==='Not set'&&S.secondConnectionFigure('1 50 0')===null],
['7 S summary/html compound+typed space',()=>S.secondConnectionSummaryText({firstConnection:'House',secondConnection:'Shop',firstPaymentCents:100000,suggestedCents:50000},'1 50 000').includes('Total paid PKR 2,500')&&!S.secondConnectionStepHtml({firstConnection:'House',secondConnection:'Shop',suggestedCents:50000,method:'نامعلوم۔'}).includes('Method:')],
['8 R Urdu gone',()=>R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),P('2026-02-01',2,'JazzCash',{voided:'ہاں'}),P('2026-03-01',3,'Easypaisa',{status:'منسوخ۔'})],M)==='Cash'],
['9 R slash/dot date',()=>R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),P('2026/02/01',2,'JazzCash'),P('2026.03.01',3,'Easypaisa'),P('2026/02/30',4,'Cash')],M)==='Easypaisa'],
['10 R amount space/Rs:/hazar',()=>R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),P('2026-02-01',2,'JazzCash',{amount:'1 500'})],M)==='JazzCash'&&R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'JazzCash',{amount:'Rs: 1,500'})],M)==='JazzCash'&&R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'JazzCash',{amount:'2 ہزار'})],M)==='JazzCash'&&R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),P('2026-02-01',2,'JazzCash',{amount:'1 50 0'})],M)==='Cash'],
['11 R Urdu method',()=>R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'جاز کیش')],M)==='JazzCash'&&R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'ایزی پیسہ')],M)==='Easypaisa'&&R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'نقد')],M)==='Cash'],
['12 R method colon',()=>R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'JazzCash:')],M)==='JazzCash'&&R.rememberedPaymentMethodOfPayments([P('2026-02-01',2,'JazzCash')],['Cash','JazzCash:'])==='JazzCash'],
['13 R prefixed id tie',()=>R.rememberedPaymentMethodOfPayments([P('2026-01-01','p-9','Cash'),P('2026-01-01','p_10','JazzCash')],M)==='JazzCash'],
['14 R cents field separate',()=>R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),P('2026-02-01',2,'JazzCash',{amount:'bad',amountCents:150000})],M)==='JazzCash'&&R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),{date:'2026-02-01',id:2,method:'JazzCash',amountCents:-5}],M)==='Cash'&&R.rememberedPaymentMethodOfPayments([P('2026-01-01',1,'Cash'),Object.defineProperty({date:'2026-02-01',id:2,method:'JazzCash',amountCents:150000},'amount',{get(){throw Error('x')}})],M)==='JazzCash'],
['15 C Urdu gone/placeholder',()=>{const rows=C.customersWithoutFee({customers:[cust({id:'a',archived:'ہاں۔'}),cust({id:'b',status:'منسوخ'}),cust({id:'c',name:'نامعلوم'}),cust({id:'d',name:'unknown:'}),cust({id:'e',name:'unk\u00adnown'}),cust({id:'f'})]});return rows.length===1&&rows[0].id==='f';}],
['16 C fee space/Rs:/hazar/lakh-group',()=>{const st={customers:[cust()]};return C.assignPackage(st,['c1'],{fee:'1 500'}).nextState.customers[0].monthlySellingAmount===1500&&C.assignPackage(st,['c1'],{fee:'Rs: 1,500'}).nextState.customers[0].monthlySellingAmount===1500&&C.assignPackage(st,['c1'],{fee:'2 ہزار'}).nextState.customers[0].monthlySellingAmount===2000&&C.assignPackage(st,['c1'],{fee:'1,50,000'}).nextState.customers[0].monthlySellingAmount===150000;}],
['17 C package id fold/staff placeholder',()=>{const st={customers:[cust()]};const r=C.assignPackage(st,['c1'],{packageId:'3MBPS_100GB',staffName:'unknown:'});return r.nextState.customers[0].monthlySellingAmount===1000&&r.nextState.customers[0].packageHistory.at(-1).staffName==='Quick Collect setup';}],
['18 C prefixed id dedupe',()=>{const st={customers:[cust({id:'CUST-013'})]};const r=C.assignPackage(st,['CUST-013','cust_13'],{fee:1000});return r.updated===1&&r.nextState.customers[0].monthlySellingAmount===1000;}],
['19 C numeric/Urdu id dedupe tatweel name',()=>{const rows=C.customersWithoutFee({customers:[cust({id:13,name:'Fake\u0640 One'}),cust({id:'۱۳',name:'Fake Two'}),cust({id:'c9',name:'Fake Nine'})]});return rows.length===2&&rows[0].name==='Fake One';}],
['20 C throwing row + epoch seconds',()=>{const bad=Object.defineProperty(cust({id:'bad'}),'archived',{get(){throw Error('x')}});const rows=C.customersWithoutFee({customers:[bad,cust({id:'good'})]});let gen=null;try{gen=C.generateBillsNow({customers:[]},Math.floor(Date.UTC(2026,11,22)/1000));}catch{}return rows.length===1&&rows[0].id==='good'&&gen!==null&&gen.generated===0;}],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
