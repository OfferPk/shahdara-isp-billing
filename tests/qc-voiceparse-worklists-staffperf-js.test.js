// Pattern-fake data only — never real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../voice-parse.js';
import * as W from '../dashboard-worklists.js';
import * as S from '../dashboard-staff-performance.js';
const NOW=new Date('2026-12-09T10:00:00+05:00');
const R=[{id:'c1',name:'Test Khan',mohalla:'Demo'},{id:'c2',name:'Demo Bibi',mohalla:'Demo'}];
const CTX={totalDuesCents:600000,openMonths:['2026-11','2026-12'],currentMonth:'2026-12'};
const parse=(t,r=R,o={})=>V.parseTranscript(t,r,{now:NOW,...o});
function chk(n,fn){test('qc voice/worklist/staff '+n,()=>{assert.equal(fn(),true)});}
// Voice 1-7
chk('1 archived false live / true skip / placeholder id refuse / dup exact-id once',()=>{
  const a=parse('Test Khan 3000 cash',[{id:'c1',name:'Test Khan',archived:'false'}]);
  const b=parse('Test Khan 3000 cash',[{id:'c1',name:'Test Khan',archived:'true'}]);
  const c=parse('Test Khan 3000 cash',[{id:'placeholder',name:'Test Khan'}]);
  const d=parse('Test Khan 3000 cash',[{id:'c1',name:'Test Khan'},{id:'c1',name:'Test Khan'}]);
  return a.customerId==='c1'&&b.customerId===null&&c.customerId===null&&d.customerId==='c1';});
chk('2 prototype words + damaged tokens',()=>{
  const p=parse('Test Khan constructor cash');
  return V.parseNumberWordRun(null,0)===null&&V.parseNumberWordRun([{text:'constructor'}],0)===null&&p.amount===null&&parse('Test Khan 3000 constructor').month===null;});
chk('3 invalid now/today/currentMonth no throw valid date',()=>{
  const p=V.parseTranscript('Test Khan 3000 cash',R,{now:new Date('x'),today:'garbage',currentMonth:'2026-13'});
  return /^\d{4}-\d{2}-\d{2}$/.test(p.date)&&/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month||'2026-12')&&/^\d{4}-/.test(V.pakistanToday(new Date('x')));});
chk('4 multiple bare amounts / two methods sheet',()=>{
  const a=parse('Test Khan 1000 2000 cash'); const b=parse('Test Khan 3000 cash jazzcash');
  return a.warnings.includes('multiple-amounts')&&V.voiceSaveDecision(a,CTX).decision==='sheet'&&b.methodAmbiguous===true&&V.voiceSaveDecision(b,CTX).decision==='sheet';});
chk('5 decision damaged ctx/method/amount mismatch sheet',()=>{
  const p=parse('Test Khan 3000 cash');
  return V.voiceSaveDecision(p,{...CTX,totalDuesCents:NaN}).decision==='sheet'
    &&V.voiceSaveDecision({...p,method:'Bitcoin'},CTX).decision==='sheet'
    &&V.voiceSaveDecision({...p,amount:-3000},CTX).decision==='sheet'
    &&V.voiceSaveDecision({...p,remainingCents:-5,remaining:-0.05},CTX).decision==='sheet'
    &&V.voiceSaveDecision(p,{...CTX,largeCashThresholdCents:NaN}).decision==='sheet';});
chk('6 roster double-space name exact + bidi strip',()=>{
  const a=parse('Test Khan 3000 cash',[{id:'c1',name:'Test  Khan'}]);
  const b=parse('Test\u202e Khan 3000 cash');
  return a.customerId==='c1'&&a.nameMatch==='exact'&&b.customerId==='c1'&&!b.transcript.includes('\u202e');});
chk('7 helpers damaged input',()=>{
  return V.transliterateUrduToLatin(null)===''&&V.urduFormOfName(null)===''&&V.consonantSkeleton(null)===''&&V.editDistance(null,'abc')===3;});
// Worklists 8-14
chk('8 strict calendar + Urdu digits + non-string',()=>{
  return W.diffCalendarDays('2026-04-25','2026-04-15')===10&&W.diffCalendarDays('2026-02-30','2026-02-01')===0
    &&W.diffCalendarDays(123,null)===0&&W.parseBillDueDateString({dueDate:'2026-02-30',month:'2026-04'})==='2026-04-05'
    &&W.parseBillDueDateString({month:'۲۰۲۶-۰۴'})==='2026-04-05'&&W.parseBillDueDateString({dueDate:'0000-01-01'})===null;});
