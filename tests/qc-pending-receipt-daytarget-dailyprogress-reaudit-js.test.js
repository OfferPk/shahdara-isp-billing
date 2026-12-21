import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../pending-receipt-month.js';
import * as D from '../day-target.js';
import * as T from '../daily-target-progress.js';
function check(n,label,fn){ test(`${n}. ${label}`,()=>{ assert.equal(fn(),true); }); }
const store=()=>({m:{},getItem(k){return this.m[k]||null},setItem(k,v){this.m[k]=v}});
const evil=(o,k)=>{ const x={...o}; Object.defineProperty(x,k,{get(){throw new Error('x')}}); return x; };

// pending-receipt-month (1-6)
check(1,'fullwidth month/date fold',()=>P.isValidReceiptMonth('２０２６-１１')===true
  &&P.pendingReceiptMonthLabel({month:'２０２６-１１'})==='November 2026'
  &&P.deriveReceiptSendMonth({date:'２０２６-１１-０５'})==='2026-11');
check(2,'bidi/zero-width month cleans',()=>P.pendingReceiptMonthLabel({month:'2026-11\u200f'})==='November 2026'
  &&P.isValidReceiptMonth('\u200b2026-11\ufeff')===true
  &&P.deriveReceiptSendMonth({date:'2026-11-05\u200e'})==='2026-11');
check(3,'Rs prefix + Arabic separators share amount',()=>{
  const a=P.pendingReceiptForShare({amount:'Rs. 1,500.50',date:'2026-11-05'},{}).amount;
  const b=P.pendingReceiptForShare({amount:'١٬٥٠٠٫٥٠',date:'2026-11-05'},{}).amount;
  const c=P.pendingReceiptForShare({amount:'PKR 1,500',date:'2026-11-05'},{}).amount;
  return a===1500.5&&b===1500.5&&c===1500;});
check(4,'sub-paisa/absurd number amount parity with text',()=>{
  const sub=P.pendingReceiptForShare({amount:10.005,date:'2026-11-05'},{}).amount;
  const abs=P.pendingReceiptForShare({amount:1e15,date:'2026-11-05'},{}).amount;
  const ok=P.pendingReceiptForShare({amount:1500.5,date:'2026-11-05'},{}).amount;
  return sub===0&&abs===0&&ok===1500.5;});
check(5,'placeholder id/name/number empty in share',()=>{
  const s=P.pendingReceiptForShare({id:'-',customerId:'null',customerName:'N/A',customerNumber:'-',amount:100,date:'2026-11-05'},{});
  const real=P.pendingReceiptForShare({amount:100,date:'2026-11-05'},{id:'c-7',name:'FAKE A',customerNumber:71});
  return s.id===''&&s.customerId===''&&s.customerName===''&&s.customerNumber===null
    &&real.customerId==='c-7'&&real.customerName==='FAKE A'&&real.customerNumber===71;});
check(6,'throwing getter no crash + tatweel method display clean',()=>{
  const s=P.pendingReceiptForShare(evil({id:'p1',amount:100,method:'Cash',date:'2026-11-05'},'amount'),{id:'c-7',name:'FAKE A'});
  const t=P.pendingReceiptForShare({amount:100,method:'Cashـ',date:'2026-11-05'},{});
  return s.amount===0&&s.customerId==='c-7'&&t.method==='Cash';});

// day-target (7-13)
check(7,'Rs prefix + Arabic decimal target',()=>D.normalizeDayTargetAmount('Rs. 50,000')===50000
  &&D.normalizeDayTargetAmount('٥٠٠٠٠٫٥٠')===50001);
check(8,'sub-rupee target unset + absurd refused',()=>D.normalizeDayTargetAmount(0.4)===null
  &&D.normalizeDayTargetAmount(1e15)===null&&D.normalizeDayTargetAmount(50000)===50000);
check(9,'year 0000 + garbage datetime suffix no day',()=>{
  const s=store(); D.setDayTarget(s,'0000-01-01',40000);
  const g=store(); D.setDayTarget(g,'2026-11-03Tgarbage',40000);
  const ok=store(); D.setDayTarget(ok,'2026-11-03T09:00:00',40000);
  return D.getDayTarget(s,'0000-01-01').amount===null
    &&JSON.parse(g.m[D.DAY_TARGET_STORAGE_KEY]||'{}').date!=='2026-11-03'
    &&D.getDayTarget(ok,'2026-11-03').amount===40000;});
check(10,'invalid date write never overwrites stored target',()=>{
  const s=store(); D.setDayTarget(s,'2026-11-03',40000);
  D.setDayTarget(s,'not-a-date',9999);
  return D.getDayTarget(s,'2026-11-03').amount===40000;});
