// Installation re-audit: CGNAT/DNS/EVPN fullwidth, tatweel canonical key,
// compound-placeholder, getter, absurd-value guards. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cg from '../dashboard-cgnat.js';
import * as dns from '../dashboard-dns.js';
import * as ev from '../dashboard-evpn.js';

const fin = o => Object.values(o||{}).every(v=>typeof v!=='number'||Number.isFinite(v));
const cases=[]; const T=(id,name,fn)=>cases.push([id,name,fn]);
const p0=cg.SHAHDARA_CGNAT_POOLS[0], v0=ev.SHAHDARA_EVPN_VNIS[0];
const getter=(obj,key)=>{Object.defineProperty(obj,key,{get(){throw new Error('getter')}});return obj;};

// CGNAT 1-7
T('C1','fullwidth dot capacity + fullwidth deterministic mode',()=>{
 return cg.calculatePortBlockCapacity('２．０','５１２')===252
  && cg.calculateCgnatDynamics({...p0,allocationMode:'Ｄｅｔｅｒｍｉｎｉｓｔｉｃ　ＰＢＡ'},{peakMultiplier:'１．５',sessionLoad:'３８０'}).isDeterministic===true
  && cg.calculateCgnatDynamics({...p0,allocationMode:'Deterministic / Dynamic PBA'}).isDeterministic===false;
});
T('C2','canonical duplicate pool once, first shape kept',()=>{
 const m=cg.calculateCgnatMetrics([{...p0,id:'f1'},{...p0,id:'Ｆ１'},{...p0,id:'fـ1'}]);
 return m.totalPools===1 && m.evaluatedPools[0].poolId==='f1';
});
T('C3','getter pool/override/metrics isolation',()=>{
 const bad=getter({...p0,id:'bad-pool'},'publicIpCount');
 const d=cg.calculateCgnatDynamics(bad,getter({},'blockSize'));
 const m=cg.calculateCgnatMetrics([getter({...p0,id:'g1'},'id'),p0]);
 return d.invalid===true && d.status===cg.CGNAT_CONSTANTS.STATUS.CRITICAL && fin(d) && m.totalPools===1;
});
T('C4','absurd clamp display, verdict critical not optimal',()=>{
 const d=cg.calculateCgnatDynamics({...p0,publicIpCount:1e12,monthlyRevenuePkr:1e15},{subscriberCount:1e12,sessionLoad:1e9,peakMultiplier:1e6});
 return d.invalid===true && d.status===cg.CGNAT_CONSTANTS.STATUS.CRITICAL && d.publicIpCount<=100000 && d.subscriberCount<=1000000 && d.sessionLoad<=100000 && d.peakMultiplier<=20 && d.monthlyRevenuePkr<=100000000 && fin(d);
});
T('C5','compound placeholder secondary areas, Urdu/single kept',()=>{
 const d=cg.calculateCgnatDynamics({...p0,secondaryAreas:['n/a / unknown','unknown / n/a','a','شاہدرہ','Baradari','Ｂａｒａｄａｒｉ']});
 return d.secondaryAreas.join('|')==='a|شاہدرہ|Baradari';
});
T('C6','report/JSON getter absurd written-optimal rejected',()=>{
 const dyn=getter({poolCode:'=x',poolName:'n\r\nEVIL',status:'Optimal Scaling',poolUtilizationPct:1e12,dropRatePct:90,monthlyRevenuePkr:'３８５００００．５',subscriberCount:1e12},'penaltyPkr');
 const r=cg.generateCgnatReport(dyn,{totalPools:1e12});
 const j=JSON.parse(cg.exportCgnatJson(dyn,{totalPools:1e12}));
 return r.includes('Critical Pool Depletion') && !r.includes('1000000000000') && !r.includes('\r\nEVIL')
  && j.currentPool.status===cg.CGNAT_CONSTANTS.STATUS.CRITICAL && j.currentPool.poolUtilizationPct<=150 && j.fleetSummary.totalPools<=1000;
});
T('C7','SVG getter absurd escape derived status',()=>{
 const dyn=getter({status:'<script>alert(1)</script>',statusColor:'red" onload="x',poolUtilizationPct:1e12,subscriberCount:1e12,totalCapacityBlocks:10,effectiveSessionsPerSub:1e9,blockSize:512,dropRatePct:90,oversubRatio:1e9,publicIpCount:10,blocksPerIp:63,isDeterministic:'false.'},'dailySyslogVolumeGb');
 const s=cg.renderCgnatDiagramSvg(dyn,getter({},'isCompact'));
 return !s.includes('<script>') && !s.includes('onload=') && !s.includes('1000000000000') && s.includes('Critical');
});