chk('9 rules sanitize bool/Urdu/huge/override',()=>{
  const s=W.saveWorklistRules({disconnectOverdueDays:true,disconnectMinBalance:'۵۰۰',reconnectMaxBalance:1e23});
  const w=W.calculateDisconnectReconnectWorklists({customers:[]},{referenceDate:new Date('2026-04-25T12:00:00Z'),rules:{disconnectOverdueDays:'x',disconnectMinBalance:-5}});
  W.saveWorklistRules(W.DEFAULT_WORKLIST_RULES);
  return s.disconnectOverdueDays===10&&s.disconnectMinBalance===500&&s.reconnectMaxBalance<=10000000&&w.rules.disconnectOverdueDays===10&&w.rules.disconnectMinBalance===0;});
const cust=(o={})=>({id:'c1',customerNumber:1,name:'Demo One',phone:'03000000000',area:'Demo',serviceStatus:'active',bills:[{month:'2026-04',dueAmount:2000,dueDate:'2026-04-10',payments:[]}],...o});
const ref={referenceDate:new Date('2026-04-25T12:00:00Z'),rules:{disconnectOverdueDays:10,disconnectMinBalance:0,reconnectMaxBalance:0}};
chk('10 archived spelling/null rows/dup id/status case',()=>{
  const a=W.calculateDisconnectReconnectWorklists({customers:[cust({archived:'false'}),cust(),null,{id:'x'}]},ref);
  const b=W.calculateDisconnectReconnectWorklists({customers:[cust({serviceStatus:' Offline ',bills:[{month:'2026-04',dueAmount:0,payments:[]}]})]},ref);
  return a.kpis.toDisconnectCount===1&&b.kpis.toReconnectCount===1;});
chk('11 money strict/Urdu/voided latest',()=>{
  const a=W.calculateDisconnectReconnectWorklists({customers:[cust({bills:[{month:'2026-04',dueAmount:'۲۰۰۰',dueDate:'2026-04-10',payments:[null,{date:123,amount:5},{date:'2026-04-20',amount:3000,method:'Cash',voided:'true'},{date:'2026-04-18',amount:1000,method:'Cash'}]}]})]},ref);
  const b=W.calculateDisconnectReconnectWorklists({customers:[cust({bills:[{month:'2026-04',dueAmount:true,dueDate:'2026-04-10',payments:[]}]})]},ref);
  return a.kpis.toDisconnectCount===1&&a.toDisconnect[0].latestPaymentDate==='2026-04-18'&&b.kpis.toDisconnectCount===0;});
chk('12 CSV formula + quote escape + null row',()=>{
  const csv=W.generateWorklistsCsv({referenceDate:'2026-04-25',rules:W.DEFAULT_WORKLIST_RULES,toDisconnect:[{customerNumber:'=1+1',name:'=HYPERLINK("x")',phone:'"0300',area:'@Demo',package:'+Pkg',totalOutstanding:2000,maxOverdueDays:15,oldestDueDate:'2026-04-10',serviceStatus:'active'},null],toReconnect:[]});
  return csv.includes("'=HYPERLINK")&&csv.includes('""0300')&&!csv.includes('\r\n=');});
chk('13 print/svg/briefing damaged',()=>{
  const data={toDisconnect:[{customerNumber:'<script>1',name:'Demo\u202e One',phone:'0300',area:'Demo',package:'Pkg',totalOutstanding:2000,maxOverdueDays:'x',oldestDueDate:'2026-04-10'}],toReconnect:[null],kpis:{toDisconnectCount:-2,toDisconnectTotalAmount:NaN,toReconnectCount:'x'}};
  const html=W.generateWorklistsPrintHtml(data),svg=W.renderWorklistsSvg(data),br=W.generateWorklistsBriefing(data);
  return !html.includes('<script>1')&&!svg.includes('NaN')&&!br.includes('\u202e')&&!br.includes('NaN');});
chk('14 mark/revert guards',()=>{
  const st={customers:[cust({serviceStatus:'offline',cancellationDate:'2026-04-01'})]};
  const m=W.markCustomerDisconnected(st,'c1',{referenceDate:new Date('2026-04-25T12:00:00Z')});
  const r=W.revertCustomerServiceStatus(st,'c1','hacked-status',null,new Date('2026-04-25T12:00:00Z'));
  let threw=false; try{W.markCustomerDisconnected({customers:[cust({archived:true})]},'c1',ref)}catch{threw=true}
  return m.newState.customers[0].cancellationDate==='2026-04-01'&&r.customers[0].serviceStatus==='not-set'&&threw;});
