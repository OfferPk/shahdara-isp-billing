// Installation JS batch: dashboard-erps + dashboard-flex-algo +
// dashboard-mef-ethernet. Invalid/forged evidence never certifies
// PASS/Optimal, unknown enums fail-side, ledger duplicate/archived/
// strict-money guards. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as er from '../dashboard-erps.js';
import * as fx from '../dashboard-flex-algo.js';
import * as mf from '../dashboard-mef-ethernet.js';

let pass=0,total=0; const t=(n,f)=>test(n,()=>assert.equal(f(),true));
const fin=o=>Object.values(o||{}).every(v=>typeof v!=='number'||Number.isFinite(v));
const ring=er.SHAHDARA_ERPS_RINGS[0];
// ERPS 1-7
t('er1 unknown detection/forced-state/failed-span never PASS',()=>{
 const d=er.calculateErpsDynamics(ring,{detectionMode:'constructor',forcedState:'<script>',failedSpanId:'NOPE-1'});
 const d2=er.calculateErpsDynamics(ring,{detectionMode:123});
 return d.compliance.status==='FAIL'&&d.currentState==='PROTECTION'&&/UNKNOWN/.test(d.failedSpan.label)&&fin(d.timingBreakdown)&&d2.compliance.status==='FAIL'});
t('er2 garbage ring numbers finite FAIL no-throw',()=>{
 const d=er.calculateErpsDynamics({...ring,totalCircumferenceKm:NaN,activeFdbEntries:Infinity,lineRateGbps:NaN,offeredLoadPct:Infinity,subscribersCount:NaN,monthlyRevenuePkr:Infinity});
 const d2=er.calculateErpsDynamics({id:'x',nodes:'junk',spans:null,totalCircumferenceKm:-5});
 return d.compliance.status==='FAIL'&&fin(d.timingBreakdown)&&Number.isFinite(d.lostMegabits)&&Number.isFinite(d.lostFramesCount)&&Number.isFinite(d.subscribersCount)&&Number.isFinite(d.monthlyRevenuePkr)&&d2.compliance.status==='FAIL'&&fin(d2.timingBreakdown)});
t('er3 WTR strict Urdu/Infinity + isPending string flag',()=>{
 const a=er.calculateErpsDynamics(ring,{wtrMinutes:'۸',isPending:'false'});
 const b=er.calculateErpsDynamics(ring,{wtrMinutes:Infinity,isPending:'true'});
 const c=er.calculateErpsDynamics(ring,{wtrMinutes:'8junk'});
 return a.wtrMinutes===8&&a.currentState==='IDLE'&&b.wtrMinutes===5&&b.currentState==='PENDING'&&c.wtrMinutes===5});
t('er4 metrics ledger dup/archived-string/null/area-normalize',()=>{
 const cust={id:'c1',area:'Baradari',archived:'false'};
 const m=er.calculateErpsMetrics({customers:[null,cust,{...cust},{id:'c2',area:' shahdara town ',archived:false},{id:'c3',area:'Baradari',archived:'true'},{id:'c4',area:'n/a'}]},{ringId:ring.id});
 return m.actualCustomersInArea===2});
t('er5 metrics unknown ringId never PASS',()=>{
 const m=er.calculateErpsMetrics({customers:[]},{ringId:'nope-ring'});
 const m2=er.calculateErpsMetrics(null,{ringId:'constructor'});
 return m.dynamics.compliance.status==='FAIL'&&m2.dynamics.compliance.status==='FAIL'&&fin(m.dynamics.timingBreakdown)});
t('er6 forged svg escaped finite',()=>{
 const svg=er.renderErpsDiagramSvg(null);
 const d=er.calculateErpsDynamics(ring);
 const forged={...d,ring:{...ring,name:'<script>x</script>',nodes:[{id:'<img>',name:'<script>n</script>',role:'RPL Owner'}],spans:[]},currentState:'<script>',timingBreakdown:{detectMs:NaN,genMs:Infinity,propMs:NaN,procMs:NaN,flushMs:Infinity,totalSwitchMs:NaN},compliance:{status:'PASS',label:'<script>c</script>',color:'red" onload="x',marginMs:NaN},lostMegabits:Infinity,lostFramesCount:NaN,subscribersCount:NaN};
 const svg2=er.renderErpsDiagramSvg(forged,{width:NaN,height:'junk'});
 return svg.includes('erps-svg')&&svg2.includes('erps-svg')&&!svg2.includes('<script>')&&!svg2.includes('<img>')&&!svg2.includes('onload')&&!svg2.includes('NaN')&&!svg2.includes('Infinity')});
