// Installation DWDM/EDFA/ROADM JS re-audit batch (16 fixes).
// Fullwidth digits fold like Urdu/Arabic, Arabic decimal separator in
// ROADM, CSV space-formula guarded, SVG names truncated, JSON bidi
// stripped, report clocks labelled UTC (toISOString is UTC, not PKT).
// Pattern-fake data only; no real customer data.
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
const checks = [
['1 dwdm loss setter fullwidth', () => { D.resetDwdmSimState(); D.setDwdmFiberLossCoeff('０.２５'); const r = D.getDwdmFiberLossCoeff() === 0.25; D.resetDwdmSimState(); return r; }],
['2 edfa channels setter fullwidth', () => { E.resetEdfaSimState(); E.setEdfaChannelsOverride('１２'); const r = E.getEdfaChannelsOverride() === 12; E.resetEdfaSimState(); return r; }],
['3 roadm voa setter fullwidth', () => { R.resetRoadmSimState(); R.setRoadmVoaAttenuationDb('４'); const r = R.getRoadmVoaAttenuationDb() === 4; R.resetRoadmSimState(); return r; }],
['4 dwdm osnr fullwidth optimal', () => D.calculateOsnrBudget('２', '６.５', '５.２', '１').healthTier === 'OPTIMAL'],
['5 edfa cascaded fullwidth compliant', () => E.calculateCascadedOsnr('２', '６.５', '５.２', '１').isSdFecCompliant === true],
['6 roadm loss voa fullwidth not degraded', () => R.calculateChannelOpticalLoss(R.SHAHDARA_WAVELENGTH_CHANNELS[0], R.SHAHDARA_ROADM_NODES[0], { voaAttenuationDb: '２' }).pathStatus !== 'DEGRADED'],
['7 dwdm metrics fullwidth dues revenue', () => { D.resetDwdmSimState(); const m = D.calculateDwdmMetrics({ customers: [{ id: 'c1', area: 'Shahdara Town', status: 'active', packagePrice: '１５００', bills: [{ id: 'b1', dueAmount: '６０００' }] }] }); return m.selectedChannel.duesAtRisk === 6000 && m.selectedChannel.monthlyRevenue === 1500; }],
['8 roadm metrics fullwidth totalDue', () => R.calculateRoadmMetrics({ customers: [{ id: 'c1', area: 'Shahdara Town', status: 'active', bills: [{ id: 'b1', dueAmount: '６０００' }] }] }).totalDue === 6000],
['9 edfa dynamics channels fullwidth', () => { E.resetEdfaSimState(); return E.calculateEdfaCascadeDynamics({}, { channels: '１２' }).link.activeChannels === 12; }],
['10 roadm voa arabic decimal', () => { R.resetRoadmSimState(); R.setRoadmVoaAttenuationDb('٢٫٥'); const r = R.getRoadmVoaAttenuationDb() === 2.5; R.resetRoadmSimState(); return r; }],
['11 edfa report UTC label', () => /Date\/Time \(UTC\): .*Z/.test(E.generateEdfaCascadeReport(E.calculateEdfaCascadeDynamics({})))],
['12 roadm report UTC label', () => /Report Time: .*Z \(UTC\)/.test(R.generateRoadmReport(R.calculateRoadmMetrics({ customers: [] })))],
['13 edfa csv space-= status guarded', () => { const dyn = E.calculateEdfaCascadeDynamics({}); captured = ''; E.exportEdfaCascadeCsv({ ...dyn, overallStatus: ' =cmd' }); return !captured.includes('" =cmd"') && captured.includes("' =cmd"); }],
['14 dwdm svg long name truncated', () => { const m = D.calculateDwdmMetrics({ customers: [] }); return !D.renderDwdmBudgetSvg({ ...m, selectedChannel: { ...m.selectedChannel, name: 'A'.repeat(200) } }).includes('A'.repeat(100)); }],
['15 roadm svg long node truncated', () => { const m = R.calculateRoadmMetrics({ customers: [] }); return !R.renderRoadmOpticalSvg({ ...m, selectedNode: { ...m.selectedNode, name: 'N'.repeat(200) } }, { compact: true }).includes('N'.repeat(100)); }],
['16 edfa json bidi stripped', () => { const dyn = E.calculateEdfaCascadeDynamics({}); captured = ''; E.exportEdfaCascadeJson({ ...dyn, link: { ...dyn.link, name: 'X\u202Eevil' } }); return captured.length > 0 && !captured.includes('\u202E'); }],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
