import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNearbyUnpaidHints } from '../nearby-unpaid-hint.js';
import { normalizeDayTargetAmount, buildDayTargetProgress, getDayTarget, setDayTarget, dayTargetHtml, DAY_TARGET_STORAGE_KEY } from '../day-target.js';
import { calculateNoPaymentCustomers } from '../dashboard-no-payment.js';
const REF = new Date('2026-11-08T12:00:00Z');
const bill=(month,dueAmount,payments=[])=>({id:`b-${month}-${Math.random()}`,month,dueAmount,dueDate:`${month}-05`,status:'pending',payments});
const cust=(id,number,name,o={})=>({id,customerNumber:number,name,archived:false,bills:[],...o});
const npCust=(id,name,o={})=>({id,customerNumber:id,name,archived:false,mohalla:'GANGALL',bills:[],...o});
function check(n,label,fn){ test(`${n}. ${label}`,()=>{ assert.equal(fn(),true); }); }

// Nearby
check(1,'placeholder pole/box never relation',()=>{
 const s={customers:[cust('p',1,'PAID',{poleNumber:'—',splitterBoxId:'N/A',bills:[bill('2026-11',3000)]}),cust('a',2,'A',{poleNumber:'—',bills:[bill('2026-11',3000)]}),cust('b',3,'B',{splitterBoxId:'unknown',bills:[bill('2026-11',3000)]})]};
 return buildNearbyUnpaidHints(s,'p',null,REF).length===0;});
check(2,'placeholder upstream never chain',()=>{
 const s={customers:[cust('p',1,'PAID',{upstreamCustomerId:'—',bills:[bill('2026-11',3000)]}),cust('a',2,'A',{upstreamCustomerId:'—',bills:[bill('2026-11',3000)]})]};
 return buildNearbyUnpaidHints(s,'p',null,REF).length===0;});
check(3,'Urdu/fullwidth digit pole/box fold + bidi strip',()=>{
 const s={customers:[cust('p',1,'PAID',{poleNumber:'P-٧',splitterBoxId:'DB-٠١',bills:[bill('2026-11',3000)]}),cust('a',2,'A',{poleNumber:'\u202aP-7\u202c',bills:[bill('2026-11',3000)]}),cust('b',3,'B',{splitterBoxId:'DB-01',bills:[bill('2026-11',2000)]})]};
 const h=buildNearbyUnpaidHints(s,'p',null,REF); return h.length===2&&h[0].customerId==='a'&&h[1].customerId==='b';});
check(4,"archived 'false' live, 'true' excluded",()=>{
 const s={customers:[cust('p',1,'PAID',{poleNumber:'P-1',bills:[bill('2026-11',3000)]}),cust('a',2,'A',{poleNumber:'P-1',archived:'false',bills:[bill('2026-11',3000)]}),cust('b',3,'B',{poleNumber:'P-1',archived:'true',bills:[bill('2026-11',9000)]})]};
 const h=buildNearbyUnpaidHints(s,'p',null,REF); return h.length===1&&h[0].customerId==='a';});
check(5,'duplicate candidate id hinted once',()=>{
 const a=cust('a',2,'A',{poleNumber:'P-1',bills:[bill('2026-11',3000)]});
 const s={customers:[cust('p',1,'PAID',{poleNumber:'P-1',bills:[bill('2026-11',3000)]}),a,{...a}]};
 return buildNearbyUnpaidHints(s,'p',null,REF).length===1;});
check(6,'damaged rows no crash (null customer, bills object, customers non-array)',()=>{
 const s={customers:[cust('p',1,'PAID',{poleNumber:'P-1',bills:[bill('2026-11',3000)]}),null,'junk',cust('a',2,'A',{poleNumber:'P-1',bills:{}}),cust('b',3,'B',{poleNumber:'P-1',bills:[bill('2026-11',3000)]})]};
 const h=buildNearbyUnpaidHints(s,'p',null,REF);
 return h.length===1&&h[0].customerId==='b'&&buildNearbyUnpaidHints({customers:{}},'p',null,REF).length===0;});
