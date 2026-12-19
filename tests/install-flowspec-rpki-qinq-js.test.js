// Installation JS batch: dashboard-flowspec + dashboard-rpki +
// dashboard-qinq. Invalid/forged evidence never certifies
// Optimal, unknown enums fail-side, ledger duplicate/archived/
// voided/strict-money guards. Pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from '../dashboard-flowspec.js';
import * as rp from '../dashboard-rpki.js';
import * as qq from '../dashboard-qinq.js';

const t=(n,f)=>test(n,()=>assert.equal(f(),true));
const fin=o=>Object.values(o).every(v=>typeof v!=='number'||Number.isFinite(v));
// Flowspec 1-7
t('fs1 setters proto/strict/urdu',()=>{fs.resetFlowspecSimState();fs.setFlowspecAttackVector('constructor');const a=fs.getFlowspecAttackVector();
 fs.setFlowspecAttackVolumeGbps(40);fs.setFlowspecAttackVolumeGbps('');const b=fs.getFlowspecAttackVolumeGbps();
 fs.setFlowspecAttackVolumeGbps(true);const c=fs.getFlowspecAttackVolumeGbps();
 fs.setFlowspecAttackVolumeGbps('50junk');const d=fs.getFlowspecAttackVolumeGbps();
 fs.setFlowspecAttackVolumeGbps('0x10');const e=fs.getFlowspecAttackVolumeGbps();
 fs.setFlowspecAttackVolumeGbps(Infinity);const f=fs.getFlowspecAttackVolumeGbps();
 fs.setFlowspecAttackVolumeGbps('۴۵');const g=fs.getFlowspecAttackVolumeGbps();
 fs.setFlowspecScrubCapacityGbps(60);fs.setFlowspecScrubCapacityGbps('junk');const h=fs.getFlowspecScrubCapacityGbps();
 fs.setFlowspecScrubCapacityGbps('۷۰');const i=fs.getFlowspecScrubCapacityGbps();
 fs.resetFlowspecSimState();return a==='DNS_AMP'&&b===40&&c===40&&d===40&&e===40&&f===40&&g===45&&h===60&&i===70});
t('fs2 mitigation garbage gw/rule/vector/attack critical finite',()=>{const gw=fs.SHAHDARA_FLOWSPEC_GATEWAYS[0],rule=fs.SHAHDARA_FLOWSPEC_RULES[0];
 const d=fs.calculateFlowspecMitigation(null,null,'constructor','junk','junk');
 const d2=fs.calculateFlowspecMitigation({...gw,capacityGbps:'junk',tcamCapacityRules:NaN,baseLatencyMs:Infinity},{...rule,action:'HACK',tcamEntries:'junk'},'DNS_AMP',45,60);
 const d3=fs.calculateFlowspecMitigation(gw,rule,'DNS_AMP',Infinity,60);
 return d.status==='Critical'&&fin(d)&&d2.status==='Critical'&&fin(d2)&&d3.status==='Critical'&&fin(d3)});
t('fs3 mitigation negative attack critical + urdu attack exact',()=>{const gw=fs.SHAHDARA_FLOWSPEC_GATEWAYS[0],rule=fs.SHAHDARA_FLOWSPEC_RULES[0];
 const d=fs.calculateFlowspecMitigation(gw,rule,'DNS_AMP',-5,60);
 const d2=fs.calculateFlowspecMitigation(gw,rule,'DNS_AMP','۴۵','۶۰');
 return d.status==='Critical'&&fin(d)&&d2.safeAttackVol===45&&d2.droppedBandwidthGbps>44&&fin(d2)});
