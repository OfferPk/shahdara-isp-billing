// Installation JS batch: dashboard-sr-mpls + dashboard-srv6 +
// dashboard-l3vpn. Invalid/forged evidence never certifies
// Optimal, unknown enums fail-side, ledger duplicate/archived/
// voided/strict-money guards. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sr from '../dashboard-sr-mpls.js';
import * as v6 from '../dashboard-srv6.js';
import * as l3 from '../dashboard-l3vpn.js';

const t=(n,f)=>test(n,()=>assert.equal(f(),true));
const fin=o=>Object.values(o).every(v=>typeof v!=='number'||Number.isFinite(v));
// SR-MPLS 1-7
t('sr1 setters proto/strict/urdu',()=>{sr.resetSrMplsSimState();sr.setSrMplsOptimizationMetric('constructor');const a=sr.getSrMplsOptimizationMetric();
 sr.setSrMplsPlaneMode('constructor');const b=sr.getSrMplsPlaneMode();
 sr.setSrMplsInjectedCongestionPct(40);sr.setSrMplsInjectedCongestionPct('');const c=sr.getSrMplsInjectedCongestionPct();
 sr.setSrMplsInjectedCongestionPct(true);const d=sr.getSrMplsInjectedCongestionPct();
 sr.setSrMplsInjectedCongestionPct('50junk');const e=sr.getSrMplsInjectedCongestionPct();
 sr.setSrMplsInjectedCongestionPct('0x32');const f=sr.getSrMplsInjectedCongestionPct();
 sr.setSrMplsInjectedCongestionPct(Infinity);const g=sr.getSrMplsInjectedCongestionPct();
 sr.setSrMplsInjectedCongestionPct('۵۰');const h=sr.getSrMplsInjectedCongestionPct();
 sr.resetSrMplsSimState();return a==='LATENCY'&&b==='SR_MPLS'&&c===40&&d===40&&e===40&&f===40&&g===40&&h===50});
t('sr2 dynamics garbage tunnel/metric/plane/cong critical finite',()=>{const tun=sr.SHAHDARA_SR_LSP_TUNNELS[0];
 const d=sr.calculateSrMplsDynamics(null,'constructor','constructor','junk');
 const d2=sr.calculateSrMplsDynamics({...tun,allocatedBandwidthGbps:'junk',currentLoadGbps:NaN,baseLatencyMs:Infinity,primarySegmentStack:'junk',primarySrv6Segments:null},'LATENCY','SR_MPLS',0);
 const d3=sr.calculateSrMplsDynamics(tun,'LATENCY','SR_MPLS',Infinity);
 return d.status==='Critical'&&d.slaMet===false&&fin(d)&&d2.status==='Critical'&&fin(d2)&&d3.status==='Critical'&&fin(d3)});
t('sr3 dynamics negative cong critical-clamped + urdu cong',()=>{const tun=sr.SHAHDARA_SR_LSP_TUNNELS[0];
 const d=sr.calculateSrMplsDynamics(tun,'LATENCY','SR_MPLS',-5);
 const d2=sr.calculateSrMplsDynamics(tun,'LATENCY','SR_MPLS','۷۵');
 return d.status==='Critical'&&d.isTiLfaActive===true&&fin(d)&&d2.isTiLfaActive===true&&fin(d2)&&d2.activeSegments.join()=== '16004,16005,16002'});
t('sr4 metrics ledger dup/archived/null/area-boundary/status',()=>{const cust={id:'c1',area:' Shahdara Town ',serviceStatus:' Active ',archived:'false',bills:[{id:'b1',dueAmount:4000}]};
 const r=sr.calculateSrMplsMetrics({customers:[null,cust,{...cust},{id:'c2',area:'\u202eKot Abdul Malik',serviceStatus:'active',bills:[{id:'b2',dueAmount:3000}]},{id:'c3',area:'Shahdara Town',serviceStatus:'active',archived:'true',bills:[{id:'b3',dueAmount:9000}]},{id:'c4',area:'Old Townsville',serviceStatus:'active',bills:[{id:'b4',dueAmount:7000}]},{id:'c5',area:'n/a',serviceStatus:'active',bills:[]}]},{tunnelId:'sr-lsp-01',congestionPct:0});
 return r.subscriberCorrelation.totalSubscribers===2&&r.subscriberCorrelation.activeSubscribers===2&&r.subscriberCorrelation.sectorMonthlyRevenue===7000});