t('er7 report/json/csv forged + modal null/duplicate guard',()=>{
 const rep=er.generateErpsReport(null); const js=JSON.parse(er.exportErpsJson(null));
 const d=er.calculateErpsDynamics(ring);
 const csv=er.exportErpsCsv({...d,ring:{...ring,id:'=cmd',name:'a"b,c',primaryArea:'=x'},currentState:'=IDLE'});
 let wired=0; const el=()=>({value:'',textContent:'',innerHTML:'',style:{},addEventListener(){wired++},setAttribute(){},removeAttribute(){}});
 const els={}; const doc={getElementById:id=>els[id]||(els[id]=el()),documentElement:{getAttribute:()=>'dark'}};
 const c1=er.setupErpsModal({},{document:doc}); const w1=wired;
 const c2=er.setupErpsModal({},{document:doc});
 return typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&js.ring.id&&csv.includes('"\'=cmd"')&&csv.includes('"a""b,c"')&&er.setupErpsModal({},null)===null&&!!c1&&!!c2&&wired===w1});
// FLEX 8-14
t('fx8 setters strict Urdu/bool/hex/empty + string flags',()=>{
 fx.resetFlexAlgoSimState(); fx.setFlexAlgoSelectedId('۱۲۹'); const a=fx.getFlexAlgoSelectedId();
 fx.setFlexAlgoTrafficLoadGbps(12); fx.setFlexAlgoTrafficLoadGbps(''); const b=fx.getFlexAlgoTrafficLoadGbps();
 fx.setFlexAlgoTrafficLoadGbps(true); const c=fx.getFlexAlgoTrafficLoadGbps();
 fx.setFlexAlgoTrafficLoadGbps('0x10'); const d=fx.getFlexAlgoTrafficLoadGbps();
 fx.setFlexAlgoTrafficLoadGbps('۱۴'); const e=fx.getFlexAlgoTrafficLoadGbps();
 fx.setFlexAlgoExcludeSrlg('false'); const f=fx.getFlexAlgoExcludeSrlg();
 fx.setFlexAlgoStrictEncryption('false'); const g=fx.getFlexAlgoStrictEncryption();
 fx.setFlexAlgoExcludeMicrowave('junk'); const h=fx.getFlexAlgoExcludeMicrowave();
 fx.resetFlexAlgoSimState();
 return a===129&&b===12&&c===12&&d===12&&e===14&&f===false&&g===false&&h===true});
t('fx9 latency math garbage finite fail-side + Urdu',()=>{
 const a=fx.calculateFlexAlgoPathLatency(NaN,2,Infinity,20);
 const b=fx.calculateFlexAlgoPathLatency(-1,2,-5,20);
 const c=fx.calculateFlexAlgoPathLatency('۰.۸۲',2,8,20);
 const r1=fx.calculateFlexAlgoLatencyReduction(NaN,2.45),r2=fx.calculateFlexAlgoLatencyReduction(-1,2.45),r3=fx.calculateFlexAlgoLatencyReduction(0.82,Infinity);
 return fin(a)&&a.pathLatencyMs>2&&a.loadRatio===100&&fin(b)&&b.pathLatencyMs>2&&c.pathLatencyMs===0.82&&r1===0&&r2===0&&r3===0});
t('fx10 dynamics unknown algo/garbage load/string flag not optimal',()=>{
 fx.resetFlexAlgoSimState();
 const d=fx.calculateFlexAlgoDynamics(null,{trafficLoadGbps:'junk',excludeSrlg:'false'});
 const d2=fx.calculateFlexAlgoDynamics({id:999},{});
 const d3=fx.calculateFlexAlgoDynamics(null,{trafficLoadGbps:'۱۲'});
 fx.resetFlexAlgoSimState();
 return d.status!==fx.FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT&&d.statusClass==='critical'&&Number.isFinite(d.headroomGbps)&&fin(d.latencyData)&&d2.statusClass==='critical'&&fin(d2.latencyData)&&d3.trafficLoadGbps===12&&d3.headroomGbps===8});
