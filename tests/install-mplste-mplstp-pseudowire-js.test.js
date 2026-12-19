// Installation JS batch: dashboard-mpls-te + dashboard-mpls-tp +
// dashboard-pseudowire. Invalid/forged evidence never certifies
// Optimal, unknown enums fail-side, ledger duplicate/archived/
// voided/strict-money guards. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as te from '../dashboard-mpls-te.js';
import * as tp from '../dashboard-mpls-tp.js';
import * as pw from '../dashboard-pseudowire.js';

const t=(n,f)=>test(n,()=>assert.equal(f(),true));
const fin=o=>Object.values(o).every(v=>typeof v!=='number'||Number.isFinite(v));
// TE 1-7
t('te1 setters strict+urdu+proto+linkcut-string',()=>{te.resetMplsTeSimState();te.setMplsTeFrrMode('constructor');const a=te.getMplsTeFrrMode();
 te.setMplsTeCongestionPct(40);te.setMplsTeCongestionPct('');const b=te.getMplsTeCongestionPct();te.setMplsTeCongestionPct(true);const c=te.getMplsTeCongestionPct();
 te.setMplsTeCongestionPct('50junk');const d=te.getMplsTeCongestionPct();te.setMplsTeCongestionPct('0x32');const e=te.getMplsTeCongestionPct();
 te.setMplsTeCongestionPct('۵۰');const f=te.getMplsTeCongestionPct();
 te.setMplsTeLinkCutInjected('false');const g=te.getMplsTeLinkCutInjected();te.setMplsTeLinkCutInjected(true);te.setMplsTeLinkCutInjected('junk');const h=te.getMplsTeLinkCutInjected();
 te.resetMplsTeSimState();return a==='FACILITY_BYPASS'&&b===40&&c===40&&d===40&&e===40&&f===50&&g===false&&h===true});
t('te2 dynamics garbage critical finite',()=>{const d=te.calculateMplsTeDynamics({tunnelId:'nope',frrMode:'constructor',congestionPct:'junk',isLinkCut:'false'});
 const d2=te.calculateMplsTeDynamics({congestionPct:Infinity});
 return d.status==='Critical'&&d.isProtectionActive===false&&fin(d)&&d2.status==='Critical'&&fin(d2)});
t('te3 dynamics out-of-range + urdu congestion',()=>{const d=te.calculateMplsTeDynamics({congestionPct:-5});
 const d2=te.calculateMplsTeDynamics({congestionPct:'۵۰'});
 return d.status==='Critical'&&d.congestionPct===0&&d2.congestionPct===50&&d2.status==='Warning'&&fin(d2)});
t('te4 metrics ledger dup/archived/null/area/status',()=>{const cust={id:'c1',area:' Ravi Siphon ',serviceStatus:' Active ',archived:'false',bills:[{id:'b1',dueAmount:6000}]};
 const r=te.calculateMplsTeMetrics({customers:[null,cust,{...cust},{id:'c2',area:'\u202eShahdara Town',serviceStatus:'active',bills:[{id:'b2',dueAmount:3000}]},{id:'c3',area:'Ravi Siphon',serviceStatus:'active',archived:'true',bills:[{id:'b3',dueAmount:9000}]},{id:'c4',area:'n/a',serviceStatus:'active',bills:[]}]},{});
 return r.totalLinkedSubscribers===2&&r.activeLinkedSubscribers===2&&r.monthlyRecurringRevenuePkr===9000});