t('sr5 metrics strict money voided/dup-bill/paid-clamp',()=>{const r=sr.calculateSrMplsMetrics({customers:[
 {id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:'۶,۰۰۰',payments:[{amount:-2000}]},{id:'b1',dueAmount:6000},{id:'b2',dueAmount:9000,voided:'true'}]},
 {id:'b',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b3',dueAmount:true},{id:'b4',dueAmount:'0x10'}]},
 {id:'c',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b5',dueAmount:-5000},{id:'b6',dueAmount:2000,paidAmount:5000}]}
]},{tunnelId:'sr-lsp-01',congestionPct:0});
 return r.subscriberCorrelation.sectorMonthlyRevenue===8000&&r.subscriberCorrelation.sectorTotalDues===6000});
t('sr6 metrics unknown options critical full revenue-at-risk',()=>{const r=sr.calculateSrMplsMetrics({customers:[{id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:4000}]}]},{tunnelId:'nope',optimizationMetric:'constructor',planeMode:'constructor',congestionPct:'junk'});
 return r.dynamics.status==='Critical'&&r.subscriberCorrelation.revenueAtRisk===4000&&fin(r.dynamics)});
t('sr7 forged svg/report safe escaped finite textLength',()=>{const svg=sr.renderSrMplsDiagramSvg({tunnel:{name:'<script>x</script>',ingressSid:'<img>',egressSid:NaN,bindingSid:Infinity},planeMode:'<script>',dynamics:{status:'<script>',isTiLfaActive:false,activeSegments:['<script>'],activeSrv6Segments:['<img>'],labelStackDepth:NaN,activeLatencyMs:Infinity,jitterMs:NaN,packetLossPct:Infinity,slaMet:false}});
 const rep=sr.generateSrMplsReport({});const rep2=sr.generateSrMplsReport(null);
 return typeof svg==='string'&&svg.includes('textLength=')&&!svg.includes('<script>')&&!svg.includes('<img>')&&!svg.includes('NaN')&&!svg.includes('Infinity')&&typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&rep2==='No Segment Routing LSP metrics available.'});
// SRv6 8-14
t('v6-8 setters strict/urdu/string-flag',()=>{v6.resetSrv6SimState();v6.setSrv6PayloadBytes(1300);v6.setSrv6PayloadBytes('');const a=v6.getSrv6PayloadBytes();
 v6.setSrv6PayloadBytes(true);const b=v6.getSrv6PayloadBytes();v6.setSrv6PayloadBytes('1300junk');const c=v6.getSrv6PayloadBytes();
 v6.setSrv6PayloadBytes('0x10');const d=v6.getSrv6PayloadBytes();v6.setSrv6PayloadBytes('۱۳۸۰');const e=v6.getSrv6PayloadBytes();
 v6.setSrv6InterfaceMtu(1500);v6.setSrv6InterfaceMtu('junk');const f=v6.getSrv6InterfaceMtu();v6.setSrv6InterfaceMtu('۱۵۰۰');const g=v6.getSrv6InterfaceMtu();
 v6.setSrv6MicroSidMode('false');const h=v6.getSrv6MicroSidMode();v6.setSrv6MicroSidMode('true');const i=v6.getSrv6MicroSidMode();v6.setSrv6MicroSidMode('junk');const j=v6.getSrv6MicroSidMode();
 v6.setSrv6SegmentsLeft(1);v6.setSrv6SegmentsLeft('');const k=v6.getSrv6SegmentsLeft();v6.setSrv6SegmentsLeft('۲');const l=v6.getSrv6SegmentsLeft();
 v6.resetSrv6SimState();return a===1300&&b===1300&&c===1300&&d===1300&&e===1380&&f===1500&&g===1500&&h===false&&i===true&&j===true&&k===1&&l===2});
t('v6-9 overhead/pmtu garbage refuse + urdu',()=>{const o1=v6.calculateSrv6HeaderOverhead('junk',false),o2=v6.calculateSrv6HeaderOverhead(-3,false),o3=v6.calculateSrv6HeaderOverhead(true,true),o4=v6.calculateSrv6HeaderOverhead('۳',false);
 const p1=v6.calculateEffectivePathMtu('junk',96),p2=v6.calculateEffectivePathMtu(1500,'junk'),p3=v6.calculateEffectivePathMtu('۱۵۰۰','۹۶');
 return o1.invalid===true&&Number.isFinite(o1.totalOverhead)&&o2.invalid===true&&o3.invalid===true&&o4.totalOverhead===96&&!o4.invalid&&p1===null&&p2===null&&p3===1404});
