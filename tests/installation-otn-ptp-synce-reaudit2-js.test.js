// Installation OTN/PTP/SyncE JS re-audit batch 2 (20 fixes).
// Fullwidth letters/dot/minus, tatweel/zero-width canonical id/enum/area,
// written flags, compound placeholders, throwing getters, absurd values,
// CSV fullwidth formula and bidi guards. Pattern-fake data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../dashboard-otn.js';
import * as P from '../dashboard-ptp-tbc.js';
import * as S from '../dashboard-synce.js';
const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('getter boom'); } });
const TAT = 'ـ';
const checks = [];
const c = (name, fn) => checks.push([name, fn]);

c('1 otn fullwidth id/fec/defect canonical', () => {
  O.resetOtnSimState();
  O.setOtnSelectedTrunkId('ｏｔｎ－ｔｒｋ－０２'); const a = O.getOtnSelectedTrunkId();
  O.setOtnCustomFec('ｇｆｅｃ'); const b = O.getOtnCustomFec();
  O.setOtnSimulatedDefect('ｏｔｕ＿ｌｏｆ'); const d = O.getOtnSimulatedDefect();
  const dyn = O.calculateOtnDynamics({}, { trunkId: 'ｏｔｎ－ｔｒｋ－０３', customFec: 'ｓｄ＿ｆｅｃ', simulatedDefect: 'ｎｏｎｅ', berMultiplier: 1 });
  O.resetOtnSimState();
  return a === 'otn-trk-02' && b === 'GFEC' && d === 'OTU_LOF' && dyn.trunk.id === 'otn-trk-03' && dyn.activeFecKey === 'SD_FEC' && dyn.activeDefect.severity !== 'critical';
});
c('2 otn fullwidth decimal/exponent numbers', () => {
  O.resetOtnSimState(); O.setOtnBerMultiplier('５．５'); const a = O.getOtnBerMultiplier();
  const ber = O.calculateEffectivePreFecBer('１．８ｅ－３', '２', 'NONE');
  const dyn = O.calculateOtnDynamics({}, { berMultiplier: '２．５' });
  O.resetOtnSimState();
  return a === 5.5 && Math.abs(ber - 0.0036) < 1e-12 && /Operational|Optimal|Marginal/.test(dyn.status);
});
c('3 otn compound placeholder fallback, single/Urdu kept', () => {
  const t = O.SHAHDARA_OTN_TRUNKS[0], on = t.name, oa = t.primaryArea;
  let svg = '', rep = '';
  try { t.name = 'n/a — unknown'; t.primaryArea = 'unknown / none'; O.resetOtnSimState(); svg = O.renderOtnDiagramSvg(O.calculateOtnDynamics({})); rep = O.generateOtnReport({}); }
  finally { t.name = on; t.primaryArea = oa; }
  const t2 = O.SHAHDARA_OTN_TRUNKS[0];
  try { t2.name = 'a'; const s1 = O.renderOtnDiagramSvg(O.calculateOtnDynamics({})); t2.name = 'شاہدرہ'; const s2 = O.renderOtnDiagramSvg(O.calculateOtnDynamics({}));
    return !svg.includes('n/a') && svg.includes('Unknown trunk') && !rep.includes('n/a — unknown') && s2.includes('شاہدرہ');
  } finally { t2.name = on; }
});
c('4 otn getter options/dynamics safe invalid', () => {
  let ok = true, dyn, svg;
  try { dyn = O.calculateOtnDynamics({}, getter({}, 'trunkId')); } catch { ok = false; }
  try { const d = O.calculateOtnDynamics({}); svg = O.renderOtnDiagramSvg(getter({ ...d }, 'trunk')); } catch { ok = false; }
  return ok && dyn.activeDefect.severity === 'critical' && typeof svg === 'string' && svg.includes('Unknown trunk') && !svg.includes('NaN');
});
c('5 otn absurd margin/ber invalid, normal kept', () => {
  return O.calculateFecHeadroomMargin(1e-12, 0.02) === 0
    && O.calculateFecHeadroomMargin(0.9, 0.02) === 0
    && O.calculateFecHeadroomMargin('１ｅ－１２', '０．０２') === 0
    && O.calculateFecHeadroomMargin(1e-3, 0.02) > 10
    && O.calculateEffectivePreFecBer(2, 1, 'NONE') === 0.5;
});
c('6 otn csv fullwidth formula, report bidi stripped', () => {
  const t = O.SHAHDARA_OTN_TRUNKS[0], on = t.name; let csv = '', rep = '';
  try { t.name = '＝cmd'; O.resetOtnSimState(); csv = O.exportOtnCsv(); t.name = 'X\u202Eevil'; rep = O.generateOtnReport({}); }
  finally { t.name = on; }
  return csv.includes("'＝cmd") && !rep.includes('\u202E');
});
c('7 otn tatweel/zero-width id, placeholder fec auto', () => {
  O.resetOtnSimState();
  O.setOtnSelectedTrunkId(`otn${TAT}-trk-02`); const a = O.getOtnSelectedTrunkId();
  const dyn = O.calculateOtnDynamics({}, { trunkId: 'otn\u200b-trk-03', customFec: 'n/a', simulatedDefect: 'NONE', berMultiplier: 1 });
  O.resetOtnSimState();
  return a === 'otn-trk-02' && dyn.trunk.id === 'otn-trk-03' && dyn.activeDefect.severity !== 'critical';
});