check(11,'throwing getter no crash + fractional/absurd visits pinned',()=>{
  const p=D.buildDayTargetProgress(evil({routeData:{totalStops:10,collectedStops:4,pendingStops:6,totalDue:50000,collectedAmount:20000}},'cashCollected'));
  const v=D.buildDayTargetProgress({routeData:{totalStops:4.5,collectedStops:1e9,pendingStops:2.9,totalDue:50000,collectedAmount:20000}});
  return p.collectedAmount===20000&&v.visitsPlanned===4&&v.visitsRemaining===2&&v.visitsDone<=1000000;});
check(12,'damaged summary/html clamp + placeholder label',()=>{
  const sum=D.dayTargetSummary({targetAmount:-500,collectedAmount:1e15,remainingToTarget:-1,visitsDone:1e9,visitsPlanned:10,visitsRemaining:-2,statusLabel:'null'});
  const html=D.dayTargetHtml({targetAmount:-500,collectedAmount:1e15,remainingToTarget:50,visitsDone:1,visitsPlanned:2,visitsRemaining:1,visitCompletionRate:999,amountProgressPct:50,statusLabel:'N/A',targetSet:true});
  return !sum.includes('-')&&!sum.includes('1,000,000,000,000,000')&&sum.endsWith('Not started')
    &&!html.includes('Rs. -')&&html.includes('Not started')&&html.includes('(100%)');});
check(13,'pct never 100 before target reached',()=>{
  const p=D.buildDayTargetProgress({routeData:{totalStops:10,collectedStops:4,pendingStops:6,totalDue:1000,collectedAmount:995},targetAmount:1000});
  const done=D.buildDayTargetProgress({routeData:{totalStops:10,collectedStops:4,pendingStops:6,totalDue:1000,collectedAmount:1000},targetAmount:1000});
  return p.amountProgressPct===99&&p.targetReached===false&&done.amountProgressPct===100&&done.targetReached===true;});

// daily-target-progress (14-20)
check(14,'Rs prefix + lakh grouping figure',()=>T.formatDailyTargetProgressAmount('Rs. 1,500')==='PKR 1,500'
  &&T.normalizeDailyTargetProgressTarget('1,50,000')===150000
  &&T.formatDailyTargetProgressAmount('PKR 1,500')==='PKR 1,500');
check(15,'absurd amount Not set, negative pin stands',()=>T.formatDailyTargetProgressAmount(1e15)==='Not set'
  &&T.formatDailyTargetProgressAmount(-3000)==='PKR -3,000'
  &&T.formatDailyTargetProgressAmount(1500.5)==='PKR 1,500.5');
check(16,'tatweel target folds + absurd refused',()=>T.normalizeDailyTargetProgressTarget('50ـ000')===50000
  &&T.normalizeDailyTargetProgressTarget(1e15)===null&&T.normalizeDailyTargetProgressTarget(50000)===50000);
check(17,'pct never 100 before reached, check mark stands',()=>{
  const p=T.dailyTargetProgress(995,1000); const done=T.dailyTargetProgress(1000,1000);
  return p.progressPct===99&&p.targetReached===false&&T.dailyTargetProgressText(p).endsWith('99%')
    &&done.progressPct===100&&T.dailyTargetProgressText(done).endsWith('✓');});
check(18,'damaged progress object no bar, no PKR 0 detail',()=>{
  const html=T.dailyTargetProgressHtml({collected:12000,target:0,targetSet:true,targetReached:false,progressPct:50,remaining:1e15});
  const real=T.dailyTargetProgressHtml(T.dailyTargetProgress(12000,50000));
  return !html.includes('route-progress-fill')&&!html.includes('Day target PKR 0')
    &&html.includes('Today: PKR 12,000')&&real.includes('route-progress-fill')
    &&T.dailyTargetProgressText({collected:100,targetSet:true,progressPct:250})==='Today: PKR 100 · 100%'
    &&!T.dailyTargetProgressHtml({collected:-500,target:-1000,remaining:-400,targetSet:true,progressPct:50}).includes('PKR -');});
check(19,'throwing getter progress no crash',()=>{
  const p=evil({collected:12000,target:50000,targetSet:true,targetReached:false,progressPct:24,remaining:38000},'collected');
  const txt=T.dailyTargetProgressText(p); const html=T.dailyTargetProgressHtml(p);
  return typeof txt==='string'&&txt.startsWith('Today:')&&html.includes('dtp-line');});
check(20,'absurd collected never progress figure',()=>{
  const p=T.dailyTargetProgress(1e15,50000);
  return p.collected===0&&p.progressPct===0&&p.targetReached===false&&p.overTarget===0;});