t('v6-10 dynamics garbage policy/options deviation finite no-throw',()=>{v6.resetSrv6SimState();
 const d=v6.calculateSrv6Dynamics({id:'nope',segmentList:'junk'},{payloadBytes:'junk',interfaceMtu:true,segmentsLeft:'junk',useMicroSid:'false'});
 const d2=v6.calculateSrv6Dynamics(null,{policyId:'nope'});
 return d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&fin(d)&&d.activeSegment===null&&d2.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&fin(d2)});
t('v6-11 dynamics SL boundary deviation + urdu exact headroom',()=>{v6.resetSrv6SimState();
 const d=v6.calculateSrv6Dynamics(null,{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:3});
 const d2=v6.calculateSrv6Dynamics(null,{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:-1});
 const d3=v6.calculateSrv6Dynamics(null,{payloadBytes:'۱۳۸۰',interfaceMtu:'۱۵۰۰',useMicroSid:'true',segmentsLeft:'۲'});
 return d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&d2.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&d3.headroomBytes===56&&d3.status===v6.SRV6_CONSTANTS.STATUS.OPTIMAL&&d3.useMicroSid===true});
t('v6-12 metrics unknown policy deviation not optimal',()=>{v6.resetSrv6SimState();
 const m=v6.calculateSrv6Metrics({},{policyId:'nope',payloadBytes:'junk'});
 const m2=v6.calculateSrv6Metrics();
 return m.currentDynamics.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&m.totalPolicies===5&&Number.isFinite(m.totalRevenuePkr)&&m2.totalPolicies===5&&m2.currentDynamics.status===v6.SRV6_CONSTANTS.STATUS.FRAGMENTATION_RISK});
t('v6-13 forged svg safe escaped finite',()=>{const svg=v6.renderSrv6DiagramSvg({});
 const svg2=v6.renderSrv6DiagramSvg({policy:{name:'<script>x</script>',ingressPe:'<img>-1',egressPe:'PE-2',type:'<script>',segmentList:[{sid:'<script>',behavior:'<img>',node:'<script>-1'}]},overhead:{ipv6Base:NaN,srhBase:Infinity,sidListBytes:NaN,totalOverhead:Infinity},totalPacketBytes:0,interfaceMtu:NaN,headroomBytes:Infinity,overheadPercentage:NaN,payloadBytes:NaN,segmentsCount:NaN,segmentsLeft:NaN,activeSegment:{sid:'<script>',behavior:'<img>',node:'x'},effectivePmtu:NaN,useMicroSid:false,compressionSavingsPercent:NaN,compressionSavingsBytes:Infinity,status:'<script>',statusClass:'critical'});
 return typeof svg==='string'&&typeof svg2==='string'&&svg2.includes('textLength=')&&!svg2.includes('<script>')&&!svg2.includes('<img>')&&!svg2.includes('NaN')&&!svg2.includes('Infinity')&&!svg.includes('NaN')});
t('v6-14 report/json/csv forged formula-safe deviation',()=>{v6.resetSrv6SimState();
 const d=v6.calculateSrv6Dynamics({id:'=cmd',name:'"<script>",\r\n=evil',type:'L3VPN / End.DT4',primaryArea:'+area',targetArea:'X',ingressPe:'PE-1',egressPe:'PE-2',segmentList:[{sid:'2001:db8::1',behavior:123,node:'N1',desc:'d'}],monthlyRevenuePkr:'junk'},{payloadBytes:'junk'});
 const rep=v6.generateSrv6Report(d);const js=v6.exportSrv6Json(d);const parsed=JSON.parse(js);const csv=v6.exportSrv6Csv(d);
 return d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&!rep.includes('NaN')&&parsed.telemetry.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&csv.trim().split('\n').length===2&&!csv.includes('\r\n=evil')&&csv.includes("'=cmd")&&csv.includes('""<script>""')&&!csv.includes('NaN')});
// L3VPN 15-20
t('l3-15 setters proto/strict/urdu/leak-trim',()=>{l3.resetL3VpnSimState();l3.setL3VpnSimulatedProtocol('constructor');const a=l3.getL3VpnSimulatedProtocol();
 l3.setL3VpnPrefixInjectionOffset(10);l3.setL3VpnPrefixInjectionOffset('');const b=l3.getL3VpnPrefixInjectionOffset();
 l3.setL3VpnPrefixInjectionOffset(true);const c=l3.getL3VpnPrefixInjectionOffset();
 l3.setL3VpnPrefixInjectionOffset('10junk');const d=l3.getL3VpnPrefixInjectionOffset();
 l3.setL3VpnPrefixInjectionOffset('0x10');const e=l3.getL3VpnPrefixInjectionOffset();
 l3.setL3VpnPrefixInjectionOffset('۲۵');const f=l3.getL3VpnPrefixInjectionOffset();
 l3.setL3VpnSimulatedLeakTarget(' target:65001:102 ');const g=l3.getL3VpnSimulatedLeakTarget();
 l3.setL3VpnSimulatedLeakTarget(123);const h=l3.getL3VpnSimulatedLeakTarget();
 l3.resetL3VpnSimState();return a===null&&b===10&&c===10&&d===10&&e===10&&f===25&&g==='target:65001:102'&&h==='target:65001:102'});