// DNS 8-14
T('D8','fullwidth setters, written mode, absurd setter clamped',()=>{
 dns.resetDnsSimState();
 dns.setDnsSelectedResolver('ｄｎｓ－ｂａｒ－０２');
 dns.setDnsUpstreamForwarder('ｇｏｏｇ－８８８８');
 dns.setDnssecMode('permissive.');
 dns.setDnsCacheHitRatio('９０．５');
 dns.setDnsClockDriftMs('－６００００');
 const ok=dns.getDnsSelectedResolver()==='dns-bar-02'&&dns.getDnsUpstreamForwarder()==='goog-8888'&&dns.getDnssecMode()==='permissive'&&dns.getDnsCacheHitRatio()===90.5&&dns.getDnsClockDriftMs()===-60000;
 dns.setDnsCacheHitRatio(1e9); dns.setDnsClockDriftMs(1e12);
 const ok2=dns.getDnsCacheHitRatio()===99&&dns.getDnsClockDriftMs()===600000;
 dns.resetDnsSimState(); return ok&&ok2;
});
T('D9','latency/dnssec fullwidth, absurd invalid, ambiguous mode not secure',()=>{
 const lat=dns.calculateDnsLatency('９０．５','１２．５',{cacheLatencyMs:'１．６'});
 const bad=dns.calculateDnsLatency(1e9,1e12,{cacheLatencyMs:1e12});
 const amb=dns.calculateDnssecValidation('strict / permissive',0);
 const drift=dns.calculateDnssecValidation('ＳＴＲＩＣＴ．','－６０００００');
 const absurd=dns.calculateDnssecValidation('strict',1e12);
 return lat.hitRatioPct===90.5 && bad.invalid===true && bad.hitRatioPct<=100 && bad.fwdLatMs<=10000 && fin(bad)
  && amb.invalid===true && amb.status!=='SECURE & OPTIMAL'
  && drift.mode==='strict' && drift.clockDriftMs===-600000 && drift.status==='CRITICAL BOGUS FAILURES'
  && absurd.invalid===true && Math.abs(absurd.clockDriftMs)<=600000 && absurd.status==='CRITICAL BOGUS FAILURES';
});
T('D10','metrics placeholder fallback canonical written status/flag duplicate voided money',()=>{
 dns.resetDnsSimState();
 const m=dns.calculateDnsMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',archived:'false.',status:'active.',packagePrice:'２５００．５',bills:[{id:'b1',dueAmount:'１０００．５'},{id:'Ｂ１',dueAmount:9999},{id:'b2',dueAmount:900,status:'voided.'}]},
  {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false,status:'offline.',packagePrice:1000,bills:[]},
  {id:'c',area:'Shahdara Town',archived:'truـe',status:'active',packagePrice:9000},
  {id:'d',area:'Shahdara Town',archived:false,status:'active / offline',packagePrice:500},
  {id:'e',area:'a',mohalla:'Shahdara Town',archived:false,status:'active',packagePrice:9000},
  {id:'Ａ',area:'Shahdara Town',archived:false,status:'active',packagePrice:9000}
 ]});
 const s=m.resolvers.find(r=>r.id==='dns-shd-01');
 return s.linkedSubscribers===3 && s.activeSubscribers===1 && s.monthlyRevenue===4000.5 && s.duesAtRisk===1000.5;
});
T('D11','getter customer/bill/options isolation',()=>{
 dns.resetDnsSimState();
 const badCust=getter({id:'x',area:'Shahdara Town',status:'active',packagePrice:9000},'archived');
 const badBill=getter({id:'bb'},'dueAmount');
 const m=dns.calculateDnsMetrics({customers:[badCust,{id:'a',area:'Shahdara Town',status:'active',packagePrice:1000,bills:[badBill,{id:'b1',dueAmount:300}]}]},getter({},'selectedResolverId'));
 const s=m.resolvers.find(r=>r.id==='dns-shd-01');
 return s.linkedSubscribers===1 && s.monthlyRevenue===1000 && s.duesAtRisk===300;
});
T('D12','report getter absurd written-optimal rejected invalid date',()=>{
 const res=getter({name:'Node\r\nEVIL',id:'dns-shd-01',ip:'10.0.0.1',memoryCacheMb:1e12,software:'x',primaryArea:'Shahdara Town',aliasAreas:['a'],currentQps:1e12,qpsCapacity:45000,effectiveLatencyMs:90,cacheHitRatioPct:1e9,healthTier:'OPTIMAL',linkedSubscribers:1e12,activeSubscribers:1,monthlyRevenue:1e15,duesAtRisk:100,estimatedHourlyTickets:1e9,
  forwarder:{name:'Fwd',primaryIp:'1.1.1.1',rttMs:1e12,location:'Lahore'},
  latBreakdown:{hitRatioPct:90,cacheLatMs:1,authRatioPct:4,authLatMs:3,forwardRatioPct:5,fwdLatMs:10,iterativeRatioPct:1,iterLatMs:70},
  dnssec:{mode:'strict',secureRatePct:10,bogusRatePct:90,servfailRatePct:90,clockDriftMs:1e12,ntpStatus:'x',status:'SECURE & OPTIMAL'}},'software2');
 const r=dns.generateDnsDiagnosticReport({selectedResolver:res,resolvers:[res],totalQps:1e12,networkAvgLatencyMs:90,networkAvgCacheHitPct:1e9,totalSubscribersCovered:1e12,totalDuesAtRisk:100},{referenceDate:'not-a-date'});
 return r.includes('CRITICAL') && !r.includes('1000000000000') && !r.includes('\r\nEVIL') && !r.includes('NaN');
});
T('D13','SVG getter absurd escape derived health',()=>{
 const res={name:'<script>x</script>',primaryArea:'<b>Town</b>',cacheHitRatioPct:1e9,effectiveLatencyMs:1e9,healthTier:'OPTIMAL',memoryCacheMb:1e12,software:'<i>x</i>',linkedSubscribers:1e12,activeSubscribers:1,monthlyRevenue:1e15,duesAtRisk:100,estimatedHourlyTickets:1e9,
  forwarder:{name:'<script>f</script>',location:'L',rttMs:1e12},
  latBreakdown:{hitRatioPct:1e9,cacheLatMs:1e9,authRatioPct:4,authLatMs:3,forwardRatioPct:5,fwdLatMs:1e9,iterativeRatioPct:1,iterLatMs:70},
  dnssec:{mode:'strict',secureRatePct:10,bogusRatePct:90,servfailRatePct:90,clockDriftMs:1e12,clockInSync:false,ntpStatus:'x',statusBadge:'badge-danger'}};
 const s=dns.renderDnsDiagnosticsSvg(getter({selectedResolver:res,resolvers:[res]},'totalQps'),getter({},'compact'));
 return !s.includes('<script>') && !s.includes('1000000000') && s.includes('CRITICAL');
});
T('D14','metrics options canonical, ambiguous mode critical',()=>{
 dns.resetDnsSimState();
 const m=dns.calculateDnsMetrics({customers:[]},{selectedResolverId:'ｄｎｓ－ｂａｒ－０２',forwarderId:'ｇｏｏｇ－８８８８',dnssecMode:'permissive.'});
 const amb=dns.calculateDnsMetrics({customers:[]},{dnssecMode:'strict / permissive'});
 return m.selectedResolver.id==='dns-bar-02' && m.selectedResolver.forwarder.id==='goog-8888' && m.selectedResolver.dnssec.mode==='permissive'
  && amb.selectedResolver.healthTier==='CRITICAL' && amb.selectedResolver.dnssec.status!=='SECURE & OPTIMAL';
});

