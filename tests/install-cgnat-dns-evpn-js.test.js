// Installation JS batch: dashboard-cgnat + dashboard-dns + dashboard-evpn.
// Invalid/forged evidence never certifies healthy, strict-number/flag guards,
// duplicate/voided ledger rows counted once. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as CG from '../dashboard-cgnat.js';
import * as DNS from '../dashboard-dns.js';
import * as EV from '../dashboard-evpn.js';

const p0 = CG.SHAHDARA_CGNAT_POOLS[0];
const v0 = EV.SHAHDARA_EVPN_VNIS[0];

test('cgnat capacity strict-number with Urdu fold', () => {
  assert.equal(CG.calculatePortBlockCapacity(true, 512), 126);
  assert.equal(CG.calculatePortBlockCapacity('0x10', 512), 126);
  assert.equal(CG.calculatePortBlockCapacity(Infinity, 512), 126);
  assert.equal(CG.calculatePortBlockCapacity('۲', '۵۱۲'), 252);
});
test('cgnat overrides NaN/Infinity finite defaults', () => {
  const d = CG.calculateCgnatDynamics(p0, { blockSize: NaN, subscriberCount: Infinity, sessionLoad: true, peakMultiplier: '0x2' });
  assert.equal(d.blockSize, 1024);
  assert.equal(d.subscriberCount, p0.activeSubscribers);
  assert.ok(Number.isFinite(d.poolUtilizationPct) && Number.isFinite(d.effectiveSessionsPerSub));
});
test('cgnat overrides Urdu-digit fold', () => {
  const d = CG.calculateCgnatDynamics(p0, { blockSize: '۵۱۲', subscriberCount: '۱۰۰۰' });
  assert.equal(d.blockSize, 512);
  assert.equal(d.subscriberCount, 1000);
});
test('cgnat damaged pool sanitized, no crash, penalty never negative', () => {
  const d = CG.calculateCgnatDynamics({ ...p0, publicIpCount: -2, monthlyRevenuePkr: -1000, activeSubscribers: 'x', allocationMode: 123, secondaryAreas: 'Baradari' });
  assert.ok(d.publicIpCount >= 0 && d.penaltyPkr >= 0 && d.revenueAtRiskPkr >= 0);
  assert.ok(Array.isArray(d.secondaryAreas) && Number.isFinite(d.poolUtilizationPct));
});
test('cgnat deterministic mode case fold', () => {
  const d = CG.calculateCgnatDynamics({ ...p0, allocationMode: 'deterministic pba' });
  assert.equal(d.isDeterministic, true);
  assert.equal(d.syslogStorageSavingsPct, 99.8);
});
test('cgnat metrics duplicate/null once, strict totals', () => {
  const m = CG.calculateCgnatMetrics([p0, p0, null, { ...CG.SHAHDARA_CGNAT_POOLS[1], monthlyRevenuePkr: '0x10', publicIpCount: true }]);
  assert.equal(m.totalPools, 2);
  assert.equal(m.totalRevenuePkr, p0.monthlyRevenuePkr);
  assert.equal(m.totalPublicIps, p0.publicIpCount);
});
test('cgnat report damaged input finite, no NaN or row break', () => {
  const r = CG.generateCgnatReport({ poolCode: '=x', poolName: 'n\r\nEVIL', secondaryAreas: 'x', blockSize: NaN, poolUtilizationPct: NaN, monthlyRevenuePkr: NaN, penaltyPkr: NaN }, { totalPools: NaN });
  assert.ok(!r.includes('NaN') && !r.includes('\r\nEVIL'));
});
test('dns cache ratio setter strict-number with Urdu fold', () => {
  DNS.resetDnsSimState();
  DNS.setDnsCacheHitRatio(true); assert.equal(DNS.getDnsCacheHitRatio(), null);
  DNS.setDnsCacheHitRatio('0x10'); assert.equal(DNS.getDnsCacheHitRatio(), null);
  DNS.setDnsCacheHitRatio('۹۰'); assert.equal(DNS.getDnsCacheHitRatio(), 90);
  DNS.resetDnsSimState();
});
test('dns clock drift setter strict-number with Urdu fold', () => {
  DNS.resetDnsSimState();
  DNS.setDnsClockDriftMs(Infinity); assert.equal(DNS.getDnsClockDriftMs(), null);
  DNS.setDnsClockDriftMs('۶۰۰۰۰'); assert.equal(DNS.getDnsClockDriftMs(), 60000);
  DNS.resetDnsSimState();
});
test('dns resolver/forwarder trim, forged refused', () => {
  DNS.resetDnsSimState();
  DNS.setDnsSelectedResolver(' dns-bar-02 '); assert.equal(DNS.getDnsSelectedResolver(), 'dns-bar-02');
  DNS.setDnsSelectedResolver('__proto__'); assert.equal(DNS.getDnsSelectedResolver(), 'dns-bar-02');
  DNS.setDnsUpstreamForwarder(' goog-8888 '); assert.equal(DNS.getDnsUpstreamForwarder(), 'goog-8888');
  DNS.resetDnsSimState();
});
test('dns latency strict-number finite with Urdu fold', () => {
  const r = DNS.calculateDnsLatency('۹۰', Infinity, { cacheLatencyMs: NaN, iterativeLatencyMs: '0x10' });
  assert.equal(r.hitRatioPct, 90);
  assert.ok(Number.isFinite(r.weightedLatencyMs) && Number.isFinite(r.fwdLatMs));
});
test('dnssec unknown mode falls to strict, drift Urdu fold', () => {
  const a = DNS.calculateDnssecValidation('bogus', 0);
  assert.equal(a.mode, 'strict');
  assert.equal(a.status, 'SECURE & OPTIMAL');
  const b = DNS.calculateDnssecValidation(' STRICT ', '۶۰۰۰۰۰');
  assert.equal(b.clockDriftMs, 600000);
  assert.equal(b.status, 'CRITICAL BOGUS FAILURES');
});
test('dns metrics archived-false live, duplicate/voided/strict ledger, exact area', () => {
  DNS.resetDnsSimState();
  const m = DNS.calculateDnsMetrics({ customers: [
    { id: 1, area: 'Shahdara Town', archived: 'false', packagePrice: '۲۵۰۰', bills: [{ id: 'b1', dueAmount: '۱۰۰۰' }, { id: 'b1', dueAmount: 1000 }, { id: 'b2', dueAmount: 900, status: 'voided' }, { id: 'b3', dueAmount: '0x10' }] },
    { id: '1', area: 'Shahdara Town', packagePrice: 2500, bills: [{ dueAmount: 500 }] },
    { id: 2, area: 'Town', packagePrice: 9999, bills: [{ dueAmount: 9999 }] },
    null
  ] });
  const s = m.resolvers.find(r => r.id === 'dns-shd-01');
  assert.equal(s.linkedSubscribers, 1);
  assert.equal(s.monthlyRevenue, 2500);
  assert.equal(s.duesAtRisk, 1000);
});
test('dns metrics options trim/fold, forged fallback', () => {
  DNS.resetDnsSimState();
  const m = DNS.calculateDnsMetrics({ customers: [] }, { selectedResolverId: ' dns-bar-02 ', forwarderId: ' goog-8888 ', dnssecMode: ' PERMISSIVE ' });
  assert.equal(m.selectedResolver.id, 'dns-bar-02');
  assert.equal(m.selectedResolver.forwarder.id, 'goog-8888');
  assert.equal(m.selectedResolver.dnssec.mode, 'permissive');
  const n = DNS.calculateDnsMetrics({ customers: [] }, { selectedResolverId: '__proto__', forwarderId: 'bogus', dnssecMode: 'bogus' });
  assert.equal(n.selectedResolver.id, 'dns-shd-01');
  assert.equal(n.selectedResolver.dnssec.mode, 'strict');
});
test('evpn setters flag/strict-number/Urdu fold', () => {
  EV.resetEvpnSimState();
  EV.setEvpnArpSuppression('false'); assert.equal(EV.getEvpnArpSuppression(), false);
  EV.setEvpnTrafficSurgePct(true); assert.equal(EV.getEvpnTrafficSurgePct(), 0);
  EV.setEvpnTrafficSurgePct('۵۰'); assert.equal(EV.getEvpnTrafficSurgePct(), 50);
  EV.setEvpnUnderlayMtu('0x10'); assert.equal(EV.getEvpnUnderlayMtu(), 9100);
  EV.setEvpnUnderlayMtu('۹۱۰۰'); assert.equal(EV.getEvpnUnderlayMtu(), 9100);
  EV.resetEvpnSimState();
});
test('evpn vni/irb/replication trim fold, forged refused', () => {
  EV.resetEvpnSimState();
  EV.setEvpnSelectedVni(' evpn-vni-10020 '); assert.equal(EV.getEvpnSelectedVni(), 'evpn-vni-10020');
  EV.setEvpnSelectedIrbMode(' asymmetric_irb '); assert.equal(EV.getEvpnSelectedIrbMode(), 'ASYMMETRIC_IRB');
  EV.setEvpnSelectedReplication(' pim_sm '); assert.equal(EV.getEvpnSelectedReplication(), 'PIM_SM');
  EV.setEvpnSelectedVni('__proto__'); assert.equal(EV.getEvpnSelectedVni(), 'evpn-vni-10020');
  EV.resetEvpnSimState();
});
test('evpn dynamics NaN/unknown finite defaults, false-string off', () => {
  const d = EV.calculateEvpnDynamics(v0, 'bogus', 'bogus', 'false', NaN, NaN);
  assert.equal(d.irbMode, 'SYMMETRIC_IRB');
  assert.equal(d.replicationMode, 'HER');
  assert.equal(d.arpSuppression, false);
  assert.equal(d.trafficSurgePct, 0);
  assert.equal(d.underlayMtu, 9100);
  assert.ok(Number.isFinite(d.effectiveLatencyMs));
});
test('evpn damaged vni sanitized finite', () => {
  const d = EV.calculateEvpnDynamics({ ...v0, vtepLeaves: 'x', arpRequestsSec: -5, bumTrafficMbps: NaN, baseLatencyMs: -1, totalMacsLearned: '0x10' }, 'SYMMETRIC_IRB', 'HER', true, 0, 9100);
  assert.ok(d.vtepCount >= 1 && Number.isFinite(d.effectiveBumMbps) && d.effectiveLatencyMs >= 0 && d.type2MacIpCount >= 0);
});
test('evpn metrics duplicate/null/archived-false, exact area, voided/strict bills', () => {
  EV.resetEvpnSimState();
  const m = EV.calculateEvpnMetrics({
    customers: [
      { id: 1, area: 'Shahdara Town', archived: 'false', packagePrice: 1500 },
      { id: '1', area: 'Shahdara Town', packagePrice: 1500 },
      { id: 2, area: '', packagePrice: 9999 },
      { id: 3, area: 'Town', packagePrice: 9999 },
      null
    ],
    bills: [
      { id: 'b1', customerId: '1', amount: '۲۵۰۰' },
      { id: 'b1', customerId: 1, amount: 2500 },
      { id: 'b2', customerId: 1, amount: 900, status: 'voided' }
    ]
  });
  assert.equal(m.subscribers.matchedSubscribers, 1);
  assert.equal(m.subscribers.totalMonthlyRevenueAtRisk, 2500);
});
test('evpn report damaged input no NaN/undefined', () => {
  const r = EV.generateEvpnReport({ vni: { id: 'x', vni: NaN, l3Vni: NaN }, dynamics: { underlayMtu: NaN, effectiveLatencyMs: NaN, totalEvpnNlriCount: NaN }, subscribers: { matchedSubscribers: NaN, totalMonthlyRevenueAtRisk: NaN } });
  assert.ok(!r.includes('NaN') && !r.includes('undefined'));
});