check(7,'sort: Urdu customerNumber folds, blank number last not fake 0',()=>{
 const s={customers:[cust('p',1,'PAID',{poleNumber:'P-1',bills:[bill('2026-11',3000)]}),cust('blank','', 'BLANK',{poleNumber:'P-1',bills:[bill('2026-11',3000)]}),cust('urdu','٧١','URDU',{poleNumber:'P-1',bills:[bill('2026-11',3000)]}),cust('real',72,'REAL',{poleNumber:'P-1',bills:[bill('2026-11',3000)]})]};
 const h=buildNearbyUnpaidHints(s,'p',null,REF); return h.map(x=>x.customerId).join()===['urdu','real','blank'].join();});
check(8,'object name / bidi name / object chain label safe text',()=>{
 const s={customers:[cust('p',1,'PAID',{upstreamCustomerId:'root',bills:[bill('2026-11',3000)]}),cust('root',{x:1},'ROOT',{bills:[bill('2026-11',3000)]}),cust('a',2,'\u202aFAKE A\u202c',{upstreamCustomerId:'root',bills:[bill('2026-11',3000)]}),cust('b',3,{evil:1},{upstreamCustomerId:'root',bills:[bill('2026-11',2000)]})]};
 const h=buildNearbyUnpaidHints(s,'p',null,REF);
 const a=h.find(x=>x.customerId==='a'),b=h.find(x=>x.customerId==='b');
 return a&&a.name==='FAKE A'&&a.relationLabel===''&&b&&b.name==='';});
// Day target
check(9,'Urdu/comma/fullwidth target counts; bool/array/object never target',()=>{
 return normalizeDayTargetAmount('٥٠٬٠٠٠')===50000&&normalizeDayTargetAmount('50,000')===50000&&normalizeDayTargetAmount('５００００')===50000&&normalizeDayTargetAmount(true)===null&&normalizeDayTargetAmount([5000])===null&&normalizeDayTargetAmount({})===null;});
check(10,'blank/bool/array cash not measured zero; Urdu zero is measured',()=>{
 const route={date:'2026-11-03',totalStops:10,collectedStops:4,pendingStops:6,totalDue:50000,collectedAmount:20000,pendingAmount:30000};
 const blank=buildDayTargetProgress({routeData:route,cashCollected:'  '});
 const bool=buildDayTargetProgress({routeData:route,cashCollected:true});
 const zero=buildDayTargetProgress({routeData:route,cashCollected:'٠'});
 return blank.collectedSource==='route'&&blank.collectedAmount===20000&&bool.collectedSource==='route'&&zero.collectedSource==='cash'&&zero.collectedAmount===0;});
check(11,'route Urdu/comma figures fold',()=>{
 const p=buildDayTargetProgress({routeData:{date:'2026-11-03',totalStops:'١٠',collectedStops:'٤',pendingStops:'٦',totalDue:'٥٠٬٠٠٠',collectedAmount:'20,000',pendingAmount:'٣٠٠٠٠'}});
 return p.visitsPlanned===10&&p.visitsDone===4&&p.targetAmount===50000&&p.collectedAmount===20000&&p.pendingAmount===30000;});
check(12,'negative/over figures clamp pct and rate 0-100',()=>{
 const p=buildDayTargetProgress({routeData:{totalStops:10,collectedStops:15,pendingStops:-2,totalDue:50000,collectedAmount:-5000,pendingAmount:-1}});
 return p.visitCompletionRate===100&&p.amountProgressPct===0&&p.collectedAmount===0&&p.visitsRemaining===0&&p.pendingAmount===0;});
check(13,'stored date canonical: Urdu digits + datetime same day',()=>{
 const store={m:{},getItem(k){return this.m[k]||null},setItem(k,v){this.m[k]=v}};
 setDayTarget(store,'2026-11-03T09:00:00',40000);
 return getDayTarget(store,'٢٠٢٦-١١-٠٣').amount===40000&&JSON.parse(store.m[DAY_TARGET_STORAGE_KEY]).date==='2026-11-03';});
check(14,'html width clamp + object statusLabel safe',()=>{
 const html=dayTargetHtml({targetAmount:100,collectedAmount:50,remainingToTarget:50,visitsDone:1,visitsPlanned:2,visitsRemaining:1,visitCompletionRate:50,amountProgressPct:999,statusLabel:{x:1},targetSet:true,collectedSource:'route'});
 const html2=dayTargetHtml({amountProgressPct:-40,statusLabel:'In progress'});
 return html.includes('width: 100%')&&!html.includes('[object')&&html2.includes('width: 0%');});
