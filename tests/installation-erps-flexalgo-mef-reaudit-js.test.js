// Installation ERPS/Flex-Algo/MEF re-audit: fullwidth, tatweel canonical
// key, compound-placeholder, getter, absurd-value guards. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as er from '../dashboard-erps.js';
import * as fx from '../dashboard-flex-algo.js';
import * as mf from '../dashboard-mef-ethernet.js';
const fin = o => Object.values(o||{}).every(v=>typeof v!=='number'||Number.isFinite(v));
const t=(name,fn)=>test(name,()=>{try{assert.equal(fn(),true);}finally{try{fx.resetFlexAlgoSimState();}catch{}}});
const getter=(obj,key)=>{Object.defineProperty(obj,key,{get(){throw new Error('getter')}});return obj;};
const ring=er.SHAHDARA_ERPS_RINGS[0];

// ERPS 1-7
t('E1 fullwidth detection/forced/failed-span/wtr, ambiguous detection invalid FAIL',()=>{
 const d=er.calculateErpsDynamics(ring,{detectionMode:'ｌｏｓ',forcedState:'ｐｒｏｔｅｃｔｉｏｎ',failedSpanId:'ＳＰＡＮ－０２',wtrMinutes:'８'});
 const amb=er.calculateErpsDynamics(ring,{detectionMode:'los / cfm-3.3ms'});
 return d.currentState==='PROTECTION'&&d.failedSpan&&d.failedSpan.id==='SPAN-02'&&d.wtrMinutes===8&&d.compliance.status==='PASS'
  &&amb.compliance.status==='FAIL'&&amb.invalidEvidence===true&&fin(d.timingBreakdown);
});
t('E2 getter ring/options/customer isolation, canonical ring/duplicate once',()=>{
 const d=er.calculateErpsDynamics(getter({...ring},'totalCircumferenceKm'),getter({},'wtrMinutes'));
 const bad=getter({id:'x',area:'Baradari'},'archived');
 const m=er.calculateErpsMetrics({customers:[bad,{id:'Ｆ１',area:'Baradari',archived:false},{id:'f1',area:'Baradari',archived:false}]},
   {ringId:'ｓｈａｈｄａｒａ－ｃｅｎｔｒａｌ－ｂａｒａｄａｒｉ'});
 return d.compliance.status==='FAIL'&&d.invalidEvidence===true&&m.actualCustomersInArea===1&&m.dynamics.compliance.status==='PASS';
});
t('E3 metrics placeholder fallback canonical written archived, single kept out',()=>{
 const m=er.calculateErpsMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Baradari',archived:'false.'},
  {id:'b',area:'Ｂａｒａｄａｒｉ',archived:false},
  {id:'c',area:'Baradari',archived:'truـe'},
  {id:'d',area:'Baradari',archived:'true / false'},
  {id:'e',area:'a',mohalla:'Baradari',archived:false},
  {id:'f',area:'شاہدرہ',mohalla:'Baradari',archived:false},
  {id:'g',area:'Baraـdari',archived:false}
 ]},{ringId:ring.id});
 return m.actualCustomersInArea===3;
});
t('E4 absurd ring clamp display, verdict FAIL invalid',()=>{
 const d=er.calculateErpsDynamics({...ring,totalCircumferenceKm:1e12,activeFdbEntries:1e12,lineRateGbps:1e12,offeredLoadPct:1e12,subscribersCount:1e12,monthlyRevenuePkr:1e15});
 return d.invalidEvidence===true&&d.compliance.status==='FAIL'&&d.ring.totalCircumferenceKm<=1000&&d.ring.activeFdbEntries<=1000000
  &&d.ring.lineRateGbps<=1000&&d.ring.offeredLoadPct<=100&&d.subscribersCount<=100000&&d.monthlyRevenuePkr<=100000000&&fin(d.timingBreakdown);
});
t('E5 report getter absurd written PASS rejected, Urdu/single area kept',()=>{
 const d=er.calculateErpsDynamics(ring);
 const forged={...d,ring:getter({...ring,name:'Ring\r\nEVIL',primaryArea:'شاہدرہ',secondaryAreas:['a','n/a / unknown','Baradari'],totalCircumferenceKm:1e12,lineRateGbps:1e12,activeFdbEntries:1e12,offeredLoadPct:1e12},'extra'),
  timingBreakdown:{detectMs:1e12,genMs:1e12,propMs:1e12,procMs:1e12,flushMs:1e12,totalSwitchMs:999},
  compliance:{status:'PASS',label:'Carrier Grade (<50ms)',color:'#10b981',marginMs:1e12},
  subscribersCount:1e12,monthlyRevenuePkr:1e15,lostMegabits:1e12,lostFramesCount:1e15,activeTrafficThroughputGbps:1e12,rplProtectionOverheadPct:1e12,wtrMinutes:1e12};
 const r=er.generateErpsReport(forged);
 return r.includes('FAIL')&&!r.includes('SLA VERDICT:               PASS')&&!r.includes('1000000000000')&&!r.includes('\r\nEVIL')&&!r.includes('NaN')&&r.includes('شاہدرہ')&&r.includes('(a, Baradari)');
});
t('E6 JSON/CSV getter absurd written PASS rejected, formula safe',()=>{
 const d=er.calculateErpsDynamics(ring);
 const forged={...d,ring:getter({...ring,id:'=cmd',name:'a"b,c',primaryArea:'=x',totalCircumferenceKm:1e12,lineRateGbps:1e12},'extra'),
  currentState:'=IDLE',timingBreakdown:{detectMs:1e12,genMs:0,propMs:0,procMs:0,flushMs:0,totalSwitchMs:999},
  compliance:{status:'PASS',label:'Carrier Grade (<50ms)',marginMs:1e12},
  lostMegabits:1e12,lostFramesCount:1e15,subscribersCount:1e12,monthlyRevenuePkr:1e15};
 const js=JSON.parse(er.exportErpsJson(forged)); const csv=er.exportErpsCsv(forged);
 return js.compliance.status==='FAIL'&&js.timingBreakdown.totalSwitchMs<=1000&&js.impact.monthlyRevenuePkr<=100000000
  &&csv.includes('"\'=cmd"')&&csv.includes('"a""b,c"')&&csv.includes('"FAIL"')&&!csv.includes('1000000000000');
});
t('E7 SVG getter absurd escape derived FAIL',()=>{
 const d=er.calculateErpsDynamics(ring);
 const forged={...d,ring:{...ring,name:'<script>x</script>',nodes:[getter({id:'<img>',name:'<script>n</script>',role:'RPL Owner'},'extra')],spans:[],totalCircumferenceKm:1e12,lineRateGbps:1e12},
  currentState:'IDLE',timingBreakdown:{detectMs:1e12,genMs:1e12,propMs:1e12,procMs:1e12,flushMs:1e12,totalSwitchMs:999},
  compliance:{status:'PASS',label:'Carrier Grade (<50ms)',color:'#10b981',marginMs:1e12},lostMegabits:1e12,lostFramesCount:1e15,subscribersCount:1e12};
 const s=er.renderErpsDiagramSvg(forged,getter({},'width'));
 return s.includes('erps-svg')&&!s.includes('<script>')&&!s.includes('<img>')&&!s.includes('1000000000000')&&!s.includes('Carrier Grade')&&s.includes('Non-Compliant');
});

