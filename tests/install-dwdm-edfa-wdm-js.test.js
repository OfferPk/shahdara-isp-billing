// Installation JS batch: dashboard-dwdm + dashboard-edfa-cascade +
// wdm-converter-matcher. Invalid/forged evidence never certifies OPTIMAL,
// FEC-compliant or in-stock on the healthy side. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../dashboard-dwdm.js';
import * as E from '../dashboard-edfa-cascade.js';
import * as W from '../wdm-converter-matcher.js';

const checks = [
 ['1 dwdm Infinity/garbage/boolean launch never OPTIMAL', () => {
   for (const bad of [Infinity, -Infinity, NaN, 'garbage', true, '', null, undefined]) {
     const r = D.calculateOsnrBudget(bad, 6.5, 5.2, 1);
     assert.notEqual(r.healthTier, 'OPTIMAL', String(bad));
     assert.ok(Number.isFinite(r.fecMarginDb));
     assert.equal(r.healthClass, 'badge-danger');
   }
 }],
 ['2 dwdm negative span loss / negative NF never inflate OSNR', () => {
   assert.notEqual(D.calculateOsnrBudget(2, -20, 5.2, 1).healthTier, 'OPTIMAL');
   const r = D.calculateOsnrBudget(2, 6.5, -5, 1);
   assert.notEqual(r.healthTier, 'OPTIMAL');
   assert.ok(r.accumulatedOsnrDb <= 48.3);
 }],
 ['3 dwdm forged negative/invalid FEC threshold never huge margin', () => {
   for (const bad of [-100, 'garbage', Infinity, true]) {
     const r = D.calculateOsnrBudget(2, 6.5, 5.2, 1, { sdFecThresholdDb: bad });
     assert.ok(r.fecMarginDb < 60, String(bad));
     assert.notEqual(r.healthTier, 'OPTIMAL');
   }
   // Missing threshold still defaults to the documented 12.8 dB.
   assert.equal(D.calculateOsnrBudget(2, 6.5, 5.2, 1).sdFecThresholdDb, 12.8);
 }],
 ['4 dwdm Infinity/invalid span count finite fail-side', () => {
   for (const bad of [Infinity, 'garbage', 0, -3, true]) {
     const r = D.calculateOsnrBudget(2, 6.5, 5.2, bad);
     assert.ok(Number.isFinite(r.fecMarginDb), String(bad));
     assert.notEqual(r.healthTier, 'OPTIMAL');
   }
   // Documented good path unchanged.
   const ok = D.calculateOsnrBudget(2.0, 6.5, 5.2, 1, { sdFecThresholdDb: 12.8 });
   assert.equal(ok.singleSpanOsnrDb, 48.3);
   assert.equal(ok.healthTier, 'OPTIMAL');
 }],
 ['5 dwdm setters blank/garbage/boolean clear to default, Urdu digits fold', () => {
   D.resetDwdmSimState();
   D.setDwdmFiberLossCoeff('');
   assert.equal(D.getDwdmFiberLossCoeff(), null);
   D.setDwdmFiberLossCoeff('۰٫۲۸');
   assert.equal(D.getDwdmFiberLossCoeff(), 0.28);
   D.setDwdmEdfaNoiseFigure(true);
   assert.equal(D.getDwdmEdfaNoiseFigure(), null);
   D.setDwdmSpanCount('garbage');
   assert.equal(D.getDwdmSpanCount(), null);
   D.setDwdmSpanCount('۴');
   assert.equal(D.getDwdmSpanCount(), 4);
   D.resetDwdmSimState();
 }],
 ['6 dwdm blank/placeholder area customer links to no channel', () => {
   for (const area of ['', '  ', 'N/A', '-', 'unknown', null, undefined]) {
     const m = D.calculateDwdmMetrics({ customers: [{ id: 'c1', area, status: 'Active', packagePrice: 3000, bills: [{ dueAmount: 3000 }] }] });
     assert.equal(m.totalSubscribersCovered, 0, String(area));
   }
 }],
 ['7 dwdm duplicate customer id counted once per channel', () => {
   const m = D.calculateDwdmMetrics({ customers: [
     { id: 'c1', area: 'Shahdara Town', status: 'Active', packagePrice: 3000, bills: [{ dueAmount: 3000 }] },
     { id: 'c1', area: 'Shahdara Town', status: 'Active', packagePrice: 3000, bills: [{ dueAmount: 3000 }] },
   ]});
   const ch = m.channels.find((c) => c.id === 'dwdm-ch-21');
   assert.equal(ch.linkedSubscribers, 1);
   assert.equal(ch.monthlyRevenue, 3000);
   assert.equal(ch.duesAtRisk, 3000);
 }],
 ['8 dwdm money strict: zero price no fake 1500, invalid money excluded', () => {
   const m = D.calculateDwdmMetrics({ customers: [
     { id: 'c1', area: 'Shahdara Town', status: 'Active', packagePrice: 0, bills: [{ dueAmount: -500 }] },
     { id: 'c2', area: 'Shahdara Town', status: 'Active', packagePrice: Infinity, bills: [{ dueAmount: true }] },
     { id: 'c3', area: 'Shahdara Town', status: 'Active', packagePrice: '۳۰۰۰', bills: [{ dueAmount: '۱۵۰۰' }] },
   ]});
   const ch = m.channels.find((c) => c.id === 'dwdm-ch-21');
   assert.equal(ch.monthlyRevenue, 3000);
   assert.equal(ch.duesAtRisk, 1500);
 }],
 ['9 dwdm archived false-string kept, lowercase active counted, true excluded', () => {
   const m = D.calculateDwdmMetrics({ customers: [
     { id: 'c1', area: 'Shahdara Town', status: 'active', archived: 'false', packagePrice: 3000, bills: [] },
     { id: 'c2', area: 'Shahdara Town', status: 'Active', archived: true, packagePrice: 3000, bills: [] },
     { id: 'c3', area: 'Shahdara Town', status: 'Active', archived: 'true', packagePrice: 3000, bills: [] },
   ]});
   const ch = m.channels.find((c) => c.id === 'dwdm-ch-21');
   assert.equal(ch.linkedSubscribers, 1);
   assert.equal(ch.activeSubscribers, 1);
 }],
 ['10 edfa Infinity/garbage OSNR evidence never FEC-compliant', () => {
   for (const args of [[Infinity, 4.5, 5.2, 3], ['garbage', 'garbage', 'garbage', 'garbage'], [2, 4.5, 5.2, Infinity], [true, 4.5, 5.2, 3]]) {
     const r = E.calculateCascadedOsnr(...args);
     assert.equal(r.isSdFecCompliant, false, JSON.stringify(args));
     assert.equal(r.isHdFecCompliant, false);
     assert.ok(Number.isFinite(r.osnrDb));
   }
   const ok = E.calculateCascadedOsnr(2.0, 4.5, 5.2, 3);
   assert.equal(ok.osnrDb, 45.5);
   assert.equal(ok.isSdFecCompliant, true);
 }],
 ['11 edfa negative span loss / NF never inflate OSNR', () => {
   const r = E.calculateCascadedOsnr(2, -10, -5, 1);
   assert.equal(r.isSdFecCompliant, false);
   assert.ok(r.osnrDb <= 52.8);
 }],
 ['12 edfa gain ripple false-string DGE not nominal, invalid spans critical', () => {
   assert.notEqual(E.calculateGainRipple(4, 'false').rippleStatus, 'nominal');
   assert.equal(E.calculateGainRipple(4, 'false').peakRippleDb, 8.8);
   assert.equal(E.calculateGainRipple(4, true).peakRippleDb, 0.35);
   assert.equal(E.calculateGainRipple('garbage', true).rippleStatus, 'critical');
   assert.equal(E.calculateGainRipple(Infinity, true).rippleStatus, 'critical');
 }],
 ['13 edfa transient surge unknown/proto AGC mode worst-case, setter own-property', () => {
   for (const mode of ['UNKNOWN_MODE', 'constructor', 'toString', '', null]) {
     const r = E.calculateTransientSurge(mode, true);
     assert.equal(r.surgeStatus, 'critical', String(mode));
     assert.equal(r.transientSurgeDb, 4.2);
   }
   assert.equal(E.calculateTransientSurge('FAST_HARDWARE', true).surgeStatus, 'nominal');
   assert.equal(E.calculateTransientSurge('FAST_HARDWARE', 'false').transientSurgeDb, 0);
   E.resetEdfaSimState();
   E.setEdfaAgcModeCode('constructor');
   assert.equal(E.getEdfaAgcModeCode(), 'FAST_HARDWARE');
   E.resetEdfaSimState();
 }],
 ['14 edfa channels override strict whole capped at 96 grid', () => {
   E.resetEdfaSimState();
   E.setEdfaChannelsOverride('12abc');
   assert.equal(E.getEdfaChannelsOverride(), null);
   E.setEdfaChannelsOverride(1000000000);
   assert.equal(E.getEdfaChannelsOverride(), null);
   E.setEdfaChannelsOverride(true);
   assert.equal(E.getEdfaChannelsOverride(), null);
   E.setEdfaChannelsOverride('۴۰');
   assert.equal(E.getEdfaChannelsOverride(), 40);
   E.resetEdfaSimState();
 }],
 ['15 edfa dynamics invalid channels fallback finite, false-strings parsed', () => {
   E.resetEdfaSimState();
   for (const bad of [-5, Infinity, 'garbage', true, 0]) {
     const dyn = E.calculateEdfaCascadeDynamics({}, { channels: bad });
     assert.ok(Number.isFinite(dyn.totalOpticalPowerDbm), String(bad));
     assert.ok(dyn.link.activeChannels > 0 && dyn.link.activeChannels <= 96);
   }
   const dyn = E.calculateEdfaCascadeDynamics({}, { dgeEnabled: 'false', channelDrop: 'false' });
   assert.equal(dyn.dgeEnabled, false);
   assert.equal(dyn.isChannelDropSimulated, false);
   assert.equal(dyn.ripple.rippleStatus, 'critical');
   E.resetEdfaSimState();
 }],
 ['16 wdm qty strict: boolean/hex dropped, Urdu digit folded', () => {
   assert.equal(W.sanitizeConverterSideMovements([{ id: 'WDM-101', side: 'A', kind: 'in', qty: true, date: '2026-10-01' }]).length, 0);
   assert.equal(W.sanitizeConverterSideMovements([{ id: 'WDM-101', side: 'A', kind: 'in', qty: '0x2', date: '2026-10-01' }]).length, 0);
   const kept = W.sanitizeConverterSideMovements([{ id: 'WDM-101', side: 'A', kind: 'in', qty: '۲', date: '2026-10-01' }]);
   assert.equal(kept.length, 1);
   assert.equal(kept[0].qty, 2);
   assert.throws(() => W.addConverterSideMovement([], { side: 'A', kind: 'in', qty: true, date: '2026-10-01' }), /positive whole number/);
 }],
 ['17 wdm calendar-valid dates only', () => {
   for (const date of ['2026-13-45', '2026-02-30', '0000-01-01', '2026-00-10']) {
     assert.equal(W.sanitizeConverterSideMovements([{ id: 'WDM-101', side: 'A', kind: 'in', qty: 1, date }]).length, 0, date);
   }
   assert.throws(() => W.addConverterSideMovement([], { side: 'A', kind: 'in', qty: 1, date: '2026-02-30' }), /valid date/);
   assert.equal(W.sanitizeConverterSideMovements([{ id: 'WDM-101', side: 'A', kind: 'in', qty: 1, date: '2024-02-29' }]).length, 1);
 }],
 ['18 wdm duplicate movement id counted once, placeholder id/note blanked', () => {
   const rows = W.sanitizeConverterSideMovements([
     { id: 'WDM-101', side: 'A', kind: 'in', qty: 4, date: '2026-10-01' },
     { id: 'WDM-101', side: 'A', kind: 'in', qty: 4, date: '2026-10-01' },
   ]);
   assert.equal(rows.length, 1);
   const ph = W.sanitizeConverterSideMovements([{ id: 'N/A', side: 'A', kind: 'in', qty: 2, date: '2026-10-01', note: 'unknown' }]);
   assert.equal(ph[0].id, '');
   assert.equal(ph[0].note, '');
 }],
 ['19 wdm pairs/available never negative on over-issued log', () => {
   const p = W.buildConverterPairing([
     { id: 'WDM-101', side: 'A', kind: 'out', qty: 3, date: '2026-10-01' },
     { id: 'WDM-102', side: 'B', kind: 'in', qty: 2, date: '2026-10-01' },
   ], []);
   assert.equal(p.sideA, 0);
   assert.equal(p.pairs, 0);
   assert.ok(p.excess >= 0);
 }],
 ['20 wdm negated converter fault + forged suggestion render nothing', () => {
   assert.equal(W.isConverterFaultTicket({ faultPreset: '', customFault: 'Not a converter issue, fiber cut' }), false);
   assert.equal(W.isConverterFaultTicket({ faultPreset: '', customFault: 'non-converter fault' }), false);
   assert.equal(W.isConverterFaultTicket({ faultPreset: '', customFault: 'Media converter dead, no light' }), true);
   assert.equal(W.converterSuggestionText({ kind: 'available', side: 'Z', available: Infinity }), '');
   assert.equal(W.converterSuggestionText({ kind: 'available', side: 'A', available: 0 }), '');
   assert.equal(W.converterSuggestionText({ kind: 'available', side: 'A', available: 'garbage' }), '');
 }],
];

for (const [name, fn] of checks) test(name, fn);