t('fs4 metrics ledger dup/archived/null/area-boundary/status',()=>{const cust={id:'c1',area:' Shahdara Town ',serviceStatus:' Active ',archived:'false',bills:[{id:'b1',dueAmount:4000}]};
 const r=fs.calculateFlowspecMetrics({customers:[null,cust,{...cust},{id:'c2',area:'\u202eOld Town',serviceStatus:'active',bills:[{id:'b2',dueAmount:3000}]},{id:'c3',area:'Shahdara Town',serviceStatus:'active',archived:'true',bills:[{id:'b3',dueAmount:9000}]},{id:'c4',area:'Old Townsville',serviceStatus:'active',bills:[{id:'b4',dueAmount:7000}]},{id:'c5',area:'n/a',serviceStatus:'active',bills:[]}]},{gatewayId:'gw-01',vector:'BASELINE_CLEAN',attackVolumeGbps:0});
 return r.subscriberCorrelation.totalSubscribers===2&&r.subscriberCorrelation.activeSubscribers===2&&r.subscriberCorrelation.sectorMonthlyRevenue===7000});
t('fs5 metrics strict money voided/dup-bill/paid-clamp',()=>{const r=fs.calculateFlowspecMetrics({customers:[
 {id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:'۶,۰۰۰',payments:[{amount:-2000}]},{id:'b1',dueAmount:6000},{id:'b2',dueAmount:9000,voided:'true'}]},
 {id:'b',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b3',dueAmount:true},{id:'b4',dueAmount:'0x10'}]},
 {id:'c',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b5',dueAmount:-5000},{id:'b6',dueAmount:2000,paidAmount:5000}]}
]},{gatewayId:'gw-01',vector:'BASELINE_CLEAN',attackVolumeGbps:0});
 return r.subscriberCorrelation.sectorMonthlyRevenue===8000&&r.subscriberCorrelation.sectorTotalDues===6000});
t('fs6 metrics unknown options critical full revenue-at-risk',()=>{const r=fs.calculateFlowspecMetrics({customers:[{id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:4000}]}]},{gatewayId:'nope',ruleId:'nope',vector:'constructor',attackVolumeGbps:'junk'});
 return r.dynamics.status==='Critical'&&r.subscriberCorrelation.revenueAtRisk===4000&&fin(r.dynamics)});
t('fs7 forged svg/report safe escaped finite textLength',()=>{const svg=fs.renderFlowspecDiagramSvg({gateway:{id:'<script>',name:'<script>x</script>',routerModel:'<img>',capacityGbps:NaN},rule:{id:'<script>',action:'<img>'},vector:'<script>',attackVolumeGbps:Infinity,dynamics:{status:'<script>',tcamUtilizationPercent:NaN,edgeCpuLoadPercent:Infinity,linkSaturationPercent:NaN,tcamUsedEntries:NaN,tcamCapacity:Infinity,droppedBandwidthGbps:NaN,baselineCleanTrafficGbps:Infinity,responseLatencyMs:NaN,mitigationEffectivenessPercent:NaN}});
 const rep=fs.generateFlowspecReport({gateway:{name:'x'}});const rep2=fs.generateFlowspecReport(null);
 return typeof svg==='string'&&svg.includes('textLength=')&&!svg.includes('<script>')&&!svg.includes('<img>')&&!svg.includes('NaN')&&!svg.includes('Infinity')&&typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&rep2==='No BGP Flowspec data recorded.'});
// RPKI 8-14
t('rp8 setters proto/strict/urdu',()=>{rp.resetRpkiSimState();rp.setRpkiHijackSimulationMode('constructor');const a=rp.getRpkiHijackSimulationMode();
 rp.setRpkiRovPolicyMode('constructor');const b=rp.getRpkiRovPolicyMode();
 rp.setRpkiFlapsPerMinute(4);rp.setRpkiFlapsPerMinute('');const c=rp.getRpkiFlapsPerMinute();
 rp.setRpkiFlapsPerMinute(true);const d=rp.getRpkiFlapsPerMinute();
 rp.setRpkiFlapsPerMinute('5junk');const e=rp.getRpkiFlapsPerMinute();
 rp.setRpkiFlapsPerMinute('0x5');const f=rp.getRpkiFlapsPerMinute();
 rp.setRpkiFlapsPerMinute(Infinity);const g=rp.getRpkiFlapsPerMinute();
 rp.setRpkiFlapsPerMinute('۶');const h=rp.getRpkiFlapsPerMinute();
 rp.setRpkiElapsedFlapMinutes(10);rp.setRpkiElapsedFlapMinutes('junk');const i=rp.getRpkiElapsedFlapMinutes();
 rp.setRpkiElapsedFlapMinutes('۱۵');const j=rp.getRpkiElapsedFlapMinutes();
 rp.resetRpkiSimState();return a==='NORMAL'&&b==='DROP_INVALID'&&c===4&&d===4&&e===4&&f===4&&g===4&&h===6&&i===10&&j===15});
