// Installation Kerr/Y.1731/microwave re-audit pins: fullwidth, tatweel
// canonical key, compound placeholder, getter, absurd-value guards.
// Pattern-fake only; stored shape/money/schema/counters untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as k from '../dashboard-kerr.js';
import * as y from '../dashboard-y1731-oam.js';
import * as m from '../dashboard-microwave.js';
const fin = o => Object.values(o||{}).every(v=>typeof v!=='number'||Number.isFinite(v));
const cases=[]; const T=(id,name,fn)=>cases.push([id,name,fn]);
const getter=(obj,key)=>{Object.defineProperty(obj,key,{get(){throw new Error('getter')}});return obj;};

// Kerr 1-7
T('K1','fullwidth setters, ambiguous fiber rejected',()=>{
 k.resetKerrSimState();
 k.setKerrSelectedLink('ｋｅｒｒ－ｌｉｎｋ－ｂａｒａｄａｒｉ－ｍｅｔｒｏ');
 const link=k.getKerrSelectedLink();
 k.setKerrSelectedFiberType('ｎｚｄｓｆ＿ｇ６５５');
 k.setKerrLaunchPowerDbm('３．５'); k.setKerrChannelCount('１６'); k.setKerrGridSpacingGhz('５０');
 const ok=link==='kerr-link-baradari-metro'&&k.getKerrSelectedFiberType()==='NZDSF_G655'&&k.getKerrLaunchPowerDbm()===3.5&&k.getKerrChannelCount()===16&&k.getKerrGridSpacingGhz()===50;
 k.setKerrSelectedFiberType('SSMF_G652D / NZDSF_G655');
 const amb=k.getKerrSelectedFiberType()==='NZDSF_G655';
 k.resetKerrSimState(); return ok&&amb;
});
T('K2','dynamics fullwidth, ambiguous fiber invalid critical',()=>{
 const d=k.calculateKerrDynamics({lengthKm:'２８．５',launchPowerDbm:'３',channels:'１６',gridGhz:'１００',fiberKey:'ｓｓｍｆ＿ｇ６５２ｄ'});
 const amb=k.calculateKerrDynamics({fiberKey:'SSMF_G652D / NZDSF_G655'});
 return d.lengthKm===28.5&&d.launchPowerDbm===3&&d.channels===16&&d.gridGhz===100&&d.fiberKey==='SSMF_G652D'&&d.invalid===false
  &&amb.invalid===true&&amb.status==='Critical'&&fin(d)&&fin(amb);
});
T('K3','getter params/options/customer/bill isolation, canonical duplicate once',()=>{
 const d=k.calculateKerrDynamics(getter({lengthKm:28.5},'launchPowerDbm'));
 const badCust=getter({id:'x',area:'Ravi Siphon',serviceStatus:'active'},'archived');
 const badBill=getter({id:'bb'},'dueAmount');
 const r=k.calculateKerrMetrics({customers:[badCust,
  {id:'f1',area:'Ravi Siphon',serviceStatus:'active',bills:[badBill,{id:'Ｂ１',dueAmount:9999},{id:'b1',dueAmount:1000}]},
  {id:'Ｆ１',area:'Ravi Siphon',serviceStatus:'active',bills:[{id:'b9',dueAmount:9000}]}
 ]},getter({},'linkId'));
 return d.invalid===true&&d.status==='Critical'&&r.totalLinkedSubscribers===1&&r.activeLinkedSubscribers===1&&r.monthlyRecurringRevenuePkr===1000&&r.dynamics.status==='Critical';
});
T('K4','metrics placeholder fallback canonical written flag/status voided money',()=>{
 const r=k.calculateKerrMetrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Ravi Siphon',archived:'false.',serviceStatus:'active.',bills:[{id:'b1',dueAmount:'２５００．５'}]},
  {id:'b',area:'Ｒａｖｉ　Ｓｉｐｈｏｎ',archived:false,serviceStatus:'offline.',bills:[{id:'b2',dueAmount:1000}]},
  {id:'c',area:'Ravi Siphon',archived:'truـe',serviceStatus:'active',bills:[{id:'b3',dueAmount:9000}]},
  {id:'d',area:'Ravi Siphon',archived:false,serviceStatus:'active / offline',bills:[{id:'b4',dueAmount:500}]},
  {id:'e',area:'a',mohalla:'Ravi Siphon',archived:false,serviceStatus:'active',bills:[{id:'b5',dueAmount:9000}]},
  {id:'f',area:'Ravi Siphon',archived:false,serviceStatus:'active',bills:[{id:'b6',dueAmount:700,status:'voided.'},{id:'b7',dueAmount:300}]}
 ]},{});
 return r.totalLinkedSubscribers===4&&r.activeLinkedSubscribers===2&&r.monthlyRecurringRevenuePkr===2800.5;
});
T('K5','absurd clamp display, verdict critical invalid',()=>{
 const d=k.calculateKerrDynamics({lengthKm:1e12,launchPowerDbm:1e12,channels:1e12,gridGhz:1e12});
 return d.invalid===true&&d.status==='Critical'&&d.lengthKm<=200&&d.launchPowerDbm<=30&&d.channels<=48&&d.gridGhz===100&&fin(d);
});
T('K6','report getter absurd written-optimal rejected',()=>{
 const metrics={link:{id:'x',name:'Node\r\nEVIL',lengthKm:1e12,operationalRole:'r',equipmentType:'e',primaryArea:'Ravi Siphon'},
  allAffectedAreas:['Ravi Siphon','n/a / unknown','a','شاہدرہ'],
  dynamics:getter({status:'Optimal',statusReason:'fine',fiber:{name:'F',effectiveAreaUm2:1e12,attenuationDbPerKm:1e9,chromaticDispersionPsNmKm:1e9},
   alphaNp:1e9,leffKm:1e12,lengthKm:1e12,channels:1e12,gridGhz:100,launchPowerDbm:1e12,powerW:1e12,totalPowerDbm:1e12,totalPowerW:1e12,
   phiSpmRad:5,spmThresholdDbm:1e12,spmThresholdMarginDb:1e12,phiXpmRad:1e12,etaFwm:1e12,totalFwmProducts:1e12,fwmCrosstalkDbc:-10,
   totalNonlinearPhaseRad:1e12,osnrPenaltyDb:5,gammaKm:1e12},'extra'),
  activeLinkedSubscribers:1e12,totalLinkedSubscribers:1e12,monthlyRecurringRevenuePkr:1e15,revenueAtRiskPkr:1e15};
 const r=k.generateKerrReport(metrics);
 return r.includes('CRITICAL')&&!r.includes('1000000000000')&&!r.includes('\r\nEVIL')&&!r.includes('NaN')&&r.includes('شاہدرہ');
});
T('K7','SVG getter absurd escape derived status',()=>{
 const metrics={link:{name:'<script>x</script>'},
  dynamics:getter({status:'Optimal',phiSpmRad:1e12,phiXpmRad:1e12,fwmCrosstalkDbc:-10,osnrPenaltyDb:5,spmThresholdDbm:1e12,spmThresholdMarginDb:1e12,launchPowerDbm:1e12,channels:1e12,gridGhz:100,fiber:{name:'<b>F</b>'}},'extra')};
 const s=k.renderKerrDiagramSvg(metrics,getter({},'compact'));
 return !s.includes('<script>')&&!s.includes('1000000000000')&&s.includes('CRITICAL')&&s.includes('kerr-diagram-svg');
});

