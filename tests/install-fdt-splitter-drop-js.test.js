import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../nav-fdt-allocation.js';
import * as S from '../nav-splitter-tree.js';
import * as D from '../nav-drop-retention.js';
const mem = () => { const s = {}; return { getItem: k => s[k] ?? null, setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; }, _s: s }; };

test('1 fdt optical gap/urdu/invalid', () => {
  assert.equal(F.evaluatePortOpticalHealth(-13.95).id, 'ACCEPTABLE');
  assert.equal(F.evaluatePortOpticalHealth('-۱۸.۵').id, 'OPTIMAL');
  assert.equal(F.evaluatePortOpticalHealth(true).id, 'NO_LIGHT');
  assert.equal(F.evaluatePortOpticalHealth(Infinity).pass, false);
});
test('2 fdt span invalid never excellent', () => {
  assert.notEqual(F.evaluateDropCableSpan(-5), F.DROP_SPAN_LIMITS.EXCELLENT);
  assert.notEqual(F.evaluateDropCableSpan('junk'), F.DROP_SPAN_LIMITS.EXCELLENT);
  assert.equal(F.evaluateDropCableSpan('۳۲۰'), F.DROP_SPAN_LIMITS.LONG_SPAN);
  assert.notEqual(F.evaluateDropCableSpan(0), F.DROP_SPAN_LIMITS.EXCELLENT);
});
test('3 fdt capacity unknown/dup/tampered', () => {
  const c = F.calculateFatCapacitySummary({ totalPorts: 2, ports: [{ portNumber: 1, status: 'ACTIVE' }, { portNumber: 1, status: 'ACTIVE' }, { portNumber: 2, status: 'BROKEN' }, { portNumber: 3, status: 'SPARE' }, null] });
  assert.equal(c.activePorts, 1); assert.equal(c.sparePorts, 1); assert.ok(c.faultyPorts >= 1);
  assert.ok(c.utilizationPercent <= 100); assert.ok(c.totalPorts >= 4);
});
test('4 fdt update rejects garbage/duplicate', () => {
  const st = mem(); F.getFatAllocationsStore(st);
  const before = st._s[F.FDT_ALLOCATIONS_STORAGE_KEY];
  assert.equal(F.updatePortAllocation('FAT-BAR-01', 9, { status: 'BROKEN' }, st), null);
  assert.equal(F.updatePortAllocation('FAT-BAR-01', 9, { connectorPolish: 'LC' }, st), null);
  assert.equal(F.updatePortAllocation('FAT-BAR-01', 9, { rxPowerDbm: Infinity }, st), null);
  assert.equal(F.updatePortAllocation('FAT-BAR-01', 9, { status: 'ACTIVE', subscriberId: 'CUST-1042' }, st), null);
  assert.equal(F.updatePortAllocation('FAT-BAR-01', 9, null, st), null);
  assert.equal(st._s[F.FDT_ALLOCATIONS_STORAGE_KEY], before);
});
test('5 fdt store junk filtered', () => {
  const st = mem();
  st.setItem(F.FDT_ALLOCATIONS_STORAGE_KEY, JSON.stringify([null, { id: 5, ports: 'x' }, { id: 'FAT-X-01', totalPorts: 1, ports: [{ portNumber: 1, status: 'SPARE' }] }]));
  const g = F.getFatAllocationsStore(st);
  assert.equal(g.length, 1); assert.equal(g[0].id, 'FAT-X-01');
});
test('6 fdt svg escapes, 32-port fits', () => {
  const enc = { id: '<script>x</script>', totalPorts: 32, splitterType: '1:32', ports: Array.from({ length: 32 }, (_, i) => ({ portNumber: i + 1, status: 'SPARE', customerName: '<b>A</b>', connectorPolish: 'SC_APC' })) };
  const svg = F.renderMobileFdtMatrixSvg(enc, 1);
  assert.ok(!svg.includes('<script>')); assert.ok(!svg.includes('<b>A</b>'));
  assert.match(svg, /viewBox="0 0 720 (?!380")\d+"/);
});
test('7 fdt whatsapp missing/lowercase faulty', () => {
  const enc = JSON.parse(JSON.stringify(F.DEFAULT_SHAHDARA_FAT_ENCLOSURES[0]));
  const missing = F.generateFdtAllocationWhatsAppReport(enc, 999);
  assert.match(missing, /NOT VERIFIED/); assert.ok(!missing.includes('READY FOR NEW'));
  enc.ports[0].status = 'faulty';
  assert.ok(F.generateFdtAllocationWhatsAppReport(enc, 1).includes('INSPECT CONNECTOR'));
});
test('8 splitter loss unknown/urdu/lowercase', () => {
  assert.ok(S.calculateSplitterLoss('1:128') >= 20.5);
  assert.equal(S.calculateSplitterLoss('۱:۸'), 10.5);
  assert.equal(S.calculateSplitterLoss('tap_90_10', 'through'), 0.8);
  assert.ok(S.calculateSplitterLoss(null) >= 20.5);
  assert.equal(S.calculateSplitterLoss(' 1:4 '), 7.2);
});
test('9 splitter budget invalid never optimal', () => {
  const neg = S.calculateCascadedBranchBudget({ feederFiberKm: -10, spliceCount: -5, connectorPairs: -5, macrobendPenaltyDb: -9, oltTxPowerDbm: 3.5 });
  const inf = S.calculateCascadedBranchBudget({ oltTxPowerDbm: Infinity });
  const tx0 = S.calculateCascadedBranchBudget({ oltTxPowerDbm: 0, feederFiberKm: 1 });
  const wl = S.calculateCascadedBranchBudget({ wavelength: '1310', feederFiberKm: 10, distributionFiberKm: 0, dropFiberKm: 0 });
  assert.equal(neg.isPass, false); assert.notEqual(neg.healthStatus, 'OPTIMAL');
  assert.equal(inf.isPass, false); assert.notEqual(inf.healthStatus, 'OPTIMAL');
  assert.equal(tx0.oltTxPowerDbm, 0); assert.equal(wl.fiberLossDb, 3.5);
});
test('10 splitter odn lowercase/unknown', () => {
  const c = S.calculateCascadedBranchBudget({ odnClass: 'class_c_plus', primarySplitter: '1:32', secondarySplitter: '1:2', oltTxPowerDbm: 5 });
  const u = S.calculateCascadedBranchBudget({ odnClass: 'CLASS_Z', oltTxPowerDbm: 3.5 });
  assert.equal(c.odnSpec.id, 'CLASS_C_PLUS');
  assert.equal(u.isPass, false); assert.notEqual(u.healthStatus, 'OPTIMAL');
});
test('11 splitter record preserves zero', () => {
  const st = mem(); S.clearSplitterTreeStore(st);
  const r = S.recordSplitterTreeAudit({ locationArea: 'X', totalFiberKm: 0, totalLossDb: 0, receivedPowerDbm: 0, status: 'FAIL' }, st);
  assert.equal(r[0].receivedPowerDbm, 0); assert.equal(r[0].totalLossDb, 0);
  assert.doesNotThrow(() => S.recordSplitterTreeAudit(null, st));
});
test('12 splitter store junk', () => {
  const st = mem(); S.saveSplitterTreeStore({ junk: 1 }, st);
  assert.deepEqual(JSON.parse(st._s[S.SPLITTER_TREE_STORAGE_KEY]), []);
  st.setItem(S.SPLITTER_TREE_STORAGE_KEY, JSON.stringify([null, { id: 'T1', locationArea: 'A' }]));
  assert.equal(S.getSplitterTreeStore(st).length, 1);
});
test('13 splitter svg escapes/infinity', () => {
  const svg = S.renderMobileSplitterTreeSvg({ isPass: true, healthStatus: 'OPTIMAL', badgeLabel: '<script>x</script>', totalFiberKm: Infinity, fiberLossDb: 1, primaryLossDb: 1, secondaryLossDb: 1, totalLossDb: 2, oltTxPowerDbm: Infinity, receivedPowerDbm: Infinity, opticalMarginDb: Infinity });
  assert.ok(!svg.includes('<script>')); assert.ok(!svg.includes('Infinity'));
});
test('14 splitter whatsapp contradiction/missing', () => {
  const weak = S.generateSplitterTreeWhatsAppReport({ locationArea: 'A', feederCableTag: 'T', primarySplitter: '1:8', secondarySplitter: '1:8', totalFiberKm: 9, totalLossDb: 32, receivedPowerDbm: -35, status: 'PASS', technician: 'X', displayDate: 'D', displayTime: 'T' });
  assert.ok(!weak.includes('certified'));
  assert.match(S.generateSplitterTreeWhatsAppReport({ status: 'PASS' }), /NOT VERIFIED/);
});
test('15 drop unknown cable/clamp fail, lowercase parses', () => {
  assert.equal(D.calculateDropRetentionMetrics({ cableType: 'MYSTERY', clampType: 'MYSTERY' }).status, 'FAIL');
  const l = D.calculateDropRetentionMetrics({ cableType: 'figure_8_steel', clampType: 'spiral_dead_end', spanLengthM: 45, midspanSagM: 0.65, windSpeedKmh: 40 });
  assert.ok(l.cableName.includes('Figure-8')); assert.ok(l.clampName.includes('Helical'));
});
test('16 drop numeric invalid/urdu', () => {
  assert.equal(D.calculateDropRetentionMetrics({ midspanSagM: Infinity }).status, 'FAIL');
  assert.equal(D.calculateDropRetentionMetrics({ spanLengthM: 'junk' }).status, 'FAIL');
  assert.equal(D.calculateDropRetentionMetrics({ spanLengthM: -45 }).status, 'FAIL');
  assert.equal(D.calculateDropRetentionMetrics({ spanLengthM: '۴۵', midspanSagM: '۰.۶۵', windSpeedKmh: '۴۰' }).status, 'PASS');
});
test('17 drop strain over 0.33 fails', () => {
  const m = D.calculateDropRetentionMetrics({ cableType: 'TIGHT_BUFFER_PIGTAIL', clampType: 'WEDGE_DROP_CLAMP', spanLengthM: 13, midspanSagM: 0.05, windSpeedKmh: 0 });
  assert.ok(m.strainPercent > 0.33); assert.ok(m.totalTensionN <= m.maxRatedTensionN);
  assert.equal(m.status, 'FAIL');
});
test('18 drop svg escapes/unknown/sag clamp', () => {
  const svg = D.renderDropRetentionSvg({ cableName: '<script>x</script>', clampName: '<b>c</b>', status: 'MYSTERY', totalTensionN: 10, clampHoldingFactor: 2, midspanSagM: 99, spanLengthM: 45, windSpeedKmh: 0, catenaryTensionN: 1, windForceN: 0, maxRatedTensionN: 200, strainPercent: 0.1, clampSlipFactor: 3 });
  assert.ok(!svg.includes('<script>')); assert.ok(!svg.includes('<b>c</b>'));
  assert.ok(!svg.includes('#10b981')); assert.ok(!svg.includes('5085'));
});
test('19 drop whatsapp/csv damaged', () => {
  assert.match(D.formatDropRetentionWhatsApp(null), /NOT VERIFIED/);
  const csv = D.generateDropRetentionCsv([{ id: '=cmd', area: 'A,"B', metrics: { status: 'PASS' } }, null]);
  assert.ok(csv.includes("'=cmd")); assert.ok(csv.includes('"A,""B"'));
  assert.doesNotThrow(() => D.generateDropRetentionCsv('junk'));
});
test('20 drop storage junk', () => {
  const st = mem(); D.saveDropRetentionAuditLog({ junk: 1 }, st);
  assert.deepEqual(JSON.parse(st._s[D.DROP_RETENTION_STORAGE_KEY]), []);
  st.setItem(D.DROP_RETENTION_STORAGE_KEY, JSON.stringify([null, { id: 'R1' }]));
  assert.equal(D.loadDropRetentionAuditLog(st).length, 1);
});