t('rp9 flap damping garbage/negative/bool fail-side + urdu exact',()=>{const d=rp.calculateRouteFlapDamping('junk',0),d2=rp.calculateRouteFlapDamping(-3,0),d3=rp.calculateRouteFlapDamping(true,true),d4=rp.calculateRouteFlapDamping('۴','۰'),d5=rp.calculateRouteFlapDamping(0,'junk');
 return d.invalid===true&&d.isDamped===true&&fin(d)&&d2.invalid===true&&d3.invalid===true&&d4.initialPenalty===4000&&d4.isDamped===true&&!d4.invalid&&d5.invalid===true});
t('rp10 rov garbage prefix/unknown mode/policy invalid fail-side',()=>{const p=rp.SHAHDARA_RPKI_PREFIXES[0];
 const a=rp.calculateRovValidationState(null,'NORMAL','DROP_INVALID');
 const b=rp.calculateRovValidationState({prefix:'junk',authoritativeAsn:'junk',maxPrefixLength:'junk'},'NORMAL','DROP_INVALID');
 const c=rp.calculateRovValidationState(p,'HACK_MODE','DROP_INVALID');
 const d=rp.calculateRovValidationState(p,'ORIGIN_MISMATCH','HACK_POLICY');
 return a&&a.isInvalid===true&&a.fibForwardingAction==='DROPPED'&&b.isInvalid===true&&b.fibForwardingAction==='DROPPED'&&c.isInvalid===true&&d.isInvalid===true&&d.fibForwardingAction==='DROPPED'});
t('rp11 dynamics null gw/prefix unknown critical not-forwarded finite',()=>{const d=rp.calculateRpkiDynamics(null,null,'constructor','constructor','junk','junk');
 const gw=rp.SHAHDARA_RPKI_GATEWAYS[0],p=rp.SHAHDARA_RPKI_PREFIXES[0];
 const d2=rp.calculateRpkiDynamics(gw,p,'NORMAL','DROP_INVALID','۰','۰');
 return d.overallStatus==='Critical'&&d.isTrafficForwarded===false&&d2.overallStatus==='Optimal'&&d2.isTrafficForwarded===true});
t('rp12 metrics ledger dup/archived/money + unknown critical risk',()=>{const cust={id:'c1',area:' Shahdara Town ',serviceStatus:' Active ',archived:'false',bills:[{id:'b1',dueAmount:'۴,۰۰۰',payments:[{amount:-1000}]},{id:'b1',dueAmount:4000},{id:'b2',dueAmount:9000,voided:'true'}]};
 const r=rp.calculateRpkiMetrics({customers:[null,cust,{...cust},{id:'c2',area:'Old Townsville',serviceStatus:'active',bills:[{id:'b3',dueAmount:7000}]},{id:'c3',area:'Shahdara Town',serviceStatus:'active',archived:'true',bills:[{id:'b4',dueAmount:9000}]}]},{gatewayId:'rpki-gw-nayatel',prefixId:'prefix-shahdara-agg',hijackMode:'NORMAL',rovPolicy:'DROP_INVALID',flapsPerMinute:0,elapsedFlapMinutes:0});
 const r2=rp.calculateRpkiMetrics({customers:[{id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:4000}]}]},{gatewayId:'nope',prefixId:'nope',hijackMode:'constructor',rovPolicy:'constructor',flapsPerMinute:'junk'});
 return r.subscriberCorrelation.totalSubscribers===1&&r.subscriberCorrelation.sectorMonthlyRevenue===4000&&r.subscriberCorrelation.sectorTotalDues===4000&&r2.dynamics.overallStatus==='Critical'&&r2.subscriberCorrelation.revenueAtRisk>0});
