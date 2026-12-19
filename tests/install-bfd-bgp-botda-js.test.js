// Installation JS batch: dashboard-bfd + dashboard-bgp + dashboard-botda.
// Invalid/forged evidence never certifies healthy, strict-number/flag guards,
// duplicate/voided ledger rows counted once. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as BFD from '../dashboard-bfd.js';
import * as BGP from '../dashboard-bgp.js';
import * as BOT from '../dashboard-botda.js';

const s0 = BFD.SHAHDARA_BFD_SESSIONS[0];
const r0 = BOT.SHAHDARA_BOTDA_ROUTES[0];

test('bfd NaN tx falls back finite, never NaN detection', () => {
  const d = BFD.calculateBfdDynamics(s0, { desiredMinTxMs: NaN });
  assert.equal(d.timing.detectionTimeMs, 150);
});
test('bfd damaged baseline/revenue sanitized', () => {
  const d = BFD.calculateBfdDynamics({ ...s0, baselineTxIntervalMs: -50, baselineRxIntervalMs: -50, baselineMultiplier: -3, monthlyRevenuePkr: -1000, subscribersCount: 'x' }, { diagCode: 7 });
  assert.ok(d.timing.detectionTimeMs > 0 && Number.isFinite(d.timing.detectionTimeMs));
  assert.ok(d.penaltyPkr >= 0);
});
test('bfd echoSupported/hardwareOffload false-string stays off', () => {
  const d = BFD.calculateBfdDynamics({ ...s0, echoSupported: 'false', hardwareOffload: 'false' }, { echoEnabled: true });
  assert.equal(d.echoEnabled, false);
  assert.equal(d.timing.detectionTimeMs, 150);
  assert.equal(d.reliability.hardwareOffload, false);
});
test('bfd diagCode Urdu digit folds to AdminDown', () => {
  const d = BFD.calculateBfdDynamics(s0, { diagCode: '۷' });
  assert.equal(d.state, 'AdminDown');
  assert.equal(d.status, 'Critical');
});
test('bfd packet-drop NaN finite zero flap', () => {
  const d = BFD.calculateBfdDynamics(s0, { simulatedPacketDropPct: NaN });
  assert.equal(d.reliability.falseFlapPct, 0);
});
test('bfd metrics duplicate/null/strict-money once', () => {
  const m = BFD.calculateBfdMetrics([s0, s0, null, { ...BFD.SHAHDARA_BFD_SESSIONS[1], monthlyRevenuePkr: '0x10', subscribersCount: true }]);
  assert.equal(m.totalSessions, 2);
  assert.equal(m.totalRevenuePkr, s0.monthlyRevenuePkr);
  assert.equal(m.totalSubscribers, 420);
});
test('bfd csv formula/CR cells guarded', () => {
  const d = BFD.calculateBfdDynamics({ ...s0, id: '=cmd', name: '=HYPERLINK("x")\r\nEVIL', interface: '+cmd' });
  const csv = BFD.exportBfdCsv(d);
  assert.ok(csv.includes('"\'=cmd"'));
  assert.ok(csv.includes('"\'=HYPERLINK'));
  assert.equal(csv.split('\r\n').length, 2);
});
test('bgp flap penalty strict-number + Urdu fold', () => {
  assert.equal(BGP.calculateBgpFlapPenalty(true, 0).currentPenalty, 0);
  assert.equal(BGP.calculateBgpFlapPenalty('0x10', 0).currentPenalty, 0);
  assert.equal(BGP.calculateBgpFlapPenalty('۲', 0).currentPenalty, 2000);
  assert.ok(Number.isFinite(BGP.calculateBgpFlapPenalty(Infinity, 0).currentPenalty));
});
test('bgp convergence strict-number finite', () => {
  assert.ok(Number.isFinite(BGP.calculateRouteConvergenceTime(Infinity, 30, 60)));
  assert.equal(BGP.calculateRouteConvergenceTime('0x10', 30, 60), 12);
});
test('bgp setters strict + Urdu fold', () => {
  BGP.resetBgpSimState();
  BGP.setBgpFlapCount(Infinity);
  assert.equal(BGP.getBgpFlapCount(), null);
  BGP.setBgpFlapCount('۵');
  assert.equal(BGP.getBgpFlapCount(), 5);
  BGP.setBgpSuppressThreshold('۳۵۰۰');
  assert.equal(BGP.getBgpSuppressThreshold(), 3500);
  BGP.resetBgpSimState();
});
test('bgp customers archived-false live, duplicate/damaged once', () => {
  BGP.resetBgpSimState();
  const m = BGP.calculateBgpPeeringMetrics({ customers: [
    { id: 1, area: 'Shahdara Town', isArchived: 'false' },
    { id: '1', area: 'Shahdara Town', isArchived: false },
    { id: 'x', area: 123 }, null
  ], bills: [] });
  assert.equal(m.selectedPeer.linkedSubscribers, 1);
});
test('bgp bills duplicate/voided/strict/canonical-id once', () => {
  BGP.resetBgpSimState();
  const m = BGP.calculateBgpPeeringMetrics({
    customers: [{ id: 1, area: 'Shahdara Town' }],
    bills: [
      { id: 'b1', customerId: '1', balance: '۲۵۰۰' },
      { id: 'b1', customerId: 1, balance: 2500 },
      { id: 'b2', customerId: 1, balance: '0x10' },
      { id: 'b3', customerId: 1, balance: 900, status: 'voided' },
      { id: 'b4', customerId: 1, balance: true }
    ]
  });
  assert.equal(m.selectedPeer.linkedDues, 2500);
});
test('bgp area exact canonical fold, not substring', () => {
  BGP.resetBgpSimState();
  const m = BGP.calculateBgpPeeringMetrics({
    customers: [{ id: 'a', area: 'Town' }, { id: 'b', area: ' shahdara  town\u200b' }],
    bills: [{ id: 'x', customerId: 'a', balance: 9999 }, { id: 'y', customerId: 'b', balance: 1000 }]
  });
  assert.equal(m.selectedPeer.linkedSubscribers, 1);
  assert.equal(m.selectedPeer.linkedDues, 1000);
});
test('bgp selected peer forged refused, trim accepted', () => {
  BGP.resetBgpSimState();
  BGP.setBgpSelectedPeer('__proto__');
  assert.equal(BGP.getBgpSelectedPeer(), BGP.SHAHDARA_BGP_PEERS[0].id);
  BGP.setBgpSelectedPeer(' bgp-ptcl-02 ');
  assert.equal(BGP.getBgpSelectedPeer(), 'bgp-ptcl-02');
  BGP.resetBgpSimState();
});
test('botda spatial resolution strict + Urdu fold', () => {
  assert.equal(BOT.calculateSpatialResolutionMeters(-30), 3.06);
  assert.equal(BOT.calculateSpatialResolutionMeters(Infinity), 3.06);
  assert.equal(BOT.calculateSpatialResolutionMeters('۳۰'), 3.06);
  assert.equal(BOT.calculateSpatialResolutionMeters(true), 3.06);
});
test('botda bfs zero-temp valid, strict strain, Urdu fold', () => {
  assert.equal(BOT.calculateBfsShiftMhz(0, 0).thermalShiftMhz, -21.4);
  assert.equal(BOT.calculateBfsShiftMhz(20, '0x10').strainShiftMhz, 0);
  assert.equal(BOT.calculateBfsShiftMhz(20, '۵۰۰').strainShiftMhz, 24);
});
test('botda linewidth strict-number default', () => {
  assert.equal(BOT.calculateBgsLinewidthMhz(Infinity), BOT.calculateBgsLinewidthMhz(30));
  assert.equal(BOT.calculateBgsLinewidthMhz(true), BOT.calculateBgsLinewidthMhz(30));
});
test('botda overrides NaN/Infinity finite default', () => {
  const d = BOT.calculateBotdaDynamics(r0, { pumpPulseNs: NaN, tempOffsetC: NaN, strainOffsetUstrain: Infinity });
  assert.ok(Number.isFinite(d.maxTempObserved) && Number.isFinite(d.maxStrainObserved));
  assert.equal(d.pumpPulseNs, 30);
  assert.ok(Number.isFinite(d.spatialResolutionM));
});
test('botda damaged route/hotspot excluded finite', () => {
  const d = BOT.calculateBotdaDynamics({ ...r0, baselineTempC: NaN, baselineStrainUstrain: '0x10', lengthKm: -5, monthlyRevenuePkr: -100,
    hotspots: [null, { name: 'x', nominalTempC: NaN, nominalStrainUstrain: Infinity, distanceKm: 'x' }] });
  assert.ok(Number.isFinite(d.maxTempObserved) && Number.isFinite(d.maxStrainObserved) && Number.isFinite(d.totalOpticalLossDb));
  assert.ok(d.penaltyPkr >= 0);
  assert.equal(d.evaluatedHotspots.length, 0);
});
test('botda metrics duplicate/null once', () => {
  const m = BOT.calculateBotdaMetrics([r0, r0, null]);
  assert.equal(m.totalRoutes, 1);
  assert.equal(m.totalRevenuePkr, r0.monthlyRevenuePkr);
  assert.equal(m.totalSubscribers, 420);
});
