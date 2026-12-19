// qc-puchobox-rootcause-storminspection-js.test.js — 20 counted guards:
// placeholder/prototype/hex/Urdu-digit/duplicate/forged-shape hardening
// across pucho-box, root-cause-advisor and storm-inspection. Pattern-fake
// data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../pucho-box.js';
import * as R from '../root-cause-advisor.js';
import * as S from '../storm-inspection.js';
function check(n,name,fn){ test(`${n}. ${name}`,()=>{ assert.ok(fn()); }); }
const today='2026-11-04';
// Pucho 1-8
check(1,'money hex/exp/array refused, Urdu digits fold',()=>{
  const a=P.answerPucho('total dues',{today,dues:[
    {customerId:'a',customerName:'A',mohalla:'Bani',outstandingCents:'0x10'},
    {customerId:'b',customerName:'B',mohalla:'Bani',outstandingCents:'1e3'},
    {customerId:'c',customerName:'C',mohalla:'Bani',outstandingCents:[500]},
    {customerId:'d',customerName:'D',mohalla:'Bani',outstandingCents:'۵۰۰۰۰'},
  ]}).matched[0];
  return a.headlineCents===50000 && a.rows.length===1;
});
check(2,'date year0000 + garbage suffix refused, Urdu date fold',()=>{
  return P.validPuchoDate('0000-01-01')===null && P.validPuchoDate('2026-01-01XYZ')===null
    && P.validPuchoDate('۲۰۲۶-۱۱-۰۴')==='2026-11-04' && P.validPuchoDate('2026-11-04T10:00')==='2026-11-04';
});
check(3,'mohalla constructor/__proto__/placeholder safe',()=>{
  return P.puchoMohallaKey('constructor')==='CONSTRUCTOR' && P.puchoMohallaKey('__proto__')==='__PROTO__'
    && P.puchoMohallaKey('—')===null && P.puchoMohallaKey('unknown')===null && P.puchoMohallaKey('Mohalla Bani')==='BANII';
});
check(4,'claimed/voided string-true excluded',()=>{
  const s=P.answerPucho('suspense',{today,suspense:[{id:'S1',amountCents:100,date:'2026-11-01',claimed:'true'},{id:'S2',amountCents:200,date:'2026-11-01',claimed:'false'}]}).matched[0];
  const c=P.answerPucho('collections today',{today,payments:[{date:today,amountCents:100,voided:'yes',customerName:'A'},{date:today,amountCents:200,voided:0,customerName:'B'}]}).matched[0];
  return s.headlineCents===200 && c.headlineCents===200;
});
check(5,'ticket status/priority separator fold, prototype priority safe',()=>{
  const a=P.answerPucho('open tickets',{today,tickets:[
    {id:'t1',customerName:'A',status:'In Progress',priority:'HIGH',reportedDate:'2026-11-01'},
    {id:'t2',customerName:'B',status:'open',priority:'constructor',reportedDate:'2026-11-01'},
    {id:'t3',customerName:'C',status:'resolved',priority:'high',reportedDate:'2026-11-01'},
  ]}).matched[0];
  return a.rows.length===2 && a.rows[0][3]==='high' && a.rows[1][3]==='medium';
});
check(6,'repeat count strict + ticketIds clean',()=>{
  const a=P.answerPucho('repeat faults',{today,repeatFlags:[
    {customerName:'A',category:'Fiber',count:'0x3',ticketIds:['t1']},
    {customerName:'B',category:'Fiber',count:true,ticketIds:[]},
    {customerName:'C',category:'Fiber',count:'۳',ticketIds:[{id:'t9'},null,' t2 ',{x:1}]},
  ]}).matched[0];
  return a.rows.length===1 && a.rows[0][3]==='3' && a.rows[0][4]==='t9, t2';
});
check(7,'at-risk null signal no crash, placeholder signal dropped',()=>{
  const a=P.answerPucho('at risk',{today,atRisk:[{customerName:'A',mohalla:'Bani',signals:[null,'—','late payer',42]}]}).matched[0];
  return a.rows.length===1 && a.rows[0][2]==='late payer';
});
check(8,'csv formula injection quoted-safe, plain negative exempt',()=>{
  const csv=P.morningQueueCsv({items:[{section:'=cmd',customerName:'+evil',mohalla:'@x',detail:'-5 note',amountCents:100,action:'ok'}]});
  return csv.includes("'=cmd") && csv.includes("'+evil") && csv.includes("'@x") && csv.includes('-5 note') && !csv.includes("'-5");
});
// Root 9-14
check(9,'ledger impossible date + year0000 refused, Urdu stamp fold',()=>{
  const ev=R.faultEventsForCustomer([
    {id:'c1',customerId:'u1',issueCategory:'Fiber Cut',reportedAt:'2026-02-30T10:00'},
    {id:'c2',customerId:'u1',issueCategory:'Fiber Cut',reportedAt:'0000-01-01T10:00'},
    {id:'c3',customerId:'u1',issueCategory:'Fiber Cut',reportedAt:'۲۰۲۶-۱۱-۰۱T۱۰:۰۰'},
  ],[],'u1');
  return ev.length===1 && ev[0].id==='c3';
});
check(10,'category case/space variant folds to known, placeholder refused',()=>{
  return R.complaintFaultGroup({issueCategory:' fiber  cut '})==='Fiber Cut'
    && R.complaintFaultGroup({issueCategory:'—'})===null
    && R.ticketFaultGroup({faultPreset:'cat6 / rj45 fault'})==='CAT6 / Connector Fault';
});
check(11,'duplicate complaint id counts once',()=>{
  const row={id:'c1',customerId:'u1',issueCategory:'Fiber Cut',reportedAt:'2026-11-01T10:00'};
  const adv=R.rootCauseAdviceForCustomer({complaints:[row,{...row}],tickets:[]},'u1',new Date('2026-11-04T00:00:00Z'));
  return adv.length===0;
});
check(12,'constructor group no forged fix banner',()=>{
  const adv=R.rootCauseAdviceForCustomer({complaints:[
    {id:'c1',customerId:'u1',issueCategory:'constructor',reportedAt:'2026-11-01T10:00'},
    {id:'c2',customerId:'u1',issueCategory:'constructor',reportedAt:'2026-11-02T10:00'},
  ],tickets:[]},'u1',new Date('2026-11-04T00:00:00Z'));
  return adv.length===0;
});
check(13,'banner forged entries no crash',()=>{
  const html=R.rootCauseBannerHtml([null,{count:'0x2',category:'Fiber Cut',fixKey:'rca_fix_fiber_cut'},{count:2,category:'<b>x</b>',fixKey:'__proto__'}]);
  return typeof html==='string' && !html.includes('<b>x</b>');
});
check(14,'placeholder customerId refused',()=>{
  return R.faultEventsForCustomer([{id:'c1',customerId:'—',issueCategory:'Fiber Cut',reportedAt:'2026-11-01T10:00'}],[],'—').length===0;
});
// Storm 15-20
check(15,'record invalid status never becomes ok',()=>{
  const d=S.recordStormCheck({runs:[]},'2026-11-04','feeder:u1',{status:'ticket'},'2026-11-04T10:00:00Z');
  const d2=S.recordStormCheck({runs:[]},'2026-11-04','feeder:u1',{status:'garbage'},'2026-11-04T10:00:00Z');
  return S.stormCheckForItem(d,'2026-11-04','feeder:u1')===null && S.stormCheckForItem(d2,'2026-11-04','feeder:u1')===null;
});
check(16,'sanitize year0000 run + placeholder itemKey + TKT-0 refused, status fold',()=>{
  const d=S.sanitizeStormInspections({runs:[
    {date:'0000-01-01',checks:{'feeder:u1':{status:'ok'}}},
    {date:'2026-11-04',checks:{'feeder:—':{status:'ok'},'feeder:u2':{status:'ticket',ticketId:'TKT-0'},'feeder:u3':{status:' OK '}}},
  ]});
  return d.runs.length===1 && Object.keys(d.runs[0].checks).length===1 && d.runs[0].checks['feeder:u3'].status==='ok';
});
check(17,'duplicate date runs merge checks not overwrite',()=>{
  const d=S.sanitizeStormInspections({runs:[
    {date:'2026-11-04',checks:{'feeder:u1':{status:'ok'}}},
    {date:'2026-11-04',checks:{'feeder:u2':{status:'ok'}}},
  ]});
  return Object.keys(d.runs[0].checks).length===2;
});
check(18,'priority forged count/kind safe',()=>{
  return S.stormTicketPriority({kind:'feeder',downstreamCount:'0x9'})==='Normal'
    && S.stormTicketPriority({kind:' SPLITTER ',downstreamCount:0})==='Urgent'
    && S.stormTicketPriority({kind:'feeder',downstreamCount:'۲'})==='Urgent';
});
check(19,'duplicate customer rows one item, archived string-false active',()=>{
  const cust=(id,n,extra={})=>({id,customerNumber:n,name:'Fake '+id,mohalla:'Bani',archived:false,...extra});
  const list=[cust('r',1),cust('r',1),cust('a',2,{upstreamCustomerId:'r'}),cust('b',3,{upstreamCustomerId:'r',archived:'false'})];
  const cl=S.buildStormChecklist(list);
  const keys=cl.zones.flatMap(z=>z.items.map(i=>i.key));
  return keys.filter(k=>k==='feeder:r').length===1;
});
check(20,'pucho forged answer html no crash',()=>{
  const html=P.puchoAnswerHtml({title:'T',headline:'H',sourceScreen:'S'});
  const html2=P.puchoHtml({unmatched:false,matched:[null]});
  return typeof html==='string' && typeof html2==='string';
});