t('rp13 forged svg safe escaped finite textLength',()=>{const svg=rp.renderRpkiDiagramSvg({gateway:{name:'<script>x</script>',validatorHost:'<img>',totalRoasInCache:NaN,rtrLatencyMs:Infinity},prefix:{prefix:'<script>',authoritativeAsn:NaN,maxPrefixLength:Infinity},dynamics:{overallStatus:'<script>',rov:{rovState:'<script>',announcedPrefix:'<img>',announcedAsn:NaN,fibForwardingAction:'<script>',localPreference:Infinity},damping:{currentPenalty:NaN,initialPenalty:Infinity,elapsedMinutes:NaN,minutesToReuse:Infinity,dampingStatus:'<script>',curvePoints:[{minute:'junk',penalty:NaN},{minute:10,penalty:Infinity}]},isTrafficForwarded:false}});
 return typeof svg==='string'&&svg.includes('textLength=')&&!svg.includes('<script>')&&!svg.includes('<img>')&&!svg.includes('NaN')&&!svg.includes('Infinity')});
t('rp14 report/json/csv forged safe formula string-return',()=>{const m=rp.calculateRpkiMetrics({customers:[]},{gatewayId:'rpki-gw-nayatel',hijackMode:'ORIGIN_MISMATCH',rovPolicy:'DROP_INVALID',flapsPerMinute:0,elapsedFlapMinutes:0});
 m.gateway={...m.gateway,name:'=2+5 "x"\r\n<script>'};
 const rep=rp.generateRpkiReport({gateway:{name:'x'}});
 const js=rp.exportRpkiJson(m);const csv=rp.exportRpkiCsv(m);
 const rep2=rp.generateRpkiReport(null);
 return typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&typeof js==='string'&&js.includes('metrics')&&typeof csv==='string'&&csv.includes("'=2+5")&&csv.split('\n').every(l=>!l.includes('\r'))&&rep2==='No RPKI audit metrics available.'});
// QinQ 15-20
t('qq15 setters strict/urdu/hash-proto',()=>{qq.resetQinqSimState();qq.setQinqTrafficSurgeGbps(5);qq.setQinqTrafficSurgeGbps('');const a=qq.getQinqTrafficSurgeGbps();
 qq.setQinqTrafficSurgeGbps(true);const b=qq.getQinqTrafficSurgeGbps();
 qq.setQinqTrafficSurgeGbps('7junk');const c=qq.getQinqTrafficSurgeGbps();
 qq.setQinqTrafficSurgeGbps('0x7');const d=qq.getQinqTrafficSurgeGbps();
 qq.setQinqTrafficSurgeGbps(Infinity);const e=qq.getQinqTrafficSurgeGbps();
 qq.setQinqTrafficSurgeGbps('۷.۵');const f=qq.getQinqTrafficSurgeGbps();
 qq.setQinqFailedMembersCount(1);qq.setQinqFailedMembersCount('junk');const g=qq.getQinqFailedMembersCount();
 qq.setQinqFailedMembersCount('۲');const h=qq.getQinqFailedMembersCount();
 qq.setQinqHashAlgorithm('constructor');const i=qq.getQinqHashAlgorithm();
 qq.resetQinqSimState();return a===5&&b===5&&c===5&&d===5&&e===5&&f===7.5&&g===1&&h===2&&i===qq.QINQ_CONSTANTS.HASH_ALGORITHMS.L3_L4});
