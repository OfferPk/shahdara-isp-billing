// Installation SR-MPLS/SRv6/L3VPN re-audit pin: fullwidth/tatweel canonical,
// compound-placeholder, getter isolation, absurd-value guards (20 fixes).
// Pattern-fake only; stored shapes are never rewritten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sr from '../dashboard-sr-mpls.js';
import * as v6 from '../dashboard-srv6.js';
import * as l3 from '../dashboard-l3vpn.js';
const fin = o => Object.values(o||{}).every(v=>typeof v!=='number'||Number.isFinite(v));
const T=(id,name,fn)=>test(id+' '+name,()=>assert.equal(fn(),true));
T('S1','fullwidth tunnel/metric/plane/cong/stack dynamics',()=>{
 const tun=sr.SHAHDARA_SR_LSP_TUNNELS[0];
 const d=sr.calculateSrMplsDynamics({...tun,id:'ｓｒ-ｌｓｐ-０１',allocatedBandwidthGbps:'１０',currentLoadGbps:'４．８',baseLatencyMs:'１．８',backupLatencyMs:'３．４',primarySegmentStack:['１６００３','１６００２']},'ＬＡＴＥＮＣＹ','ＳＲＶ６','０');
 return d.invalid===false&&d.status==='Optimal'&&d.headerOverheadBytes===40&&d.activeSegments.join()=== '16003,16002'&&fin(d);
});
T('S2','written archived/status, false. live, ambiguous neither',()=>{
 const r=sr.calculateSrMplsMetrics({customers:[
  {id:'a',area:'Shahdara Town',archived:'false.',serviceStatus:'active.',bills:[{id:'b1',dueAmount:4000}]},
  {id:'b',area:'Shahdara Town',archived:'true.',serviceStatus:'active',bills:[{id:'b2',dueAmount:9000}]},
  {id:'c',area:'Shahdara Town',archived:'truـe',serviceStatus:'active',bills:[{id:'b3',dueAmount:9000}]},
  {id:'d',area:'Shahdara Town',archived:false,serviceStatus:'active / offline',bills:[{id:'b4',dueAmount:1000}]},
  {id:'e',area:'Shahdara Town',archived:false,serviceStatus:'offline.',bills:[{id:'b5',dueAmount:500}]}
 ]},{tunnelId:'sr-lsp-01',congestionPct:0});
 const s=r.subscriberCorrelation;
 return s.totalSubscribers===3&&s.activeSubscribers===1&&s.offlineSubscribers===1&&s.sectorMonthlyRevenue===5500;
});
T('S3','compound placeholder fallback, canonical area, Urdu/single',()=>{
 const r=sr.calculateSrMplsMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:1000}]},
  {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',serviceStatus:'active',bills:[{id:'b2',dueAmount:2000}]},
  {id:'c',area:'شاہدرہ ٹاؤن',mohalla:'Shahdara Town',serviceStatus:'active',bills:[{id:'b3',dueAmount:3000}]},
  {id:'d',area:'a',serviceStatus:'active',bills:[{id:'b4',dueAmount:9000}]},
  {id:'e',area:'n',serviceStatus:'active',bills:[{id:'b5',dueAmount:9000}]}
 ]},{tunnelId:'sr-lsp-01',congestionPct:0});
 const s=r.subscriberCorrelation;
 return s.totalSubscribers===3&&s.sectorMonthlyRevenue===6000;
});
T('S4','getter customer/bill/tunnel isolation',()=>{
 const badCust={id:'x',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'bx',dueAmount:9000}]};
 Object.defineProperty(badCust,'archived',{get(){throw new Error('getter')}});
 const badBill={id:'bb'}; Object.defineProperty(badBill,'dueAmount',{get(){throw new Error('getter')}});
 const r=sr.calculateSrMplsMetrics({customers:[badCust,
  {id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:4000}]},
  {id:'c',area:'Shahdara Town',serviceStatus:'active',bills:[badBill,{id:'b2',dueAmount:2000}]}
 ]},{tunnelId:'sr-lsp-01',congestionPct:0});
 const tun={...sr.SHAHDARA_SR_LSP_TUNNELS[0]};
 Object.defineProperty(tun,'allocatedBandwidthGbps',{get(){throw new Error('getter')}});
 const d=sr.calculateSrMplsDynamics(tun,'LATENCY','SR_MPLS',0);
 return r.subscriberCorrelation.totalSubscribers===2&&r.subscriberCorrelation.sectorMonthlyRevenue===6000&&d.status==='Critical'&&d.invalid===true&&fin(d);
});
T('S5','absurd alloc/load/latency clamp, verdict critical',()=>{
 const tun=sr.SHAHDARA_SR_LSP_TUNNELS[0];
 const d=sr.calculateSrMplsDynamics({...tun,allocatedBandwidthGbps:1e12,currentLoadGbps:1e12,baseLatencyMs:1e9,backupLatencyMs:1e9},'LATENCY','SR_MPLS',0);
 return d.invalid===true&&d.status==='Critical'&&d.simulatedLoadGbps<=1000&&d.linkUtilizationPct<=130&&d.activeLatencyMs<=10000&&d.availableHeadroomGbps<=1000&&fin(d);
});
T('S6','fullwidth/tatweel duplicate id/bill/payment + money/voided, stored shape',()=>{
 const first={id:'f1',area:'Shahdara Town',serviceStatus:'active',bills:[
   {id:'b1',dueAmount:'４，０００',payments:[{id:'p1',amount:'１，０００'},{id:'ｐ１',amount:1000}]},
   {id:'ｂ１',dueAmount:4000},{id:'b2',dueAmount:9000,voided:'true.'}]};
 const r=sr.calculateSrMplsMetrics({customers:[first,
  {id:'ｆ１',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b9',dueAmount:9000}]},
  {id:'fـ1',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b8',dueAmount:9000}]}
 ]},{tunnelId:'sr-lsp-01',congestionPct:0});
 const s=r.subscriberCorrelation;
 return s.totalSubscribers===1&&s.sectorMonthlyRevenue===4000&&s.sectorTotalDues===3000&&first.id==='f1';
});
T('S7','fullwidth setters + absurd/ambiguous report clamp',()=>{
 sr.resetSrMplsSimState();
 sr.setSrMplsSelectedTunnel('ｓｒ-ｌｓｐ-０２'); const a=sr.getSrMplsSelectedTunnel();
 sr.setSrMplsOptimizationMetric('ｌａｔｅｎｃｙ'); const b=sr.getSrMplsOptimizationMetric();
 sr.setSrMplsPlaneMode('ｓｒｖ６'); const c=sr.getSrMplsPlaneMode();
 sr.setSrMplsInjectedCongestionPct('７５'); const d=sr.getSrMplsInjectedCongestionPct();
 sr.resetSrMplsSimState();
 const rep=sr.generateSrMplsReport({tunnel:{name:'x',primaryArea:'Shahdara Town',ingressNode:'PE-1',egressNode:'PE-2',ingressSid:1e12,egressSid:16002,bindingSid:18001,allocatedBandwidthGbps:1e12},
  planeMode:'SR_MPLS',optimizationMetricLabel:'Latency',planeModeLabel:'SR-MPLS',
  dynamics:{status:'Optimal / Critical',activeSegments:[16003],activeSrv6Segments:[],labelStackDepth:1e9,headerOverheadBytes:1e9,activeLatencyMs:1e12,slaTargetMs:4,slaMet:true,jitterMs:1e9,packetLossPct:1e9,simulatedLoadGbps:1e12,linkUtilizationPct:1e9,availableHeadroomGbps:1e12,isTiLfaActive:false,rerouteReason:'x'},
  subscriberCorrelation:{totalSubscribers:1e9,activeSubscribers:1,offlineSubscribers:0,sectorMonthlyRevenue:1e12,sectorTotalDues:0,revenueAtRisk:0}});
 return a==='sr-lsp-02'&&b==='LATENCY'&&c==='SRV6'&&d===75&&rep.includes('CRITICAL')&&!rep.includes('1000000000000')&&!rep.includes('PASSED');
});

T('V1','fullwidth policy/payload/mtu/micro/SL + overhead',()=>{
 v6.resetSrv6SimState();
 const d=v6.calculateSrv6Dynamics({id:'ｓｈａｈｄａｒａ-ｃｏｒｅ-ｓｒｖ６-ｌ３ｖｐｎ'},{payloadBytes:'１３８０',interfaceMtu:'１５００',useMicroSid:'ｔｒｕｅ',segmentsLeft:'２'});
 const o=v6.calculateSrv6HeaderOverhead('３','ｆａｌｓｅ');
 return d.invalid===false&&d.headroomBytes===56&&d.status===v6.SRV6_CONSTANTS.STATUS.OPTIMAL&&d.activeSegment&&d.activeSegment.sid.endsWith('::4')&&o.totalOverhead===96&&!o.invalid;
});
T('V2','written micro flag, false. live, ambiguous deviation/report',()=>{
 v6.resetSrv6SimState();
 const d=v6.calculateSrv6Dynamics(null,{payloadBytes:1300,interfaceMtu:1500,useMicroSid:'false.',segmentsLeft:2});
 const d2=v6.calculateSrv6Dynamics(null,{payloadBytes:1300,interfaceMtu:1500,useMicroSid:'true / false',segmentsLeft:2});
 const rep=v6.generateSrv6Report({...d,status:'Optimal / Policy Deviation'});
 return d.invalid===false&&d.useMicroSid===false&&d.status===v6.SRV6_CONSTANTS.STATUS.OPTIMAL&&d2.invalid===true&&d2.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&rep.includes('Policy Deviation')&&!rep.includes('Forwarding Health      : Optimal');
});
T('V3','compound placeholder segment deviation, Urdu/single node live',()=>{
 v6.resetSrv6SimState();
 const base=v6.SHAHDARA_SRV6_POLICIES[0];
 const d=v6.calculateSrv6Dynamics({...base,segmentList:[{sid:'n/a / unknown',behavior:'End',node:'P-1'},{sid:'2001:db8::2',behavior:'unknown / n/a',node:'P-2'}]},{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:0});
 const d2=v6.calculateSrv6Dynamics({...base,segmentList:[{sid:'2001:db8::1',behavior:'End',node:'شاہدرہ'}]},{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:0});
 const d3=v6.calculateSrv6Dynamics({...base,segmentList:[{sid:'2001:db8::1',behavior:'End',node:'a'}]},{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:0});
 return d.invalid===true&&d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&d2.invalid===false&&d2.status===v6.SRV6_CONSTANTS.STATUS.OPTIMAL&&d3.invalid===false;
});
T('V4','getter policy/opts/segment isolation',()=>{
 v6.resetSrv6SimState();
 const pol={id:v6.SHAHDARA_SRV6_POLICIES[0].id};
 Object.defineProperty(pol,'segmentList',{get(){throw new Error('getter')}});
 const d=v6.calculateSrv6Dynamics(pol,{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:0});
 const opts={interfaceMtu:1500,segmentsLeft:0};
 Object.defineProperty(opts,'payloadBytes',{get(){throw new Error('getter')}});
 const d2=v6.calculateSrv6Dynamics(null,opts);
 const seg={behavior:'End',node:'P-1'}; Object.defineProperty(seg,'sid',{get(){throw new Error('getter')}});
 const d3=v6.calculateSrv6Dynamics({...v6.SHAHDARA_SRV6_POLICIES[0],segmentList:[seg]},{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:0});
 return d.invalid===true&&d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&fin(d)&&d2.invalid===true&&fin(d2)&&d3.invalid===true&&fin(d3);
});
T('V5','absurd payload/mtu/pmtu clamp, verdict deviation',()=>{
 v6.resetSrv6SimState();
 const d=v6.calculateSrv6Dynamics(null,{payloadBytes:1e12,interfaceMtu:1e12,segmentsLeft:2});
 const p=v6.calculateEffectivePathMtu(1e12,96);
 const o=v6.calculateSrv6HeaderOverhead(1e9,false);
 return d.invalid===true&&d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&d.payloadBytes<=9000&&d.interfaceMtu<=9600&&d.totalPacketBytes<=10000&&Math.abs(d.headroomBytes)<=9600&&d.overheadPercentage<=100&&p===null&&o.invalid===true&&o.totalOverhead<=1072;
});
T('V6','duplicate canonical segment + fullwidth revenue read',()=>{
 v6.resetSrv6SimState();
 const base=v6.SHAHDARA_SRV6_POLICIES[0];
 const d=v6.calculateSrv6Dynamics({...base,monthlyRevenuePkr:'２，４５０，０００',segmentList:[
   {sid:'2001:db8:1001:1::1',behavior:'End',node:'P-1'},
   {sid:'２００１：db8：1001：1：：1',behavior:'End.X',node:'P-2'}]},{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:0});
 const rep=v6.generateSrv6Report(d);
 return d.invalid===true&&d.status===v6.SRV6_CONSTANTS.STATUS.POLICY_DEVIATION&&rep.includes('2,450,000');
});
T('V7','fullwidth setters/stored + fullwidth CSV formula/absurd clamp',()=>{
 v6.resetSrv6SimState();
 v6.setSrv6SelectedPolicyId('ｊｉａ-ｍｕｓａ-ｄｕａｌ-ｓｔａｃｋ-ｂｒｏａｄｂａｎｄ'); const a=v6.getSrv6SelectedPolicyId();
 v6.setSrv6PayloadBytes('１３８０'); const b=v6.getSrv6PayloadBytes();
 v6.setSrv6InterfaceMtu('１５００'); const c=v6.getSrv6InterfaceMtu();
 v6.setSrv6MicroSidMode('ｔｒｕｅ'); const d=v6.getSrv6MicroSidMode();
 v6.setSrv6SegmentsLeft('１'); const e=v6.getSrv6SegmentsLeft();
 v6.resetSrv6SimState();
 const dyn=v6.calculateSrv6Dynamics(null,{payloadBytes:1300,interfaceMtu:1500,segmentsLeft:2});
 const csv=v6.exportSrv6Csv({...dyn,policy:{...dyn.policy,id:'＝cmd',name:'＋evil',monthlyRevenuePkr:1e12},payloadBytes:1e12});
 const js=v6.exportSrv6Json({...dyn,policy:{...dyn.policy,monthlyRevenuePkr:1e12},payloadBytes:1e12});
 return a==='jia-musa-dual-stack-broadband'&&b===1380&&c===1500&&d===true&&e===1&&csv.includes("'=cmd")&&!csv.includes('1000000000000')&&!js.includes('1000000000000');
});

T('L1','fullwidth capacity/label/sham/vrf/protocol/offset',()=>{
 l3.resetL3VpnSimState();
 const cap=l3.calculateVrfPrefixCapacity('１５０','５００');
 const lab=l3.calculateMplsLabelStack('１００１','２０１０１','１５００');
 const sh=l3.calculateShamLinkMetrics('５０','２００');
 const d=l3.calculateL3VpnDynamics({},{vrfId:'ｖｒｆ-ｈｂｌ-ｂａｎｋｉｎｇ',protocol:'ｅｂｇｐ',prefixOffset:'０'});
 return cap.activePrefixes===150&&cap.statusLevel==='nominal'&&!cap.invalid&&lab.totalFrameBytes===1526&&!lab.invalid&&sh.isOptimal===true&&d.invalid===false&&d.severity==='nominal'&&d.protocolInfo.code==='EBGP';
});
T('L2','fullwidth RT isolation/extranet/leak canonical',()=>{
 l3.resetL3VpnSimState();
 const iso=l3.evaluateRouteTargetIsolation({id:'a',rtImport:['target:65001:101']},{id:'b',rtExport:['ｔａｒｇｅｔ：６５００１：１０１']});
 const ext=l3.evaluateRouteTargetIsolation({id:'a',rtImport:['target:65001:999']},{id:'b',rtExport:['ｔａｒｇｅｔ：６５００１：９９９']});
 const d=l3.calculateL3VpnDynamics({},{simulatedLeak:'ｔａｒｇｅｔ：６５００１：１０２'});
 return iso.isIsolated===false&&iso.intersectingCommunities.join()=== 'target:65001:101'&&ext.isExtranetShared===true&&d.hasUnauthorizedLeak===true&&d.severity==='critical';
});
T('L3','compound placeholder RT/RD, Urdu preserved, single live',()=>{
 const iso=l3.evaluateRouteTargetIsolation({id:'a',rtImport:['n/a / unknown']},{id:'b',rtExport:['unknown / n/a']});
 const single=l3.evaluateRouteTargetIsolation({id:'a',rtImport:['a']},{id:'b',rtExport:['a']});
 const d=l3.calculateL3VpnDynamics({});
 const rep=l3.generateL3VpnReport({...d,selectedVrf:{...d.selectedVrf,name:'شاہدرہ بینک',rd:'n/a / unknown'}});
 return iso.invalid===true&&iso.isIsolated===false&&iso.intersectingCommunities.length===0&&iso.isExtranetShared===false&&single.intersectingCommunities.join()=== 'a'&&rep.includes('شاہدرہ بینک')&&!rep.includes('n/a / unknown');
});
T('L4','getter isolation/opts/report isolation',()=>{
 const a={id:'a'}; Object.defineProperty(a,'rtImport',{get(){throw new Error('getter')}});
 const iso=l3.evaluateRouteTargetIsolation(a,{id:'b',rtExport:['target:65001:101']});
 const opts={}; Object.defineProperty(opts,'vrfId',{get(){throw new Error('getter')}});
 const d=l3.calculateL3VpnDynamics({},opts);
 const dyn=l3.calculateL3VpnDynamics({});
 const vrf={...dyn.selectedVrf}; Object.defineProperty(vrf,'name',{get(){throw new Error('getter')}});
 const rep=l3.generateL3VpnReport({...dyn,selectedVrf:vrf});
 return iso.invalid===true&&iso.isIsolated===false&&d.severity==='critical'&&d.invalid===true&&typeof rep==='string'&&rep.includes('Unknown VRF');
});
T('L5','absurd capacity/sham/offset clamp, verdict critical',()=>{
 l3.resetL3VpnSimState();
 const cap=l3.calculateVrfPrefixCapacity(1e12,1e12);
 const sh=l3.calculateShamLinkMetrics(1e9,2e9);
 const d=l3.calculateL3VpnDynamics({},{prefixOffset:1e12});
 return cap.invalid===true&&cap.statusLevel==='critical'&&cap.activePrefixes<=1000000&&cap.maxPrefixes<=1000000&&sh.invalid===true&&sh.isOptimal===false&&sh.shamLinkCost<=65535&&sh.backdoorCost<=65535&&d.severity==='critical'&&d.prefixCapacity.activePrefixes<=1000000&&d.prefixCapacity.headroom===0&&d.aggregates.totalActivePrefixes<=2000000;
});
T('L6','fullwidth setters/leak + fullwidth CSV formula + JSON absurd/getter clamp',()=>{
 l3.resetL3VpnSimState();
 l3.setL3VpnSelectedVrfId('ｖｒｆ-ｐｕｎｊａｂ-ｃｃｔｖ'); const a=l3.getL3VpnSelectedVrfId();
 l3.setL3VpnSimulatedProtocol('ｏｓｐｆ'); const b=l3.getL3VpnSimulatedProtocol();
 l3.setL3VpnPrefixInjectionOffset('２５'); const c=l3.getL3VpnPrefixInjectionOffset();
 l3.setL3VpnSimulatedLeakTarget('ｔａｒｇｅｔ：６５００１：１０２'); const e=l3.getL3VpnSimulatedLeakTarget();
 l3.resetL3VpnSimState();
 const dyn=l3.calculateL3VpnDynamics({},{vrfId:'nope'});
 const csv=l3.exportL3VpnCsv({...dyn,overallStatus:'＝cmd'});
 const bad={...dyn,aggregates:{...dyn.aggregates,totalMonthlyRevenue:1e12}};
 Object.defineProperty(bad,'selectedVrf',{get(){throw new Error('getter')}});
 const js=l3.exportL3VpnJson(bad); const parsed=JSON.parse(js);
 return a==='vrf-punjab-cctv'&&b==='OSPF'&&c===25&&e==='target:65001:102'&&csv.includes("'=cmd")&&parsed.severity==='critical'&&!js.includes('1000000000000');
});