// FLEX 8-14
t('F8 fullwidth setters, written flags, ambiguous flag unchanged',()=>{
 fx.resetFlexAlgoSimState();
 fx.setFlexAlgoSelectedId('１２９'); const a=fx.getFlexAlgoSelectedId();
 fx.setFlexAlgoTrafficLoadGbps('１４．５'); const b=fx.getFlexAlgoTrafficLoadGbps();
 fx.setFlexAlgoExcludeSrlg('false.'); const c=fx.getFlexAlgoExcludeSrlg();
 fx.setFlexAlgoStrictEncryption('true.'); const d=fx.getFlexAlgoStrictEncryption();
 fx.setFlexAlgoExcludeMicrowave('true / false'); const e=fx.getFlexAlgoExcludeMicrowave();
 fx.resetFlexAlgoSimState();
 return a===129&&b===14.5&&c===false&&d===true&&e===true;
});
t('F9 latency fullwidth, absurd clamp, reduction absurd zero',()=>{
 const a=fx.calculateFlexAlgoPathLatency('０．８２','２','８','２０');
 const b=fx.calculateFlexAlgoPathLatency(1e12,2,1e12,20);
 const r=fx.calculateFlexAlgoLatencyReduction(1e12,2.45);
 const r2=fx.calculateFlexAlgoLatencyReduction('０．８２','２．４５');
 return a.pathLatencyMs===0.82&&b.pathLatencyMs<=1000&&b.baselineLatencyMs<=1000&&b.loadRatio===100&&r===0&&r2>60;
});
t('F10 dynamics getter algo/options, canonical algo, ambiguous flag critical',()=>{
 fx.resetFlexAlgoSimState();
 const d=fx.calculateFlexAlgoDynamics(getter({id:'１２８'},'extra'),getter({},'trafficLoadGbps'));
 const amb=fx.calculateFlexAlgoDynamics({id:128},{excludeSrlg:'true / false'});
 const fw=fx.calculateFlexAlgoDynamics({id:'１２８'},{trafficLoadGbps:'８',excludeSrlg:'true.',excludeMicrowave:'true.',strictEncryption:'false.'});
 fx.resetFlexAlgoSimState();
 return d.statusClass==='critical'&&d.invalidEvidence===true&&amb.statusClass==='critical'&&fw.status===fx.FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT&&fw.trafficLoadGbps===8;
});
t('F11 absurd load clamp display, verdict critical invalid',()=>{
 fx.resetFlexAlgoSimState();
 const d=fx.calculateFlexAlgoDynamics({id:128},{trafficLoadGbps:1e12});
 fx.resetFlexAlgoSimState();
 return d.invalidEvidence===true&&d.statusClass==='critical'&&d.trafficLoadGbps<=1000&&d.headroomGbps===0&&fin(d.latencyData);
});
t('F12 metrics getter options, absurd load critical finite',()=>{
 fx.resetFlexAlgoSimState();
 const m=fx.calculateFlexAlgoMetrics(getter({},'customers'),{trafficLoadGbps:1e12});
 const m2=fx.calculateFlexAlgoMetrics({},getter({},'trafficLoadGbps'));
 fx.resetFlexAlgoSimState();
 return m.currentDynamics.statusClass==='critical'&&m.currentDynamics.trafficLoadGbps<=1000&&Number.isFinite(m.avgLatencySavings)
  &&m2.currentDynamics.statusClass==='critical';
});
t('F13 SVG getter absurd escape written optimal rejected',()=>{
 const d=fx.calculateFlexAlgoDynamics({id:128},{trafficLoadGbps:8});
 const forged={...d,algo:getter({...d.algo,name:'<script>x</script>',srv6Locator:'<img>',monthlyRevenuePkr:1e15,subscribersCount:1e12,capacityGbps:1e12,defaultSpfLatencyMs:1e12},'extra'),
  status:fx.FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT,statusClass:'optimal',
  latencyData:{pathLatencyMs:999,loadRatio:100},latencySavingsPercent:100,headroomGbps:1e12,trafficLoadGbps:1e12,excludeSrlg:'false.'};
 const s=fx.renderFlexAlgoDiagramSvg(forged,getter({},'isDark'));
 return s.includes('flex-algo-svg')&&!s.includes('<script>')&&!s.includes('<img>')&&!s.includes('1000000000000')&&!s.includes('Optimal');
});
t('F14 report/JSON/CSV getter absurd written optimal rejected, formula safe',()=>{
 const d=fx.calculateFlexAlgoDynamics({id:128},{trafficLoadGbps:8});
 const forged={...d,algo:getter({...d.algo,name:'=cmd"x\r\nEVIL',metricType:'=m',monthlyRevenuePkr:1e15,subscribersCount:1e12,capacityGbps:1e12,defaultSpfLatencyMs:1e12,primaryArea:'شاہدرہ',targetArea:'a'},'extra'),
  status:fx.FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT,latencyData:{pathLatencyMs:999,queuingDelayMs:1e12,loadRatio:100},
  latencySavingsPercent:100,headroomGbps:1e12,trafficLoadGbps:1e12};
 const rep=fx.generateFlexAlgoReport(forged);
 const js=JSON.parse(fx.exportFlexAlgoJson(forged)); const csv=fx.exportFlexAlgoCsv(forged);
 return !rep.includes('Optimal (SLA')&&!rep.includes('1000000000000')&&!rep.includes('\r\nEVIL')&&rep.includes('شاہدرہ')
  &&js.telemetry.status!==fx.FLEX_ALGO_CONSTANTS.STATUS.OPTIMAL_COMPLIANT&&js.telemetry.headroomGbps<=1000
  &&csv.includes('"\'=cmd""x EVIL"')&&!csv.includes('Optimal (SLA');
});