c('8 ptp fullwidth id/standard canonical', () => {
  P.resetPtpSimState(); P.setPtpSelectedNodeId('ｐｔｐ－ｂｅｇｕｍｋｏｔ－ｔｂｃ'); const a = P.getPtpSelectedNodeId();
  const bud = P.calculateTimeErrorBudget(10, 12, 0, false, 'ｃｌａｓｓ＿ｂ');
  const dyn = P.calculatePtpTbcDynamics({}, { nodeId: 'ｐｔｐ－ｂａｒａｄａｒｉ－ｐｒｔｃ' });
  P.resetPtpSimState();
  return a === 'ptp-begumkot-tbc' && bud.isCompliant === true && /Class B/.test(bud.standardLabel) && dyn.severity === 'nominal';
});
c('9 ptp fullwidth decimal, written flag', () => {
  P.resetPtpSimState(); P.setPtpAsymmetryCompensation('４．２'); const a = P.getPtpAsymmetryCompensation();
  P.setPtpSimulatedHoldover('true.'); const b = P.getPtpSimulatedHoldover();
  P.setPtpSimulatedHoldover('false.'); const d = P.getPtpSimulatedHoldover();
  P.setPtpSimulatedHoldover('ｙｅｓ！'); const e = P.getPtpSimulatedHoldover();
  P.setPtpSimulatedHoldover('maybe'); const f = P.getPtpSimulatedHoldover();
  P.setPtpSimulatedWanderNoise('１２．５'); const g = P.getPtpSimulatedWanderNoise();
  P.resetPtpSimState();
  return a === 4.2 && b === true && d === false && e === true && f === true && g === 12.5;
});
c('10 ptp compound placeholder fallback, Urdu kept', () => {
  const dyn = P.calculatePtpTbcDynamics({});
  const svg = P.renderPtpTbcDiagramSvg({ ...dyn, node: { ...dyn.node, name: 'n/a — unknown', role: 'unknown / TBD', primaryArea: 'none - pending' } });
  const rep = P.generatePtpTbcReport({ ...dyn, node: { ...dyn.node, name: 'n/a — unknown', role: 'شاہدرہ' } });
  return !svg.includes('n/a') && svg.includes('Unknown node') && !rep.includes('n/a — unknown') && rep.includes('شاہدرہ');
});
c('11 ptp getter options/report safe invalid', () => {
  let ok = true, dyn, rep;
  try { dyn = P.calculatePtpTbcDynamics({}, getter({}, 'nodeId')); } catch { ok = false; }
  try { rep = P.generatePtpTbcReport(getter({}, 'node')); } catch { ok = false; }
  return ok && dyn.severity === 'critical' && typeof rep === 'string' && rep.includes('Unknown node') && !rep.includes('NaN');
});
c('12 ptp absurd forged svg/report not conformant', () => {
  const dyn = P.calculatePtpTbcDynamics({});
  const forged = { ...dyn, severity: 'nominal', timeError: { ...dyn.timeError, maxTeNs: 1e12, targetLimitNs: 70, marginNs: 999, isCompliant: true } };
  const svg = P.renderPtpTbcDiagramSvg(forged);
  const rep = P.generatePtpTbcReport(forged);
  return !svg.includes('CONFORMANT') && /BREACHED|CRITICAL|UNKNOWN/i.test(svg) && rep.includes('BREACHED') && !rep.includes('1000000000000');
});
c('13 ptp csv fullwidth formula, json bidi stripped', () => {
  P.resetPtpSimState(); const dyn = P.calculatePtpTbcDynamics({});
  const n = P.SHAHDARA_PTP_NODES[0], on = n.name; let csv = '';
  try { n.name = '＝cmd'; csv = P.exportPtpTbcCsv(dyn); } finally { n.name = on; }
  const json = P.exportPtpTbcJson({ ...dyn, node: { ...dyn.node, name: 'X\u202Eevil' } });
  return csv.includes("'＝cmd") && !json.includes('\u202E');
});
c('14 ptp tatweel/zero-width id, written holdover dynamics', () => {
  P.resetPtpSimState(); P.setPtpSelectedNodeId(`ptp${TAT}-begumkot-tbc`); const a = P.getPtpSelectedNodeId();
  const dyn = P.calculatePtpTbcDynamics({}, { nodeId: 'ptp\u200b-begumkot-tbc', isHoldover: 'true.' });
  const dyn2 = P.calculatePtpTbcDynamics({}, { nodeId: 'ptp-baradari-prtc', isHoldover: 'false.' });
  P.resetPtpSimState();
  return a === 'ptp-begumkot-tbc' && dyn.isHoldoverSimulated === true && dyn.severity === 'warning' && dyn2.severity === 'nominal';
});

