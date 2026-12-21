// Installation PMD/polarization/OSC JS re-audit batch: fullwidth, tatweel
// canonical key, compound-placeholder, getter, absurd-value guards (20 fixes).
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../dashboard-pmd.js';
import * as Q from '../dashboard-polarization-eq.js';
import * as O from '../dashboard-osc.js';
const eq=(a,b)=>a===b;
const getter=(obj,key)=>Object.defineProperty(obj,key,{enumerable:true,get(){throw new Error('getter');}});
const cases=[
// PMD 1-7
['P1 fullwidth coeff/bitrate/env/strain dynamics',()=>{
 const d=P.calculatePmdDynamics({...P.SHAHDARA_PMD_SPANS[0],lengthKm:'４２',pmdCoeffPsPerSqrtKm:'０．０６'},'１０Ｇ＿ＮＲＺ','ＱＵＩＥＴ＿ＤＵＣＴ','０．０');
 return eq(d.status,'Optimal')&&d.meanDgdPs>0.3&&d.meanDgdPs<0.5;}],
['P2 written archived/status, false. live, ambiguous neither',()=>{
 const m=P.calculatePmdMetrics({customers:[
  {id:'f1',area:'Shahdara Town',archived:'true.',serviceStatus:'active',bills:[]},
  {id:'f2',area:'Shahdara Town',archived:'ｆａｌｓｅ．',serviceStatus:'ａｃｔｉｖｅ',bills:[]},
  {id:'f3',area:'Shahdara Town',serviceStatus:'archـived',bills:[]},
  {id:'f4',area:'Shahdara Town',serviceStatus:'active / offline',bills:[]},
  {id:'f5',area:'Shahdara Town',serviceStatus:'offـline.',bills:[]}]},{spanId:'pmd-span-01',strainPct:0});
 const s=m.subscriberCorrelation; return eq(s.totalSubscribers,3)&&eq(s.activeSubscribers,1)&&eq(s.offlineSubscribers,1);}],
['P3 compound placeholder fallback, canonical area, Urdu/single no match',()=>{
 const m=P.calculatePmdMetrics({customers:[
  {id:'f1',area:'unknown / none',mohalla:'Shahdara Town',serviceStatus:'active',bills:[]},
  {id:'f2',area:'a',serviceStatus:'active',bills:[]},
  {id:'f3',area:'شاہدرہ',mohalla:'Shahdara Town',serviceStatus:'active',bills:[]},
  {id:'f4',area:'n',serviceStatus:'active',bills:[]},
  {id:'f5',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ．',serviceStatus:'active',bills:[]}]},{spanId:'pmd-span-01',strainPct:0});
 return eq(m.subscriberCorrelation.totalSubscribers,2);}],
['P4 getter customer/bill/span isolation',()=>{
 const bad=getter({id:'bad',serviceStatus:'active',bills:[]},'area');
 const badBill=getter({id:'bb',payments:[]},'dueAmount');
 const m=P.calculatePmdMetrics({customers:[bad,{id:'f1',area:'Shahdara Town',serviceStatus:'active',bills:[badBill,{id:'b1',dueAmount:2500,payments:[]}]}]},{spanId:'pmd-span-01',strainPct:0});
 const badSpan=getter({pmdCoeffPsPerSqrtKm:0.06},'lengthKm');
 const d=P.calculatePmdDynamics(badSpan,'10G_NRZ','QUIET_DUCT',0);
 return eq(m.subscriberCorrelation.totalSubscribers,1)&&eq(m.subscriberCorrelation.sectorMonthlyRevenue,2500)&&eq(d.status,'Critical');}],
['P5 absurd length/coeff/strain clamp, verdict critical',()=>{
 const d=P.calculatePmdDynamics({lengthKm:999999,pmdCoeffPsPerSqrtKm:999},'10G_NRZ','QUIET_DUCT',999999);
 return eq(d.status,'Critical')&&d.meanDgdPs<=100&&d.peakDgdPs<=320&&d.effectivePmdCoeff<=5&&!JSON.stringify(d).includes('999999');}],
['P6 fullwidth/tatweel duplicate id/bill/payment + money/voided, stored shape',()=>{
 const c1={id:'f1',area:'Shahdara Town',serviceStatus:'active',bills:[{id:'b1',dueAmount:'６，０００',payments:[{id:'p1',amount:'２，０００',voided:'false.'},{id:'Ｐ１',amount:2000}]},{id:'Ｂ１',dueAmount:6000,payments:[]},{id:'b2',dueAmount:9000,voided:'true.',payments:[]}]};
 const m=P.calculatePmdMetrics({customers:[c1,{id:'Ｆ１',area:'Shahdara Town',serviceStatus:'active',bills:[]},{id:'fـ1',area:'Shahdara Town',serviceStatus:'active',bills:[]}]},{spanId:'pmd-span-01',strainPct:0});
 const s=m.subscriberCorrelation; return eq(s.totalSubscribers,1)&&eq(s.sectorMonthlyRevenue,6000)&&eq(s.sectorTotalDues,4000)&&eq(c1.id,'f1');}],
['P7 fullwidth setters/options + absurd report clamp',()=>{
 P.resetPmdSimState(); P.setPmdSelectedSpan('ｐｍｄ－ｓｐａｎ－０２'); P.setPmdSelectedBitrate('１００Ｇ＿ＤＰ＿ＱＰＳＫ'); P.setPmdSelectedEnv('ＱＵＩＥＴ＿ＤＵＣＴ'); P.setPmdInducedStrainPct('２５．０');
 const a=P.getPmdSelectedSpan(),b=P.getPmdSelectedBitrate(),c=P.getPmdSelectedEnv(),d=P.getPmdInducedStrainPct(); P.resetPmdSimState();
 const m=P.calculatePmdMetrics({customers:[]},{spanId:'ＰＭＤ－ＳＰＡＮ－０１',bitrate:'１０Ｇ＿ＮＲＺ',envCondition:'ＱＵＩＥＴ＿ＤＵＣＴ',strainPct:'０'});
 const rep=P.generatePmdReport({span:P.SHAHDARA_PMD_SPANS[0],dynamics:{status:'ｏｐｔｉｍａｌ',meanDgdPs:999999,peakDgdPs:999999,osnrPenaltyDb:999999}});
 return eq(a,'pmd-span-02')&&eq(b,'100G_DP_QPSK')&&eq(c,'QUIET_DUCT')&&eq(d,25)&&eq(m.span.id,'pmd-span-01')&&eq(m.dynamics.status,'Optimal')&&!rep.includes('999999')&&rep.includes('CRITICAL');}],
// Polarization 8-14
['Q1 fullwidth pdl/dgd/mod/eq/speed/vibration dynamics',()=>{
 const d=Q.calculateDspEqualizerDynamics({...Q.SHAHDARA_COHERENT_SPANS[0],nominalPdlDb:'０．９',nominalDgdPs:'６．２'},'ＤＰ＿１６ＱＡＭ＿４００Ｇ','ＤＤ＿ＬＭＳ','８．５','ｆａｌｓｅ．');
 return eq(d.status,'Optimal')&&eq(d.stokes.effectiveSpeedKradS,8.5)&&d.stokes.dopPercent>=90;}],
['Q2 written archived/status, false. live, ambiguous neither',()=>{
 const m=Q.calculatePolarizationMetrics({customers:[
  {id:'f1',area:'Baradari Road',archived:'true.',serviceStatus:'active',bills:[]},
  {id:'f2',area:'Baradari Road',archived:'ｆａｌｓｅ．',serviceStatus:'ａｃｔｉｖｅ',bills:[]},
  {id:'f3',area:'Baradari Road',serviceStatus:'archـived',bills:[]},
  {id:'f4',area:'Baradari Road',serviceStatus:'active / offline',bills:[]},
  {id:'f5',area:'Baradari Road',serviceStatus:'offـline.',bills:[]}]},{spanId:'span-01-baradari',sopSpeedKradS:8,isVibrationSurgeActive:false});
 const s=m.subscriberCorrelation; return eq(s.totalSubscribers,3)&&eq(s.activeSubscribers,1)&&eq(s.offlineSubscribers,1);}],
['Q3 compound placeholder fallback, canonical area, Urdu/single no match',()=>{
 const m=Q.calculatePolarizationMetrics({customers:[
  {id:'f1',area:'n/a - tbd',mohalla:'Baradari Road',serviceStatus:'active',bills:[]},
  {id:'f2',area:'a',serviceStatus:'active',bills:[]},
  {id:'f3',area:'شاہدرہ',mohalla:'Baradari Road',serviceStatus:'active',bills:[]},
  {id:'f4',area:'n',serviceStatus:'active',bills:[]},
  {id:'f5',area:'Ｂａｒａｄａｒｉ　Ｒｏａｄ．',serviceStatus:'active',bills:[]}]},{spanId:'span-01-baradari',sopSpeedKradS:8,isVibrationSurgeActive:false});
 return eq(m.subscriberCorrelation.totalSubscribers,2);}],
['Q4 getter customer/bill/span isolation',()=>{
 const bad=getter({id:'bad',serviceStatus:'active',bills:[]},'area');
 const badBill=getter({id:'bb',payments:[]},'dueAmount');
 const m=Q.calculatePolarizationMetrics({customers:[bad,{id:'f1',area:'Baradari Road',serviceStatus:'active',bills:[badBill,{id:'b1',dueAmount:2500,payments:[]}]}]},{spanId:'span-01-baradari',sopSpeedKradS:8,isVibrationSurgeActive:false});
 const badSpan=getter({nominalDgdPs:6.2},'nominalPdlDb');
 const d=Q.calculateDspEqualizerDynamics(badSpan,'DP_16QAM_400G','DD_LMS',8,false);
 return eq(m.subscriberCorrelation.totalSubscribers,1)&&eq(m.subscriberCorrelation.sectorMonthlyRevenue,2500)&&eq(d.status,'Critical');}],
['Q5 absurd pdl/dgd/speed clamp, verdict critical',()=>{
 const d=Q.calculateDspEqualizerDynamics({nominalPdlDb:999,nominalDgdPs:999},'DP_16QAM_400G','DD_LMS',999999,true);
 return eq(d.status,'Critical')&&d.pdlDb<=6&&d.dgdPs<=60&&d.stokes.effectiveSpeedKradS<=155&&d.stokes.dopPercent<90&&!JSON.stringify(d).includes('999999');}],
['Q6 fullwidth/tatweel duplicate id/bill/payment + money/voided, stored shape',()=>{
 const c1={id:'f1',area:'Baradari Road',serviceStatus:'active',bills:[{id:'b1',dueAmount:'４，０００',payments:[{id:'p1',amount:'１，０００',voided:'false.'},{id:'Ｐ１',amount:1000}]},{id:'Ｂ１',dueAmount:4000,payments:[]},{id:'b2',dueAmount:9000,voided:'true.',payments:[]}]};
 const m=Q.calculatePolarizationMetrics({customers:[c1,{id:'Ｆ１',area:'Baradari Road',serviceStatus:'active',bills:[]},{id:'fـ1',area:'Baradari Road',serviceStatus:'active',bills:[]}]},{spanId:'span-01-baradari',sopSpeedKradS:8,isVibrationSurgeActive:false});
 const s=m.subscriberCorrelation; return eq(s.totalSubscribers,1)&&eq(s.sectorMonthlyRevenue,4000)&&eq(s.sectorTotalDues,3000)&&eq(c1.id,'f1');}],
['Q7 fullwidth setters/stored + fullwidth CSV formula/absurd clamp',()=>{
 Q.resetPolarizationSimState(); Q.setPolarizationSelectedSpanId('ｓｐａｎ－０２－ｒａｖｉｓｉｐｈｏｎ'); Q.setPolarizationModFormat('ＤＰ＿ＱＰＳＫ＿２００Ｇ'); Q.setPolarizationEqualizerMode('ＣＭＡ'); Q.setPolarizationSopSpeedKradS('４５．５'); Q.setPolarizationVibrationSurge('ｔｒｕｅ．');
 const a=Q.getPolarizationSelectedSpanId(),b=Q.getPolarizationModFormat(),c=Q.getPolarizationEqualizerMode(),d=Q.getPolarizationSopSpeedKradS(),e=Q.getPolarizationVibrationSurge();
 globalThis.window={localStorage:{getItem:()=>JSON.stringify({spanId:'ｓｐａｎ－０１－ｂａｒａｄａｒｉ',modFormat:'ＤＰ＿１６ＱＡＭ＿４００Ｇ',equalizerMode:'ＤＤ＿ＬＭＳ',sopSpeedKradS:'８．５',isVibrationSurgeActive:'ｆａｌｓｅ．'}),setItem(){}}};
 const f=Q.getPolarizationSelectedSpanId(),g=Q.getPolarizationSopSpeedKradS(),h=Q.getPolarizationVibrationSurge(); delete globalThis.window; Q.resetPolarizationSimState();
 let captured=''; globalThis.Blob=class{constructor(parts){captured=parts.join('');}}; globalThis.URL.createObjectURL=()=>'blob:x'; globalThis.URL.revokeObjectURL=()=>{}; globalThis.document={createElement:()=>({click(){}})};
 const m=Q.calculatePolarizationMetrics({customers:[]},{spanId:'span-01-baradari',sopSpeedKradS:8,isVibrationSurgeActive:false});
 m.span={...m.span,name:'＝2+5',primaryArea:'＠SUM(1)'}; m.dynamics={...m.dynamics,pdlDb:999999,dgdPs:999999};
 Q.exportPolarizationCsv(m); delete globalThis.document;
 return eq(a,'span-02-ravisiphon')&&eq(b,'DP_QPSK_200G')&&eq(c,'CMA')&&eq(d,45.5)&&eq(e,true)&&eq(f,'span-01-baradari')&&eq(g,8.5)&&eq(h,false)&&!captured.includes('"＝')&&!captured.includes('"＠')&&!captured.includes('999999');}],
// OSC 15-20
['O1 fullwidth budget/setters/loopback',()=>{
 O.resetOscSimState(); O.setOscSelectedLink('ｏｓｃ－ｌｉｎｋ－１５１０－ｂａｒａｄａｒｉ'); O.setOscFiberLossDelta('０．０５'); O.setOscSpliceLossDelta('０．５'); O.setOscLoopbackMode('ＴＥＲＭＩＮＡＬ');
 const a=O.getOscSelectedLink(),b=O.getOscFiberLossDelta(),c=O.getOscSpliceLossDelta(),d=O.getOscLoopbackMode(); O.resetOscSimState();
 const link={...O.SHAHDARA_OSC_LINKS[0],spanLengthKm:'２８．５',baseFiberLossCoeffDbPerKm:'０．２４',baseTxPowerDbm:'３．０',baseRxSensitivityDbm:'－３８．０'};
 const r=O.calculateOscLinkBudget(link,{fiberLossDelta:'０．０５',spliceLossDelta:'０．５',loopbackMode:'ＮＯＲＭＡＬ'});
 return eq(a,'osc-link-1510-baradari')&&eq(b,0.05)&&eq(c,0.5)&&eq(d,'TERMINAL')&&eq(r.status,'OPTIMAL')&&eq(r.loopbackActive,false);}],
['O2 written archived/status, false. live, ambiguous neither',()=>{
 const m=O.calculateOscMetrics({customers:[
  {id:'f1',area:'Shahdara Town',archived:'true.',status:'active',packagePrice:2000},
  {id:'f2',area:'Shahdara Town',archived:'ｆａｌｓｅ．',status:'ａｃｔｉｖｅ',packagePrice:2000},
  {id:'f3',area:'Shahdara Town',status:'archـived',packagePrice:2000},
  {id:'f4',area:'Shahdara Town',status:'active / offline',packagePrice:2000},
  {id:'f5',area:'Shahdara Town',status:'offـline.',packagePrice:2000}],bills:[],payments:[]});
 const core=m.allLinks.find(l=>l.id==='osc-link-1510-core');
 return eq(core.matchingCount,3)&&eq(core.activeCount,1)&&eq(core.offlineCount,1);}],
['O3 compound placeholder fallback, canonical area, Urdu/single no match',()=>{
 const m=O.calculateOscMetrics({customers:[
  {id:'f1',area:'unknown / none',mohalla:'Shahdara Town',status:'active',packagePrice:2000},
  {id:'f2',area:'a',status:'active',packagePrice:2000},
  {id:'f3',area:'شاہدرہ',mohalla:'Shahdara Town',status:'active',packagePrice:2000},
  {id:'f4',area:'n',status:'active',packagePrice:2000},
  {id:'f5',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ．',status:'active',packagePrice:2000}],bills:[],payments:[]});
 const core=m.allLinks.find(l=>l.id==='osc-link-1510-core'); return eq(core.matchingCount,2);}],
['O4 getter customer/bill/link isolation',()=>{
 const bad=getter({id:'bad',status:'active',packagePrice:2000},'area');
 const badBill=getter({id:'bb'},'dueAmount');
 const m=O.calculateOscMetrics({customers:[bad,{id:'f1',area:'Shahdara Town',status:'active',packagePrice:2500,bills:[badBill,{id:'b1',dueAmount:2500}]}],bills:[],payments:[]});
 const core=m.allLinks.find(l=>l.id==='osc-link-1510-core');
 const badLink=getter({...O.SHAHDARA_OSC_LINKS[0]},'spanLengthKm');
 const r=O.calculateOscLinkBudget(badLink,{fiberLossDelta:0,spliceLossDelta:0,loopbackMode:'NORMAL'});
 return eq(core.matchingCount,1)&&eq(core.totalBilledRevenue,2500)&&eq(core.totalOutstandingDues,2500)&&eq(r.status,'CRITICAL');}],
['O5 absurd span/coeff/tx/sens clamp, verdict critical, RTT cap',()=>{
 const r=O.calculateOscLinkBudget({...O.SHAHDARA_OSC_LINKS[0],spanLengthKm:999999,baseFiberLossCoeffDbPerKm:999,baseTxPowerDbm:999,baseRxSensitivityDbm:-999999},{fiberLossDelta:0,spliceLossDelta:0,loopbackMode:'NORMAL'});
 const rtt=O.calculateOpticalRttMicroseconds(999999);
 return eq(r.status,'CRITICAL')&&r.spanLengthKm<=1000&&Math.abs(r.linkMarginDb)<=100&&rtt<=10000&&!JSON.stringify(r).includes('999999');}],
['O6 duplicate canonical/customerId/money/voided + report slash date',()=>{
 const c1={id:'f1',area:'Shahdara Town',status:'active',packagePrice:'２，５００'};
 const m=O.calculateOscMetrics({customers:[c1,{id:'Ｆ１',area:'Shahdara Town',status:'active',packagePrice:2500},{id:'fـ1',area:'Shahdara Town',status:'active',packagePrice:2500}],
  bills:[{id:'b1',customerId:'Ｆ１',dueAmount:'２，５００',voided:'false.'},{id:'Ｂ１',customerId:'f1',dueAmount:2500},{id:'b2',customerId:'f1',dueAmount:9000,voided:'true.'}],
  payments:[{id:'p1',customerId:'fـ1',amount:'１，０００',voided:'false.'},{id:'Ｐ１',customerId:'f1',amount:1000}]});
 const core=m.allLinks.find(l=>l.id==='osc-link-1510-core');
 const rep=O.generateOscReport(m,{referenceDate:'２０２６／１０／１６'});
 const rep2=O.generateOscReport(m,{referenceDate:'16/10/2026'});
 return eq(core.matchingCount,1)&&eq(core.totalBilledRevenue,2500)&&eq(core.totalOutstandingDues,1500)&&eq(c1.id,'f1')&&rep.includes('2026-10-16')&&!rep2.includes('2026-10-16');}],
];
for (const [name, fn] of cases) test(name, () => assert.equal(fn(), true));