// Staff 15-20
chk('15 damaged state/options/month/day',()=>{
  const a=S.calculateStaffPerformance(null,null);
  const b=S.calculateStaffPerformance({customers:[null,{id:'c1',bills:[null,{month:'2026-13',payments:[null,{amount:1000,date:123,method:'Cash'}]}]}]},{selectedMonth:'2026-13',selectedDay:'2026-02-30',referenceDate:new Date('x')});
  return a.totalCollected===0&&/^\d{4}-(0[1-9]|1[0-2])$/.test(b.selectedMonth)&&b.selectedDay===null;});
chk('16 archived/voided spelling + dup payment once',()=>{
  const pay={id:'p1',amount:2000,date:'2026-10-05',method:'Cash',paidBy:'Demo Collector'};
  const st={customers:[{id:'c1',name:'Demo',archived:'false',bills:[{month:'2026-10',payments:[pay,{...pay},{id:'p2',amount:5000,date:'2026-10-06',method:'Cash',voided:'true'}]}]}]};
  const r=S.calculateStaffPerformance(st,{selectedMonth:'2026-10'});
  return r.totalCollected===2000&&r.totalReceipts===1;});
chk('17 money strict Urdu/bool/Infinity',()=>{
  const st={customers:[{id:'c1',name:'Demo',bills:[{month:'2026-10',payments:[
    {id:'p1',amount:'۲۰۰۰',date:'2026-10-05',method:'Cash',paidBy:'Demo'},
    {id:'p2',amount:true,date:'2026-10-05',method:'Cash',paidBy:'Demo'},
    {id:'p3',amount:Infinity,date:'2026-10-05',method:'Cash',paidBy:'Demo'},
    {id:'p4',amount:1e23,date:'2026-10-05',method:'Cash',paidBy:'Demo'}]}]}]};
  const r=S.calculateStaffPerformance(st,{selectedMonth:'2026-10'});
  return r.totalCollected===2000&&r.totalReceipts===1;});
chk('18 collector identity boundaries + tier damaged',()=>{
  return S.resolveCollectorName('Cashless')==='Online / Digital Settlement'
    &&S.resolveCollectorName('Cash at Waseemabad shop')!=='Waseem Abbasi'
    &&S.resolveCollectorName('Cash','placeholder')==='Direct / Counter Till'
    &&S.resolveCollectorTier(Infinity).label==='Developing / Entry'
    &&S.resolveCollectorTier(NaN).label==='Developing / Entry';});
chk('19 filter/sort damaged',()=>{
  const f=S.filterStaffCollectors([null,{collectorName:'Demo',topArea:'Area',category:'Field',cashAmount:'x'}],'demo','cash');
  const s=S.sortStaffCollectors([null,{collectorName:'B',totalCollected:NaN},{collectorName:'A',totalCollected:100}],'collections','desc');
  return f.length===0&&s[0].collectorName==='A';});
chk('20 CSV formula/print escape/svg null/briefing bidi',()=>{
  const data={selectedMonthLabel:'Oct 2026',totalCollected:2000,totalReceipts:1,uniqueCustomers:1,overallAverageTicket:2000,cashRatioPct:100,digitalRatioPct:0,activeCollectorsCount:1,topCollector:{collectorName:'=Demo',totalCollected:2000},collectors:[{collectorName:'=HYPERLINK("x")\u202e',category:'<b>Field</b>',totalCollected:-5,receiptsCount:'x',uniqueCustomersCount:1,averageTicket:0,cashAmount:0,cashSharePct:NaN,digitalAmount:0,digitalSharePct:0,portfolioSharePct:NaN,topArea:'@Area',busiestDate:'2026-10-05'},null]};
  const csv=S.generateStaffPerformanceCsv(data),html=S.generateStaffPerformancePrintHtml(data,{format:'thermal'}),svg=S.renderStaffPerformanceSvg(data),br=S.generateStaffPerformanceBriefing(data);
  return csv.includes("'=HYPERLINK")&&!html.includes('<b>Field</b>')&&!svg.includes('NaN')&&!br.includes('\u202e');});

