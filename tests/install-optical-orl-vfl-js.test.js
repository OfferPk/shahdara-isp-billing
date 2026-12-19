// Installation optical-budget / return-loss / VFL JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../nav-optical-budget.js';
import * as O from '../nav-optical-return-loss.js';
import * as V from '../nav-vfl-tracer.js';
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

test('fix1 budget evaluate: invalid never passes, Urdu digits parse', () => {
  assert.equal(B.evaluateOpticalBudgetQuality(Infinity, -27).pass, false);
  assert.ok(Number.isFinite(B.evaluateOpticalBudgetQuality(Infinity, -27).headroomDb));
  assert.equal(B.evaluateOpticalBudgetQuality('−۱۸٫۳', '−۲۷').id, 'OPTIMAL_PASS');
  assert.equal(B.evaluateOpticalBudgetQuality(true, -27).pass, false);
  assert.equal(B.evaluateOpticalBudgetQuality(-20, undefined).pass, false);
});
test('fix2 fiber distance: Urdu digits, invalid is worst-case, unknown wavelength strictest', () => {
  assert.equal(B.calculateFiberDistanceLoss('۲۸۰۰', '۱۴۹۰'), 0.784);
  assert.ok(B.calculateFiberDistanceLoss(Infinity) >= 20);
  assert.ok(B.calculateFiberDistanceLoss(true) >= 20);
  assert.equal(B.calculateFiberDistanceLoss(1000, '9999'), 0.35);
  assert.equal(B.calculateFiberDistanceLoss(0), 0);
});
test('fix3 splitter: unknown ratio worst-case loss, Urdu/spaced ratio parses', () => {
  assert.equal(B.calculateSplitterLoss('1:128'), 20.5);
  assert.equal(B.calculateSplitterLoss('garbage'), 20.5);
  assert.equal(B.calculateSplitterLoss('۱:۸'), 10.5);
  assert.equal(B.calculateSplitterLoss('1 : 8'), 10.5);
  assert.equal(B.calculateSplitterLoss('NONE'), 0);
});
test('fix4 splice counts: Urdu digits, fractional ceil, invalid capped finite', () => {
  const a = B.calculateSplicesAndConnectorsLoss('۴', 0, '۲');
  assert.deepEqual([a.fusionCount, a.connectorPairsCount], [4, 2]);
  assert.equal(B.calculateSplicesAndConnectorsLoss(2.1, 0, 0).fusionCount, 3);
  const c = B.calculateSplicesAndConnectorsLoss(Infinity, true, '');
  assert.ok(c.fusionCount >= 100 && Number.isFinite(c.totalJointLossDb));
});
test('fix5 link budget: blank/Infinity Tx falls back, Urdu Tx parses, fields sanitized', () => {
  assert.equal(B.calculateOpticalLinkBudget({ customTxPowerDbm: '' }).txPowerDbm, 3);
  assert.equal(B.calculateOpticalLinkBudget({ customTxPowerDbm: Infinity }).txPowerDbm, 3);
  assert.equal(B.calculateOpticalLinkBudget({ customTxPowerDbm: '۳' }).txPowerDbm, 3);
  const d = B.calculateOpticalLinkBudget({ distanceMeters: -500, primarySplitter: 'garbage', secondarySplitter: '1:2' });
  assert.ok(d.distanceMeters >= 0 && d.distanceKm >= 0);
  assert.equal(d.totalSubscribersPerPort, 128);
  assert.ok(Number.isFinite(d.expectedRxPowerDbm));
});
test('fix6 budget store: newest 50 kept, junk filtered, id/timestamp not forged', () => {
  const s = store();
  for (let i = 0; i < 55; i++) B.recordOpticalBudgetCalculation({ distanceMeters: i, evaluation: { pass: true, id: 'X' } }, s);
  const loaded = B.getOpticalBudgetStore(s);
  assert.equal(loaded.length, 50); assert.equal(loaded[0].distanceMeters, 54);
  const s2 = store(); s2.setItem(B.OPTICAL_BUDGET_STORAGE_KEY, JSON.stringify([null, { distanceMeters: 7 }, 'x']));
  assert.equal(B.getOpticalBudgetStore(s2).length, 1);
  const e = B.recordOpticalBudgetCalculation({ id: 'forged', timestamp: 'x' }, store());
  assert.ok(e.id.startsWith('opt-budget-')); assert.notEqual(e.timestamp, 'x');
});
test('fix7 budget report/SVG: no +- sign, name injection stripped, partial safe', () => {
  const bad = B.calculateOpticalLinkBudget({ distanceMeters: 20000, primarySplitter: '1:64', secondarySplitter: '1:64' });
  const rep = B.generateOpticalBudgetWhatsAppReport(bad, { customerName: 'Fake\n*PASS* Name\u202e' });
  assert.ok(!rep.includes('+-') && !rep.includes('\n*PASS*') && !rep.includes('\u202e'));
  assert.ok(!/NaN|Infinity/.test(B.renderMobileOpticalBudgetSvg({})));
  assert.ok(!B.renderMobileOpticalBudgetSvg(bad).includes('Margin: +-'));
});
test('fix8 budget form: measured zero distance/counts respected', () => {
  const els = {};
  const mk = () => ({ value: '', textContent: '', innerHTML: '', className: '', style: {}, addEventListener() {}, setAttribute() {} });
  for (const id of ['mobileOpticalBudgetModal','mobileOpticalBudgetModalCloseBtn','opticalBudgetPresetSelect','opticalBudgetStandardSelect','opticalBudgetWavelengthSelect','opticalBudgetDistanceInput','opticalBudgetPrimarySplitterSelect','opticalBudgetSecondarySplitterSelect','opticalBudgetFusionSpliceInput','opticalBudgetMechSpliceInput','opticalBudgetConnPairsInput','opticalBudgetTxPowerInput','opticalBudgetKpiRxPower','opticalBudgetKpiMargin','opticalBudgetKpiTotalLoss','opticalBudgetKpiStatus','opticalBudgetChartWrap','opticalBudgetSaveRecordBtn','opticalBudgetWhatsAppReportBtn','opticalBudgetResetBtn','opticalBudgetClearHistoryBtn','opticalBudgetHistoryList']) els[id] = mk();
  els.opticalBudgetStandardSelect.value = 'GPON_CLASS_B_PLUS';
  els.opticalBudgetWavelengthSelect.value = '1490';
  els.opticalBudgetDistanceInput.value = '0';
  els.opticalBudgetPrimarySplitterSelect.value = 'NONE';
  els.opticalBudgetSecondarySplitterSelect.value = 'NONE';
  els.opticalBudgetFusionSpliceInput.value = '0';
  els.opticalBudgetMechSpliceInput.value = '0';
  els.opticalBudgetConnPairsInput.value = '0';
  globalThis.document = { getElementById: id => els[id] || null, querySelectorAll: () => [] };
  try {
    B.setupMobileOpticalBudgetModal({ storage: store() });
    assert.equal(els.opticalBudgetKpiRxPower.textContent, '3.00 dBm');
  } finally { delete globalThis.document; }
});
test('fix9 ORL unknown/dirty connector cannot certify, lowercase id parses', () => {
  const a = O.calculateOpticalReturnLoss({ connectorIds: ['SC_APC_CLEAN', 'TYPO_CONNECTOR', 'SC_APC_CLEAN'] });
  assert.equal(a.hasUnknownConnector, true);
  assert.ok(a.status !== 'OPTIMAL' && a.status !== 'ACCEPTABLE');
  const b = O.calculateOpticalReturnLoss({ fiberLengthKm: 20, connectorIds: ['SC_APC_CLEAN', 'SC_APC_CLEAN', 'DIRTY_CONTAMINATED'] });
  assert.ok(b.status !== 'OPTIMAL' && b.status !== 'ACCEPTABLE');
  assert.equal(O.calculateOpticalReturnLoss({ connectorIds: ['sc_apc_clean', 'sc_apc_clean'] }).status, 'OPTIMAL');
});
test('fix10 ORL empty list is unknown event, single string id accepted', () => {
  const a = O.calculateOpticalReturnLoss({ connectorIds: [] });
  assert.equal(a.events.length, 1); assert.notEqual(a.status, 'OPTIMAL');
  const b = O.calculateOpticalReturnLoss({ connectorIds: 'APC_UPC_MISMATCH' });
  assert.equal(b.hasMismatch, true); assert.equal(b.status, 'CRITICAL_REFLECTANCE');
});
test('fix11 ORL unknown standard uses strictest threshold, lowercase parses', () => {
  const a = O.calculateOpticalReturnLoss({ standardId: 'RF_VIDEO_OVERLAY_TYPO', connectorIds: ['SC_APC_CLEAN', 'SC_UPC_CLEAN'] });
  assert.equal(a.standard.minOrlDb, 40); assert.notEqual(a.status, 'OPTIMAL');
  assert.equal(O.calculateOpticalReturnLoss({ standardId: 'gpon_itu_g984' }).standard.id, 'GPON_ITU_G984');
});
test('fix12 ORL length/attenuation Urdu parse, invalid flagged not certified', () => {
  const a = O.calculateOpticalReturnLoss({ fiberLengthKm: '۲٫۸', fiberAttenuationPerKm: '۰٫۳۵' });
  assert.equal(a.fiberLengthKm, 2.8); assert.equal(a.status, 'OPTIMAL');
  const b = O.calculateOpticalReturnLoss({ fiberLengthKm: Infinity, fiberAttenuationPerKm: 0 });
  assert.equal(b.invalidInput, true); assert.notEqual(b.status, 'OPTIMAL');
  assert.ok(Number.isFinite(b.totalOrlDb));
  assert.equal(O.calculateOpticalReturnLoss({ fiberLengthKm: '', fiberAttenuationPerKm: true }).invalidInput, true);
});
test('fix13 ORL store/report: zero stays zero, string numbers safe, null not certified', () => {
  const rep = O.generateOrlWhatsAppReport({ totalOrlDb: 0, fiberLengthKm: 0, location: 'Fake\n*PASS*' });
  assert.ok(rep.includes('0.0 dB') && !rep.includes('32.0 dB') && !rep.includes('\n*PASS*'));
  assert.ok(O.generateOrlWhatsAppReport({ totalOrlDb: '17.8', fiberLengthKm: '1.2' }).includes('17.8 dB'));
  assert.ok(O.generateOrlWhatsAppReport(null).includes('NOT CERTIFIED'));
  const s = store(); s.setItem(O.OPTICAL_RETURN_LOSS_STORAGE_KEY, JSON.stringify([null, { location: 'A' }]));
  assert.equal(O.getOrlStore(s).length, 1);
  const e = O.recordOrlAudit({ id: 'forged', timestamp: 'x', location: 'B' }, store());
  assert.ok(e[0].id.startsWith('orl-audit-')); assert.notEqual(e[0].timestamp, 'x');
});
test('fix14 ORL SVG invalid input safe, no NaN', () => {
  const a = O.renderMobileOrlSvg(null);
  const b = O.renderMobileOrlSvg({}, { width: NaN, height: -5 });
  assert.ok(a.includes('<svg') && b.includes('<svg') && !/NaN|Infinity/.test(a + b));
});
test('fix15 VFL core Urdu digits, fractional truncates, total sanitized, clamp kept', () => {
  const a = V.resolveFiberCoreFromNumber('۲۷', '۴۸');
  assert.equal(a.coreNumber, 27); assert.equal(a.tubeColor.name, 'Green');
  assert.equal(V.resolveFiberCoreFromNumber(12.9, 48).coreNumber, 12);
  assert.equal(V.resolveFiberCoreFromNumber(5, Infinity).totalCores, 48);
  assert.equal(V.resolveFiberCoreFromNumber(100, 48).coreNumber, 48);
  assert.equal(V.resolveFiberCoreFromNumber(0, 48).coreNumber, 1);
});
test('fix16 VFL reverse Urdu digits, fractional truncates, tube capped', () => {
  assert.equal(V.resolveCoreNumberFromTubeAndFiber('۳', '۳'), 27);
  assert.equal(V.resolveCoreNumberFromTubeAndFiber(2.9, 3.9), 15);
  assert.ok(V.resolveCoreNumberFromTubeAndFiber(Infinity, 1) <= 288);
  assert.equal(V.resolveCoreNumberFromTubeAndFiber(1, 13), 12);
});
test('fix17 VFL record unknown fault is not OK, null safe, power sanitized', () => {
  const s = store();
  const a = V.recordVflTestLog({ coreNumber: 5, powerMw: Infinity }, s);
  assert.equal(a.faultCondition, 'UNKNOWN'); assert.equal(a.powerMw, 0);
  assert.equal(V.recordVflTestLog(null, s).faultCondition, 'UNKNOWN');
  const c = V.recordVflTestLog({ coreNumber: 5, faultCondition: 'FIBER_BREAK', powerMw: -10 }, s);
  assert.ok(c.faultLabel.includes('Severed')); assert.equal(c.powerMw, 0);
});
test('fix18 VFL store non-array refused, junk entries filtered', () => {
  const s = store();
  assert.equal(V.saveVflTestLogsStore('nope', s), false);
  s.setItem(V.VFL_TEST_LOGS_STORAGE_KEY, JSON.stringify([null, { coreNumber: 5 }, 42]));
  assert.equal(V.getVflTestLogsStore(s).length, 1);
});
test('fix19 VFL report partial/string fault/unknown cabinet safe', () => {
  const a = V.generateVflFieldReport({ coreNumber: 27, totalCores: 48, faultCondition: 'FIBER_BREAK', cabinetId: 'cab-unknown', powerMw: 10, laserMode: 'CW', linemanNotes: 'x\n*PASS*' });
  assert.ok(a.includes('Green') && a.includes('Severed') && a.includes('Unknown OSP node'));
  assert.ok(!a.includes('ODF-01 Main') && !a.includes('\n*PASS*'));
  assert.ok(V.generateVflFieldReport(null).includes('UNKNOWN'));
});
test('fix20 VFL SVG partial/string fault/injection safe', () => {
  const a = V.renderMobileVflLaserSvg(null);
  assert.ok(a.includes('<svg') && !/NaN|undefined/.test(a));
  const b = V.renderMobileVflLaserSvg({ coreNumber: 5, tubeNumber: 1, fiberNumberInTube: 5, faultCondition: 'FIBER_BREAK', tubeColor: { name: '<script>x</script>', hex: 'red" onload="x', urduName: 'x' }, fiberColor: { name: 'Slate', hex: '#64748b', urduName: 'x' }, powerMw: 10, laserMode: 'BOGUS' }, { compact: true });
  assert.ok(b.includes('FIBER BREAK') && !b.includes('<script>') && !b.includes('onload'));
});
