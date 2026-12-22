import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../quick-collect-amount-keypad.js';
import * as B from '../quick-collect-big-name-confirm.js';
import * as R from '../quick-collect-round-totals.js';

// Slot 3 Quick Collect amount-keypad + big-name-confirm +
// round-totals re-audit 2: PKR/- prefix, spoken/symbol keys,
// آدھا/ڈھائی/سو/rupees word figures, alternate/object/empty-primary
// and gone guards. Pattern-fake dummy data only.
const cust=(o={})=>({id:7,name:'Pattern Name',mohalla:'Pattern Mohalla',...o});
const start=Date.parse('2026-12-22T00:00:00Z');const at=start+1000;
const row=(o={})=>({id:'p1',recordedAt:at,amount:1500,...o});
const checks=[
['1 keypad PKR/- prefix figure',()=>K.amountKeypadDigitsOf('PKR/- 1500')==='1500'&&K.amountKeypadDigitsOf('PKR/-1500')==='1500'&&K.amountKeypadDigitsOf('Rs/- 1500')==='1500'&&K.amountKeypadDigitsOf('روپے/- 1500')==='1500'],
['2 keypad spoken clear variants',()=>K.amountKeypadApplyKey('150','clear all')===''&&K.amountKeypadApplyKey('150','all clear')===''&&K.amountKeypadApplyKey('150','صاف کر دیں')===''&&K.amountKeypadLabel('clear all')==='C'],
['3 keypad spoken backspace variants',()=>K.amountKeypadApplyKey('150','erase')==='15'&&K.amountKeypadApplyKey('150','back')==='15'&&K.amountKeypadApplyKey('150','مٹا دیں')==='15'&&K.amountKeypadApplyKey('150','واپس کریں')==='15'&&K.amountKeypadLabel('erase')==='⌫'],
['4 keypad آدھا word figure',()=>K.amountKeypadDigitsOf('آدھا سو')==='50'&&K.amountKeypadDigitsOf('آدھا ہزار')==='500'&&K.amountKeypadDigitsOf('آدھا لاکھ')==='50000'],
['5 keypad backspace symbol keys',()=>K.amountKeypadApplyKey('150','⟵')==='15'&&K.amountKeypadApplyKey('150','␡')==='15'&&K.amountKeypadApplyKey('150','␈')==='15'&&K.amountKeypadLabel('⟵')==='⌫'],
['6 big-name سو/hundred word figure',()=>B.bigNameConfirmFigure('2 سو')===200&&B.bigNameConfirmFigure('15 سو')===1500&&B.bigNameConfirmFigure('ڈیڑھ سو')===150&&B.bigNameConfirmFigure('2 hundred')===200],
['7 big-name ڈھائی/آدھا word figure',()=>B.bigNameConfirmFigure('ڈھائی سو')===250&&B.bigNameConfirmFigure('ڈھائی ہزار')===2500&&B.bigNameConfirmFigure('ڈھائی لاکھ')===250000&&B.bigNameConfirmFigure('آدھا ہزار')===500],
['8 big-name rupees word figure',()=>B.bigNameConfirmFigure('1500 rupees')===1500&&B.bigNameConfirmFigure('2 lakh rupees')===200000&&B.bigNameConfirmFigure('rupees 1500')===1500&&B.formatBigNameConfirmAmount('1500 rupees')==='1,500'],
['9 big-name mohallaName/areaName alternate',()=>B.bigNameConfirmMohalla({mohallaName:'Pattern Mohalla'})==='Pattern Mohalla'&&B.bigNameConfirmMohalla({areaName:'Pattern Area'})==='Pattern Area'&&B.bigNameConfirmLine(cust({mohalla:'',mohallaName:'Pattern Mohalla'}),1500)?.mohalla==='Pattern Mohalla'],
['10 big-name object placeholder/empty unwrap',()=>B.bigNameConfirmMohalla({mohalla:{name:'نامعلوم',mohalla:'Pattern Mohalla'}})==='Pattern Mohalla'&&B.bigNameConfirmMohalla({mohalla:{name:'',label:'Pattern Mohalla'}})==='Pattern Mohalla'&&B.bigNameConfirmLine(cust({name:{name:'نامعلوم',label:'Pattern Name'}}),1500)?.name==='Pattern Name'],
['11 big-name gone isVoided/isCancelled/inactive flags',()=>B.bigNameConfirmLine(cust({isVoided:true}),1500)===null&&B.bigNameConfirmLine(cust({isCancelled:true}),1500)===null&&B.bigNameConfirmLine(cust({status:'inactive'}),1500)===null&&B.bigNameConfirmLine(cust({inactive:true}),1500)===null],
['12 big-name grouped cents figure',()=>B.bigNameConfirmLine(cust({totalDuesCents:'150,000'}),null)?.dues===1500&&B.bigNameConfirmLine(cust({totalDuesCents:'1,50,000'}),null)?.dues===1500],
['13 big-name line text/html alternate keys',()=>B.bigNameConfirmLineText({fullName:'Pattern Name',mohallaName:'Pattern Mohalla',totalDues:1500,duesKnown:true})==='Pattern Name — Pattern Mohalla — Dues PKR 1,500'&&B.bigNameConfirmLineHtml({fullName:'Pattern Name',area_name:'Pattern Mohalla',dues:'',totalDues:1500,dues_known:true}).includes('Dues PKR 1,500')],
['14 round سو/hundred word figure',()=>R.formatRoundTotalsAmount('2 سو')==='PKR 200'&&R.formatRoundTotalsAmount('15 سو')==='PKR 1,500'&&R.formatRoundTotalsAmount('ڈیڑھ سو')==='PKR 150'&&R.formatRoundTotalsAmount('2 hundred')==='PKR 200'],
['15 round ڈھائی/آدھا word figure',()=>R.formatRoundTotalsAmount('ڈھائی سو')==='PKR 250'&&R.formatRoundTotalsAmount('ڈھائی ہزار')==='PKR 2,500'&&R.formatRoundTotalsAmount('ڈھائی لاکھ')==='PKR 250,000'&&R.formatRoundTotalsAmount('آدھا ہزار')==='PKR 500'],
['16 round rupees word figure',()=>R.formatRoundTotalsAmount('1500 rupees')==='PKR 1,500'&&R.formatRoundTotalsAmount('2 lakh rupees')==='PKR 200,000'&&R.formatRoundTotalsAmount('rupees 1500')==='PKR 1,500'],
['17 round empty/placeholder amount and stamp alternate',()=>R.quickCollectRoundTotals([row({amount:'',payment_amount:1500})],start).total===1500&&R.quickCollectRoundTotals([row({amount:'نامعلوم',paymentAmount:1500})],start).total===1500&&R.quickCollectRoundTotals([row({recordedAt:'',createdAt:at})],start).count===1&&R.quickCollectRoundTotals([row({recordedAt:'نامعلوم',recorded_at:at})],start).count===1],
['18 round empty/placeholder id and cents alternate',()=>R.quickCollectRoundTotals([row({id:'',paymentId:'p9'}),row({id:'نامعلوم',paymentId:'p9'})],start).count===1&&R.quickCollectRoundTotals([row({amount:'x',amountCents:'',amount_cents:150000})],start).total===1500],
['19 round gone isVoided/isArchived/inactive flags',()=>[{isVoided:true},{isArchived:true},{status:'inactive'},{inactive:true}].every(x=>R.quickCollectRoundTotals([row(x)],start).count===0)],
['20 round text empty-primary alternate and digit-script start',()=>R.quickCollectRoundTotalsText({count:'',paymentCount:2,total:'',total_amount:3000})==='Round: 2 · PKR 3,000'&&R.quickCollectRoundTotals([row()],String(start).replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[d])).startedAtMs===start],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