t('fx11 affinity constraints enforced microwave/encryption',()=>{
 fx.resetFlexAlgoSimState(); const algo=fx.SHAHDARA_FLEX_ALGOS[0];
 const a=fx.calculateFlexAlgoDynamics(algo,{excludeMicrowave:false});
 const b=fx.calculateFlexAlgoDynamics(algo,{strictEncryption:true});
 const c=fx.calculateFlexAlgoDynamics(fx.SHAHDARA_FLEX_ALGOS[1],{});
 return a.status!==fx.FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT&&b.status===fx.FLEX_ALGO_CONSTANTS.STATUS.AFFINITY_VIOLATION&&c.status===fx.FLEX_ALGO_CONSTANTS.STATUS.SRLG_RISK});
t('fx12 metrics invalid options current critical finite',()=>{
 fx.resetFlexAlgoSimState();
 const m=fx.calculateFlexAlgoMetrics(null,{trafficLoadGbps:'junk'});
 return m.currentDynamics.statusClass==='critical'&&Number.isFinite(m.avgLatencySavings)&&Number.isFinite(m.currentDynamics.headroomGbps)&&fin(m.currentDynamics.latencyData)});
t('fx13 forged svg escaped finite unknown not green',()=>{
 const svg=fx.renderFlexAlgoDiagramSvg(null,{});
 const d=fx.calculateFlexAlgoDynamics();
 const forged={...d,algo:{...d.algo,name:'<script>x</script>',srv6Locator:'<img>',metricType:undefined,nodes:'junk',excludedLinks:undefined,monthlyRevenuePkr:NaN,subscribersCount:Infinity,capacityGbps:NaN,defaultSpfLatencyMs:NaN,srlgExclusionApplied:'false'},status:'<script>',statusClass:'optimal',latencyData:{pathLatencyMs:NaN,loadRatio:Infinity},latencySavingsPercent:NaN,headroomGbps:Infinity,trafficLoadGbps:NaN};
 const svg2=fx.renderFlexAlgoDiagramSvg(forged,{isDark:'false'});
 return svg.includes('flex-algo-svg')&&svg2.includes('flex-algo-svg')&&!svg2.includes('<script>')&&!svg2.includes('<img>')&&!svg2.includes('NaN')&&!svg2.includes('Infinity')&&!svg2.includes('Optimal')&&svg2.includes('#ffffff')});
t('fx14 report/json/csv forged + modal null/duplicate guard',()=>{
 const rep=fx.generateFlexAlgoReport({algo:{id:128},latencyData:{}});
 const d=fx.calculateFlexAlgoDynamics();
 const csv=fx.exportFlexAlgoCsv({...d,algo:{...d.algo,name:'=cmd"x',metricType:'=m'},status:'=s'});
 const js=JSON.parse(fx.exportFlexAlgoJson({...d,headroomGbps:NaN,latencyData:{pathLatencyMs:Infinity}}));
 let wired=0; const el=()=>({value:'',checked:false,textContent:'',innerHTML:'',style:{},addEventListener(){wired++},setAttribute(){},removeAttribute(){}});
 const els={}; const doc={getElementById:id=>els[id]||(els[id]=el()),documentElement:{getAttribute:()=>'dark'}};
 fx.resetFlexAlgoSimState();
 const c1=fx.setupFlexAlgoModal({},{document:doc}); const w1=wired;
 const c2=fx.setupFlexAlgoModal({},{document:doc});
 return typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&csv.includes('"\'=cmd""x"')&&Number.isFinite(js.telemetry.headroomGbps)&&fx.setupFlexAlgoModal({},null)===null&&!!c1&&!!c2&&wired===w1});
// MEF 15-20
t('mf15 dynamics strict numbers Urdu/empty/bool-hex + string flags',()=>{
 const a=mf.calculateMefEthernetDynamics({offeredMbps:''});
 const b=mf.calculateMefEthernetDynamics({cirMbps:'۱۰۰',eirMbps:'۲۰',offeredMbps:'۸۰'});
 const c=mf.calculateMefEthernetDynamics({cirMbps:100,eirMbps:20,offeredMbps:110,couplingFlag:'false',colorAware:'false'});
 const d=mf.calculateMefEthernetDynamics({cirMbps:'0x64',offeredMbps:80});
 return a.status==='Critical'&&b.greenMbps===80&&b.status==='Optimal'&&c.couplingFlag===false&&c.colorAware===false&&d.status==='Critical'&&fin(a)&&fin(d)});
