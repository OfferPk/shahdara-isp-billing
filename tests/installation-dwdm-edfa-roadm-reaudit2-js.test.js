// Installation DWDM/EDFA/ROADM JS re-audit 2 batch (20 fixes).
// Fullwidth letters/dot/minus/exponent, tatweel/zero-width canonical
// id/enum/area/status keys (stored shape preserved), written proof flag
// ('true.'/'yes!' on, 'false.' off, ambiguous never guessed), compound
// placeholders rejected, throwing getters contained, absurd evidence
// never healthy, CSV fullwidth formula guarded, report/SVG bidi+markup
// stripped. Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../dashboard-dwdm.js';
import * as E from '../dashboard-edfa-cascade.js';
import * as R from '../dashboard-roadm.js';
let captured = '';
globalThis.Blob = class { constructor(parts) { captured = parts.join(''); } };
globalThis.URL.createObjectURL = () => 'blob:fake';
globalThis.URL.revokeObjectURL = () => {};
globalThis.document = { createElement: () => ({ click() {}, set href(v) {}, set download(v) {} }) };
const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('getter boom'); } });
const TAT = 'ـ';
const checks = [];

const c = (name, fn) => checks.push([name, fn]);
const cust = (id, extra = {}) => ({ id, area: 'Shahdara Town', status: 'active', packagePrice: 1500, bills: [{ id: 'b1', dueAmount: 6000 }], ...extra });

