/**
 * install-splicer-otdr-jetting-js.test.js — Installation splicer/OTDR/
 * jetting JS batch (20 fixes). Invalid field evidence never certifies a
 * healthy splice, route or duct: NaN/bool/hex readings, Urdu-digit fold,
 * archived/offline spelling variants, duplicate customers and
 * voided/stale/strict-money revenue guards. Pattern-fake data only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SHAHDARA_SPLICER_UNITS, calculateElectrodeDynamics, calculateFusionSplicerMetrics,
} from '../dashboard-splicer.js';
import {
  calculateOtdrFaultMetrics, setOtdrSimulatedDistance, getOtdrSimulatedDistance,
} from '../dashboard-otdr.js';
import {
  calculateDuctClearance, calculateBlowingDynamics, calculateDuctJettingMetrics,
} from '../dashboard-jetting.js';

const unit = SHAHDARA_SPLICER_UNITS[0];

test('S1 NaN splicer readings never OPTIMAL/Excellent and stay finite', () => {
  const d = calculateElectrodeDynamics(unit, { arcCount: 'junk', cleaveAngleDeg: NaN, calibCurrentMa: 'x' });
  assert.notEqual(d.status, 'OPTIMAL');
  assert.ok(!d.cleaveRating.startsWith('Excellent'));
  assert.ok(Number.isFinite(d.wearPct) && Number.isFinite(d.estimatedLossDb));
});
test('S2 bool/array/hex splicer readings are invalid, not coerced', () => {
  const d = calculateElectrodeDynamics(unit, { arcCount: true, cleaveAngleDeg: [0.4], calibCurrentMa: '0xF' });
  assert.notEqual(d.status, 'OPTIMAL');
  assert.notEqual(d.effectiveArcs, 1);
});
test('S3 Urdu-digit splicer readings fold', () => {
  const d = calculateElectrodeDynamics(unit, { arcCount: '۱۵۰۰', cleaveAngleDeg: '۰٫۴', calibCurrentMa: '۱۵' });
  assert.equal(d.effectiveArcs, 1500);
  assert.equal(d.effectiveAngle, 0.4);
  assert.equal(d.effectiveCurrent, 15);
});
test('S4 negative splicer readings invalid, wear bounded', () => {
  const d = calculateElectrodeDynamics(unit, { arcCount: -500, cleaveAngleDeg: -2, calibCurrentMa: -15 });
  assert.notEqual(d.status, 'OPTIMAL');
  assert.ok(d.wearPct >= 0 && d.wearPct <= 100 && d.remainingArcs <= unit.maxRatedArcs);
});
test('S5 empty/placeholder area matches no splicer kit', () => {
  const m = calculateFusionSplicerMetrics({ customers: [
    { id: 'f1', area: '', status: 'Active', planRate: 2000 },
    { id: 'f2', area: 'unknown', status: 'Active', planRate: 2000 },
  ], bills: [] }, { referenceDate: '2026-10-16' });
  assert.ok(m.unitEvaluations.every((e) => e.matchedCustomerCount === 0));
});
test('S6 archived/offline spelling variants are not active subscribers', () => {
  const m = calculateFusionSplicerMetrics({ customers: [
    { id: 'f1', area: 'Shahdara Town', status: ' Archived ', planRate: 2000 },
    { id: 'f2', area: 'Shahdara Town', status: 'OFFLINE', planRate: 2000 },
    { id: 'f3', area: 'Shahdara Town', status: 'Active', planRate: 2000 },
  ], bills: [] }, { referenceDate: '2026-10-16' });
  assert.equal(m.unitEvaluations[0].activeCustomerCount, 1);
});
test('S7 duplicate customer and voided/hex bill count revenue once, strict', () => {
  const m = calculateFusionSplicerMetrics({ customers: [
    { id: 'f1', area: 'Shahdara Town', status: 'Active', planRate: 2000 },
    { id: 'F1', area: 'Shahdara Town', status: 'Active', planRate: 2000 },
  ], bills: [
    { customerId: 'f1', month: '2026-10', amount: 2000, voided: true },
    { customerId: 'f1', month: '2026-10', amount: '0x7D0' },
  ] }, { referenceDate: '2026-10-16' });
  assert.equal(m.unitEvaluations[0].matchedCustomerCount, 1);
  assert.equal(m.unitEvaluations[0].billedRevenue, 2000);
});
test('O1 invalid OTDR wavelength is not silently 1310 normal', () => {
  const o = calculateOtdrFaultMetrics({ customers: [] }, { routeId: 'saeed-park-feeder', wavelength: 999 });
  assert.notEqual(o.wavelength, 1310);
  assert.notEqual(o.fleetStatus, 'ALL FIBER ROUTES NORMAL');
});
test('O2 simulated distance: bool invalid, Urdu digits fold', () => {
  setOtdrSimulatedDistance(true);
  assert.equal(getOtdrSimulatedDistance(), null);
  setOtdrSimulatedDistance('۹۸۰');
  assert.equal(getOtdrSimulatedDistance(), 980);
  setOtdrSimulatedDistance(null);
});
test("O3 archived 'false' stays live, 'true'/status archived excluded", () => {
  const o = calculateOtdrFaultMetrics({ customers: [
    { id: 'f1', area: 'Saeed Park', archived: 'false', manualStatus: 'Active', packagePrice: 2000 },
    { id: 'f2', area: 'Saeed Park', archived: 'true', manualStatus: 'Offline', packagePrice: 2000 },
    { id: 'f3', area: 'Saeed Park', status: 'archived', manualStatus: 'Offline', packagePrice: 2000 },
  ] }, { routeId: 'saeed-park-feeder' });
  assert.equal(o.selectedRoute.totalSubscribers, 1);
  assert.equal(o.selectedRoute.offlineSubscribers, 0);
});
test('O4 offline spelling and serviceStatus variants counted', () => {
  const o = calculateOtdrFaultMetrics({ customers: [
    { id: 'f1', area: 'Saeed Park', manualStatus: ' Offline ', packagePrice: 2000 },
    { id: 'f2', area: 'Saeed Park', serviceStatus: 'OFFLINE', packagePrice: 2000 },
  ] }, { routeId: 'saeed-park-feeder' });
  assert.equal(o.selectedRoute.offlineSubscribers, 2);
});
test('O5 duplicate customer makes no false fiber break', () => {
  const o = calculateOtdrFaultMetrics({ customers: [
    { id: 'f1', area: 'Saeed Park', manualStatus: 'Offline', packagePrice: 2000 },
    { id: 'F1', area: 'Saeed Park', manualStatus: 'Offline', packagePrice: 2000 },
  ] }, { routeId: 'saeed-park-feeder' });
  assert.equal(o.selectedRoute.totalSubscribers, 1);
  assert.notEqual(o.selectedRoute.faultSeverity, 'critical');
});
test('O6 mohalla fallback matches OTDR route area', () => {
  const o = calculateOtdrFaultMetrics({ customers: [
    { id: 'f1', mohalla: 'Saeed Park', manualStatus: 'Active', packagePrice: 2000 },
  ] }, { routeId: 'saeed-park-feeder' });
  assert.equal(o.selectedRoute.totalSubscribers, 1);
});
test('O7 OTDR at-risk strict money: Urdu price folds, voided/bool/hex rejected', () => {
  const o = calculateOtdrFaultMetrics({ customers: [
    { id: 'f1', area: 'Saeed Park', manualStatus: 'Offline', packagePrice: '۲۵۰۰', bills: [{ amount: -5000, voided: true }] },
    { id: 'f2', area: 'Saeed Park', manualStatus: 'Offline', packagePrice: true, bills: [{ amount: '0x9C4' }] },
  ] }, { routeId: 'saeed-park-feeder' });
  assert.equal(o.selectedRoute.atRiskRevenuePkr, 2500);
});
test('J1 invalid duct clearance never OPTIMAL', () => {
  assert.notEqual(calculateDuctClearance({ ductInnerDiaMm: 'junk', cableOuterDiaMm: 6 }).clearanceStatus, 'OPTIMAL');
});
test('J2 invalid blowing dynamics never SAFE and stay finite', () => {
  const b = calculateBlowingDynamics({ routeLengthM: -500, cableWeightKgM: NaN, cableStiffnessNm2: 'x', bendAnglesDegrees: [45, 'junk'] });
  assert.notEqual(b.bucklingStatus, 'SAFE');
  assert.ok(Number.isFinite(b.pCritN) && Number.isFinite(b.maxJettingDistanceM));
});
test('J3 NaN friction not OPTIMAL, Urdu friction folds to critical', () => {
  const j = calculateDuctJettingMetrics({ customers: [] }, { routeId: 'jet-gt-01', frictionOverride: 'junk', referenceDate: '2026-10-16' });
  assert.notEqual(j.evaluation.statusTier, 'OPTIMAL');
  const j2 = calculateDuctJettingMetrics({ customers: [] }, { routeId: 'jet-gt-01', frictionOverride: '۰٫۲۸', referenceDate: '2026-10-16' });
  assert.equal(j2.evaluation.effectiveFriction, 0.28);
  assert.equal(j2.evaluation.statusTier, 'CRITICAL');
});
test("J4 archived 'false' live, duplicate once, archived excluded (jetting)", () => {
  const j = calculateDuctJettingMetrics({ customers: [
    { id: 'f1', area: 'Main Bazaar', archived: 'false', serviceStatus: 'active', bills: [{ month: '2026-10', amount: 3000 }] },
    { id: 'F1', area: 'Main Bazaar', serviceStatus: 'active', bills: [{ month: '2026-10', amount: 4000 }] },
    { id: 'f2', area: 'Main Bazaar', archived: 'true', serviceStatus: 'active', bills: [{ month: '2026-10', amount: 9000 }] },
  ] }, { routeId: 'jet-mb-03', referenceDate: '2026-10-16' });
  assert.equal(j.evaluation.areaCustomersCount, 1);
  assert.equal(j.evaluation.monthlyRevenue, 3000);
});
test('J5 active/offline spelling and manualStatus fallback (jetting)', () => {
  const j = calculateDuctJettingMetrics({ customers: [
    { id: 'f1', area: 'Main Bazaar', serviceStatus: ' Active ', bills: [] },
    { id: 'f2', area: 'Main Bazaar', manualStatus: 'Offline', bills: [] },
  ] }, { routeId: 'jet-mb-03', referenceDate: '2026-10-16' });
  assert.equal(j.evaluation.activeSubscribers, 1);
  assert.equal(j.evaluation.offlineSubscribers, 1);
});
test('J6 stale/voided/hex bill is not current jetting revenue', () => {
  const j = calculateDuctJettingMetrics({ customers: [
    { id: 'f1', area: 'Main Bazaar', serviceStatus: 'active', bills: [{ month: '2026-09', amount: 7000 }] },
    { id: 'f2', area: 'Main Bazaar', serviceStatus: 'active', bills: [
      { month: '2026-10', amount: 3000, voided: true },
      { month: '2026-10', amount: '0xBB8' },
    ] },
  ] }, { routeId: 'jet-mb-03', referenceDate: '2026-10-16' });
  assert.equal(j.evaluation.monthlyRevenue, 0);
});