t('mf16 unknown service never Optimal',()=>{
 const a=mf.calculateMefEthernetDynamics({serviceId:'nope-service',offeredMbps:10});
 const b=mf.calculateMefEthernetDynamics({serviceId:'constructor',offeredMbps:10});
 return a.status==='Critical'&&a.serviceId==='nope-service'&&b.status==='Critical'&&fin(a)});
t('mf17 delay/jitter SLA breach never Optimal',()=>{
 const a=mf.calculateMefEthernetDynamics({serviceId:'mef-elan-commercial-202'});
 return a.frameDelayMs>5&&a.status!=='Optimal'&&/DELAY|JITTER/.test(a.slaVerdict)});
t('mf18 metrics ledger dup/archived-string/null/strict-Urdu money',()=>{
 const cust={id:'c1',area:'Shahdara Town',packagePrice:'۳۵۰۰',balance:1500,archived:'false'};
 const m=mf.calculateMefEthernetMetrics({customers:[null,cust,{...cust},{id:'c2',area:' shahdara town ',packagePrice:4500,balance:0,archived:false},{id:'c3',area:'Begum Kot',packagePrice:5000,balance:2000,archived:'true'},{id:'c4',area:'Shahdara Town',packagePrice:true,balance:'0x10',archived:false}]},
  {serviceId:'mef-eline-nbp-bank-101',cirMbps:100,eirMbps:20,offeredMbps:150});
 return m.linkedCustomerCount===3&&m.monthlyRevenuePkr===8000&&m.totalDuesPkr===1500&&m.revenueAtRiskPkr===1600});
t('mf19 forged svg escaped finite clamped',()=>{
 const svg=mf.renderMefCarrierEthernetSvg(null,{compact:true});
 const d=mf.calculateMefEthernetDynamics({offeredMbps:110});
 const forged={...d,serviceName:'<script>x</script>',cosProfile:'<img>',status:'<script>',slaVerdict:undefined,badgeColor:'red" onload="x',greenPct:NaN,yellowPct:Infinity,redPct:-50,offeredMbps:NaN,greenMbps:Infinity,yellowMbps:NaN,redDropMbps:Infinity,frameDelayMs:NaN,cbsFillPct:Infinity,ebsFillPct:NaN};
 const svg2=mf.renderMefCarrierEthernetSvg(forged,{compact:false,width:NaN});
 const svg3=mf.renderMefCarrierEthernetSvg(forged,{compact:true});
 return svg.includes('mef-compact-svg')&&svg2.includes('mef-full-svg')&&!svg2.includes('<script>')&&!svg2.includes('<img>')&&!svg2.includes('onload')&&!svg2.includes('NaN')&&!svg2.includes('Infinity')&&!svg3.includes('NaN')});
t('mf20 report/json/csv forged + modal null/duplicate guard',()=>{
 const rep=mf.generateMefEthernetReport(null);
 const d=mf.calculateMefEthernetMetrics({},{offeredMbps:110});
 const csv=mf.exportMefEthernetCsv({...d,serviceId:'=cmd',serviceName:'a"b',serviceType:'=t',cosProfile:'=c',slaVerdict:'=v'});
 const js=JSON.parse(mf.exportMefEthernetJson({...d,cirMbps:NaN,greenMbps:Infinity}));
 let wired=0; const el=()=>({value:'',checked:false,textContent:'',innerHTML:'',style:{},addEventListener(){wired++},setAttribute(){},removeAttribute(){}});
 const els={}; const doc={getElementById:id=>els[id]||(els[id]=el())};
 const c1=mf.setupMefEthernetModal({},{document:doc}); const w1=wired;
 const c2=mf.setupMefEthernetModal({},{document:doc});
 els.mefEthernetOfferedSlider.value='0'; const zeroOk=c1.recalculate().offeredMbps===0;
 return zeroOk&&typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&csv.includes('"\'=cmd"')&&csv.includes('"a""b"')&&Number.isFinite(js.bandwidthProfile.cirMbps)&&mf.setupMefEthernetModal({},null)===null&&!!c1&&!!c2&&wired===w1});

