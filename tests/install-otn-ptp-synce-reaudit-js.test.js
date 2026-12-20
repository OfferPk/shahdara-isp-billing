// Installation OTN/PTP/SyncE JS re-audit batch (16 fixes).
// Fullwidth digits fold like Urdu/Arabic, CSV space-formula guarded,
// forged SyncE health never certifies, SVG names truncated, JSON bidi
// stripped, report clocks labelled UTC (toISOString is UTC, not PKT).
// Pattern-fake data only; no real customer data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as otn from '../dashboard-otn.js';
import * as ptp from '../dashboard-ptp-tbc.js';
import * as syn from '../dashboard-synce.js';
const checks = [
['1 otn setter fullwidth', () => { otn.resetOtnSimState(); otn.setOtnBerMultiplier(7); otn.setOtnBerMultiplier('５'); const r = otn.getOtnBerMultiplier() === 5; otn.resetOtnSimState(); return r; }],
['2 ptp setter fullwidth', () => { ptp.resetPtpSimState(); ptp.setPtpAsymmetryCompensation(7); ptp.setPtpAsymmetryCompensation('５'); const r = ptp.getPtpAsymmetryCompensation() === 5; ptp.resetPtpSimState(); return r; }],
['3 syn setter fullwidth', () => { syn.resetSyncESimState(); syn.setSyncEHoldoverHours(7); syn.setSyncEHoldoverHours('５'); const r = syn.getSyncEHoldoverHours() === 5; syn.resetSyncESimState(); return r; }],
['4 ptp dyn fullwidth comp valid', () => { ptp.resetPtpSimState(); return ptp.calculatePtpTbcDynamics({}, { compensationMeters: '５' }).severity !== 'critical'; }],
['5 otn dyn fullwidth ber operational', () => { otn.resetOtnSimState(); return /Operational/.test(otn.calculateOtnDynamics({}, { berMultiplier: '５' }).status); }],
['6 syn ledger fullwidth due', () => { const mk = d => ({ customers: [{ name: 'Pattern Fake', area: 'Shahdara Town', serviceStatus: 'active', bills: [{ id: 'b1', dueAmount: d, paid: false }] }] });
  return syn.calculateSyncEMetrics(mk('６０００')).nodes[0].totalDue === 6000; }],
['7 ptp csv space-= guarded', () => { const n = ptp.SHAHDARA_PTP_NODES[0], on = n.name; try { n.name = ' =cmd'; ptp.resetPtpSimState();
  return !ptp.exportPtpTbcCsv(ptp.calculatePtpTbcDynamics({})).includes(', =cmd'); } finally { n.name = on; } }],
['8 otn csv space-= guarded', () => { const t = otn.SHAHDARA_OTN_TRUNKS[0], on = t.name; try { t.name = ' =cmd'; otn.resetOtnSimState();
  return !otn.exportOtnCsv().includes(', =cmd'); } finally { t.name = on; } }],
['9 syn report forged health 0', () => { const good = syn.calculateSyncEMetrics({});
  const forged = { ...good, healthIndex: 100, nodes: good.nodes.map(n => ({ ...n, effectivePhaseErrorNs: NaN })) };
  return syn.generateSyncEReport(forged).includes('Overall Health Index: 0%'); }],
['10 syn svg forged health not 100', () => { const good = syn.calculateSyncEMetrics({});
  const forged = { ...good, healthIndex: 100, nodes: good.nodes.map(n => ({ ...n, effectivePhaseErrorNs: NaN })) };
  return !syn.renderSyncEClockSvg(forged, { compact: true }).includes('100% Synchronized'); }],
['11 otn svg long name truncated', () => { const od = otn.calculateOtnDynamics({});
  return !otn.renderOtnDiagramSvg({ ...od, trunk: { ...od.trunk, name: 'A'.repeat(200) } }).includes('A'.repeat(100)); }],
['12 ptp svg long role truncated', () => { const pd = ptp.calculatePtpTbcDynamics({});
  return !ptp.renderPtpTbcDiagramSvg({ ...pd, node: { ...pd.node, role: 'R'.repeat(200) } }).includes('R'.repeat(100)); }],
['13 syn svg long name truncated', () => { const sm = syn.calculateSyncEMetrics({});
  return !syn.renderSyncEClockSvg({ ...sm, selectedNode: { ...sm.selectedNode, name: 'C'.repeat(200) } }, { compact: true }).includes('C'.repeat(100)); }],
['14 otn json bidi stripped', () => { const t = otn.SHAHDARA_OTN_TRUNKS[0], on = t.name; try { t.name = 'X\u202Eevil';
  return !otn.exportOtnJson({}).includes('\u202E'); } finally { t.name = on; } }],
['15 ptp report clock UTC not PKT-Z', () => /Date\/Time \(UTC\): .*Z/.test(ptp.generatePtpTbcReport(ptp.calculatePtpTbcDynamics({})))],
['16 syn report clock UTC', () => /Report Time: .*Z \(UTC\)/.test(syn.generateSyncEReport(syn.calculateSyncEMetrics({})))],
];
for (const [name, fn] of checks) test(name, () => assert.equal(fn(), true));
