// Installation JS batch: dashboard-olt-chassis + dashboard-pon-dba + dashboard-micro-otdr.
// Invalid/forged evidence never certifies healthy; verdicts derive from
// evidence, measured zero stays zero. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../dashboard-olt-chassis.js';
import * as P from '../dashboard-pon-dba.js';
import * as M from '../dashboard-micro-otdr.js';
const finite = (o, ks) => ks.forEach(k => assert.ok(Number.isFinite(o[k]), k + '=' + o[k]));
const checks = [
 ['1 splitter unknown fail-side, Urdu digits fold', () => {
   assert.ok(!Number.isFinite(C.calculateSplitterLossDb('1:999')) || C.calculateSplitterLossDb('1:999') > 23.6);
   assert.ok(C.calculateSplitterLossDb('garbage') > 23.6 || !Number.isFinite(C.calculateSplitterLossDb('garbage')));
   assert.equal(C.calculateSplitterLossDb('۱:۶۴'), 20.2);
   assert.equal(C.calculateSplitterLossDb(' 1 : 32 '), 16.8);
   assert.equal(C.calculateSplitterLossDb('1:64'), 20.2);
 }],
 ['2 chassis invalid activeSubs never optimal, finite', () => {
   for (const v of [NaN, -5, Infinity, 'abc', true, null]) {
     const d = C.calculateOltChassisDynamics(C.SHAHDARA_OLT_CHASSIS[0], { activeSubscribers: v });
     assert.notEqual(d.status, C.OLT_CHASSIS_CONSTANTS.STATUS.OPTIMAL, String(v));
     finite(d, ['portSaturationPct','avgSubscribersPerPort','activeSubscribers','penaltyPkr']);
   }
   const z = C.calculateOltChassisDynamics(C.SHAHDARA_OLT_CHASSIS[0], { activeSubscribers: 0 });
   assert.equal(z.portSaturationPct, 0); assert.equal(z.status, C.OLT_CHASSIS_CONSTANTS.STATUS.OPTIMAL);
 }],
 ['3 chassis invalid installedSlots fail-side', () => {
   for (const v of [99, -1, NaN, Infinity, 2.5, 'x']) {
     const d = C.calculateOltChassisDynamics(C.SHAHDARA_OLT_CHASSIS[0], { installedSlots: v });
     assert.notEqual(d.status, C.OLT_CHASSIS_CONSTANTS.STATUS.OPTIMAL, String(v));
     assert.ok(d.slotUtilizationPct <= 100 && d.totalPorts <= 17 * 16, JSON.stringify(d));
     finite(d, ['totalPorts','slotUtilizationPct','portSaturationPct']);
   }
 }],
 ['4 chassis invalid drop distance optical deficit finite', () => {
   for (const v of [-3, NaN, Infinity, 'abc', true]) {
     const d = C.calculateOltChassisDynamics(C.SHAHDARA_OLT_CHASSIS[0], { dropDistanceKm: v });
     assert.equal(d.status, C.OLT_CHASSIS_CONSTANTS.STATUS.OPTICAL_DEFICIT, String(v));
     finite(d, ['fiberLossDb','totalLinkLossDb','receivedPowerDbm','opticalMarginDb']);
     assert.ok(d.opticalMarginDb < 1);
   }
 }],
 ['5 chassis unknown standard/missing fields no crash not optimal', () => {
   for (const c of [{}, { standard: 'MYSTERY' }, { standard: 42 }, null && {}, { ...C.SHAHDARA_OLT_CHASSIS[0], standard: 'Fake XGS turbo' }]) {
     const d = C.calculateOltChassisDynamics(c);
     assert.notEqual(d.status, C.OLT_CHASSIS_CONSTANTS.STATUS.OPTIMAL, JSON.stringify(c));
     finite(d, ['totalPorts','portSaturationPct','opticalMarginDb','penaltyPkr']);
   }
 }],
 ['6 chassis metrics empty=zero, dup/junk dedupe', () => {
   const e = C.calculateOltChassisMetrics([]);
   assert.equal(e.totalChassis, 0); assert.equal(e.totalPorts, 0); assert.equal(e.totalSubscribers, 0);
   const m = C.calculateOltChassisMetrics([C.SHAHDARA_OLT_CHASSIS[0], C.SHAHDARA_OLT_CHASSIS[0], 'junk', null, 42]);
   assert.equal(m.totalChassis, 1); assert.equal(m.totalPorts, 192);
 }],
 ['7 chassis svg forged status/color/model demoted+escaped', () => {
   const d = { ...C.calculateOltChassisDynamics(C.SHAHDARA_OLT_CHASSIS[0], { dropDistanceKm: 30 }),
     status: 'Optimal Margin & Capacity', statusColor: 'red"/><script>x</script>', model: '<script>m</script>', coFacility: '<img onerror=x>' };
   const svg = C.renderOltChassisDiagramSvg(d, { isCompact: false });
   assert.ok(!svg.includes('<script>') && !svg.includes('<img'), svg.slice(0, 400));
   assert.ok(!svg.includes('Status: Optimal'), 'forged optimal rendered');
   const c = C.renderOltChassisDiagramSvg(d, { isCompact: true });
   assert.ok(!c.includes('<script>'));
 }],
 ['8 pon propagation zero floor pinned, invalid fail, Urdu digits', () => {
   assert.ok(P.calculateOpticalPropagationDelay(0).oneWayMs > 0); // pinned 0.1km floor
   for (const v of [-2, NaN, Infinity, 'abc', true, null, undefined]) {
     const r = P.calculateOpticalPropagationDelay(v);
     assert.ok(!Number.isFinite(r.oneWayMs) || r.oneWayMs > 1, String(v) + ' ' + r.oneWayMs);
   }
   assert.ok(P.calculateOpticalPropagationDelay('۴.۸').oneWayMs > 0.02);
 }],
 ['9 pon dynamics unknown mode/invalid concurrency/cycle critical finite', () => {
   const port = P.SHAHDARA_PON_PORTS[0];
   for (const o of [{ dbaMode: 'TURBO' }, { concurrencyLoad: NaN }, { concurrencyLoad: 500 }, { concurrencyLoad: -1 },
                    { cyclePeriodMs: 0 }, { cyclePeriodMs: -1 }, { cyclePeriodMs: Infinity }, { cyclePeriodMs: 'x' }]) {
     const d = P.calculateDbaQueueDynamics(port, { activeSubscriberCount: 10, ...o });
     assert.equal(d.status, 'CRITICAL', JSON.stringify(o) + ' ' + d.status);
     finite(d, ['avgOneWayLatencyMs','p99LatencyMs','jitterMs','dropRatePct','rho','utilizationPct']);
   }
 }],
 ['10 pon zero subs measured, invalid subs/revenue fail finite', () => {
   const port = P.SHAHDARA_PON_PORTS[0];
   const z = P.calculateDbaQueueDynamics(port, { activeSubscriberCount: 0 });
   assert.equal(z.activeCount, 0); assert.equal(z.offeredTrafficMbps, 0);
   for (const v of [-3, Infinity, 'abc', true]) {
     const d = P.calculateDbaQueueDynamics(port, { activeSubscriberCount: v, totalBilledRevenue: -100 });
     assert.equal(d.status, 'CRITICAL', String(v));
     assert.ok(d.atRiskRevenue >= 0 && Number.isFinite(d.atRiskRevenue));
   }
   const nanRev = P.calculateDbaQueueDynamics(port, { activeSubscriberCount: 60, concurrencyLoad: 100, totalBilledRevenue: NaN });
   assert.ok(Number.isFinite(nanRev.atRiskRevenue) && nanRev.atRiskRevenue >= 0);
 }],
 ['11 pon saturation rho/utilization not capped hiding overload', () => {
   const d = P.calculateDbaQueueDynamics(P.SHAHDARA_PON_PORTS[0], { activeSubscriberCount: 500, concurrencyLoad: 100 });
   assert.ok(d.rho > 1, 'rho ' + d.rho); assert.ok(d.utilizationPct > 100);
   assert.equal(d.status, 'CRITICAL'); finite(d, ['queueDelayMs','avgOneWayLatencyMs','dropRatePct']);
 }],
 ['12 pon metrics empty/partial area no match, archived variants, dup id once', () => {
   const st = { customers: [
     { id: 'a', area: '', planRate: 2000, status: 'Active' },
     { id: 'b', area: 'Town', planRate: 2000, status: 'Active' },
     { id: 'c', area: 'Shahdara Town', planRate: 2000, status: 'Archived' },
     { id: 'd', area: 'Shahdara Town', planRate: 2000, status: 'Active', archived: 'true' },
     { id: 'e', area: 'Shahdara Town', planRate: 2000, status: 'Active' },
     { id: 'e', area: 'Shahdara Town', planRate: 2000, status: 'Active' },
   ], bills: [] };
   const m = P.calculatePonDbaMetrics(st, { portId: 'pon-st-01', referenceDate: '2026-10-16' });
   assert.equal(m.summary.totalSubscribers, 3, JSON.stringify(m.summary));
   assert.equal(m.selectedEvaluation.activeCustomerCount, 1);
 }],
 ['13 pon metrics money strict, no invented ARPU', () => {
   const st = { customers: [
     { id: 'a', area: 'Shahdara Town', status: 'Active' },
     { id: 'b', area: 'Shahdara Town', status: 'Active', planRate: '۲۵۰۰' },
     { id: 'c', area: 'Shahdara Town', status: 'Active', planRate: -900 },
     { id: 'd', area: 'Shahdara Town', status: 'Active', planRate: 2000 },
   ], bills: [
     { customerId: 'd', month: '2026-10', amount: NaN },
     { customerId: 'c', month: '2026-10', amount: -500 },
   ] };
   const m = P.calculatePonDbaMetrics(st, { portId: 'pon-st-01', referenceDate: '2026-10-16' });
   assert.equal(m.selectedEvaluation.billedRevenue, 2500, String(m.selectedEvaluation.billedRevenue));
   assert.ok(Number.isFinite(m.summary.totalNetworkBilled));
 }],
 ['14 pon svg forged optimal demoted, injection escaped', () => {
   const data = { selectedPort: { ...P.SHAHDARA_PON_PORTS[0], name: '<script>n</script>' },
     selectedDynamics: { status: 'OPTIMAL', statusLabel: 'Optimal', effectiveMode: 'SR-DBA', effectiveConcurrency: 65,
       effectiveCycle: 1, propagation: { oneWayMs: .02, rttMs: .04 }, utilizationPct: 99, jitterMs: 9, dropRatePct: 9,
       avgOneWayLatencyMs: 99, avgRttLatencyMs: 198, p99LatencyMs: 150, slaThresholdMs: 15, atRiskRevenue: 0,
       schedulingDelayMs: 2, queueDelayMs: 90, activeCount: 60, offeredTrafficMbps: 900,
       tcontDistribution: [] } };
   const svg = P.renderPonDbaQueueSvg(data, { compact: true });
   assert.ok(!svg.includes('<script>'), svg.slice(0, 300));
   assert.ok(svg.includes('CRITICAL') && !svg.includes('>OPTIMAL<'), svg.slice(0, 300));
 }],
 ['15 micro unknown fault/wavelength never optimal', () => {
   const port = M.SHAHDARA_MICRO_OTDR_PORTS[0];
   const u = M.calculateEventSignatures(port, { faultPreset: 'WHATEVER', wavelength: '1577' });
   assert.notEqual(u.linkStatus, 'Optimal'); assert.equal(u.faultDetected, true);
   const w = M.calculateEventSignatures(port, { faultPreset: 'NORMAL', wavelength: '9999' });
   assert.notEqual(w.linkStatus, 'Optimal', w.linkStatus);
   const ok = M.calculateEventSignatures(port, { faultPreset: 'NORMAL', wavelength: '1577' });
   assert.equal(ok.linkStatus, 'Optimal');
 }],
 ['16 micro invalid pulse/threshold fail, setter Infinity/Urdu', () => {
   const port = M.SHAHDARA_MICRO_OTDR_PORTS[0];
   for (const o of [{ pulseWidthNs: 'abc' }, { pulseWidthNs: -5 }, { pulseWidthNs: Infinity }, { thresholdDbm: NaN }, { thresholdDbm: Infinity }]) {
     const s = M.calculateEventSignatures(port, { faultPreset: 'NORMAL', wavelength: '1577', ...o });
     assert.notEqual(s.linkStatus, 'Optimal', JSON.stringify(o));
     finite(s, ['pulseWidthNs','thresholdDbm','totalLinkLossDb','rxPowerDbm']);
   }
   M.resetMicroOtdrSimState(); M.setMicroOtdrThresholdDbm(-20);
   M.setMicroOtdrThresholdDbm(Infinity); assert.equal(M.getMicroOtdrThresholdDbm(), -20);
   M.setMicroOtdrThresholdDbm('−۲۵'); assert.equal(M.getMicroOtdrThresholdDbm(), -25);
   M.resetMicroOtdrSimState();
 }],
 ['17 micro invalid port + fault beyond target critical finite', () => {
   for (const p of [{}, { targetDistanceM: -100, txPowerDbm: NaN }, { ...M.SHAHDARA_MICRO_OTDR_PORTS[0], txPowerDbm: undefined, rxSensitivityDbm: undefined }]) {
     const s = M.calculateEventSignatures(p, { faultPreset: 'NORMAL', wavelength: '1310' });
     assert.equal(s.linkStatus, 'Critical', JSON.stringify(p));
     finite(s, ['totalLinkLossDb','rxPowerDbm','opticalSafetyMarginDb','opticalReturnLossDb']);
   }
   const short = { ...M.SHAHDARA_MICRO_OTDR_PORTS[0], targetDistanceM: 500 };
   const cut = M.calculateEventSignatures(short, { faultPreset: 'FIBER_CUT_1400M', wavelength: '1577' });
   assert.ok(cut.faultDistanceM <= 500, String(cut.faultDistanceM));
   assert.ok(cut.events.every(e => e.distanceM <= 500));
 }],
 ['18 micro metrics dup/archived/money strict, zero bill measured', () => {
   const st = { customers: [
     { id: 'a', area: 'Shahdara Town', status: 'Active', packagePrice: 3000, bills: [{ dueAmount: 0 }] },
     { id: 'a', area: 'Shahdara Town', status: 'Active', packagePrice: 3000 },
     { id: 'b', area: 'Shahdara Town', status: 'Active', archived: 'true', packagePrice: 9000 },
     { id: 'c', area: 'Old Town', status: 'Active', packagePrice: '۲۵۰۰' },
     { id: 'd', area: 'Old Town', status: 'Active', packagePrice: -700 },
     { id: 'e', area: 'Old Town', status: 'Offline', packagePrice: NaN },
   ] };
   const m = M.calculateMicroOtdrMetrics(st, { selectedPortId: 'sfp-port-01', faultPreset: 'NORMAL', wavelength: '1577' });
   assert.equal(m.totalAreaSubscribers, 4, String(m.totalAreaSubscribers));
   assert.equal(m.monthlyBilledRevenue, 2500, String(m.monthlyBilledRevenue));
   assert.equal(m.activeSubscribers, 3);
 }],
 ['19 micro zero revenue fault protection not 100', () => {
   const m = M.calculateMicroOtdrMetrics({ customers: [] }, { selectedPortId: 'sfp-port-01', faultPreset: 'FIBER_CUT_1400M', wavelength: '1577' });
   assert.equal(m.linkStatus, 'Critical');
   assert.ok(m.revenueProtectionRate < 100, String(m.revenueProtectionRate));
 }],
 ['20 micro svg forged optimal demoted, garbage finite/no crash', () => {
   const base = M.calculateMicroOtdrMetrics({ customers: [] }, { selectedPortId: 'sfp-port-01', faultPreset: 'FIBER_CUT_1400M', wavelength: '1577' });
   const forged = { ...base, linkStatus: 'Optimal', selectedWavelength: '<script>w</script>', thresholdDbm: NaN,
     events: [...base.events, { distanceM: 'x', type: 'junk', severity: 'Optimal', stepLossDb: NaN }] };
   const svg = M.renderMicroOtdrTraceSvg(forged, { compact: false });
   assert.ok(!svg.includes('<script>'));
   assert.ok(svg.includes('CRITICAL') && !svg.includes('LINK OPTIMAL'), svg.slice(-600));
   assert.ok(!svg.includes('NaN'), 'NaN in svg');
 }],
];
for (const [name, fn] of checks) test(name, fn);