t('qq16 trunk garbage null/junk-overrides critical finite + urdu',()=>{const trunk=qq.SHAHDARA_QINQ_TRUNKS[0];
 const d=qq.calculateTrunkLacpMetrics(null,{});
 const d2=qq.calculateTrunkLacpMetrics(trunk,{selectedTrunkId:trunk.id,trafficSurgeGbps:'junk',failedMembersCount:'junk',hashAlgorithm:'HACK'});
 const d3=qq.calculateTrunkLacpMetrics(trunk,{selectedTrunkId:trunk.id,trafficSurgeGbps:-10,failedMembersCount:99});
 const d4=qq.calculateTrunkLacpMetrics(trunk,{selectedTrunkId:trunk.id,trafficSurgeGbps:'۵',failedMembersCount:'۱'});
 return d.healthStatus!=='OPTIMAL'&&fin(d)&&d2.healthStatus!=='OPTIMAL'&&fin(d2)&&d3.healthStatus!=='OPTIMAL'&&d3.activeMembers===0&&d4.effectiveTrafficGbps===29.5&&d4.activeMembers===3});
t('qq17 metrics ledger dup/archived/status/money strict',()=>{const cust={id:'c1',area:' Shahdara Town ',status:' Active ',archived:'false',packagePrice:'۲,۵۰۰',bills:[{id:'b1',dueAmount:'۴,۰۰۰'},{id:'b1',dueAmount:4000},{id:'b2',dueAmount:9000,voided:'true'},{id:'b9',amount:500}]};
 const r=qq.calculateQinqMetrics({customers:[null,cust,{...cust},{id:'c2',area:'Shahdara Town',status:'Offline',archived:'true',packagePrice:9000,bills:[{id:'b3',dueAmount:9000}]},{id:'c3',area:'Old Townsville',status:'active',packagePrice:7000,bills:[]}],bills:[],payments:[{customerId:'c1',amount:-1000},{customerId:'c1',amount:'0x10'}]});
 const sel=r.allTrunks.find(x=>x.id==='lacp-trunk-core-agg');
 return sel.matchingCount===1&&sel.activeCount===1&&sel.totalBilledRevenue===2500&&sel.totalOutstandingDues===4500});
t('qq18 metrics unknown trunk/options critical risk',()=>{const r=qq.calculateQinqMetrics({customers:[{id:'a',area:'Shahdara Town',status:'active',packagePrice:2500,bills:[{id:'b1',dueAmount:4000}]}]},{selectedTrunkId:'nope',trafficSurgeGbps:'junk',failedMembersCount:'junk',hashAlgorithm:'HACK'});
 return r.overallHealth==='CRITICAL'&&r.totalRevenueAtRisk>0&&Number.isFinite(r.avgSaturationPct)});
t('qq19 forged svg safe escaped finite textLength both modes',()=>{const trunk={name:'<script>x</script>',stagVlan:NaN,switchPlatform:'<img>',hashAlgorithm:'<script>',healthStatus:'<script>',operationalCapacityGbps:NaN,effectiveTrafficGbps:Infinity,saturationPct:NaN,activeMembers:NaN,totalMembers:Infinity,failedCount:NaN,serviceType:'<script>',memberLinks:[{portNumber:NaN,portName:'<script>',statusText:'<img>',trafficLoadGbps:NaN,utilizationPct:Infinity,isActive:true}],customerVlans:[{ctag:NaN,name:'<script>',protocol:'<img>',subscribersEst:NaN}]};
 const a=qq.renderQinqTrunkSvg({selectedTrunk:trunk},{compact:true});
 const b=qq.renderQinqTrunkSvg({selectedTrunk:trunk},{compact:false});
 const c=qq.renderQinqTrunkSvg(null);const d=qq.renderQinqTrunkSvg({});
 return a.includes('textLength=')&&b.includes('textLength=')&&!a.includes('<script>')&&!b.includes('<script>')&&!a.includes('NaN')&&!b.includes('NaN')&&!a.includes('Infinity')&&!b.includes('Infinity')&&typeof c==='string'&&typeof d==='string'});
t('qq20 report forged/null safe finite',()=>{const rep=qq.generateQinqReport({selectedTrunk:{name:'x',memberLinks:'junk',customerVlans:null}});
 const rep2=qq.generateQinqReport(null);const rep3=qq.generateQinqReport({});
 return typeof rep==='string'&&!rep.includes('NaN')&&!rep.includes('undefined')&&typeof rep2==='string'&&!rep2.includes('NaN')&&typeof rep3==='string'});