t('te5 metrics strict money voided latest no phantom',()=>{const r=te.calculateMplsTeMetrics({customers:[
 {id:'a',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b1',dueAmount:'۶,۰۰۰'},{id:'b2',dueAmount:9000,voided:'true'}]},
 {id:'b',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b3',dueAmount:true},{id:'b4',dueAmount:'0x10'}]},
 {id:'c',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b5',dueAmount:-5000}]}
]},{});
 return r.monthlyRecurringRevenuePkr===6000});
t('te6 metrics unknown options critical revenue-at-risk',()=>{const r=te.calculateMplsTeMetrics({customers:[{id:'a',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b1',dueAmount:4000}]}]},{tunnelId:'nope',frrMode:'constructor',congestionPct:'junk'});
 return r.dynamics.status==='Critical'&&r.revenueAtRiskPkr===4000&&fin(r.dynamics)});
t('te7 forged svg/report',()=>{const svg=te.renderMplsTeDiagramSvg({tunnel:{name:'<script>x</script>'},dynamics:{status:'<script>',utilizationPct:NaN,activeTrafficLoadMbps:Infinity,activeCapacityMbps:NaN,failoverLatencyMs:NaN,unreservedHeadroomMbps:Infinity,frrMode:'<img>',isLinkCut:false,isProtectionActive:false},activeLinkedSubscribers:NaN,revenueAtRiskPkr:Infinity});
 const rep=te.generateMplsTeReport({});const rep2=te.generateMplsTeReport(null);
 return typeof svg==='string'&&svg.includes('textLength=')&&!svg.includes('<script>')&&!svg.includes('<img>')&&!svg.includes('NaN')&&!svg.includes('Infinity')&&typeof rep==='string'&&typeof rep2==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')});
// TP 8-14
t('tp8 setters proto/strict/urdu',()=>{tp.resetMplsTpSimState();tp.setMplsTpInjectedFault('constructor');const a=tp.getMplsTpInjectedFault();
 tp.setMplsTpCcIntervalMs(10);tp.setMplsTpCcIntervalMs('');const b=tp.getMplsTpCcIntervalMs();tp.setMplsTpCcIntervalMs(true);const c=tp.getMplsTpCcIntervalMs();
 tp.setMplsTpCcIntervalMs('10junk');const d=tp.getMplsTpCcIntervalMs();tp.setMplsTpCcIntervalMs('0x10');const e=tp.getMplsTpCcIntervalMs();
 tp.setMplsTpCcIntervalMs(Infinity);const f=tp.getMplsTpCcIntervalMs();tp.setMplsTpCcIntervalMs('۱۰');const g=tp.getMplsTpCcIntervalMs();
 tp.resetMplsTpSimState();return a==='NONE'&&b===10&&c===10&&d===10&&e===10&&f===10&&g===10});
t('tp9 delay/budget garbage refuse + urdu',()=>{const d1=tp.calculateMplsTpFiberDelay(NaN),d2=tp.calculateMplsTpFiberDelay(-5),d3=tp.calculateMplsTpFiberDelay('junk'),d4=tp.calculateMplsTpFiberDelay('۱۰');
 const b1=tp.calculateMplsTpSwitchBudget('junk'),b2=tp.calculateMplsTpSwitchBudget(-5),b3=tp.calculateMplsTpSwitchBudget(true),b4=tp.calculateMplsTpSwitchBudget('۱۰');
 return d1===null&&d2===null&&d3===null&&d4>=48&&d4<=50&&b1.meetsSub50msSla===false&&b2.meetsSub50msSla===false&&b3.meetsSub50msSla===false&&Number.isFinite(b1.totalSwitchingTimeMs)&&b4.totalSwitchingTimeMs===34});
t('tp10 dynamics unknown lsp/fault/cc not optimal',()=>{tp.resetMplsTpSimState();
 const d=tp.calculateMplsTpDynamics({},{lspId:'nope',injectedFault:'constructor',ccIntervalMs:'junk'});
 return d.status!==tp.MPLS_TP_CONSTANTS.STATUS.OPTIMAL&&d.activeFault.code!=='NONE'&&fin(d)&&fin(d.switchBudget)&&d.trafficForwardingPct===0});
t('tp11 dynamics slow/negative cc not optimal + urdu',()=>{const d=tp.calculateMplsTpDynamics({},{ccIntervalMs:100});
 const d2=tp.calculateMplsTpDynamics({},{ccIntervalMs:-5});
 const d3=tp.calculateMplsTpDynamics({},{ccIntervalMs:'۱۰'});
 return d.switchBudget.meetsSub50msSla===false&&d.status!==tp.MPLS_TP_CONSTANTS.STATUS.OPTIMAL&&d2.status!==tp.MPLS_TP_CONSTANTS.STATUS.OPTIMAL&&d3.ccInterval===10&&d3.switchBudget.totalSwitchingTimeMs===34&&d3.status===tp.MPLS_TP_CONSTANTS.STATUS.OPTIMAL});
t('tp12 metrics reflect fault/cc not all-optimal',()=>{tp.resetMplsTpSimState();tp.setMplsTpInjectedFault('DOUBLE_FAULT');
 const m=tp.calculateMplsTpMetrics();tp.resetMplsTpSimState();tp.setMplsTpCcIntervalMs(100);
 const m2=tp.calculateMplsTpMetrics();tp.resetMplsTpSimState();
 return m.outageCount===1&&m.optimalCount===4&&m2.optimalCount<5&&Number.isFinite(m2.averageSwitchTimeMs)});
t('tp13 forged svg',()=>{const svg=tp.renderMplsTpDiagramSvg({});
 const svg2=tp.renderMplsTpDiagramSvg({lsp:{name:'<script>x</script>',bandwidthGbps:NaN,monthlyRevenuePkr:Infinity,workingDistanceKm:NaN,protectionDistanceKm:Infinity,primaryArea:'<img>',targetArea:'X',subscribersCount:NaN},switchBudget:{totalSwitchingTimeMs:NaN,defectDetectionTimeMs:Infinity},workingDelayUs:NaN,protectionDelayUs:Infinity,activeFault:{code:'<script>',severity:'critical'},activePath:'NONE',status:'<script>',trafficForwardingPct:NaN,packetLossPct:Infinity,activeDelayUs:NaN,ccInterval:NaN,delayDifferentialUs:NaN});
 return typeof svg==='string'&&typeof svg2==='string'&&!svg.includes('NaN')&&!svg2.includes('<script>')&&!svg2.includes('<img>')&&!svg2.includes('NaN')&&!svg2.includes('Infinity')});
t('tp14 report/json/csv unknown fault/cc safe',()=>{tp.resetMplsTpSimState();
 const rep=tp.generateMplsTpReport({},{injectedFault:'constructor',ccIntervalMs:'junk'});
 const js=tp.exportMplsTpJson({},{injectedFault:'constructor',ccIntervalMs:'junk'});const parsed=JSON.parse(js);
 const csv=tp.exportMplsTpCsv({},{injectedFault:'constructor',ccIntervalMs:'junk'});
 return !rep.includes('NaN')&&!rep.includes(tp.MPLS_TP_CONSTANTS.STATUS.OPTIMAL)&&parsed.faults.status!==tp.MPLS_TP_CONSTANTS.STATUS.OPTIMAL&&csv.trim().split('\n').length===2&&!csv.includes('NaN')});
// PW 15-20
t('pw15 dynamics garbage service/options critical finite',()=>{const s={...pw.SHAHDARA_PSEUDOWIRE_SERVICES[0],baselineJitterMs:NaN,baselineReorderPct:'junk',monthlyRevenuePkr:'junk',subscribersCount:-5};
 const d=pw.calculatePseudowireDynamics(s,{injectedJitterMs:'junk',bufferDepthMs:true});
 const d2=pw.calculatePseudowireDynamics(null,{});
 return d.status==='Critical'&&fin(d)&&fin(d.telemetry)&&d.penaltyPkr>=0&&d2.status==='Critical'});
t('pw16 urdu jitter/buffer + zero-reorder recovery finite',()=>{const cell=pw.SHAHDARA_PSEUDOWIRE_SERVICES[2];
 const d=pw.calculatePseudowireDynamics(cell,{injectedJitterMs:8,bufferDepthMs:3,controlWordEnabled:true});
 const d2=pw.calculatePseudowireDynamics(pw.SHAHDARA_PSEUDOWIRE_SERVICES[0],{injectedJitterMs:'۱٫۲',bufferDepthMs:'۵'});
 return Number.isFinite(d.telemetry.reorderRecoverySuccessPct)&&d.telemetry.reorderRecoverySuccessPct>=0&&d.telemetry.reorderRecoverySuccessPct<=100&&d2.injectedJitterMs===1.2&&d2.bufferDepthMs===5&&d2.status==='Optimal'});
t('pw17 reorder/penalty clamp saturation',()=>{const s={...pw.SHAHDARA_PSEUDOWIRE_SERVICES[0],baselineReorderPct:500};
 const d=pw.calculatePseudowireDynamics(s,{injectedJitterMs:10,bufferDepthMs:2,controlWordEnabled:false});
 return d.telemetry.reorderedPacketsPct<=100&&d.telemetry.droppedOutOfOrderPct<=100&&d.telemetry.reorderRecoverySuccessPct>=0&&d.penaltyPkr<=s.monthlyRevenuePkr&&d.status==='Critical'&&fin(d.telemetry)});
t('pw18 metrics ledger dup/archived/null/area + unknown service',()=>{const cust={id:'c1',area:' Shahdara Town ',archived:'false'};
 const r=pw.calculatePseudowireMetrics({customers:[null,cust,{...cust},{id:'c2',area:'\u202eBaradari'},{id:'c3',area:'Shahdara Town',archived:'true'},{id:'c4',area:'n/a'}]},{serviceId:'nbp-bank-vpws'});
 const r2=pw.calculatePseudowireMetrics({customers:[]},{serviceId:'nope'});
 return r.actualCustomersInArea===2&&r2.dynamics.status==='Critical'});
t('pw19 money strict urdu/bool/hex/negative',()=>{const base=pw.SHAHDARA_PSEUDOWIRE_SERVICES[0];
 const mk=v=>pw.calculatePseudowireDynamics({...base,monthlyRevenuePkr:v,subscribersCount:'junk'},{injectedJitterMs:8.5,bufferDepthMs:3,controlWordEnabled:true});
 const a=mk('۳۸۰,۰۰۰'),b=mk(true),c=mk('0x10'),d=mk(-5000);
 return a.monthlyRevenuePkr===380000&&a.penaltyPkr===76000&&b.monthlyRevenuePkr===0&&b.penaltyPkr===0&&c.monthlyRevenuePkr===0&&d.monthlyRevenuePkr===0&&Number.isFinite(a.subscribersCount)&&a.subscribersCount>=0});
t('pw20 forged svg/report/json/csv formula escape',()=>{const d=pw.calculatePseudowireDynamics({...pw.SHAHDARA_PSEUDOWIRE_SERVICES[0],id:'=cmd',name:'"<script>",\r\n=evil',primaryArea:'+area'},{});
 const svg=pw.renderPseudowireDiagramSvg({service:{name:'<script>x</script>',pwId:NaN,ingressPe:'<img>',egressPe:'Y',bandwidthMbps:Infinity,monthlyRevenuePkr:NaN},controlWordEnabled:true,injectedJitterMs:NaN,bufferDepthMs:Infinity,bufferMarginMs:NaN,recommendedBufferDepthMs:NaN,stack:{psnLabel:'<script>',vcLabel:NaN,totalEncapsulationBytes:NaN,overheadPctMtu1500:Infinity},telemetry:{reorderedPacketsPct:NaN,droppedOutOfOrderPct:Infinity,reorderRecoverySuccessPct:NaN,underRunRatePct:NaN},status:'<script>',statusColor:'#ef4444',penaltyRebatePct:NaN,penaltyPkr:Infinity,subscribersCount:NaN});
 const rep=pw.generatePseudowireReport(null);const js=pw.exportPseudowireJson(null);const csv=pw.exportPseudowireCsv({dynamics:d});
 return typeof svg==='string'&&!svg.includes('<script>')&&!svg.includes('<img>')&&!svg.includes('NaN')&&!svg.includes('Infinity')&&typeof rep==='string'&&typeof js==='string'&&!csv.includes('\r\n=evil')&&csv.includes("'=cmd")&&csv.includes('""<script>""')});