// Y1731 8-14
T('Y8','dynamics fullwidth enums/numbers, ambiguous SLA invalid',()=>{
 const s0=y.SHAHDARA_Y1731_SERVICES[0];
 const d=y.calculateY1731Dynamics({...s0,spanLengthKm:'８．４',intermediateMips:'２',slaProfileKey:'ｈｉｇｈ＿ｃｒｉｔｉｃａｌ',ccmIntervalKey:'ｆａｓｔ＿３＿３ｍｓ',monthlyRevenuePkr:'４２００００',subscribersCount:'８５'},
  {injectedQueueDelayMs:'０．４５',injectedLossPct:'０．０００１'});
 const amb=y.calculateY1731Dynamics({...s0,slaProfileKey:'HIGH_CRITICAL / MEDIUM_BUSINESS'});
 return d.spanLengthKm===8.4&&d.intermediateMips===2&&d.slaProfile.id==='high'&&d.ccmInterval.id==='3.3ms'&&d.monthlyRevenuePkr===420000&&d.subscribersCount===85&&d.invalid===false
  &&amb.invalid===true&&amb.slaVerdict!=='SLA_COMPLIANT_OPTIMAL'&&fin(d);
});
T('Y9','getter service/options/customer isolation, canonical service/duplicate',()=>{
 const s0=y.SHAHDARA_Y1731_SERVICES[0];
 const d=y.calculateY1731Dynamics(getter({...s0},'spanLengthKm'),getter({},'injectedLossPct'));
 const badCust=getter({id:'x',area:'Shahdara Town'},'archived');
 const r=y.calculateY1731Metrics({customers:[badCust,{id:'f1',area:'Shahdara Town'},{id:'Ｆ１',area:'Shahdara Town'}]},
  {serviceId:'ｎｂｐ－ｂａｎｋ－ｃｏｒｅ－ｏａｍ'});
 return d.invalid===true&&d.slaVerdict!=='SLA_COMPLIANT_OPTIMAL'&&r.service.id==='nbp-bank-core-oam'&&r.actualCustomersInArea===1;
});
T('Y10','metrics placeholder fallback canonical written archived, single kept out',()=>{
 const r=y.calculateY1731Metrics({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Baradari',archived:'false.'},
  {id:'b',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',archived:false},
  {id:'c',area:'Shahdara Town',archived:'truـe'},
  {id:'d',area:'a',mohalla:'Shahdara Town',archived:false},
  {id:'e',area:'شاہدرہ',archived:false}
 ]},{});
 return r.actualCustomersInArea===2;
});
T('Y11','absurd clamp display, verdict breach invalid',()=>{
 const s0=y.SHAHDARA_Y1731_SERVICES[0];
 const d=y.calculateY1731Dynamics({...s0,spanLengthKm:1e12,intermediateMips:1e12,monthlyRevenuePkr:1e15,subscribersCount:1e12},
  {injectedQueueDelayMs:1e12,injectedLossPct:1e12});
 return d.invalid===true&&d.spanLengthKm<=1000&&d.intermediateMips<=100&&d.monthlyRevenuePkr<=100000000&&d.subscribersCount<=1000000
  &&d.flrPct===100&&d.availabilityState==='UNAVAILABLE'&&d.slaVerdict==='SLA_BREACH_OUTAGE'&&fin(d)&&fin(d.propagationDelay);
});
T('Y12','report getter absurd written-compliant rejected',()=>{
 const s0=y.SHAHDARA_Y1731_SERVICES[0];
 const dyn=getter({service:{...s0,name:'Node\r\nEVIL',spanLengthKm:1e12,monthlyRevenuePkr:1e15,committedThroughputMbps:1e12,intermediateMips:1e12,secondaryAreas:['n/a / unknown','a','شاہدرہ']},
  slaProfile:{maxDelayMs:4,maxDelayVariationMs:1,maxFlrPct:0.001,minAvailabilityPct:99.99},
  propagationDelay:{oneWayUs:1e12,hopsTransitDelayUs:1e12,queueDelayUs:1e12},
  ccmInterval:{label:'3.33 ms'},twoWayDelayMs:1e12,twoWayDelayUs:1e12,oneWayDelayMs:1e9,oneWayDelayUs:1e12,delayCompliant:true,delayMarginMs:1e12,
  meanJitterMs:1e12,meanJitterUs:1e12,peakJitter99thMs:1e12,peakJitter99thUs:1e12,jitterCompliant:true,
  sentFramesCount:1e12,receivedFramesCount:1e12,lostFramesCount:1e12,flrPct:90,flrCompliant:true,
  availabilityState:'AVAILABLE',slaVerdict:'SLA_COMPLIANT_OPTIMAL',slaVerdictLabel:'Full SLA Compliance',
  penaltyCreditPct:0,penaltyPkr:0,subscribersCount:1e12},'extra');
 const r=y.generateY1731Report({dynamics:dyn});
 return (r.includes('SLA_BREACH_OUTAGE')||r.includes('CRITICAL'))&&!r.includes('1000000000000')&&!r.includes('\r\nEVIL')&&!r.includes('NaN')&&r.includes('شاہدرہ');
});
T('Y13','JSON/CSV getter absurd written-compliant rejected, formula safe',()=>{
 const s0=y.SHAHDARA_Y1731_SERVICES[0];
 const dyn=getter({service:{...s0,id:'=cmd',name:'"x",\r\n=evil',primaryArea:'+area',spanLengthKm:1e12},
  slaProfile:{id:'high'},ccmInterval:{id:'3.3ms'},twoWayDelayMs:1e12,oneWayDelayMs:1e9,peakJitter99thMs:1e12,flrPct:90,
  availabilityState:'AVAILABLE',slaVerdict:'SLA_COMPLIANT_OPTIMAL',delayCompliant:true,jitterCompliant:true,flrCompliant:true,delayMarginMs:1e12,
  penaltyCreditPct:0,penaltyPkr:1e15,monthlyRevenuePkr:1e15},'extra');
 const j=JSON.parse(y.exportY1731Json({dynamics:dyn}));
 const csv=y.exportY1731Csv({dynamics:dyn});
 return j.performance.slaVerdict!=='SLA_COMPLIANT_OPTIMAL'&&j.performance.flrPct<=100&&j.performance.oneWayDelayMs<=100000&&j.exposure.penaltyPkr<=100000000
  &&csv.includes("'=cmd")&&!csv.includes('\r\n=evil')&&!csv.includes('1000000000000');
});
T('Y14','SVG getter absurd escape derived state, mips clamped',()=>{
 const s0=y.SHAHDARA_Y1731_SERVICES[0];
 const dyn=getter({service:{...s0,name:'<script>x</script>',spanLengthKm:1e12,monthlyRevenuePkr:1e15,intermediateMips:1e12,
   sourceMep:{id:'<script>a</script>',domain:'<b>d</b>'},targetMep:{id:'<i>b</i>'}},
  slaProfile:{id:'high',maxDelayMs:4},timestamps:{t1Us:1e15,t2Us:1e15,t3Us:1e15,t4Us:1e15},
  oneWayDelayMs:1e9,twoWayDelayMs:1e12,peakJitter99thMs:1e12,flrPct:90,delayMarginMs:1e12,
  availabilityState:'AVAILABLE',availabilityColor:'red" onload="x',slaVerdictLabel:'Full SLA Compliance',slaVerdictColor:'#10b981',
  ccmInterval:{label:'<script>c</script>'},propagationDelay:{oneWayUs:1e12,hopsTransitDelayUs:1e12,queueDelayUs:1e12},
  twoWayDelayUs:1e12,oneWayDelayUs:1e12,peakJitter99thUs:1e12,lostFramesCount:1e12,penaltyCreditPct:0,penaltyPkr:1e15,subscribersCount:1e12,
  delayCompliant:true,flrCompliant:true},'extra');
 const s=y.renderY1731DiagramSvg(dyn,getter({width:1e12,height:1e12},'isDarkMode'));
 return !s.includes('<script>')&&!s.includes('onload=')&&!s.includes('1000000000')&&(s.includes('UNAVAILABLE')||s.includes('BREACH')||s.includes('CRITICAL'));
});

