/**
 * installation-splicer-otdr-jetting-reaudit-js.test.js — Installation
 * splicer/OTDR/jetting re-audit (20 fixes): fullwidth, tatweel canonical
 * key, compound-placeholder, getter, absurd-value guards. Pattern-fake only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../dashboard-splicer.js';
import * as O from '../dashboard-otdr.js';
import * as J from '../dashboard-jetting.js';
const unit = S.SHAHDARA_SPLICER_UNITS[0];
const eq=(a,b)=>a===b, ok=(x)=>!!x;
const getter=(obj,key)=>Object.defineProperty(obj,key,{enumerable:true,get(){throw new Error('getter');}});
const cases=[
// Splicer 1-7
['S1 fullwidth/tatweel readings + setters',()=>{
 const d=S.calculateElectrodeDynamics(unit,{arcCount:'１５００',cleaveAngleDeg:'０．４',calibCurrentMa:'１５'});
 S.setSplicerArcCount('１２００'); S.setSplicerCleaveAngle('０．５'); S.setSplicerCalibCurrent('１５．５');
 const r=eq(d.effectiveArcs,1500)&&eq(d.effectiveAngle,0.4)&&eq(d.effectiveCurrent,15)&&eq(S.getSplicerArcCount(),1200)&&eq(S.getSplicerCleaveAngle(),0.5)&&eq(S.getSplicerCalibCurrent(),15.5);
 S.setSplicerArcCount(null);S.setSplicerCleaveAngle(null);S.setSplicerCalibCurrent(null); return r;}],
['S2 written/fullwidth/tatweel archived+status, false. live, ambiguous neither',()=>{
 const m=S.calculateFusionSplicerMetrics({customers:[
  {id:'f1',area:'Shahdara Town',archived:'true.',status:'Active',planRate:2000},
  {id:'f2',area:'Shahdara Town',archived:'ｆａｌｓｅ．',status:'ｏｆｆｌｉｎｅ',planRate:2000},
  {id:'f3',area:'Shahdara Town',status:'archـived',planRate:2000},
  {id:'f4',area:'Shahdara Town',manualStatus:'active / offline',planRate:2000},
  {id:'f5',area:'Shahdara Town',status:'Active',planRate:2000}],bills:[]},{referenceDate:'2026-10-16'});
 const e=m.unitEvaluations[0]; return eq(e.matchedCustomerCount,5)&&eq(e.activeCustomerCount,1);}],
['S3 compound placeholder area fallback mohalla, Urdu/single-a no substring match',()=>{
 const m=S.calculateFusionSplicerMetrics({customers:[
  {id:'f1',area:'unknown / none',mohalla:'Shahdara Town',status:'Active',planRate:2000},
  {id:'f2',area:'a',status:'Active',planRate:2000},
  {id:'f3',area:'شاہدرہ',mohalla:'Shahdara Town',status:'Active',planRate:2000},
  {id:'f4',area:'n',status:'Active',planRate:2000}],bills:[]},{referenceDate:'2026-10-16'});
 return eq(m.unitEvaluations[0].matchedCustomerCount,1);}],
['S4 getter customer/bill isolation',()=>{
 const bad=getter({id:'bad',status:'Active',planRate:2000},'area');
 const badBill=getter({customerId:'f1',month:'2026-10'},'amount');
 const m=S.calculateFusionSplicerMetrics({customers:[bad,{id:'f1',area:'Shahdara Town',status:'Active',planRate:2000}],bills:[badBill,{customerId:'f1',month:'2026-10',amount:2500}]},{referenceDate:'2026-10-16'});
 const e=m.unitEvaluations[0]; return eq(e.matchedCustomerCount,1)&&eq(e.billedRevenue,2500);}],
['S5 absurd readings clamp display, verdict critical',()=>{
 const d=S.calculateElectrodeDynamics(unit,{arcCount:999999,cleaveAngleDeg:999,calibCurrentMa:999});
 return eq(d.status,'CRITICAL')&&d.effectiveArcs<=unit.maxRatedArcs&&d.effectiveAngle<=3.5&&d.effectiveCurrent<=19&&eq(d.wearPct,100);}],
['S6 fullwidth/tatweel duplicate id + bill customerId/month/amount, stored first shape',()=>{
 const c1={id:'f1',area:'Ｓｈａｈｄａｒａ　Ｔｏｗｎ',status:'Active',planRate:2000};
 const m=S.calculateFusionSplicerMetrics({customers:[c1,{id:'Ｆ１',area:'Shahdara Town',status:'Active',planRate:2000},{id:'fـ1',area:'Shahdara Town',status:'Active',planRate:2000}],
  bills:[{customerId:'Ｆ１',month:'２０２６／１０',amount:'２５００',voided:'false.'}]},{referenceDate:'2026/10/16'});
 const e=m.unitEvaluations[0]; return eq(e.matchedCustomerCount,1)&&eq(e.billedRevenue,2500)&&eq(c1.id,'f1');}],
['S7 fullwidth unit id select + slash/dot date canonical, ambiguous date not guessed',()=>{
 S.setSplicerSelectedUnit('ｓｐｌ－ｂｒ－０２'); const sel=S.getSplicerSelectedUnit(); S.setSplicerSelectedUnit('spl-st-01');
 const m=S.calculateFusionSplicerMetrics({customers:[{id:'f1',area:'Shahdara Town',status:'Active',planRate:2000}],
  bills:[{customerId:'f1',month:'2026-09',amount:9000}]},{unitId:'ＳＰＬ－ＳＴ－０１',referenceDate:'16/09/2026'});
 const rep=S.generateFusionSplicerReport(m,'２０２６．１０．１６');
 return eq(sel,'spl-br-02')&&eq(m.selectedUnit.id,'spl-st-01')&&eq(m.unitEvaluations[0].billedRevenue,2000)&&rep.includes('2026-10-16');}],
// OTDR 8-14
['O1 fullwidth wavelength/distance setters+options',()=>{
 O.setOtdrWavelength('１５５０'); O.setOtdrSimulatedDistance('９８０');
 const a=O.getOtdrWavelength(),b=O.getOtdrSimulatedDistance(); O.setOtdrWavelength(1310); O.setOtdrSimulatedDistance(null);
 const o=O.calculateOtdrFaultMetrics({customers:[]},{routeId:'saeed-park-feeder',wavelength:'１３１０',simulatedDistance:'５００'});
 return eq(a,1550)&&eq(b,980)&&eq(o.wavelength,1310)&&eq(o.selectedRoute.faultDistanceMeters,500);}],
['O2 written archived/status tatweel/fullwidth, false. live, ambiguous not offline',()=>{
 const o=O.calculateOtdrFaultMetrics({customers:[
  {id:'f1',area:'Saeed Park',archived:'true.',manualStatus:'Active',packagePrice:2000},
  {id:'f2',area:'Saeed Park',archived:'false.',manualStatus:'offـline',packagePrice:2000},
  {id:'f3',area:'Saeed Park',manualStatus:'active / offline',packagePrice:2000},
  {id:'f4',area:'Saeed Park',status:'archived.',manualStatus:'Offline',packagePrice:2000}]},{routeId:'saeed-park-feeder'});
 return eq(o.selectedRoute.totalSubscribers,2)&&eq(o.selectedRoute.offlineSubscribers,1);}],
['O3 compound placeholder fallback + canonical area',()=>{
 const o=O.calculateOtdrFaultMetrics({customers:[
  {id:'f1',area:'n/a - tbd',mohalla:'Saeed Park',manualStatus:'Active',packagePrice:2000},
  {id:'f2',area:'Ｓａｅｅｄ　Ｐａｒｋ．',manualStatus:'Active',packagePrice:2000},
  {id:'f3',area:'شاہدرہ',mohalla:'Saeed Park',manualStatus:'Active',packagePrice:2000}]},{routeId:'saeed-park-feeder'});
 return eq(o.selectedRoute.totalSubscribers,2);}],
['O4 getter customer/bill isolation',()=>{
 const bad=getter({id:'bad',manualStatus:'Offline',packagePrice:2000},'area');
 const badBill=getter({month:'2026-10'},'amount');
 const o=O.calculateOtdrFaultMetrics({customers:[bad,{id:'f1',area:'Saeed Park',manualStatus:'Offline',packagePrice:2000,bills:[badBill,{amount:2500}]}]},{routeId:'saeed-park-feeder'});
 return eq(o.selectedRoute.totalSubscribers,1)&&eq(o.selectedRoute.atRiskRevenuePkr,2500);}],
['O5 absurd simulated distance invalid, never normal',()=>{
 const o=O.calculateOtdrFaultMetrics({customers:[]},{routeId:'saeed-park-feeder',simulatedDistance:999999});
 return eq(o.invalidSimulation,true)&&o.fleetStatus!=='ALL FIBER ROUTES NORMAL'&&!JSON.stringify(o.selectedRoute).includes('999999');}],
['O6 fullwidth duplicate id, voided written, fullwidth money',()=>{
 const o=O.calculateOtdrFaultMetrics({customers:[
  {id:'f1',area:'Saeed Park',manualStatus:'Offline',packagePrice:'２５００',bills:[{amount:9000,voided:'true.'}]},
  {id:'Ｆ１',area:'Saeed Park',manualStatus:'Offline',packagePrice:2000}]},{routeId:'saeed-park-feeder'});
 return eq(o.selectedRoute.totalSubscribers,1)&&eq(o.selectedRoute.atRiskRevenuePkr,2500);}],
['O7 fullwidth route id + report slash date, ambiguous not guessed',()=>{
 O.setOtdrSelectedRoute('ｓａｅｅｄ－ｐａｒｋ－ｆｅｅｄｅｒ'); const sel=O.getOtdrSelectedRoute();
 const o=O.calculateOtdrFaultMetrics({customers:[]},{routeId:'ＳＡＥＥＤ－ＰＡＲＫ－ＦＥＥＤＥＲ'});
 const rep=O.generateOtdrReport(o,'2026/10/16'); const rep2=O.generateOtdrReport(o,'16/10/2026');
 return eq(sel,'saeed-park-feeder')&&eq(o.selectedRoute.id,'saeed-park-feeder')&&rep.includes('2026-10-16')&&!rep2.includes('2026-10-16');}],
// Jetting 15-20
['J1 fullwidth clearance/blowing/bends',()=>{
 const c=J.calculateDuctClearance({ductInnerDiaMm:'１０',cableOuterDiaMm:'６'});
 const b=J.calculateBlowingDynamics({routeLengthM:'５００',bendAnglesDegrees:['４５','４５'],frictionCoeff:'０．１２',compressorPressureBar:'１２',pusherThrustN:'１０'});
 return eq(c.clearanceStatus,'OPTIMAL')&&eq(b.bucklingStatus,'SAFE')&&b.maxJettingDistanceM>0;}],
['J2 written archived/status, ambiguous neither, false. live',()=>{
 const j=J.calculateDuctJettingMetrics({customers:[
  {id:'f1',area:'Main Bazaar',archived:'true.',serviceStatus:'active',bills:[]},
  {id:'f2',area:'Main Bazaar',archived:'false.',serviceStatus:'actـive',bills:[]},
  {id:'f3',area:'Main Bazaar',manualStatus:'active / offline',bills:[]},
  {id:'f4',area:'Main Bazaar',serviceStatus:'ｏｆｆｌｉｎｅ',bills:[]}]},{routeId:'jet-mb-03',referenceDate:'2026-10-16'});
 return eq(j.evaluation.areaCustomersCount,3)&&eq(j.evaluation.activeSubscribers,1)&&eq(j.evaluation.offlineSubscribers,1);}],
['J3 compound placeholder fallback + canonical area + fullwidth duplicate/bill month',()=>{
 const j=J.calculateDuctJettingMetrics({customers:[
  {id:'f1',area:'unknown / none',mohalla:'Main Bazaar',serviceStatus:'active',bills:[{month:'２０２６／１０',amount:'３０００',voided:'false.'}]},
  {id:'Ｆ１',area:'Ｍａｉｎ　Ｂａｚａａｒ．',serviceStatus:'active',bills:[{month:'2026-10',amount:4000}]}]},{routeId:'jet-mb-03',referenceDate:'2026/10/16'});
 return eq(j.evaluation.areaCustomersCount,1)&&eq(j.evaluation.monthlyRevenue,3000);}],
['J4 getter customer/bill isolation',()=>{
 const bad=getter({id:'bad',serviceStatus:'active',bills:[]},'area');
 const badBill=getter({month:'2026-10'},'amount');
 const j=J.calculateDuctJettingMetrics({customers:[bad,{id:'f1',area:'Main Bazaar',serviceStatus:'active',bills:[badBill,{month:'2026-10',amount:3000}]}]},{routeId:'jet-mb-03',referenceDate:'2026-10-16'});
 return eq(j.evaluation.areaCustomersCount,1)&&eq(j.evaluation.monthlyRevenue,3000);}],
['J5 absurd clearance/pressure/friction invalid, never optimal/safe',()=>{
 const c=J.calculateDuctClearance({ductInnerDiaMm:999999,cableOuterDiaMm:600000});
 const b=J.calculateBlowingDynamics({compressorPressureBar:999999});
 const j=J.calculateDuctJettingMetrics({customers:[]},{routeId:'jet-gt-01',pressureOverride:999999,referenceDate:'2026-10-16'});
 return eq(c.clearanceStatus,'INVALID')&&eq(b.bucklingStatus,'INVALID')&&eq(j.evaluation.statusTier,'CRITICAL')&&!JSON.stringify(j.evaluation.dynamics).includes('999999');}],
['J6 fullwidth route/setters, absurd setter null, report slash date',()=>{
 J.setJettingSelectedRoute('ｊｅｔ－ｍｂ－０３'); J.setJettingPressure('１２'); J.setJettingFriction('０．１２');
 const a=J.getJettingSelectedRoute(),p=J.getJettingPressure(),f=J.getJettingFriction();
 J.setJettingPressure(999999); const p2=J.getJettingPressure(); J.setJettingPressure(null); J.setJettingFriction(null);
 const j=J.calculateDuctJettingMetrics({customers:[]},{routeId:'ＪＥＴ－ＭＢ－０３',referenceDate:'2026-10-16'});
 const rep=J.generateDuctJettingReport(j,'2026/10/16');
 return eq(a,'jet-mb-03')&&eq(p,12)&&eq(f,0.12)&&eq(p2,null)&&eq(j.selectedRoute.id,'jet-mb-03')&&rep.includes('2026-10-16');}],
];
for (const [name, fn] of cases) {
  test(name, () => { assert.equal(fn(), true); });
}