// EVPN 15-20
T('E15','fullwidth setters/dynamics written flag',()=>{
 ev.resetEvpnSimState();
 ev.setEvpnSelectedVni('ｅｖｐｎ－ｖｎｉ－１００２０');
 ev.setEvpnSelectedIrbMode('ＡＳＹＭＭＥＴＲＩＣ＿ＩＲＢ');
 ev.setEvpnSelectedReplication('ｐｉｍ＿ｓｍ');
 ev.setEvpnArpSuppression('false.');
 ev.setEvpnTrafficSurgePct('５０．５');
 ev.setEvpnUnderlayMtu('９１００');
 const ok=ev.getEvpnSelectedVni()==='evpn-vni-10020'&&ev.getEvpnSelectedIrbMode()==='ASYMMETRIC_IRB'&&ev.getEvpnSelectedReplication()==='PIM_SM'&&ev.getEvpnArpSuppression()===false&&ev.getEvpnTrafficSurgePct()===50.5&&ev.getEvpnUnderlayMtu()===9100;
 const d=ev.calculateEvpnDynamics(v0,'ＡＳＹＭＭＥＴＲＩＣ＿ＩＲＢ','ｈｅｒ','true.', '０','９１００');
 ev.resetEvpnSimState();
 return ok && d.irbMode==='ASYMMETRIC_IRB' && d.replicationMode==='HER' && d.arpSuppression===true && d.underlayMtu===9100;
});
T('E16','metrics placeholder fallback canonical written status/flag duplicate voided money',()=>{
 ev.resetEvpnSimState();
 const m=ev.calculateEvpnMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',archived:'false.',status:'active.',packagePrice:9000},
  {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false,status:'offline.',packagePrice:1000},
  {id:'c',area:'Shahdara Town',archived:'truـe',status:'active',packagePrice:9000},
  {id:'d',area:'Shahdara Town',archived:false,status:'active / offline',packagePrice:500},
  {id:'e',area:'a',mohalla:'Shahdara Town',archived:false,status:'active',packagePrice:9000},
  {id:'Ａ',area:'Shahdara Town',archived:false,status:'active',packagePrice:9000}
 ],bills:[
  {id:'b1',customerId:'a',amount:'２５００．５'},
  {id:'Ｂ１',customerId:'Ａ',amount:9999},
  {id:'b2',customerId:'b',amount:900,status:'voided.'},
  {id:'b3',customerId:'ｄ',amount:500}
 ]});
 return m.subscribers.matchedSubscribers===3 && m.subscribers.activeSubscribers===1 && m.subscribers.offlineSubscribers===1 && m.subscribers.totalMonthlyRevenueAtRisk===4000.5;
});
T('E17','getter vni/customer/bill/options isolation',()=>{
 ev.resetEvpnSimState();
 const badVni=getter({...v0},'arpRequestsSec');
 const d=ev.calculateEvpnDynamics(badVni,'SYMMETRIC_IRB','HER',true,0,9100);
 const badCust=getter({id:'x',area:'Shahdara Town',status:'active',packagePrice:9000},'archived');
 const badBill=getter({id:'bb',customerId:'a'},'amount');
 const m=ev.calculateEvpnMetrics({customers:[badCust,{id:'a',area:'Shahdara Town',status:'active',packagePrice:1000}],bills:[badBill]},getter({},'vniId'));
 return d.invalid===true && d.overallStatus==='Critical' && fin(d) && m.subscribers.matchedSubscribers===1 && m.subscribers.totalMonthlyRevenueAtRisk===1000;
});
T('E18','absurd clamp display verdict critical, placeholder leaves/alias',()=>{
 const d=ev.calculateEvpnDynamics({...v0,arpRequestsSec:1e12,bumTrafficMbps:1e12,baseLatencyMs:1e9,totalMacsLearned:1e12,aliasAreas:['n/a / unknown','a','شاہدرہ','Shahdara Town'],vtepLeaves:['LEAF-01','ｌｅａｆ－０１','n/a / unknown','a']},'SYMMETRIC_IRB','HER',true,0,1e12);
 return d.invalid===true && d.overallStatus==='Critical' && d.underlayMtu<=9216 && d.effectiveLatencyMs<=10000 && d.totalArpRequestsSec<=1000000 && d.effectiveBumMbps<=100000 && d.type2MacIpCount<=1000000
  && d.aliasAreas.join('|')==='a|شاہدرہ|Shahdara Town' && d.vtepLeaves.join('|')==='LEAF-01|a' && fin(d);
});
T('E19','report getter absurd written-optimal rejected',()=>{
 const data={vni:{name:'VNI\r\nEVIL',aliasAreas:['a']},
  dynamics:getter({overallStatus:'Optimal',mtuStatus:'Optimal',vniNumber:'１００１０',l3VniNumber:50010,vrfName:'VRF',primaryArea:'Shahdara Town',subnet:'10.0.0.0/24',anycastVirtualIp:'10.0.0.1',anycastVirtualMac:'00:00',vtepCount:1e12,vtepLeaves:['LEAF-01'],irbMode:'SYMMETRIC_IRB',effectiveLatencyMs:1e9,latencySavedMs:0,underlayMtu:1e12,requiredMtu:1550,mtuHeadroom:1e12,fragmentationRisk:'true.',entropyHashPortsAvailable:16384,ecmpLoadBalancingEfficiencyPct:99,replicationMode:'HER',arpSuppression:'false.',suppressionEfficiencyPct:0,locallySuppressedArpSec:0,floodedArpRequestsSec:1e12,totalReplicatedBumThroughputMbps:1e12,savedFloodingBandwidthMbps:0,type2MacIpCount:1e12,type3ImetCount:4,type5PrefixCount:8,totalEvpnNlriCount:1e12},'extra'),
  subscribers:{matchedSubscribers:1e12,activeSubscribers:1,offlineSubscribers:0,totalMonthlyRevenueAtRisk:1e15}};
 const r=ev.generateEvpnReport(data);
 return r.includes('CRITICAL') && !r.includes('1000000000000') && !r.includes('\r\nEVIL') && !r.includes('NaN');
});
T('E20','SVG getter absurd escape derived status',()=>{
 const data={vni:{primaryArea:'<script>Town</script>'},
  dynamics:getter({overallStatus:'Optimal',mtuStatus:'Optimal',vniNumber:10010,l3VniNumber:50010,vrfName:'<script>VRF</script>',anycastVirtualIp:'10.0.0.1',anycastVirtualMac:'00:00',irbMode:'SYMMETRIC_IRB',effectiveLatencyMs:1e9,underlayMtu:1e12,mtuHeadroom:1e12,fragmentationRisk:true,suppressionEfficiencyPct:88,entropyHashPortsAvailable:16384,replicationMode:'HER',totalReplicatedBumThroughputMbps:1e12,totalEvpnNlriCount:1e12},'extra'),
  subscribers:{matchedSubscribers:1e12,totalMonthlyRevenueAtRisk:1e15}};
 const s=ev.renderEvpnDiagramSvg(data,getter({},'compact'));
 return !s.includes('<script>') && !s.includes('1000000000') && s.toLowerCase().includes('critical');
});

for (const [id, name, fn] of cases) {
  test(id + ' ' + name, () => {
    try { assert.equal(!!fn(), true); }
    finally { dns.resetDnsSimState(); ev.resetEvpnSimState(); }
  });
}