// MEF 15-20
t('M15 fullwidth service/numbers/written flags, ambiguous service invalid',()=>{
 const d=mf.calculateMefEthernetDynamics({serviceId:'ｍｅｆ－ｅｌｉｎｅ－ｎｂｐ－ｂａｎｋ－１０１',cirMbps:'１００',eirMbps:'２０',offeredMbps:'８０',couplingFlag:'false.',colorAware:'false.'});
 const amb=mf.calculateMefEthernetDynamics({serviceId:'mef-eline-nbp-bank-101 / mef-elan-commercial-202',offeredMbps:10});
 return d.serviceId==='mef-eline-nbp-bank-101'&&d.greenMbps===80&&d.status==='Optimal'&&d.couplingFlag===false&&d.colorAware===false
  &&amb.status==='Critical'&&amb.invalidEvidence===true;
});
t('M16 getter params/state/customer isolation, canonical duplicate once',()=>{
 const d=mf.calculateMefEthernetDynamics(getter({offeredMbps:80},'cirMbps'));
 const bad=getter({id:'x',area:'Shahdara Town',packagePrice:9000,balance:9000},'archived');
 const m=mf.calculateMefEthernetMetrics({customers:[bad,{id:'Ｆ１',area:'Shahdara Town',packagePrice:3500,balance:100,archived:false},{id:'f1',area:'Shahdara Town',packagePrice:9000,balance:9000,archived:false}]},
   getter({serviceId:'mef-eline-nbp-bank-101',offeredMbps:80},'cirMbps'));
 return d.status==='Critical'&&d.invalidEvidence===true&&m.linkedCustomerCount===1&&m.monthlyRevenuePkr===3500&&m.status==='Critical';
});
t('M17 metrics placeholder fallback canonical written archived money absurd',()=>{
 const m=mf.calculateMefEthernetMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',archived:'false.',packagePrice:'２５００．５',balance:'１００'},
  {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false,packagePrice:1000,balance:0},
  {id:'c',area:'Shahdara Town',archived:'truـe',packagePrice:9000,balance:9000},
  {id:'d',area:'Shahdara Town',archived:'true / false',packagePrice:9000,balance:9000},
  {id:'e',area:'a',mohalla:'Shahdara Town',archived:false,packagePrice:9000,balance:9000},
  {id:'f',area:'Shahdara Town',archived:false,packagePrice:1e15,balance:1e15}
 ]},{serviceId:'mef-eline-nbp-bank-101',cirMbps:100,eirMbps:20,offeredMbps:150});
 return m.linkedCustomerCount===3&&m.monthlyRevenuePkr===3500.5&&m.totalDuesPkr===100;
});
t('M18 absurd rates clamp display, verdict Critical invalid',()=>{
 const d=mf.calculateMefEthernetDynamics({cirMbps:1e12,eirMbps:1e12,cbsKbytes:1e12,ebsKbytes:1e12,offeredMbps:1e12});
 return d.invalidEvidence===true&&d.status==='Critical'&&d.cirMbps<=100000&&d.eirMbps<=100000&&d.offeredMbps<=100000
  &&d.cbsKbytes<=100000&&d.greenMbps<=100000&&fin(d);
});
t('M19 SVG getter absurd escape written Optimal rejected',()=>{
 const d=mf.calculateMefEthernetDynamics({offeredMbps:80});
 const forged=getter({...d,serviceName:'<script>x</script>',cosProfile:'<img>',status:'Optimal',slaVerdict:'SLA_COMPLIANT_CONFORMING',badgeColor:'#10b981',
  greenPct:100,yellowPct:0,redPct:0,offeredMbps:1e12,greenMbps:1e12,yellowMbps:0,redDropMbps:1e12,frameDelayMs:999,frameJitterMs:999,cbsFillPct:100,ebsFillPct:100},'extra');
 const s=mf.renderMefCarrierEthernetSvg(forged,getter({compact:true},'width'));
 return s.includes('mef-compact-svg')&&!s.includes('<script>')&&!s.includes('<img>')&&!s.includes('1000000000000')&&s.includes('CRITICAL')&&!s.includes('MEF STATUS: OPTIMAL');
});
t('M20 report/JSON/CSV getter absurd written Optimal rejected, formula safe',()=>{
 const d=mf.calculateMefEthernetMetrics({},{offeredMbps:80});
 const forged=getter({...d,serviceId:'=cmd',serviceName:'a"b\r\nEVIL',serviceType:'=t',cosProfile:'=c',primaryArea:'شاہدرہ',
  status:'Optimal',slaVerdict:'SLA_COMPLIANT_CONFORMING',cirMbps:1e12,eirMbps:1e12,offeredMbps:1e12,greenMbps:1e12,redDropMbps:1e12,
  frameDelayMs:999,frameJitterMs:999,linkedCustomerCount:1e12,monthlyRevenuePkr:1e15,totalDuesPkr:1e15,revenueAtRiskPkr:1e15},'extra');
 const rep=mf.generateMefEthernetReport(forged);
 const js=JSON.parse(mf.exportMefEthernetJson(forged)); const csv=mf.exportMefEthernetCsv(forged);
 return rep.includes('Critical')&&!rep.includes('1000000000000')&&!rep.includes('\r\nEVIL')&&rep.includes('شاہدرہ')
  &&js.status==='Critical'&&js.bandwidthProfile.cirMbps<=100000&&csv.includes('"\'=cmd"')&&csv.includes('"a""b EVIL"')&&csv.includes('"Critical"');
});