c('15 syn fullwidth id/profile/ssm/oscillator canonical', () => {
  S.resetSyncESimState(); S.setSyncESelectedNode('ｓｙｎｃｅ－ｎｏｄｅ－ｂｃ－ｃｏｒｅ'); const a = S.getSyncESelectedNode();
  const drift = S.calculateOscillatorHoldoverDrift('ｏｃｘｏ', '１２．５');
  const bc = S.SHAHDARA_SYNCE_NODES[1];
  const m = S.calculateNodeSyncMetrics({ ...bc, ssmQuality: 'ｓｓｕ＿ａ', oscillatorType: 'ｏｃｘｏ' }, { selectedNodeId: bc.id, holdoverHours: 0, jitterSurgeUs: 0, gnssLossInjected: false });
  S.resetSyncESimState();
  return a === 'synce-node-bc-core' && drift > 500 && drift < 9999 && m.syncState !== 'OUT_OF_SPEC';
});
c('16 syn fullwidth decimal, written gnss flag', () => {
  S.resetSyncESimState(); S.setSyncEHoldoverHours('１２．５'); const a = S.getSyncEHoldoverHours();
  S.setSyncEJitterSurgeUs('２．５'); const b = S.getSyncEJitterSurgeUs();
  S.setSyncEGnssLossInjected('true.'); const d = S.getSyncEGnssLossInjected();
  S.setSyncEGnssLossInjected('false.'); const e = S.getSyncEGnssLossInjected();
  S.setSyncEGnssLossInjected('ｙｅｓ！'); const f = S.getSyncEGnssLossInjected();
  S.setSyncEGnssLossInjected('maybe'); const g = S.getSyncEGnssLossInjected();
  S.resetSyncESimState();
  return a === 12.5 && b === 2.5 && d === true && e === false && f === true && g === true;
});
c('17 syn area fullwidth/tatweel match, compound placeholder no match', () => {
  const mk = area => ({ customers: [{ id: 'c1', area, serviceStatus: 'active', bills: [{ id: 'b1', dueAmount: 6000, paid: false }] }] });
  const gm = m => m.nodes.find(n => n.id === 'synce-node-gm-central');
  const a = gm(S.calculateSyncEMetrics(mk('Ｓｈａｈｄａｒａ Ｔｏｗｎ'), { selectedNodeId: 'synce-node-gm-central' }));
  const b = gm(S.calculateSyncEMetrics(mk(`Shahdara${TAT} Town`), { selectedNodeId: 'synce-node-gm-central' }));
  const d = gm(S.calculateSyncEMetrics(mk('unknown — Shahdara Town'), { selectedNodeId: 'synce-node-gm-central' }));
  const e = gm(S.calculateSyncEMetrics(mk('Shahdara Town'), { selectedNodeId: 'synce-node-gm-central' }));
  return a.matchedCustomersCount === 1 && a.totalDue === 6000 && b.matchedCustomersCount === 1 && d.matchedCustomersCount === 0 && e.matchedCustomersCount === 1;
});
c('18 syn getter customer/bill drops alone, state getter safe', () => {
  const good = { id: 'c1', area: 'Shahdara Town', serviceStatus: 'active', bills: [{ id: 'b1', dueAmount: 6000, paid: false }, getter({ id: 'b2', paid: false }, 'dueAmount')] };
  const bad = getter({ area: 'Shahdara Town', bills: [] }, 'id');
  let ok = true, m, m2;
  try { m = S.calculateSyncEMetrics({ customers: [bad, good] }, { selectedNodeId: 'synce-node-gm-central' }); } catch { ok = false; }
  try { m2 = S.calculateSyncEMetrics(getter({}, 'customers'), {}); } catch { ok = false; }
  const gm = m && m.nodes.find(n => n.id === 'synce-node-gm-central');
  return ok && gm.matchedCustomersCount === 1 && gm.totalDue === 6000 && m2 && Number.isFinite(m2.healthIndex);
});
c('19 syn absurd drift/phase invalid finite', () => {
  const bc = S.SHAHDARA_SYNCE_NODES[1];
  const m = S.calculateNodeSyncMetrics({ ...bc, basePhaseErrorNs: 1e12, baseJitterUs: 1e6 }, { selectedNodeId: bc.id, holdoverHours: 0, jitterSurgeUs: 0, gnssLossInjected: false });
  return S.calculateOscillatorHoldoverDrift('OCXO', 10000) === 9999
    && S.calculateOscillatorHoldoverDrift('OCXO', '１００００') === 9999
    && m.syncState === 'OUT_OF_SPEC' && Math.abs(m.effectivePhaseErrorNs) <= 9999 && m.effectiveJitterUs <= 99 && Number.isFinite(m.mtieNs);
});
c('20 syn forged absurd health 0, placeholder/bidi report', () => {
  const good = S.calculateSyncEMetrics({});
  const forged = { ...good, healthIndex: 100, selectedNode: { ...good.selectedNode, name: 'n/a — unknown\u202E', effectivePhaseErrorNs: 1e12 },
    nodes: good.nodes.map(n => ({ ...n, effectivePhaseErrorNs: 1e12 })) };
  const rep = S.generateSyncEReport(forged);
  const svg = S.renderSyncEClockSvg(forged, { compact: true });
  return rep.includes('Overall Health Index: 0%') && !rep.includes('n/a') && !rep.includes('\u202E') && !svg.includes('100% Synchronized');
});

for (const [name, fn] of checks) test(name, () => { try { assert.equal(fn(), true); } finally { O.resetOtnSimState(); P.resetPtpSimState(); S.resetSyncESimState(); } });
