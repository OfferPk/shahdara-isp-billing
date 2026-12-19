// Installation JS batch: dashboard-aerial + dashboard-optical-evm + dashboard-splice.
// Invalid/forged evidence never certifies SAFE/OPTIMAL; Urdu digits fold,
// duplicates count once, measured values unchanged. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../dashboard-aerial.js';
import * as E from '../dashboard-optical-evm.js';
import * as S from '../dashboard-splice.js';
const checks = [
 ['1 garbage wind not SAFE, finite sag', () => {
   const d = A.calculateAerialTensionMetrics({customers:[]},{sectorId:'wandala-corridor',windSpeed:'garbage',temperature:25});
   assert.notEqual(d.risk.statusTier,'optimal'); assert.ok(Number.isFinite(d.mechanical.verticalSagM));
   const ok = A.calculateAerialTensionMetrics({customers:[]},{sectorId:'wandala-corridor',windSpeed:20,temperature:25});
   assert.equal(ok.risk.statusTier,'optimal');
 }],
 ['2 unknown sector/cable not certified', () => {
   const d = A.calculateAerialTensionMetrics({customers:[]},{sectorId:'nope',cableId:'nope',windSpeed:10,temperature:25});
   assert.notEqual(d.risk.statusTier,'optimal'); assert.ok(d.invalidInputs.length>=2);
 }],
 ['3 aerial setters empty/Urdu/Infinity', () => {
   A.setAerialWindSpeed(35); A.setAerialWindSpeed(''); assert.equal(A.getAerialWindSpeed(),35);
   A.setAerialWindSpeed('۵۵'); assert.equal(A.getAerialWindSpeed(),55);
   A.setAerialWindSpeed(Infinity); assert.equal(A.getAerialWindSpeed(),55);
   A.setAerialTemperature(25); A.setAerialTemperature(true); assert.equal(A.getAerialTemperature(),25);
 }],
 ['4 archived string + duplicate customer once', () => {
   const d = A.calculateAerialTensionMetrics({customers:[
     {id:'c1',area:'Vandala Road',serviceStatus:'active',monthlyRate:1000,archived:'false'},
     {id:'c1',area:'Vandala Road',serviceStatus:'active',monthlyRate:1000,archived:'false'},
     {id:'c2',area:'Vandala Road',serviceStatus:'active',monthlyRate:1000,archived:'true'}]},
     {sectorId:'wandala-corridor',windSpeed:10,temperature:25});
   assert.equal(d.ledger.totalAreaCustomers,1); assert.equal(d.ledger.totalMonthlyBilledPkr,1000);
 }],
 ['5 money Urdu/comma, negative/Infinity excluded', () => {
   const d = A.calculateAerialTensionMetrics({customers:[
     {id:'a',area:'Vandala Road',serviceStatus:'active',monthlyRate:'۲,۵۰۰'},
     {id:'b',area:'Vandala Road',serviceStatus:'active',monthlyRate:-500},
     {id:'c',area:'Vandala Road',serviceStatus:'active',monthlyRate:Infinity}]},
     {sectorId:'wandala-corridor',windSpeed:10,temperature:25});
   assert.equal(d.ledger.totalMonthlyBilledPkr,2500);
 }],
 ['6 service status fold, unknown not active', () => {
   const d = A.calculateAerialTensionMetrics({customers:[
     {id:'a',area:'Vandala Road',serviceStatus:' Offline ',monthlyRate:100},
     {id:'b',area:'Vandala Road',serviceStatus:'unknown',monthlyRate:100}]},
     {sectorId:'wandala-corridor',windSpeed:10,temperature:25});
   assert.equal(d.ledger.offlineSubscribers,1); assert.equal(d.ledger.activeSubscribers,0);
 }],
 ['7 no phantom drops at zero active', () => {
   const d = A.calculateAerialTensionMetrics({customers:[]},{sectorId:'wandala-corridor',windSpeed:10,temperature:25});
   assert.equal(d.ledger.estimatedDropsCarried,0);
 }],
 ['8 EVM setters reject empty/Infinity, Urdu fold', () => {
   E.resetOpticalEvmSimState(); E.setOpticalEvmLaunchPowerDbm('');
   assert.equal(E.getOpticalEvmLaunchPowerDbm(),2);
   E.setOpticalEvmLaunchPowerDbm('۳'); assert.equal(E.getOpticalEvmLaunchPowerDbm(),3);
   E.setOpticalEvmDcmCompPsPerNm(Infinity); assert.equal(E.getOpticalEvmDcmCompPsPerNm(),250);
   E.resetOpticalEvmSimState();
 }],
 ['9 EVM garbage fail-side finite', () => {
   const ev = E.calculateEvmFromDispersion(NaN,NaN,NaN);
   assert.ok(Number.isFinite(ev.evmRmsPct) && ev.evmRmsPct>18.5 && Number.isFinite(ev.evmDb));
   assert.ok(E.calculateEvmFromDispersion(7.2,1.6,2).evmRmsPct<7.5);
 }],
 ['10 BER garbage/unknown format worst', () => {
   assert.equal(E.estimatePreFecBer(NaN,'DP_QPSK'),0.5);
   assert.equal(E.estimatePreFecBer(7.2,'NOPE'),0.5);
   assert.equal(E.estimatePreFecBer(-5,'DP_QPSK'),0.5);
   assert.ok(E.estimatePreFecBer(7.2,'DP_QPSK')<1e-4);
 }],
 ['11 FEC margin garbage zero', () => {
   assert.equal(E.calculateFecMargin(NaN),0); assert.equal(E.calculateFecMargin(-1),0);
   assert.equal(E.calculateFecMargin(0),0); assert.ok(E.calculateFecMargin(1.2e-7)>20);
 }],
 ['12 dynamics invalid format/DCM outage not optimal', () => {
   const dyn = E.calculateOpticalEvmDynamics(null,{format:'NOPE',dcmCompPsPerNm:'x',launchPowerDbm:2});
   assert.equal(dyn.statusClass,'critical');
   E.resetOpticalEvmSimState();
   assert.equal(E.calculateOpticalEvmDynamics().statusClass,'optimal');
 }],
 ['13 dispersion garbage NaN not zero-best', () => {
   assert.ok(Number.isNaN(E.calculateAccumulatedDispersion('x',17)));
   assert.ok(Number.isNaN(E.calculateAccumulatedDispersion(-5,17)));
   assert.equal(E.calculateAccumulatedDispersion(14.8,17),251.6);
   assert.equal(E.calculateResidualDispersion(251.6,250),1.6);
 }],
 ['14 format alias canonicalised, constructor refused', () => {
   E.resetOpticalEvmSimState(); E.setOpticalEvmCustomFormat('qam_16');
   assert.equal(E.getOpticalEvmCustomFormat(),'QAM_16');
   E.setOpticalEvmCustomFormat('constructor'); assert.equal(E.getOpticalEvmCustomFormat(),'QAM_16');
   E.resetOpticalEvmSimState();
 }],
 ['15 bend unknown fiber/garbage radius/tray high loss', () => {
   const b = S.calculateBendAttenuation({fiberStandardKey:'nope',bendRadiusMm:'x',trayUtilizationPct:NaN});
   assert.ok(b.totalLoss1550Db>=0.55 && Number.isFinite(b.totalLoss1550Db));
   assert.ok(S.calculateBendAttenuation({fiberStandardKey:'g652d',bendRadiusMm:30,trayUtilizationPct:70}).totalLoss1550Db<0.1);
 }],
 ['16 unknown closure caution, fractional trays floored', () => {
   const m = S.calculateSpliceClosureMetrics({customers:[]},{closureId:'nope',addedTrays:1.9,referenceDate:'2026-10-15'});
   assert.notEqual(m.evaluation.statusTier,'OPTIMAL'); assert.ok(Number.isInteger(m.evaluation.installedTrays));
 }],
 ['17 garbage bend radius override not optimal', () => {
   const m = S.calculateSpliceClosureMetrics({customers:[]},{closureId:'fosc-jm-05',bendRadiusOverride:'x',referenceDate:'2026-10-15'});
   assert.notEqual(m.evaluation.statusTier,'OPTIMAL');
 }],
 ['18 splice dedupe, bill month once, stale bill excluded', () => {
   const m = S.calculateSpliceClosureMetrics({customers:[
     {id:'a',area:'Main Bazaar',serviceStatus:' Active ',archived:'false',bills:[{month:'2026-10',amount:'۲,۵۰۰'},{month:'2026-10',amount:9999}]},
     {id:'a',area:'Main Bazaar',serviceStatus:'active',bills:[{month:'2026-10',amount:2500}]},
     {id:'b',area:'Main Bazaar',serviceStatus:'active',bills:[{month:'2026-09',amount:7000}]}]},
     {closureId:'fosc-mb-02',referenceDate:'2026-10-15'});
   assert.equal(m.evaluation.areaCustomersCount,2); assert.equal(m.evaluation.monthlyRevenue,2500);
 }],
 ['19 splice setters reject garbage', () => {
   S.setSpliceAddedTrays(2); S.setSpliceAddedTrays(''); assert.equal(S.getSpliceAddedTrays(),2);
   S.setSpliceBendRadius(30); S.setSpliceBendRadius('x'); assert.equal(S.getSpliceBendRadius(),30);
 }],
 ['20 CSV quote/newline/formula escaped', () => {
   const csv = E.exportOpticalEvmCsv({link:{id:'x',name:'=cmd,"q"\nline',distanceKm:1,capacityGbps:1,monthlyRevenuePkr:1},
     format:'DP_QPSK',launchPowerDbm:2,accumulatedDispersion:1,residualDispersion:0,
     evmData:{evmRmsPct:7},preFecBer:1e-7,fecMarginDb:10,status:'ok'});
   assert.ok(csv.includes('""q""')); assert.ok(!csv.includes('\nline')); assert.ok(csv.includes("'=cmd"));
   E.resetOpticalEvmSimState();
   assert.ok(E.exportOpticalEvmCsv(E.calculateOpticalEvmDynamics()).includes('baradari-begumkot-100g-dpqpsk'));
 }],
];
for (const [name, fn] of checks) test(name, fn);
