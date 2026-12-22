// Installation IPTV/MC-LAG/RoCEv2 re-audit: fullwidth, tatweel canonical key,
// compound-placeholder, getter, absurd-value guards (20 counted fixes).
// Pattern-fake data only; written pass never lifts bad evidence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as IP from '../dashboard-iptv.js';
import * as MC from '../dashboard-mclag.js';
import * as RO from '../dashboard-rocev2.js';

const cases=[]; const T=(id,name,fn)=>cases.push([id,name,fn]);
const getter=(obj,key)=>{Object.defineProperty(obj,key,{get(){throw new Error('getter')}});return obj;};
const ch0=IP.SHAHDARA_IPTV_CHANNELS[0], tr0=MC.SHAHDARA_MCLAG_TRUNKS[0];

// IPTV 1-7
T('IP1','fullwidth setters, ambiguous unchanged, absurd gop clamp verify',()=>{
  IP.resetIptvSimState();
  IP.setIptvSelectedChannel('ｉｐｔｖ－ａｒｙ－０２'); const a=IP.getIptvSelectedChannel();
  IP.setIptvFastLeaveEnabled('ｆａｌｓｅ．'); const b=IP.getIptvFastLeaveEnabled();
  IP.setIptvFccAssist('ｔｒｕｅ．'); const c=IP.getIptvFccAssist();
  IP.setIptvGopSizeSec('２．５'); const d=IP.getIptvGopSizeSec();
  IP.setIptvSelectedChannel('iptv-ary-02/iptv-geo-01');
  IP.setIptvFastLeaveEnabled('true/false');
  const e=IP.getIptvSelectedChannel()===a && IP.getIptvFastLeaveEnabled()===false;
  IP.setIptvGopSizeSec(999); const f=IP.getIptvGopSizeSec();
  const m=IP.calculateIptvMulticastMetrics({customers:[],bills:[]});
  const ok=a==='iptv-ary-02'&&b===false&&c===true&&d===2.5&&e&&f===3&&m.invalidEvidence===true&&m.selectedChannel.qualityTier==='Verify';
  IP.resetIptvSimState(); return ok;
});
T('IP2','zapping getter absurd fullwidth clamp invalid',()=>{
  IP.resetIptvSimState();
  const ch=getter({...ch0,baseJoinMs:1e12,baseBufferMs:'１４０'},'baseGopSec');
  const opts=getter({fastLeaveEnabled:'ｆａｌｓｅ．',gopSec:'２．５'},'fccAssist');
  const z=IP.calculateZappingLatency(ch,opts);
  return z.tLeave===950&&z.tJoin===5000&&z.tBuffer===140&&z.gopSec===2.5&&z.fccAssist===false&&z.invalidEvidence===true&&Number.isFinite(z.totalZapMs);
});
T('IP3','metrics customers placeholder canonical written archived single/Urdu getter duplicate',()=>{
  IP.resetIptvSimState();
  const bad=getter({id:'x',area:'Shahdara Town'},'archived');
  const m=IP.calculateIptvMulticastMetrics({customers:[
    {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',archived:'false.'},
    {id:'Ａ',area:'Shahdara Town',archived:false},
    {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false},
    {id:'c',area:'Shahdara Town',archived:'truـe'},
    {id:'d',area:'Shahdara Town',archived:'true / false'},
    {id:'e',area:'a',mohalla:'Shahdara Town',archived:false},
    {id:'f',area:'شاہدرہ',mohalla:'Shahdara Town',archived:false},
    {id:'g',area:'Shahdara Towـn',archived:false}, bad
  ],bills:[]});
  return m.channels[0].linkedSubscribers===3;
});
T('IP4','metrics bills getter canonical duplicate written voided placeholder absurd alternate',()=>{
  IP.resetIptvSimState();
  const badBill=getter({id:'bad',customerId:1},'balance');
  const m=IP.calculateIptvMulticastMetrics({customers:[{id:1,area:'Shahdara Town'}],bills:[
    {id:'b1',customerId:'１',balance:'１０００．５０'},
    {id:'ｂ１',customerId:1,balance:9999},
    {id:'b2',customerId:1,balance:900,voided:'true.'},
    {id:'b3',customerId:1,balance:800,status:'voided.'},
    badBill,
    {id:'b5',customerId:'n/a / unknown',balance:700},
    {id:'b6',customerId:1,balance:1e15},
    {id:'b7',customerId:1,amount:'５００'},
    {id:'b8',customerId:1,balance:250,voided:'false.'}
  ]});
  return m.channels[0].linkedDues===10001750.5&&m.invalidEvidence===true&&m.selectedChannel.qualityTier==='Verify';
});
T('IP5','metrics options fullwidth getter-extra ignored, ambiguous reject verify',()=>{
  IP.resetIptvSimState();
  const opts=getter({selectedChannelId:'ｉｐｔｖ－ａｒｙ－０２',fastLeaveEnabled:'false.',fccAssist:'true.',gopSec:'１．０'},'onToast');
  const m=IP.calculateIptvMulticastMetrics({customers:[],bills:[]},opts);
  const a=m.selectedChannel.id==='iptv-ary-02'&&m.fastLeaveEnabled===false&&m.fccAssist===true&&m.selectedChannel.zap.gopSec===1&&m.invalidEvidence===false;
  IP.resetIptvSimState();
  const n=IP.calculateIptvMulticastMetrics({customers:[],bills:[]},{selectedChannelId:'iptv-ary-02/iptv-geo-01',fastLeaveEnabled:'true/false'});
  return a&&n.selectedChannel.id==='iptv-geo-01'&&n.fastLeaveEnabled===false&&n.invalidEvidence===true&&n.selectedChannel.qualityTier==='Verify';
});
T('IP6','report getter absurd written optimal rejected Urdu/single placeholder dates',()=>{
  const zap=getter({tLeave:1e12,tJoin:1e12,tGop:1e12,tBuffer:1e12,totalZapMs:1e12,gopSec:1e12,fastLeave:true,fccAssist:true},'extra');
  const ch=getter({name:'شاہدرہ\r\nEVIL',multicastIp:'239.0.0.1',sourceIp:'10.0.0.1',primaryArea:'Shahdara Town',aliasAreas:['Shahdara Town'],resolution:'1080p',codec:'H.264',qualityTier:'Optimal',bitrateMbps:1e12,baseViewers:1e12,packetLossPct:1e12,linkedDues:1e15,linkedSubscribers:1e12,zap},'extra');
  const badRow=getter({name:'Bad',multicastIp:'239.0.0.9',qualityTier:'Optimal',bitrateMbps:1,baseViewers:1,zap:{totalZapMs:100}},'extra');
  const metrics=getter({totalChannels:1e12,totalMulticastBandwidthMbps:1e12,totalActiveViewers:1e12,avgZappingTimeMs:1e12,degradedChannelsCount:1e12,totalDuesAtRisk:1e15,totalSubscribersAtRisk:1e12,fastLeaveEnabled:true,fccAssist:true,selectedChannel:ch,
    channels:[badRow,{name:'n/a / unknown',multicastIp:'239.0.0.2',qualityTier:'Optimal',bitrateMbps:1,baseViewers:1,zap:{totalZapMs:1e12}},
      {name:'a',multicastIp:'239.0.0.3',qualityTier:'Acceptable',bitrateMbps:1,baseViewers:1,zap:{totalZapMs:700}},
      {name:'شاہدرہ',multicastIp:'239.0.0.4',qualityTier:'Acceptable',bitrateMbps:1,baseViewers:1,zap:{totalZapMs:700}}]},'extra');
  const r=IP.generateIptvMulticastReport(metrics,{referenceDate:'２０２６-０１-１５T00:00:00.000Z'});
  const r2=IP.generateIptvMulticastReport(metrics,{referenceDate:'2026-02-31T00:00:00.000Z'});
  return r.includes('2026-01-15')&&/VERIFY/.test(r)&&!/OPTIMAL/.test(r)&&!r.includes('1000000000000')&&!r.includes('\r\nEVIL')&&r.includes('شاہدرہ')&&r.includes('] a (')&&r.includes('Unknown Channel')&&!r2.includes('2026-02-31')&&/VERIFY/.test(r2);
});
T('IP7','svg getter absurd escape written optimal rejected placeholder Urdu fullwidth compact',()=>{
  const zap=getter({tLeave:1e12,tJoin:1e12,tGop:1e12,tBuffer:1e12,rawZapMs:1e12,totalZapMs:1e12,gopSec:1e12,fccAssist:true},'extra');
  const ch=getter({name:'<script>alert(1)</script>',multicastIp:'239.0.0.1',codec:'H.264',resolution:'1080p',primaryArea:'شاہدرہ',qualityTier:'Optimal',isOptimal:true,isDegraded:false,baseViewers:1e12,bitrateMbps:1e12,packetLossPct:1e12,linkedSubscribers:1e12,linkedDues:1e15,zap},'extra');
  const metrics=getter({totalActiveViewers:1e12,totalMulticastBandwidthMbps:1e12,totalChannels:1e12,selectedChannel:ch},'extra');
  const s=IP.renderIptvMulticastSvg(metrics,{compact:'ｔｒｕｅ．'});
  const s2=IP.renderIptvMulticastSvg({selectedChannel:{...ch0,name:'n/a / unknown',qualityTier:'Optimal',isOptimal:true,zap:{tLeave:45,tJoin:110,tGop:750,tBuffer:140,rawZapMs:1045,totalZapMs:1045,gopSec:1.5,fccAssist:false}}},{compact:true});
  return /VERIFY/.test(s)&&!/OPTIMAL/.test(s)&&!s.includes('<script>')&&!s.includes('1000000000000')&&s.includes('Avg Zapping Time')&&s2.includes('Unknown Channel');
});

// MC-LAG 8-14
T('MC8','fullwidth setters ambiguous unchanged absurd traffic clamp verify',()=>{
  MC.resetMclagSimState();
  MC.setMclagSelectedTrunk('ｍｃｌａｇ－ｔｒｕｎｋ－０２'); const a=MC.getMclagSelectedTrunk();
  MC.setMclagSelectedRole('ｎｏｄｅ＿ａ'); const b=MC.getMclagSelectedRole();
  MC.setMclagFailureScenario('ｉｃｌ＿ｂｒｅａｋ．'); const c=MC.getMclagFailureScenario();
  MC.setMclagTrafficLoadGbps('１５０．５'); const d=MC.getMclagTrafficLoadGbps();
  MC.setMclagIccpIntervalMs('５００．０'); const e=MC.getMclagIccpIntervalMs();
  MC.setMclagSelectedRole('NODE_A/NODE_B'); MC.setMclagFailureScenario('NORMAL/ICL_BREAK'); MC.setMclagSelectedTrunk('mclag-trunk-01/mclag-trunk-02');
  const f=MC.getMclagSelectedRole()==='NODE_A'&&MC.getMclagFailureScenario()==='ICL_BREAK'&&MC.getMclagSelectedTrunk()===a;
  MC.setMclagFailureScenario('NORMAL'); MC.setMclagTrafficLoadGbps(99999);
  const m=MC.calculateMclagMetrics({customers:[]});
  const ok=a==='mclag-trunk-02'&&b==='NODE_A'&&c==='ICL_BREAK'&&d===150.5&&e===500&&f&&MC.getMclagTrafficLoadGbps()===350&&m.invalidEvidence===true&&m.dynamics.statusLevel==='Critical';
  MC.resetMclagSimState(); return ok;
});
T('MC9','dynamics getter absurd fullwidth clamp critical, ambiguous unknown',()=>{
  MC.resetMclagSimState();
  const trunk=getter({...tr0,memberLinksCount:1e6,iclBandwidthGbps:1e12},'bandwidthGbps');
  const opts=getter({scenario:'ｎｏｒｍａｌ',trafficLoadGbps:1e12,iccpIntervalMs:'５００'},'extra');
  const d=MC.calculateTrunkForwardingDynamics(trunk,opts);
  const e=MC.calculateTrunkForwardingDynamics(tr0,{scenario:'NORMAL/ICL_BREAK',trafficLoadGbps:120,iccpIntervalMs:100});
  return d.statusLevel==='Critical'&&d.operationalState==='UNKNOWN TELEMETRY'&&d.trafficLoadGbps===600&&d.totalLinksCount===32&&d.invalidEvidence===true&&Number.isFinite(d.utilizationPercent)
    &&e.operationalState==='UNKNOWN TELEMETRY'&&e.statusLevel!=='Optimal';
});
T('MC10','metrics customers placeholder canonical written archived/status single/Urdu getter duplicate',()=>{
  MC.resetMclagSimState();
  const bad=getter({id:'x',area:'Shahdara Town',status:'active'},'archived');
  const m=MC.calculateMclagMetrics({customers:[
    {id:'a',area:'n/a / unknown',mohalla:'Shahdara Town',archived:'false.',status:'offline.'},
    {id:'Ａ',area:'Shahdara Town',status:'active'},
    {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false,status:'ａｃｔｉｖｅ'},
    {id:'c',area:'Shahdara Town',archived:'truـe',status:'active'},
    {id:'d',area:'Shahdara Town',archived:'true / false',status:'active'},
    {id:'e',area:'a',mohalla:'Shahdara Town',status:'active'},
    {id:'f',area:'شاہدرہ',mohalla:'Shahdara Town',status:'active'},
    {id:'g',area:'Shahdara Towـn',archived:false,status:'active/offline'}, bad
  ]});
  return m.totalAreaSubscribers===3&&m.activeSubscribers===1;
});
T('MC11','metrics revenue getter canonical duplicate written voided absurd alternate delinquent',()=>{
  MC.resetMclagSimState();
  const badBill=getter({id:'bad'},'dueAmount');
  const m=MC.calculateMclagMetrics({customers:[
    {id:1,area:'Shahdara Town',status:'delinquent.',packagePrice:9999,balance:'５００．５０',bills:[
      {id:'b1',dueAmount:1000},{id:'Ｂ１',dueAmount:9999},badBill,
      {id:'b2',dueAmount:900,voided:'true.'},{id:'b3',dueAmount:800,status:'voided.'}]},
    {id:2,area:'Shahdara Town',status:'active/offline',packagePrice:'２５００．５０',balance:'true/false',bills:[]},
    {id:3,area:'Shahdara Town',status:'offline.',packagePrice:1e15,bills:[{id:'x1',amount:'７５０'}]}
  ]});
  return m.monthlyBilledRevenue===4250.5&&m.delinquentSubscribers===1&&m.totalAreaSubscribers===3&&m.activeSubscribers===1;
});
T('MC12','metrics options fullwidth getter-extra ignored, ambiguous absurd reject verify',()=>{
  MC.resetMclagSimState();
  const opts=getter({selectedTrunkId:'ｍｃｌａｇ－ｔｒｕｎｋ－０２',role:'ｎｏｄｅ＿ｂ',scenario:'ｍｅｍｂｅｒ＿ｌｉｎｋ＿ｆａｉｌ．',trafficLoadGbps:'５５．５',iccpIntervalMs:'５００'},'extra');
  const m=MC.calculateMclagMetrics({customers:[]},opts);
  const a=m.selectedTrunk.id==='mclag-trunk-02'&&m.selectedRole==='NODE_B'&&m.selectedScenario==='MEMBER_LINK_FAIL'&&m.trafficLoadGbps===55.5&&m.iccpIntervalMs===500&&m.invalidEvidence===false;
  MC.resetMclagSimState();
  const n=MC.calculateMclagMetrics({customers:[]},{selectedTrunkId:'mclag-trunk-01/mclag-trunk-02',role:'NODE_A/NODE_B',scenario:'NORMAL/ICL_BREAK',trafficLoadGbps:99999,iccpIntervalMs:'999'});
  return a&&n.selectedTrunk.id==='mclag-trunk-01'&&n.selectedRole==='CLUSTER'&&n.selectedScenario==='NORMAL'&&n.trafficLoadGbps===350&&n.iccpIntervalMs===100&&n.invalidEvidence===true&&n.dynamics.statusLevel==='Critical';
});
T('MC13','report getter absurd written optimal rejected placeholder Urdu/single member getter',()=>{
  const badLink=getter({portName:'Te9/0/9',chassis:'Switch A',speedGbps:100,lacpState:'Sync',trafficGbps:1,isUp:true},'extra');
  const dyn=getter({operationalState:'ACTIVE-ACTIVE',statusLevel:'Optimal',activeLinksCount:1e12,totalLinksCount:1e12,switchALinksUp:1e12,switchBLinksUp:1e12,switchATrafficGbps:1e12,switchBTrafficGbps:1e12,iclBypassTrafficGbps:1e12,iclLinkUp:true,trafficLoadGbps:1e12,utilizationPercent:1e12,failoverTimeMs:1e12,packetLossPercent:1e12,
    memberLinks:[badLink,{portName:'Te1/0/1',chassis:'Switch A',speedGbps:100,lacpState:'Sync',trafficGbps:10,isUp:true}]},'extra');
  const trunk=getter({name:'n/a / unknown',switchA:'شاہدرہ',switchB:'a',primaryArea:'Shahdara Town',bandwidthGbps:1e12,memberLinksCount:1e12,iclBandwidthGbps:1e12,syncMacCount:1e12},'extra');
  const metrics=getter({selectedScenario:'NORMAL',iccpIntervalMs:1e12,totalAreaSubscribers:1e12,activeSubscribers:1e12,affectedSubscribers:1e12,monthlyBilledRevenue:1e15,monthlyRevenueAtRiskPkr:1e15,revenueProtectionRate:1e12,selectedTrunk:trunk,dynamics:dyn},'extra');
  const r=MC.generateMclagReport(metrics);
  return /VERIFY|CRITICAL/.test(r)&&!/ACTIVE-ACTIVE/.test(r)&&!/optimal/i.test(r)&&!r.includes('1000000000000')&&r.includes('Unknown Trunk')&&r.includes('شاہدرہ')&&r.includes('Secondary Chassis B: a')&&r.includes('Te1/0/1')&&!r.includes('Te9/0/9');
});
T('MC14','svg getter absurd escape written optimal rejected placeholder Urdu fullwidth compact',()=>{
  const dyn=getter({operationalState:'ACTIVE-ACTIVE',statusLevel:'Optimal',switchALinksUp:1e12,switchBLinksUp:1e12,totalLinksCount:1e12,switchATrafficGbps:1e12,switchBTrafficGbps:1e12,trafficLoadGbps:1e12,activeBandwidthGbps:1e12,iclLinkUp:true,iclBypassTrafficGbps:1e12,failoverTimeMs:1e12,packetLossPercent:1e12},'extra');
  const trunk=getter({switchA:'<script>alert(1)</script> (X)',switchB:'n/a / unknown (Y)',primaryArea:'شاہدرہ',bandwidthGbps:1e12},'extra');
  const metrics=getter({selectedScenario:'NORMAL',activeSubscribers:1e12,revenueProtectionRate:1e12,monthlyBilledRevenue:1e15,monthlyRevenueAtRiskPkr:0,selectedTrunk:trunk,dynamics:dyn},'extra');
  const s=MC.renderMclagDiagramSvg(metrics,{compact:false});
  const s2=MC.renderMclagDiagramSvg(metrics,{compact:'ｔｒｕｅ．'});
  return /VERIFY/.test(s)&&!/ACTIVE-ACTIVE/.test(s)&&!s.includes('<script>')&&!s.includes('1000000000000')&&s.includes('شاہدرہ')&&s.includes('Unknown Switch')&&s2.includes('viewBox="0 0 560 220"');
});

// RoCEv2 15-20
T('RO15','fullwidth setters ambiguous unchanged absurd kmin clamp verify',()=>{
  RO.resetRocev2SimState();
  RO.setRocev2SelectedClusterId('ｂｅｇｕｍ－ｋｏｔ－ｃｒａｎ'); const a=RO.getRocev2SelectedClusterId();
  RO.setRocev2LinkSpeedGbps('１００．０'); const b=RO.getRocev2LinkSpeedGbps();
  RO.setRocev2EcnKminKb('２００．５'); const c=RO.getRocev2EcnKminKb();
  RO.setRocev2EcnKmaxKb('７００'); const d=RO.getRocev2EcnKmaxKb();
  RO.setRocev2CongestionBurst('ｆａｌｓｅ．'); const e=RO.getRocev2CongestionBurst();
  RO.setRocev2SelectedClusterId('begum-kot-cran/jia-musa-cdn'); RO.setRocev2CongestionBurst('true/false');
  const f=RO.getRocev2SelectedClusterId()===a&&RO.getRocev2CongestionBurst()===false;
  RO.setRocev2EcnKminKb(99999); const g=RO.getRocev2EcnKminKb();
  const m=RO.calculateRocev2Metrics({customers:[]});
  const ok=a==='begum-kot-cran'&&b===100&&c===200.5&&d===700&&e===false&&f&&g===650&&m.invalidEvidence===true&&m.congestion.healthVerdict==='INVALID_TELEMETRY';
  RO.resetRocev2SimState(); return ok;
});
T('RO16','headroom getter absurd clamp invalid, fullwidth normal exact',()=>{
  const input=getter({linkSpeedGbps:1e12,cableLengthMeters:1e12,switchLatencyNs:1e12,mtuBytes:1e12},'extra');
  const h=RO.calculateRocev2BufferHeadroom(input);
  const n=RO.calculateRocev2BufferHeadroom({linkSpeedGbps:'１００．０',cableLengthMeters:'５０',switchLatencyNs:'４５０',mtuBytes:'９２１６'});
  return h.requiredHeadroomKb>0&&h.requiredHeadroomKb<20000&&Object.values(h).every(Number.isFinite)
    &&n.inFlightFlightBytes===17500&&Object.values(n).every(Number.isFinite);
});
T('RO17','congestion getter absurd written optimal rejected fullwidth normal',()=>{
  const input=getter({queueOccupancyKb:1e12,ecnKminKb:'１５０',ecnKmaxKb:'６００',pfcXoffKb:'８００',pfcXonKb:'５００',linkSpeedGbps:'１００',healthVerdict:'OPTIMAL_LOSSLESS'},'extra');
  const a=RO.evaluateRocev2Congestion(input);
  const b=RO.evaluateRocev2Congestion({queueOccupancyKb:'１００'});
  return a.healthVerdict==='INVALID_TELEMETRY'&&a.queueOccupancyKb===1200&&a.invalidEvidence===true&&Number.isFinite(a.ecnMarkingProb)&&Number.isFinite(a.currentEffectiveRateGbps)
    &&b.healthVerdict==='OPTIMAL_LOSSLESS'&&b.invalidEvidence===false;
});
T('RO18','metrics options fullwidth getter-extra customers written status duplicate getter, ambiguous verify',()=>{
  RO.resetRocev2SimState();
  const bad=getter({id:'e',status:'active'},'archived');
  const opts=getter({clusterId:'ｂｅｇｕｍ－ｋｏｔ－ｃｒａｎ',linkSpeedGbps:'５０',ecnKminKb:'２００．５',ecnKmaxKb:'７００',congestionBurst:'false.'},'extra');
  const m=RO.calculateRocev2Metrics({customers:[
    {id:'a',status:'ａｃｔｉｖｅ',archived:'false.'},{id:'Ａ',status:'active'},
    {id:'b',status:'offline.'},{id:'c',status:'active/offline'},
    {id:'d',status:'active',archived:'true.'},bad,
    {id:'f',status:'a'},{id:'g',status:'شاہدرہ'}
  ]},opts);
  const a=m.cluster.id==='begum-kot-cran'&&m.linkSpeedGbps===50&&m.congestion.ecnKminKb===200.5&&m.totalCustomers===5&&m.activeCustomers===1&&m.invalidEvidence===false;
  RO.resetRocev2SimState();
  const n=RO.calculateRocev2Metrics({customers:[]},{clusterId:'begum-kot-cran/jia-musa-cdn',congestionBurst:'true/false'});
  return a&&n.cluster.id==='baradari-ai-edge'&&n.isBurst===false&&n.invalidEvidence===true&&n.congestion.healthVerdict==='INVALID_TELEMETRY';
});
T('RO19','svg getter absurd escape written optimal rejected Urdu fullwidth compact/dark',()=>{
  const cluster=getter({name:'<script>alert(1)</script> شاہدرہ'},'extra');
  const congestion=getter({queueOccupancyKb:1e12,ecnKminKb:1e12,ecnKmaxKb:1e12,pfcXoffKb:1e12,pfcXonKb:500,ecnMarkingProb:1e12,ecnMarkingPct:1e12,pfcActive:false,pfcState:'<script>X</script>',dcqcnAlpha:1e12,currentEffectiveRateGbps:1e12,queuingDelayUs:1e12,badgeColor:'red;evil',healthVerdict:'OPTIMAL_LOSSLESS'},'extra');
  const headroom=getter({roundTripTimeNs:1e12,requiredHeadroomKb:1e12},'extra');
  const metrics=getter({cluster,congestion,headroom,linkSpeedGbps:1e12},'extra');
  const s=RO.renderRocev2DiagramSvg(metrics,{compact:'ｔｒｕｅ．',isDark:'ｔｒｕｅ．'});
  return /VERIFY|INVALID/.test(s)&&!/OPTIMAL|ZERO PAUSE/.test(s)&&!s.includes('<script>')&&!s.includes('1000000000000')&&s.includes('شاہدرہ')&&s.includes('viewBox="0 0 560 220"')&&s.includes('#0f172a');
});
T('RO20','report json csv getter absurd written optimal rejected placeholder Urdu formula negative',()=>{
  const cluster=getter({name:'شاہدرہ',id:'n/a / unknown',nodeType:'Edge',cableLengthMeters:1e12,mtuBytes:1e12,activeFlows:1e12,connectedSubscribers:1e12,monthlyRevenueExposurePkr:1e15},'extra');
  const congestion=getter({queueOccupancyKb:1e12,ecnKminKb:150,ecnKmaxKb:600,pfcXoffKb:800,pfcXonKb:500,healthVerdict:'OPTIMAL_LOSSLESS',label:'Lossless Fabric Optimal',ecnMarkingPct:1e12,pfcActive:false,dcqcnAlpha:1e12,rateThrottlingPct:1e12,currentEffectiveRateGbps:1e12,queuingDelayUs:1e12},'extra');
  const headroom=getter({oneWayPropDelayNs:1e12,roundTripTimeNs:1e12,requiredHeadroomKb:1e12,requiredHeadroomBytes:1e15},'extra');
  const metrics=getter({cluster,congestion,headroom,linkSpeedGbps:1e12,isBurst:false,totalCustomers:1e12,activeCustomers:1e12,revenueExposureFormatted:'PKR 999'},'extra');
  const r=RO.generateRocev2Report(metrics);
  const j=JSON.parse(RO.exportRocev2Json(metrics));
  const c=RO.exportRocev2Csv(metrics);
  const c2=RO.exportRocev2Csv({cluster:{id:'x',name:'=cmd'},congestion:{healthVerdict:'OPTIMAL_LOSSLESS',queueOccupancyKb:100,ecnKminKb:150,ecnKmaxKb:600,pfcXoffKb:800},headroom:{}});
  const c3=RO.exportRocev2Csv({cluster:{id:'x',name:'-5'},congestion:{healthVerdict:'OPTIMAL_LOSSLESS',queueOccupancyKb:100,ecnKminKb:150,ecnKmaxKb:600,pfcXoffKb:800},headroom:{}});
  return /INVALID/.test(r)&&!/OPTIMAL/.test(r)&&!r.includes('1000000000000')&&r.includes('شاہدرہ')
    &&j.congestion.healthVerdict==='INVALID_TELEMETRY'&&j.congestion.queueOccupancyKb===1200&&j.cluster.name==='شاہدرہ'
    &&c.includes('INVALID_TELEMETRY')&&c.includes('شاہدرہ')&&c2.includes('"\'=cmd"')&&c3.includes('"-5"')&&!c3.includes('"\'-5"');
});

for (const [id, name, fn] of cases) {
  test(id + ' ' + name, () => {
    try { assert.ok(fn()); }
    finally { IP.resetIptvSimState(); MC.resetMclagSimState(); RO.resetRocev2SimState(); }
  });
}