// Microwave 15-20
T('M15','fullwidth setters, written default',()=>{
 m.setMicrowaveSelectedLink('ｓｔａｔｉｏｎ－ｔｏ－ｓａｅｅｄ－ｐａｒｋ');
 const link=m.getMicrowaveSelectedLink();
 m.setMicrowaveRainRate('２５'); m.setMicrowaveFrequencyOverride('５．８');
 const ok=link==='station-to-saeed-park'&&m.getMicrowaveRainRate()===25&&m.getMicrowaveFrequencyOverride()===5.8;
 m.setMicrowaveFrequencyOverride('ｄｅｆａｕｌｔ．');
 const ok2=m.getMicrowaveFrequencyOverride()===null;
 m.setMicrowaveSelectedLink('station-to-vandala'); m.setMicrowaveRainRate(15); m.setMicrowaveFrequencyOverride(null);
 return ok&&ok2;
});
T('M16','budget fullwidth options, ambiguous link invalid not optimal',()=>{
 const r=m.calculateMicrowaveLinkBudget({customers:[]},{linkId:'ｓｔａｔｉｏｎ－ｔｏ－ｖａｎｄａｌａ',rainRate:'２５',frequencyGhz:'２４'});
 const amb=m.calculateMicrowaveLinkBudget({customers:[]},{linkId:'station-to-vandala / station-to-saeed-park',rainRate:0});
 return r.link.id==='station-to-vandala'&&r.inputs.rainRateMmH===25&&r.inputs.carrierFreqGhz===24&&r.invalid===false
  &&amb.invalid===true&&amb.risk.statusTier!=='optimal'&&fin(r.budget);
});
T('M17','getter state/options/customer isolation, canonical duplicate',()=>{
 const badCust=getter({id:'x',area:'Vandala Road',serviceStatus:'active',monthlyRate:9000},'archived');
 const r=m.calculateMicrowaveLinkBudget({customers:[badCust,
  {id:'f1',area:'Vandala Road',serviceStatus:'active',monthlyRate:1000},
  {id:'Ｆ１',area:'Vandala Road',serviceStatus:'active',monthlyRate:9000}]},
  getter({linkId:'station-to-vandala',rainRate:0},'frequencyGhz'));
 const r2=m.calculateMicrowaveLinkBudget(getter({},'customers'),{linkId:'station-to-vandala',rainRate:0});
 return r.ledger.totalAreaCustomers===1&&r.ledger.totalMonthlyBilledPkr===1000&&r.invalid===true&&r.risk.statusTier!=='optimal'
  &&r2.ledger.totalAreaCustomers===0;
});
T('M18','ledger placeholder fallback canonical written status/flag money absurd',()=>{
 const r=m.calculateMicrowaveLinkBudget({customers:[
  {id:'a',area:'n/a / unknown',mohalla:'Vandala Road',archived:'false.',serviceStatus:'active.',monthlyRate:'２５００．５'},
  {id:'b',area:'Ｖａｎｄａｌａ　Ｒｏａｄ',archived:false,serviceStatus:'offline.',monthlyRate:1000},
  {id:'c',area:'Vandala Road',archived:'truـe',serviceStatus:'active',monthlyRate:9000},
  {id:'d',area:'Vandala Road',archived:false,serviceStatus:'active / offline',monthlyRate:500},
  {id:'e',area:'a',mohalla:'Vandala Road',archived:false,serviceStatus:'active',monthlyRate:9000},
  {id:'f',area:'Vandala Road',archived:false,serviceStatus:'active',monthlyRate:1e15}
 ]},{linkId:'station-to-vandala',rainRate:0});
 return r.ledger.totalAreaCustomers===4&&r.ledger.activeSubscribers===2&&r.ledger.offlineSubscribers===1&&r.ledger.totalMonthlyBilledPkr===4000.5;
});
T('M19','absurd rain/freq clamp, verdict not optimal invalid',()=>{
 const r=m.calculateMicrowaveLinkBudget({customers:[]},{linkId:'station-to-vandala',rainRate:1e12,frequencyGhz:1e12});
 return r.invalid===true&&r.inputs.rainRateMmH<=150&&r.inputs.carrierFreqGhz<=100&&r.risk.statusTier!=='optimal'&&fin(r.budget);
});
T('M20','report/SVG getter absurd written-optimal rejected, invalid date safe',()=>{
 const fleet=[getter({name:'Route\r\nEVIL',distanceKm:1e12,frequencyGhz:1e12,clearSkyRslDbm:1e12,actualRslDbm:-1e12,rainAttenuationDb:1e12,fadeMarginDb:-50,statusTier:'optimal'},'extra')];
 const data={link:{name:'<script>x</script>\r\nEVIL',primaryArea:'Vandala Road',aliasAreas:['n/a / unknown','a','شاہدرہ'],distanceKm:1e12,towerHeightTxM:1e12,towerHeightRxM:1e12,txPowerDbm:1e12,txAntennaGainDbi:1e12,rxAntennaGainDbi:1e12,cableLossDb:1e12,sensitivityThresholdDbm:-71,failoverThresholdDbm:-84,nominalThroughputMbps:1e12},
  inputs:{rainRateMmH:1e12},
  budget:getter({carrierFreqGhz:1e12,fsplDb:1e12,gasLossDb:1e12,specificRainAttenuationDbKm:1e12,totalRainAttenuationDb:1e12,clearSkyRslDbm:1e12,actualRslDbm:-120,clearSkyFadeMarginDb:1e12,actualFadeMarginDb:-50,midFresnelRadiusMeters:1e12,modulationScheme:'256-QAM',modulationEfficiencyPercent:100,effectiveThroughputMbps:1e12},'extra'),
  risk:{statusTier:'optimal',statusLabel:'FULL CAPACITY (EXCELLENT)',diagnosticNotes:'fine'},
  ledger:{totalAreaCustomers:1e12,activeSubscribers:1e12,offlineSubscribers:0,totalMonthlyBilledPkr:1e15,revenueAtRiskPkr:1e15},
  fleetSummary:fleet};
 const rep=m.generateMicrowaveBriefingReport(data,new Date('not-a-date'));
 const svg=m.renderMicrowaveLinkSvg(data);
 return rep.includes('CRITICAL')&&!rep.includes('1000000000000')&&!rep.includes('\r\nEVIL')&&!rep.includes('NaN')&&rep.includes('شاہدرہ')
  &&!svg.includes('<script>')&&!svg.includes('1000000000')&&svg.includes('CRITICAL');
});

for (const [id, name, fn] of cases) {
  test(id + ' ' + name, () => {
    try { assert.equal(!!fn(), true); }
    finally {
      try { k.resetKerrSimState(); m.setMicrowaveSelectedLink('station-to-vandala'); m.setMicrowaveRainRate(15); m.setMicrowaveFrequencyOverride(null); } catch {}
    }
  });
}