// No payment
check(15,"voided spellings not paid; written 'false' live payment",()=>{
 const s={customers:[
  npCust(1,'VOID TRUE',{bills:[bill('2026-11',1000,[{id:'x1',date:'2026-11-02',amount:1000,voided:'true'}])]}),
  npCust(2,'VOID YES',{bills:[bill('2026-11',1000,[{id:'x2',date:'2026-11-02',amount:1000,voided:'yes'}])]}),
  npCust(3,'LIVE FALSE',{bills:[bill('2026-11',1000,[{id:'x3',date:'2026-11-02',amount:1000,voided:'false'}])]})]};
 const r=calculateNoPaymentCustomers(s,REF); return r.customers.map(c=>c.name).sort().join()==='VOID TRUE,VOID YES';});
check(16,'damaged/bool/Infinity amount not paid; Urdu/comma amount paid',()=>{
 const s={customers:[
  npCust(1,'ABC AMT',{bills:[bill('2026-11',1000,[{id:'x1',date:'2026-11-02',amount:'abc'}])]}),
  npCust(2,'BOOL AMT',{bills:[bill('2026-11',1000,[{id:'x2',date:'2026-11-02',amount:true}])]}),
  npCust(3,'INF AMT',{bills:[bill('2026-11',1000,[{id:'x3',date:'2026-11-02',amount:Infinity}])]}),
  npCust(4,'URDU AMT',{bills:[bill('2026-11',1500,[{id:'x4',date:'2026-11-02',amount:'١٬٥٠٠'}])]})]};
 const r=calculateNoPaymentCustomers(s,REF); return r.customers.map(c=>c.name).sort().join()==='ABC AMT,BOOL AMT,INF AMT';});
check(17,'payment date Urdu/datetime counts; impossible day does not',()=>{
 const s={customers:[
  npCust(1,'URDU DATE',{bills:[bill('2026-11',1000,[{id:'x1',date:'٢٠٢٦-١١-٠٥',amount:1000}])]}),
  npCust(2,'DT DATE',{bills:[bill('2026-11',1000,[{id:'x2',date:'2026-11-05T10:00:00',amount:1000}])]}),
  npCust(3,'BAD DAY',{bills:[bill('2026-11',1000,[{id:'x3',date:'2026-11-99',amount:1000}])]})]};
 const r=calculateNoPaymentCustomers(s,REF); return r.customers.map(c=>c.name).join()==='BAD DAY';});
check(18,"archived/free spellings: 'false' archived listed, 'true' free owes 0",()=>{
 const s={customers:[
  npCust(1,'ARCH FALSE',{archived:'false',bills:[bill('2026-11',1000)]}),
  npCust(2,'ARCH TRUE',{archived:'true',bills:[bill('2026-11',1000)]}),
  npCust(3,'FREE TRUE',{isFreeConnection:'true',bills:[bill('2026-11',1000)]})]};
 const r=calculateNoPaymentCustomers(s,REF);
 const free=r.customers.find(c=>c.name==='FREE TRUE');
 return r.customers.map(c=>c.name).sort().join()==='ARCH FALSE,FREE TRUE'&&free.duesCents===0;});
check(19,'mohalla placeholder falls back to area; bidi/object name safe; damaged rows no crash',()=>{
 const s={customers:[null,'junk',
  npCust(1,'\u202aFAKE A\u202c',{mohalla:'—',area:'GANGALL',bills:[bill('2026-11',1000)]}),
  npCust(2,{evil:1},{mohalla:'N/A',area:'',bills:[bill('2026-11',500)]})]};
 const r=calculateNoPaymentCustomers(s,REF);
 return r.customerCount===2&&r.customers[0].name==='FAKE A'&&r.customers[0].mohalla==='Gangall'&&r.customers[1].name===''&&r.customers[1].mohalla==='Unassigned'
  &&calculateNoPaymentCustomers({customers:{}},REF).customerCount===0;});
check(20,'bill month/dueAmount Urdu fold; duplicate month counted once',()=>{
 const s={customers:[npCust(1,'URDU BILL',{bills:[bill('٢٠٢٦-١١','١٬٥٠٠')]}),npCust(2,'DUP BILL',{bills:[bill('2026-11',1500),bill('2026-11',1500)]})]};
 const r=calculateNoPaymentCustomers(s,REF);
 return r.customers.length===2&&r.customers.every(c=>c.duesCents===150000);});