c('1 dwdm fullwidth channel id canonical setter/metrics', () => {
  D.resetDwdmSimState(); D.setDwdmSelectedChannel('ｄｗｄｍ－ｃｈ－２８');
  const m = D.calculateDwdmMetrics({ customers: [] }, { selectedChannelId: 'ｄｗｄｍ－ｃｈ－３５' });
  const r = D.getDwdmSelectedChannel() === 'dwdm-ch-28' && m.selectedChannel.id === 'dwdm-ch-35';
  D.resetDwdmSimState(); return r;
});
c('2 dwdm fullwidth dot/exponent numbers, plain exponent invalid', () => {
  const ok = D.calculateOsnrBudget('２．０', '６．５', '５．２', '１ｅ０');
  D.resetDwdmSimState(); D.setDwdmFiberLossCoeff('０．２５'); D.setDwdmEdfaNoiseFigure('５．２');
  const r = ok.healthTier === 'OPTIMAL' && ok.singleSpanOsnrDb === 48.3 && D.getDwdmFiberLossCoeff() === 0.25 && D.getDwdmEdfaNoiseFigure() === 5.2
    && D.calculateOsnrBudget('2e1', 6.5, 5.2, 1).healthTier !== 'OPTIMAL';
  D.resetDwdmSimState(); return r;
});
c('3 dwdm compound placeholder area no link, written active counted', () => {
  const m = D.calculateDwdmMetrics({ customers: [
    cust('c1', { area: 'n/a — Shahdara Town' }), cust('c2', { area: 'unknown / Shahdara Town' }),
    cust('c3', { status: 'active.' }), cust('c4', { area: 'a' }),
  ] });
  const ch = m.channels.find(x => x.id === 'dwdm-ch-21');
  return ch.linkedSubscribers === 1 && ch.activeSubscribers === 1 && ch.duesAtRisk === 6000;
});
c('4 dwdm getter state/customer/options/report safe', () => {
  let ok = true, m, m2, rep, svg;
  try { m = D.calculateDwdmMetrics(getter({}, 'customers')); } catch { ok = false; }
  try { m2 = D.calculateDwdmMetrics({ customers: [getter(cust('bad'), 'area'), cust('good')] }, getter({}, 'selectedChannelId')); } catch { ok = false; }
  try { const base = D.calculateDwdmMetrics({ customers: [] }); rep = D.generateDwdmReport(getter({ ...base }, 'selectedChannel')); svg = D.renderDwdmBudgetSvg(getter({ ...base }, 'selectedChannel'), { compact: true }); } catch { ok = false; }
  const ch = m2 && m2.channels.find(x => x.id === 'dwdm-ch-21');
  return ok && m.totalSubscribersCovered === 0 && ch.linkedSubscribers === 1 && typeof rep === 'string' && !rep.includes('undefined') && svg.includes('<svg') && !svg.includes('NaN');
});
c('5 dwdm absurd launch/loss/nf/threshold never optimal finite', () => {
  const a = D.calculateOsnrBudget(999, 6.5, 5.2, 1);
  const b = D.calculateOsnrBudget(2, 999, 5.2, 1);
  const d = D.calculateOsnrBudget(2, 6.5, 999, 1);
  const e = D.calculateOsnrBudget(2, 6.5, 5.2, 1, { sdFecThresholdDb: 0 });
  const f = D.calculateOsnrBudget('９９９', 6.5, 5.2, 1);
  return [a, b, d, e, f].every(r => r.healthTier !== 'OPTIMAL' && Number.isFinite(r.fecMarginDb) && Math.abs(r.fecMarginDb) <= 200);
});
c('6 dwdm svg/report bidi and markup escaped', () => {
  const m = D.calculateDwdmMetrics({ customers: [] });
  const forged = { ...m, selectedChannel: { ...m.selectedChannel, name: 'X\u202E<script>alert(1)</script>', primaryArea: 'Y\u202Eevil' } };
  const svg = D.renderDwdmBudgetSvg(forged);
  const rep = D.generateDwdmReport(forged);
  return !svg.includes('\u202E') && !svg.includes('<script>') && !rep.includes('\u202E') && !rep.includes('<script>');
});
c('7 dwdm tatweel id, canonical duplicate, written archived, fullwidth status/area', () => {
  D.resetDwdmSimState(); D.setDwdmSelectedChannel(`dwdm${TAT}-ch-42`);
  const m = D.calculateDwdmMetrics({ customers: [
    cust('a', { status: 'ａｃｔｉｖｅ', area: 'Shahdara\u200b Town' }), cust('ａ'), cust('a\u200b'),
    cust('c9', { archived: 'true.' }), cust('c10', { archived: 'false.' }), cust('c11', { archived: 'maybe' }),
  ] });
  const ch = m.channels.find(x => x.id === 'dwdm-ch-21');
  const r = D.getDwdmSelectedChannel() === 'dwdm-ch-42' && ch.linkedSubscribers === 3 && ch.activeSubscribers === 3;
  D.resetDwdmSimState(); return r;
});
c('8 edfa fullwidth link/agc canonical', () => {
  E.resetEdfaSimState(); E.setEdfaSelectedLinkId('ｌｉｎｋ－ｂｅｇｕｍｋｏｔ－ｇｗ'); E.setEdfaAgcModeCode('ｆａｓｔ＿ｈａｒｄｗａｒｅ');
  const dyn = E.calculateEdfaCascadeDynamics({}, { linkId: 'ｌｉｎｋ－ｇｔｒｏａｄ－ｔｒａｎｓｉｔ', agcMode: 'ｌｅｇａｃｙ＿ｓｌｏｗ', channelDrop: true });
  const r = E.getEdfaSelectedLinkId() === 'link-begumkot-gw' && E.getEdfaAgcModeCode() === 'FAST_HARDWARE'
    && dyn.link.id === 'link-gtroad-transit' && dyn.agcMode.code === 'LEGACY_SLOW' && dyn.surge.surgeStatus === 'critical';
  E.resetEdfaSimState(); return r;
});
c('9 edfa fullwidth dot numbers, written dge/drop flag', () => {
  const ok = E.calculateCascadedOsnr('２．０', '４．５', '５．２', '３');
  return ok.isSdFecCompliant === true && ok.osnrDb === 45.5
    && E.calculateGainRipple(4, 'true.').rippleStatus === 'nominal'
    && E.calculateGainRipple(4, 'yes!').peakRippleDb === 0.35
    && E.calculateGainRipple(4, 'false.').peakRippleDb === 8.8
    && E.calculateGainRipple(4, 'maybe').rippleStatus !== 'nominal'
    && E.calculateTransientSurge('FAST_HARDWARE', 'true.').transientSurgeDb === 0.35
    && E.calculateTransientSurge('FAST_HARDWARE', 'false.').transientSurgeDb === 0
    && E.calculateTransientSurge('FAST_HARDWARE', 'maybe').transientSurgeDb === 0;
});
c('10 edfa written flag setters', () => {
  E.resetEdfaSimState(); E.setEdfaDgeEnabled('false.'); const a = E.getEdfaDgeEnabled();
  E.setEdfaDgeEnabled('yes!'); const b = E.getEdfaDgeEnabled();
  E.setEdfaSimulatedChannelDrop('true.'); const d = E.getEdfaSimulatedChannelDrop();
  E.setEdfaSimulatedChannelDrop('maybe'); const e = E.getEdfaSimulatedChannelDrop();
  E.resetEdfaSimState();
  return a === false && b === true && d === true && e === true;
});
c('11 edfa getter options/dynamics/report/svg/csv safe', () => {
  let ok = true, dyn, rep, svg;
  try { dyn = E.calculateEdfaCascadeDynamics({}, getter({ channels: 12 }, 'linkId')); } catch { ok = false; }
  try { const base = E.calculateEdfaCascadeDynamics({}); rep = E.generateEdfaCascadeReport(getter({ ...base }, 'link')); svg = E.renderEdfaCascadeSvg(getter({ ...base }, 'link'), { compact: true }); } catch { ok = false; }
  try { const base = E.calculateEdfaCascadeDynamics({}); captured = ''; E.exportEdfaCascadeCsv(getter({ ...base }, 'overallStatus')); } catch { ok = false; }
  return ok && dyn.link.activeChannels === 12 && typeof rep === 'string' && !rep.includes('undefined') && svg.includes('<svg') && !svg.includes('NaN') && captured.includes('Link ID');
});
c('12 edfa absurd launch/loss/nf/spans never compliant finite', () => {
  const a = E.calculateCascadedOsnr(999, 4.5, 5.2, 3);
  const b = E.calculateCascadedOsnr(2, 999, 5.2, 3);
  const d = E.calculateCascadedOsnr(2, 4.5, 999, 3);
  const e = E.calculateGainRipple(999, true);
  const f = E.calculateCascadedOsnr('９９９', 4.5, 5.2, 3);
  return [a, b, d, f].every(r => r.isSdFecCompliant === false && Number.isFinite(r.osnrDb) && Math.abs(r.osnrDb) <= 200)
    && e.rippleStatus === 'critical' && Number.isFinite(e.peakRippleDb);
});
c('13 edfa csv fullwidth formula, placeholder/bidi stripped', () => {
  const dyn = E.calculateEdfaCascadeDynamics({});
  captured = ''; E.exportEdfaCascadeCsv({ ...dyn, overallStatus: '＝cmd\u202Eevil' });
  const csv1 = captured;
  captured = ''; E.exportEdfaCascadeCsv({ ...dyn, overallStatus: 'n/a — unknown' });
  return csv1.includes("'＝cmd") && !csv1.includes('\u202E') && !captured.includes('n/a — unknown');
});
c('14 edfa fullwidth exponent channels, report forged finite', () => {
  E.resetEdfaSimState(); E.setEdfaChannelsOverride('１．２ｅ１');
  const dyn = E.calculateEdfaCascadeDynamics({}, { channels: '１．２ｅ１' });
  const base = E.calculateEdfaCascadeDynamics({});
  const rep = E.generateEdfaCascadeReport({ ...base, totalOpticalPowerDbm: Infinity, link: { ...base.link, name: 'X\u202Eevil', monthlyRevenuePkr: NaN } });
  const r = E.getEdfaChannelsOverride() === 12 && dyn.link.activeChannels === 12 && !rep.includes('NaN') && !rep.includes('Infinity') && !rep.includes('\u202E');
  E.resetEdfaSimState(); return r;
});
c('15 roadm fullwidth node/channel/span/mode canonical', () => {
  R.resetRoadmSimState();
  R.setRoadmSelectedNode('ｒｏａｄｍ－ｎｏｄｅ－ｂａｒａｄａｒｉ');
  R.setRoadmSelectedChannel('ｃｈ－２－ｕｐｓｔｒｅａｍ－ｐｅｅｒ');
  const m = R.calculateRoadmMetrics({ customers: [] }, {
    selectedNodeId: 'ｒｏａｄｍ－ｎｏｄｅ－ｖａｎｄａｌａ',
    spanCondition: 'Ｅａｓｔ Fiber Ring Span Severed (WSS Rerouting West)',
    switchingMode: 'Ａｕｔｏｍａｔｉｃ WSS Optical Protection Switching (<50ms)',
  });
  const r = R.getRoadmSelectedNode() === 'roadm-node-baradari' && R.getRoadmSelectedChannel() === 'ch-2-upstream-peer'
    && m.selectedNode.id === 'roadm-node-vandala' && m.selectedChannel.rerouted === true && m.opticalFleetStatus === 'WSS PROTECTION ENGAGED';
  R.resetRoadmSimState(); return r;
});
c('16 roadm fullwidth voa, written archived/paid flag', () => {
  R.resetRoadmSimState(); R.setRoadmVoaAttenuationDb('２．０');
  const mk = (id, extra = {}) => ({ id, area: 'Shahdara Town', status: 'active', bills: [{ dueAmount: 1000 }], ...extra });
  const m = R.calculateRoadmMetrics({ customers: [
    mk('a', { archived: 'true.' }), mk('b', { bills: [{ dueAmount: 1000, paid: 'true.' }] }),
    mk('d', { bills: [{ dueAmount: 1000, paid: 'false.' }] }), mk('e', { bills: [{ dueAmount: 1000, paid: 'maybe' }] }),
  ] });
  const r = R.getRoadmVoaAttenuationDb() === 2 && m.matchedCustomersCount === 3 && m.totalDue === 2000;
  R.resetRoadmSimState(); return r;
});
c('17 roadm compound placeholder area/status no match, fallback kept', () => {
  const mk = (id, extra = {}) => ({ id, area: 'Shahdara Town', status: 'active', bills: [{ dueAmount: 1000 }], ...extra });
  const m = R.calculateRoadmMetrics({ customers: [
    mk('a', { area: 'n/a — Shahdara Town' }), mk('b', { area: 'unknown / Shahdara Town' }),
    mk('d', { serviceStatus: 'n/a — unknown', status: 'active.' }), mk('e', { area: 'a' }),
  ] });
  return m.matchedCustomersCount === 1 && m.activeCount === 1 && m.totalDue === 1000;
});
c('18 roadm getter state/customer/channel/options/svg safe', () => {
  let ok = true, m, m2, loss, svg, rep;
  try { m = R.calculateRoadmMetrics(getter({}, 'customers')); } catch { ok = false; }
  try { m2 = R.calculateRoadmMetrics({ customers: [getter({ id: 'bad', area: 'Shahdara Town', status: 'active', bills: [] }, 'area'), { id: 'good', area: 'Shahdara Town', status: 'active', bills: [{ dueAmount: 1000 }] }] }, getter({}, 'selectedNodeId')); } catch { ok = false; }
  try { loss = R.calculateChannelOpticalLoss(getter({ ...R.SHAHDARA_WAVELENGTH_CHANNELS[0] }, 'baseOpticalPowerDbm'), R.SHAHDARA_ROADM_NODES[0], {}); } catch { ok = false; }
  try { const base = R.calculateRoadmMetrics({ customers: [] }); svg = R.renderRoadmOpticalSvg(getter({ ...base }, 'selectedNode'), { compact: true }); rep = R.generateRoadmReport(getter({ ...base }, 'selectedNode')); } catch { ok = false; }
  return ok && m.matchedCustomersCount === 0 && m2.matchedCustomersCount === 1 && m2.totalDue === 1000
    && loss.pathStatus === 'DEGRADED' && Number.isFinite(loss.effectiveOsnrDb) && svg.includes('<svg') && !svg.includes('NaN') && typeof rep === 'string' && !rep.includes('undefined');
});
c('19 roadm absurd power/snr/latency never optimal finite', () => {
  const ch = R.SHAHDARA_WAVELENGTH_CHANNELS[0], node = R.SHAHDARA_ROADM_NODES[0];
  const a = R.calculateChannelOpticalLoss({ ...ch, baseOpticalPowerDbm: 999, snrMarginDb: 999 }, node, { voaAttenuationDb: 0 });
  const b = R.calculateChannelOpticalLoss(ch, { ...node, switchingLatencyMs: 99999 }, { spanCondition: R.ROADM_CONSTANTS.FIBER_SPAN_CONDITIONS.EAST_SPAN_CUT, voaAttenuationDb: 0 });
  const d = R.calculateChannelOpticalLoss({ ...ch, baseOpticalPowerDbm: '９９９' }, node, { voaAttenuationDb: 0 });
  return a.pathStatus === 'DEGRADED' && Number.isFinite(a.effectiveOutputPowerDbm) && Math.abs(a.effectiveOutputPowerDbm) <= 100
    && b.pathStatus === 'DEGRADED' && b.protectionLatencyMs <= 1000 && d.pathStatus === 'DEGRADED';
});
c('20 roadm canonical duplicate/payment, fullwidth path, svg/report bidi escape', () => {
  const mk = (id) => ({ id, area: 'Shahdara Town', status: 'active', bills: [{ dueAmount: 3000, payments: [{ id: 'p1', amount: 1000 }, { id: 'ｐ１', amount: 1000 }, { id: 'p1\u200b', amount: 1000 }] }] });
  const m = R.calculateRoadmMetrics({ customers: [mk('a'), mk('ａ'), mk('a\u200b')] });
  const loss = R.calculateChannelOpticalLoss({ ...R.SHAHDARA_WAVELENGTH_CHANNELS[0], defaultPathType: 'ｅｘｐｒｅｓｓ＿ｂｙｐａｓｓ' }, R.SHAHDARA_ROADM_NODES[0], { voaAttenuationDb: 0 });
  const base = R.calculateRoadmMetrics({ customers: [] });
  const forged = { ...base, selectedNode: { ...base.selectedNode, name: 'X\u202E<script>alert(1)</script>' }, selectedChannel: { ...base.selectedChannel, name: 'Y\u202Eevil' } };
  const svg = R.renderRoadmOpticalSvg(forged, { compact: true });
  const rep = R.generateRoadmReport(forged);
  return m.matchedCustomersCount === 1 && m.totalDue === 2000 && loss.pathStatus === 'OPTIMAL' && loss.activePathType === 'EXPRESS_BYPASS'
    && !svg.includes('\u202E') && !svg.includes('<script>') && !rep.includes('\u202E') && !rep.includes('<script>');
});

for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
