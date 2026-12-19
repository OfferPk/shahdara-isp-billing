// Installation JS batch: dashboard-roadm + dashboard-raman +
// dashboard-olp-protection. Invalid/damaged/placeholder/duplicate evidence
// never certifies OPTIMAL/protected on the healthy side.
// Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../dashboard-roadm.js';
import * as R from '../dashboard-raman.js';
import * as P from '../dashboard-olp-protection.js';

const ch=D.SHAHDARA_WAVELENGTH_CHANNELS[0], node=D.SHAHDARA_ROADM_NODES[0];
const N=D.ROADM_CONSTANTS.FIBER_SPAN_CONDITIONS.NORMAL, A=D.ROADM_CONSTANTS.SWITCHING_MODES.AUTOMATIC_PROTECTION;
test('1 roadm voa invalid never optimal, setter strict urdu', () => {
  const a=D.calculateChannelOpticalLoss(ch,node,{spanCondition:N,switchingMode:A,voaAttenuationDb:NaN});
  const b=D.calculateChannelOpticalLoss(ch,node,{spanCondition:N,switchingMode:A,voaAttenuationDb:-10});
  const c=D.calculateChannelOpticalLoss(ch,node,{spanCondition:N,switchingMode:A,voaAttenuationDb:Infinity});
  D.resetRoadmSimState(); D.setRoadmVoaAttenuationDb(Infinity); const s1=D.getRoadmVoaAttenuationDb();
  D.setRoadmVoaAttenuationDb('۵'); const s2=D.getRoadmVoaAttenuationDb(); D.resetRoadmSimState();
  assert.ok(a.pathStatus==='DEGRADED'&&Number.isFinite(a.effectiveOsnrDb)&&b.pathStatus==='DEGRADED'&&c.pathStatus==='DEGRADED'&&Number.isFinite(c.opticalLossDb)&&s1===2&&s2===5);
});
test('2 roadm unknown span/mode never optimal/fleet-optimal', () => {
  const a=D.calculateChannelOpticalLoss(ch,node,{spanCondition:'WHATEVER',switchingMode:A,voaAttenuationDb:0});
  const b=D.calculateChannelOpticalLoss(ch,node,{spanCondition:N,switchingMode:'WHATEVER',voaAttenuationDb:0});
  const m=D.calculateRoadmMetrics({customers:[]},{spanCondition:'WHATEVER',switchingMode:A});
  assert.ok(a.pathStatus==='DEGRADED'&&b.pathStatus==='DEGRADED'&&m.opticalFleetStatus!=='OPTIMAL DUAL-RING'&&m.selectedChannel.pathStatus==='DEGRADED');
});
test('3 roadm damaged channel/node never optimal finite', () => {
  const a=D.calculateChannelOpticalLoss({...ch,baseOpticalPowerDbm:NaN,snrMarginDb:Infinity},node,{spanCondition:N,switchingMode:A,voaAttenuationDb:0});
  const b=D.calculateChannelOpticalLoss(ch,{...node,switchingLatencyMs:NaN},{spanCondition:D.ROADM_CONSTANTS.FIBER_SPAN_CONDITIONS.EAST_SPAN_CUT,switchingMode:A,voaAttenuationDb:0});
  assert.ok(a.pathStatus==='DEGRADED'&&Number.isFinite(a.effectiveOsnrDb)&&Number.isFinite(a.effectiveOutputPowerDbm)&&b.pathStatus==='DEGRADED'&&!b.statusLabel.includes('NaN'));
});
test('4 roadm customers archived-false dup damaged negated', () => {
  const mk=(id,x={})=>({id,area:'Shahdara Town',serviceStatus:'active',bills:[],...x});
  const m=D.calculateRoadmMetrics({customers:[mk('a',{archived:'false'}),mk('a'),mk('b',{area:'Not Shahdara Town'}),null,mk('c',{archived:true})]},{selectedNodeId:'roadm-node-central'});
  assert.ok(m.matchedCustomersCount===1);
});
test('5 roadm money voided paid partial strict urdu', () => {
  const s={customers:[{id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[
    {dueAmount:'۳۰۰۰',paidAmount:1000},{dueAmount:5000,status:'void'},{dueAmount:2000,paid:'true'},
    {dueAmount:Infinity},{dueAmount:'0x10'},{dueAmount:-500}]}]};
  const m=D.calculateRoadmMetrics(s,{selectedNodeId:'roadm-node-central'});
  assert.ok(m.totalDue===2000);
});
test('6 roadm active offline canonical', () => {
  const mk=(id,x={})=>({id,area:'Shahdara Town',bills:[],...x});
  const m=D.calculateRoadmMetrics({customers:[mk('a',{serviceStatus:' Active '}),mk('b',{status:'ACTIVE'}),mk('c',{serviceStatus:'N/A',status:'offline'}),mk('d',{serviceStatus:'OFFLINE'})]},{selectedNodeId:'roadm-node-central'});
  assert.ok(m.activeCount===2&&m.offlineCount===2);
});
test('7 roadm report svg forged finite no throw', () => {
  const rep=D.generateRoadmReport({selectedNode:node,selectedChannel:{...ch,effectiveOsnrDb:NaN},channels:null,atRiskRevenue:NaN});
  const svg=D.renderRoadmOpticalSvg(null,{width:Infinity,height:NaN});
  assert.ok(typeof rep==='string'&&rep.length>0&&!rep.includes('NaN')&&!/NaN|Infinity/.test(svg));
});
test('8 raman NaN/garbage/boolean pump critical finite, urdu 500 optimal', () => {
  const span=R.SHAHDARA_RAMAN_SPANS[0];
  const a=R.calculateRamanDynamics(span,NaN,'COUNTER',1455);
  const b=R.calculateRamanDynamics(span,true,'COUNTER',1455);
  const c=R.calculateRamanDynamics(span,'۵۰۰','COUNTER',1455);
  const d=R.calculateRamanDynamics(span,Infinity,'COUNTER',1455);
  assert.ok(a.status==='Critical' && Number.isFinite(a.onOffGainDb) && b.status==='Critical' && c.status==='Optimal' && c.powerMw===500 && d.status==='Critical' && Number.isFinite(d.onOffGainDb));
});
test('9 raman damaged span critical finite', () => {
  const base=R.SHAHDARA_RAMAN_SPANS[0];
  const a=R.calculateRamanDynamics({...base,lengthKm:-42},500,'COUNTER',1455);
  const b=R.calculateRamanDynamics({...base,effectiveAreaUm2:0},500,'COUNTER',1455);
  const c=R.calculateRamanDynamics({...base,pumpLossDbPerKm:-0.26,signalLossDbPerKm:-0.2},500,'COUNTER',1455);
  assert.ok([a,b,c].every(x=>x.status==='Critical' && Number.isFinite(x.onOffGainDb) && Number.isFinite(x.netSpanGainDb)));
});
test('10 raman unknown scheme/wl not best, proto setter rejected', () => {
  R.resetRamanSimState(); R.setRamanPumpScheme('constructor'); const s=R.getRamanPumpScheme();
  const span=R.SHAHDARA_RAMAN_SPANS[0];
  const a=R.calculateRamanDynamics(span,500,'WHATEVER',1455);
  const b=R.calculateRamanDynamics(span,500,'COUNTER',9999);
  const base=R.calculateRamanDynamics(span,500,'COUNTER',1455);
  assert.ok(s==='COUNTER' && a.status!=='Optimal' && b.status!=='Optimal' && b.onOffGainDb<base.onOffGainDb);
});
test('11 raman pump setter infinity/boolean/hex rejected, urdu folds, clamp pin', () => {
  R.resetRamanSimState(); R.setRamanPumpPowerMw(Infinity); const a=R.getRamanPumpPowerMw();
  R.setRamanPumpPowerMw(true); const b=R.getRamanPumpPowerMw();
  R.setRamanPumpPowerMw('۶۰۰'); const c=R.getRamanPumpPowerMw();
  R.setRamanPumpPowerMw(1800); const d=R.getRamanPumpPowerMw(); R.resetRamanSimState();
  assert.ok(a===500 && b===500 && c===600 && d===1000);
});
test('12 raman archived-false counted, dup once, negated area no link, damaged ok', () => {
  const mk=(id,extra={})=>({id,area:'Shahdara Town',serviceStatus:'active',bills:[{dueAmount:1000,payments:[]}],...extra});
  const s={customers:[mk('a',{archived:'false'}),mk('a'),mk('b',{area:'Not Shahdara Town'}),null,mk('c',{archived:true})]};
  const m=R.calculateRamanMetrics(s,{spanId:'raman-span-01',pumpPowerMw:500,pumpScheme:'COUNTER',pumpWavelengthNm:1455});
  assert.ok(m.subscriberCorrelation.totalSubscribers===1 && m.subscriberCorrelation.sectorMonthlyRevenue===1000);
});
test('13 raman money voided excluded, dup payment once, strict, urdu', () => {
  const s={customers:[{id:'a',area:'Shahdara Town',serviceStatus:'active',bills:[
    {dueAmount:'۳۰۰۰',payments:[{id:'p1',amount:1000},{id:'p1',amount:1000}]},
    {dueAmount:5000,status:'void',payments:[]},
    {dueAmount:Infinity,payments:[{amount:true}]},
    {dueAmount:-2000,payments:[]},
  ]}]};
  const m=R.calculateRamanMetrics(s,{spanId:'raman-span-01',pumpPowerMw:500,pumpScheme:'COUNTER',pumpWavelengthNm:1455});
  assert.ok(m.subscriberCorrelation.sectorMonthlyRevenue===3000 && m.subscriberCorrelation.sectorTotalDues===2000);
});
test('14 raman active trim/case/status fallback/placeholder fallback', () => {
  const mk=(id,extra={})=>({id,area:'Shahdara Town',bills:[],...extra});
  const s={customers:[mk('a',{serviceStatus:' Active '}),mk('b',{status:'ACTIVE'}),mk('c',{serviceStatus:'N/A',status:'active'}),mk('d',{serviceStatus:'offline'})]};
  const m=R.calculateRamanMetrics(s,{spanId:'raman-span-01',pumpPowerMw:500,pumpScheme:'COUNTER',pumpWavelengthNm:1455});
  assert.ok(m.subscriberCorrelation.activeSubscribers===3 && m.subscriberCorrelation.offlineSubscribers===1);
});
test('15 olp degradation NaN/negative/infinity never optimal finite, urdu folds', () => {
  const span=P.OLP_CONSTANTS.SPANS[0];
  const a=P.calculateOlpSwitchDynamics({span,degradationDb:NaN});
  const b=P.calculateOlpSwitchDynamics({span,degradationDb:-10});
  const c=P.calculateOlpSwitchDynamics({span,degradationDb:Infinity});
  const d=P.calculateOlpSwitchDynamics({span,degradationDb:'۲'});
  assert.ok(a.healthVerdict!=='OPTIMAL_WORKING' && Number.isFinite(a.powerWorkingDbm)
    && b.healthVerdict!=='OPTIMAL_WORKING' && b.powerWorkingDbm<=span.workingNominalDbm
    && Number.isFinite(c.powerWorkingDbm) && c.healthVerdict!=='OPTIMAL_WORKING'
    && d.powerWorkingDbm===span.workingNominalDbm-2);
});
test('16 olp damaged nominal never optimal finite', () => {
  const base=P.OLP_CONSTANTS.SPANS[0];
  const a=P.calculateOlpSwitchDynamics({span:{...base,workingNominalDbm:NaN}});
  const b=P.calculateOlpSwitchDynamics({span:{...base,workingNominalDbm:Infinity,protectionNominalDbm:50}});
  assert.ok(a.healthVerdict!=='OPTIMAL_WORKING' && Number.isFinite(a.powerWorkingDbm)
    && b.healthVerdict!=='OPTIMAL_WORKING' && Number.isFinite(b.powerWorkingDbm) && Number.isFinite(b.powerProtectionDbm));
});
test('17 olp unknown mode not automatic-optimal, proto setter rejected', () => {
  P.resetOlpSimState(); P.setOlpSwitchMode('constructor'); const s=P.getOlpSwitchMode();
  P.setOlpRevertiveMode('toString'); const r=P.getOlpRevertiveMode(); P.resetOlpSimState();
  const a=P.calculateOlpSwitchDynamics({switchMode:'WHATEVER'});
  const b=P.calculateOlpSwitchDynamics({switchMode:'AUTOMATIC',revertiveMode:'WHATEVER'});
  assert.ok(s==='AUTOMATIC' && r==='REVERTIVE' && a.healthVerdict!=='OPTIMAL_WORKING' && a.activePath!=='WORKING' && b.healthVerdict!=='OPTIMAL_WORKING');
});
test('18 olp cut false-string not cut, true-string cut', () => {
  const a=P.calculateOlpSwitchDynamics({isWorkingCut:'false',isProtectionCut:'false'});
  const b=P.calculateOlpSwitchDynamics({isWorkingCut:'true'});
  P.resetOlpSimState(); P.setOlpWorkingFiberCut('false'); const c=P.getOlpWorkingFiberCut(); P.resetOlpSimState();
  assert.ok(a.activePath==='WORKING' && a.healthVerdict==='OPTIMAL_WORKING' && b.activePath==='PROTECTION' && c===false);
});
test('19 olp protection-only cut not optimal (auto + lockout)', () => {
  const a=P.calculateOlpSwitchDynamics({isProtectionCut:true,switchMode:'AUTOMATIC'});
  const b=P.calculateOlpSwitchDynamics({isProtectionCut:true,switchMode:'LOCKOUT_OF_PROTECTION'});
  assert.ok(a.activePath==='WORKING' && a.healthVerdict!=='OPTIMAL_WORKING' && b.healthVerdict!=='OPTIMAL_WORKING');
});
test('20 olp metrics dup/archived/damaged/status, report null + double-fault no hitless claim', () => {
  P.resetOlpSimState();
  const m=P.calculateOlpMetrics({customers:[{id:'a',status:' active '},{id:'a',status:'ACTIVE'},{id:'b',status:'ACTIVE',archived:true},null,{id:'c',status:'OFFLINE',archived:'false'}]});
  const repNull=P.generateOlpReport(null);
  const dbl=P.calculateOlpMetrics({},{});
  const dyn=P.calculateOlpSwitchDynamics({isWorkingCut:true,isProtectionCut:true});
  const rep=P.generateOlpReport({...dbl,dynamics:dyn});
  assert.ok(m.totalCustomers===2 && m.activeCustomers===1 && typeof repNull==='string' && repNull.length>0
    && !rep.includes('Verified hitless') && !rep.includes('Zero Traffic Blackout: Verified'));
});
