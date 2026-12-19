// Installation JS batch: dashboard-pmd + dashboard-polarization-eq +
// dashboard-osc. Invalid/forged evidence never certifies Optimal/OPTIMAL,
// unknown enums fail-side, ledger duplicate/voided/strict-money guards.
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as pmd from '../dashboard-pmd.js';
import * as pol from '../dashboard-polarization-eq.js';
import * as osc from '../dashboard-osc.js';

const fin = o => Object.values(o).every(v => typeof v !== 'number' || Number.isFinite(v));
const checks = [
['pmd1 enum/unknown', () => { pmd.resetPmdSimState(); pmd.setPmdSelectedBitrate('constructor'); pmd.setPmdSelectedEnv('toString');
  const d = pmd.calculatePmdDynamics(pmd.SHAHDARA_PMD_SPANS[0], 'NOPE', 'NOPE', 0);
  const m = pmd.calculatePmdMetrics({customers:[]}, {bitrate:'NOPE', envCondition:'NOPE'});
  return pmd.getPmdSelectedBitrate() === '10G_NRZ' && pmd.getPmdSelectedEnv() === 'QUIET_DUCT' && d.status === 'Critical' && !!m.bitrateConfig && !!m.envConditionConfig && pmd.generatePmdReport(m).length > 10; }],
['pmd2 garbage span critical finite', () => { const d = pmd.calculatePmdDynamics({lengthKm: NaN, pmdCoeffPsPerSqrtKm: Infinity}, '10G_NRZ', 'QUIET_DUCT', 0);
  const d2 = pmd.calculatePmdDynamics({lengthKm: -5, pmdCoeffPsPerSqrtKm: -1}, '10G_NRZ', 'QUIET_DUCT', 0);
  return d.status === 'Critical' && d2.status === 'Critical' && fin(d) && fin(d2); }],
['pmd3 strain strict+urdu', () => { pmd.resetPmdSimState(); pmd.setPmdInducedStrainPct(35);
  pmd.setPmdInducedStrainPct(''); const a = pmd.getPmdInducedStrainPct();
  pmd.setPmdInducedStrainPct(true); const b = pmd.getPmdInducedStrainPct();
  pmd.setPmdInducedStrainPct('0x10'); const c = pmd.getPmdInducedStrainPct();
  pmd.setPmdInducedStrainPct(Infinity); const e = pmd.getPmdInducedStrainPct();
  pmd.setPmdInducedStrainPct('۵۰'); const f = pmd.getPmdInducedStrainPct();
  const d = pmd.calculatePmdDynamics(pmd.SHAHDARA_PMD_SPANS[0], '10G_NRZ', 'QUIET_DUCT', 'garbage');
  return a===35 && b===35 && c===35 && e===35 && f===50 && d.status==='Critical'; }],
['pmd4 ledger dup/archived/voided', () => { const cust = {id:'c1', area:'Shahdara Town', serviceStatus:'active', archived:'false',
    bills:[{id:'b1', dueAmount:6000, payments:[{id:'p1',amount:2000},{id:'p1',amount:2000},{id:'p2',amount:500,voided:'true'}]},
           {id:'b1', dueAmount:6000, payments:[]}, {id:'b2', dueAmount:9000, voided:true, payments:[]}]};
  const m = pmd.calculatePmdMetrics({customers:[cust, {...cust}, {id:'c2', area:'Shahdara Town', archived:'true', bills:[{dueAmount:7000}]}]}, {spanId:'pmd-span-01', strainPct:0});
  const s = m.subscriberCorrelation; return s.totalSubscribers===1 && s.sectorMonthlyRevenue===6000 && s.sectorTotalDues===4000; }],
['pmd5 strict money', () => { const m = pmd.calculatePmdMetrics({customers:[
    {id:'a', area:'Shahdara Town', serviceStatus:'active', bills:[{id:'b1', dueAmount:'۶,۰۰۰', payments:[{id:'p1',amount:'۲,۰۰۰'}]}]},
    {id:'b', area:'Shahdara Town', serviceStatus:'active', bills:[{id:'b2', dueAmount:true, payments:[]},{id:'b3', dueAmount:'0x10', payments:[]},{id:'b4', dueAmount:[5000], payments:[]}]},
    {id:'c', area:'Shahdara Town', serviceStatus:'active', bills:[{id:'b5', dueAmount:5000, paidAmount:5000, payments:[{id:'p9',amount:0}]}]}
  ]}, {spanId:'pmd-span-01', strainPct:0}); const s=m.subscriberCorrelation;
  return s.sectorMonthlyRevenue===11000 && s.sectorTotalDues===9000; }],
['pmd6 area boundary', () => { const m = pmd.calculatePmdMetrics({customers:[null,
    {id:'a', area:'Old Townsville', serviceStatus:'active', bills:[]},
    {id:'b', area:'', serviceStatus:'active', bills:[]},
    {id:'c', area:'n/a', serviceStatus:'active', bills:[]},
    {id:'d', area:12345, serviceStatus:'active', bills:[]},
    {id:'e', area:'Shahdara Town, Block A', serviceStatus:' Active ', bills:[]}
  ]}, {spanId:'pmd-span-01', strainPct:0}); const s=m.subscriberCorrelation;
  return s.totalSubscribers===1 && s.activeSubscribers===1; }],
['pmd7 forged svg/report', () => { const svg = pmd.renderPmdDiagramSvg({span:{name:'<script>x</script>', lengthKm:'<img src=x>'}, dynamics:{status:'Optimal', meanDgdPs:NaN, peakDgdPs:Infinity, osnrPenaltyDb:NaN, sopmdPs2:NaN, dgdMarginPs:NaN}, bitrateConfig:{maxDgdTolerancePs:12}});
  const rep = pmd.generatePmdReport({span:{name:'X'}, dynamics:{status:'Optimal'}});
  const svg2 = pmd.renderPmdDiagramSvg({span:{}});
  return !svg.includes('<script>') && !svg.includes('<img') && !svg.includes('NaN') && !svg.includes('Infinity') && typeof rep==='string' && typeof svg2==='string'; }],
['pol8 enum/stored', () => { pol.resetPolarizationSimState(); pol.setPolarizationModFormat('constructor'); pol.setPolarizationEqualizerMode('toString');
  const a = pol.getPolarizationModFormat(), b = pol.getPolarizationEqualizerMode();
  globalThis.window = { localStorage: { getItem: () => JSON.stringify({spanId:'nope', modFormat:'constructor', equalizerMode:'nope', sopSpeedKradS:'garbage', isVibrationSurgeActive:'false'}), setItem(){} } };
  const c = pol.getPolarizationModFormat(), d = pol.getPolarizationSopSpeedKradS(), e = pol.getPolarizationVibrationSurge(), f = pol.getPolarizationSelectedSpanId();
  delete globalThis.window; pol.resetPolarizationSimState();
  return a==='DP_16QAM_400G' && b==='DD_LMS' && c==='DP_16QAM_400G' && Number.isFinite(d) && e===false && f==='span-01-baradari'; }],
['pol9 setter strict', () => { pol.resetPolarizationSimState(); pol.setPolarizationSopSpeedKradS(45);
  pol.setPolarizationSopSpeedKradS(''); const a=pol.getPolarizationSopSpeedKradS();
  pol.setPolarizationSopSpeedKradS(true); const b=pol.getPolarizationSopSpeedKradS();
  pol.setPolarizationSopSpeedKradS(Infinity); const c=pol.getPolarizationSopSpeedKradS();
  pol.setPolarizationSopSpeedKradS('۶۰'); const d=pol.getPolarizationSopSpeedKradS();
  pol.setPolarizationVibrationSurge('false'); const e=pol.getPolarizationVibrationSurge();
  pol.setPolarizationVibrationSurge('true'); const f=pol.getPolarizationVibrationSurge();
  pol.resetPolarizationSimState(); return a===45&&b===45&&c===45&&d===60&&e===false&&f===true; }],
['pol10 stokes garbage', () => { const a=pol.calculateStokesVector(NaN,false), b=pol.calculateStokesVector('50',true),
  c=pol.calculateStokesVector(Infinity,false), d=pol.calculateStokesVector(-30,false);
  return fin(a)&&fin(b)&&fin(c)&&fin(d) && a.dopPercent<90 && b.effectiveSpeedKradS===85 && c.effectiveSpeedKradS<=155 && d.effectiveSpeedKradS>=0; }],
['pol11 dynamics garbage', () => { const span=pol.SHAHDARA_COHERENT_SPANS[0];
  const a=pol.calculateDspEqualizerDynamics({nominalPdlDb:NaN, nominalDgdPs:Infinity},'DP_16QAM_400G','DD_LMS',8,false);
  const b=pol.calculateDspEqualizerDynamics(span,'NOPE','NOPE',8,false);
  const c=pol.calculateDspEqualizerDynamics({nominalPdlDb:4, nominalDgdPs:8},'DP_16QAM_400G','DD_LMS',10,false);
  const d=pol.calculateDspEqualizerDynamics(null,'DP_16QAM_400G','DD_LMS',8,false);
  return a.status==='Critical' && b.status==='Critical' && c.cycleSlipsPerHour>=0 && d.status==='Critical' && fin({x:a.pdlDb,y:a.currentMseDb,z:a.preFecBer}); }],
['pol12 ledger', () => { pol.resetPolarizationSimState(); const cust={id:'c1',area:'Baradari Road',serviceStatus:'active',archived:'false',
    bills:[{id:'b1',dueAmount:'۴,۰۰۰',payments:[{id:'p1',amount:1000},{id:'p1',amount:1000}]},{id:'b2',dueAmount:9000,voided:'true',payments:[]}]};
  const m=pol.calculatePolarizationMetrics({customers:[cust,{...cust},null,{id:'c2',area:'Baradari Roadsville',bills:[]}]},{spanId:'span-01-baradari',sopSpeedKradS:8,isVibrationSurgeActive:false});
  const s=m.subscriberCorrelation; return s.totalSubscribers===1 && s.sectorMonthlyRevenue===4000 && s.sectorTotalDues===3000; }],
['pol13 csv formula', () => { let captured='';
  globalThis.Blob = class { constructor(parts){ captured=parts.join(''); } };
  globalThis.URL.createObjectURL = () => 'blob:x'; globalThis.URL.revokeObjectURL = () => {};
  globalThis.document = { createElement: () => ({ click(){} }) };
  const m = pol.calculatePolarizationMetrics({customers:[]},{spanId:'span-01-baradari'});
  m.span = {...m.span, name:'=2+5\r\nEVIL', primaryArea:'@SUM(1)'};
  pol.exportPolarizationCsv(m);
  let threw=false; try { pol.exportPolarizationCsv({}); } catch { threw=true; }
  delete globalThis.document;
  return !captured.includes('"=2+5') && !captured.includes('\r') && !threw; }],
['pol14 forged svg/report', () => { const svg=pol.renderPolarizationDiagramSvg({span:{name:'<script>x</script>'},dynamics:{status:'Optimal',stokes:{S1:NaN,S2:Infinity,S3:0,dopPercent:NaN,effectiveSpeedKradS:NaN},convergenceCurve:[{step:NaN,mseDb:NaN}],currentMseDb:NaN,pdlDb:NaN,preFecBer:NaN}});
  const rep=pol.generatePolarizationReport({span:{name:'X'}});
  return !svg.includes('<script>') && !svg.includes('NaN') && typeof rep==='string'; }],
['osc15 budget garbage', () => { const link={...osc.SHAHDARA_OSC_LINKS[0], spanLengthKm:NaN, baseTxPowerDbm:Infinity};
  const a=osc.calculateOscLinkBudget(link,{fiberLossDelta:0,spliceLossDelta:0,loopbackMode:'NORMAL'});
  const b=osc.calculateOscLinkBudget({...osc.SHAHDARA_OSC_LINKS[0], spanLengthKm:-10, filterLossDb:-100, connectorLossDb:-100},{});
  return a.status==='CRITICAL' && b.status!=='OPTIMAL' && fin({x:a.linkMarginDb,y:a.rxPowerDbm,z:b.linkMarginDb}); }],
['osc16 rtt/setters', () => { osc.resetOscSimState(); osc.setOscFiberLossDelta(0.25);
  osc.setOscFiberLossDelta(Infinity); const a=osc.getOscFiberLossDelta();
  osc.setOscFiberLossDelta('۰.۵'); const b=osc.getOscFiberLossDelta();
  osc.setOscSpliceLossDelta(true); const c=osc.getOscSpliceLossDelta();
  const r1=osc.calculateOpticalRttMicroseconds(-5), r2=osc.calculateOpticalRttMicroseconds(NaN), r3=osc.calculateOpticalRttMicroseconds(Infinity), r4=osc.calculateOpticalRttMicroseconds('۲۸.۵');
  osc.resetOscSimState(); return a===0.25 && b===0.5 && c===0 && r1>=0 && Number.isFinite(r2) && Number.isFinite(r3) && r4>200; }],
['osc17 unknown loopback', () => { const a=osc.calculateOscLinkBudget(osc.SHAHDARA_OSC_LINKS[0],{fiberLossDelta:0,spliceLossDelta:0,loopbackMode:'BOGUS'});
  return a.status!=='OPTIMAL' && a.loopbackActive===true; }],
['osc18 ledger', () => { osc.resetOscSimState(); const cust={id:'c1',area:'Shahdara Town',status:'inactive',archived:'false',packagePrice:'garbage',monthlyFee:'۲,۵۰۰',
    bills:[{id:'b1',dueAmount:2500},{id:'b1',dueAmount:2500},{id:'b2',dueAmount:9000,voided:true}]};
  const m=osc.calculateOscMetrics({customers:[cust,{...cust},null,{id:'c2',area:12345},{id:'c3',area:'Shahdara Town',archived:'true',packagePrice:9999}],
    payments:[{id:'p1',customerId:'c1',amount:1000},{id:'p1',customerId:'c1',amount:1000},{id:'p2',customerId:'c1',amount:500,voided:'true'}]});
  const core=m.allLinks.find(l=>l.id==='osc-link-1510-core');
  return core.matchingCount===1 && core.activeCount===0 && core.totalBilledRevenue===2500 && core.totalOutstandingDues===1500; }],
['osc19 forged', () => { const svg=osc.renderOscTelemetrySvg({selectedLink:{name:'<script>x</script>',status:'OPTIMAL',linkMarginDb:NaN,rxPowerDbm:NaN,berExponent:NaN,loopbackMode:'NORMAL',spanLengthKm:'<img>',transponderModel:'M',propagationDelayUs:NaN,activeCount:0}});
  const rep=osc.generateOscReport({});
  const svg2=osc.renderOscTelemetrySvg({});
  return !svg.includes('<script>') && !svg.includes('<img') && !svg.includes('NaN') && typeof rep==='string' && typeof svg2==='string'; }],
['osc20 negative delta', () => { const base=osc.calculateOscLinkBudget(osc.SHAHDARA_OSC_LINKS[0],{fiberLossDelta:0,spliceLossDelta:0,loopbackMode:'NORMAL'});
  const a=osc.calculateOscLinkBudget(osc.SHAHDARA_OSC_LINKS[0],{fiberLossDelta:-5,spliceLossDelta:-50,loopbackMode:'NORMAL'});
  return a.linkMarginDb <= base.linkMarginDb + 3 && a.effectiveSpliceLossDb >= 0; }],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