t('l3-16 capacity/label/sham garbage invalid finite + urdu',()=>{const cap=l3.calculateVrfPrefixCapacity('junk',500),cap2=l3.calculateVrfPrefixCapacity('۱۵۰','۵۰۰');
 const lab=l3.calculateMplsLabelStack('junk',-5,'junk'),lab2=l3.calculateMplsLabelStack(1001,20101,'۱۵۰۰');
 const sh=l3.calculateShamLinkMetrics('junk',100),sh2=l3.calculateShamLinkMetrics('۵۰','۲۰۰'),sh3=l3.calculateShamLinkMetrics(100,100);
 return cap.statusLevel==='critical'&&cap.invalid===true&&fin(cap)&&cap2.activePrefixes===150&&cap2.statusLevel==='nominal'&&lab.invalid===true&&fin(lab)&&lab2.totalFrameBytes===1526&&sh.isOptimal===false&&sh.invalid===true&&fin(sh)&&sh2.isOptimal===true&&sh3.isOptimal===false});
t('l3-17 isolation/dynamics garbage fail-side critical',()=>{l3.resetL3VpnSimState();
 const iso=l3.evaluateRouteTargetIsolation(null,null);
 const d=l3.calculateL3VpnDynamics({},{vrfId:'nope',protocol:'constructor',prefixOffset:'junk',simulatedLeak:123});
 return iso.isIsolated===false&&d.severity==='critical'&&d.overallStatus!==l3.L3VPN_CONSTANTS.STATUS.OPTIMAL&&fin(d.prefixCapacity)&&fin(d.aggregates)});
t('l3-18 dynamics urdu offset + overflow ceiling + extranet not leak',()=>{l3.resetL3VpnSimState();
 const d=l3.calculateL3VpnDynamics({},{prefixOffset:'۳۲۰'});
 const d2=l3.calculateL3VpnDynamics({},{vrfId:'vrf-punjab-cctv'});
 const d3=l3.calculateL3VpnDynamics({},{prefixOffset:10000});
 l3.resetL3VpnSimState();
 return d.prefixCapacity.activePrefixes===462&&d.severity==='critical'&&d2.hasUnauthorizedLeak===false&&d2.isExtranet===true&&d3.prefixCapacity.headroom===0&&d3.overallStatus.includes('Max-Prefix Ceiling')&&fin(d3.prefixCapacity)});
t('l3-19 forged svg/report safe escaped finite',()=>{const svg=l3.renderL3VpnDiagramSvg({});
 const svg2=l3.renderL3VpnDiagramSvg({selectedVrf:{name:'<script>x</script>',rd:'<img>',rtExport:['<script>'],rtImport:['<img>'],customerAsn:NaN,qosClass:null,bandwidthMbps:Infinity},prefixCapacity:{activePrefixes:NaN,maxPrefixes:Infinity,utilizationPercent:NaN,headroom:Infinity,statusLevel:'<script>'},labelStack:{transportLabel:NaN,vpnLabel:Infinity},protocolInfo:{code:'<script>',name:'<img>',convergenceMs:NaN},severity:'critical',hasUnauthorizedLeak:true});
 const rep=l3.generateL3VpnReport({});
 return typeof svg==='string'&&typeof svg2==='string'&&svg2.includes('textLength=')&&!svg2.includes('<script>')&&!svg2.includes('<img>')&&!svg2.includes('NaN')&&!svg2.includes('Infinity')&&typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')});
t('l3-20 json/csv export string formula-safe forged',()=>{l3.resetL3VpnSimState();
 const d=l3.calculateL3VpnDynamics({},{vrfId:'nope'});
 const js=l3.exportL3VpnJson(d);const parsed=typeof js==='string'?JSON.parse(js):null;
 const csv=l3.exportL3VpnCsv(d);
 return typeof js==='string'&&parsed&&parsed.severity==='critical'&&typeof csv==='string'&&csv.includes('VRF ID')&&!csv.includes('NaN')&&csv.trim().split(/\r?\n/).length===6});

