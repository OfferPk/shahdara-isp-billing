// Installation macro-bend / midspan-access / tube-shaving JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../nav-macro-bend.js';
import * as D from '../nav-midspan-access.js';
import * as T from '../nav-tube-shaving.js';
const store = (init) => { const m = new Map(Object.entries(init || {})); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };
const finite = (...xs) => xs.every(x => Number.isFinite(x));

// Macro 1-7
test('1 macro radius Infinity/0/garbage/missing never COMPLIANT, finite', () => { assert.ok((() => {
  const a = M.calculateMacroBendLoss({ fiberStandard: 'G657B3', bendRadiusMm: Infinity, wavelengthNm: 1490 });
  const b = M.calculateMacroBendLoss({ fiberStandard: 'G657B3', bendRadiusMm: 0, wavelengthNm: 1490 });
  const c = M.calculateMacroBendLoss({ fiberStandard: 'G657B3', bendRadiusMm: 'x', wavelengthNm: 1490 });
  const d = M.calculateMacroBendLoss({ fiberStandard: 'G657B3', wavelengthNm: 1490 });
  return [a, b, c, d].every(r => r.status === 'CRITICAL_FAULT' && r.invalidInput === true && finite(r.totalMacroBendLossDb, r.outputPowerDbm, r.powerMarginDb));
  })());
});
test('2 macro Urdu digits + lowercase standard parse', () => { assert.ok((() => {
  const r = M.calculateMacroBendLoss({ fiberStandard: 'g657a1', bendRadiusMm: '۳۵', turnCount: '۱', bendAngleDeg: '۳۶۰', wavelengthNm: '۱۴۹۰', inputPowerDbm: '-۱۹' });
  return r.status === 'COMPLIANT' && r.bendRadiusMm === 35 && r.inputPowerDbm === -19;
  })());
});
test('3 macro unknown standard/cable/wavelength worst-case, never COMPLIANT', () => { assert.ok((() => {
  const r = M.calculateMacroBendLoss({ fiberStandard: 'TYPO', cableConstruction: 'TYPO', wavelengthNm: 9999, bendRadiusMm: 60, turnCount: 1, bendAngleDeg: 90 });
  return r.status === 'CRITICAL_FAULT' && r.invalidInput === true && r.cable.mechanicalMultiplier === 1.35 && r.wavelengthInfo.factor === 4.8;
  })());
});
test('4 macro turn/angle Infinity capped finite critical; angle >360 capped', () => { assert.ok((() => {
  const a = M.calculateMacroBendLoss({ fiberStandard: 'G657A1', bendRadiusMm: 35, turnCount: Infinity, bendAngleDeg: Infinity });
  const b = M.calculateMacroBendLoss({ fiberStandard: 'G657A1', bendRadiusMm: 35, turnCount: 1, bendAngleDeg: 720 });
  return a.status === 'CRITICAL_FAULT' && finite(a.totalMacroBendLossDb, a.turnCount, a.bendAngleDeg) && b.bendAngleDeg === 360;
  })());
});
test('5 macro input power Infinity/bool/blank critical finite', () => { assert.ok((() => {
  return [Infinity, true, '', 'x'].every(v => { const r = M.calculateMacroBendLoss({ fiberStandard: 'G657A1', bendRadiusMm: 35, inputPowerDbm: v }); return r.status === 'CRITICAL_FAULT' && finite(r.outputPowerDbm, r.powerMarginDb); });
  })());
});
test('6 macro store junk filtered, cap 50 newest, null entry safe, measured 0 kept', () => { assert.ok((() => {
  const s = store({ [M.MACRO_BEND_STORAGE_KEY]: JSON.stringify([null, 'x', { id: 'keep', location: 'A' }]) });
  const got = M.getMacroBendStore(s);
  const s2 = store({ [M.MACRO_BEND_STORAGE_KEY]: JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ id: 'old' + i }))) });
  const rec = M.recordMacroBendAudit({ location: 'L', bendRadiusMm: 0, totalMacroBendLossDb: 0, outputPowerDbm: 0, status: 'CRITICAL_FAULT' }, s2);
  const after = M.getMacroBendStore(s2);
  let nullSafe = true; try { M.recordMacroBendAudit(null, store()); } catch { nullSafe = false; }
  return got.length === 1 && got[0].id === 'keep' && after.length === 50 && after[0].id === rec.id && rec.bendRadiusMm === 0 && rec.outputPowerDbm === 0 && nullSafe;
  })());
});
test('7 macro SVG/report null+forged safe, WARNING not PASS, no +- sign', () => { assert.ok((() => {
  const svg = M.renderMobileMacroBendSvg(null);
  const forged = M.renderMobileMacroBendSvg({ standard: { id: '<script>x</script>', minSafeRadiusMm: 30 }, bendRadiusMm: 'x', totalMacroBendLossDb: NaN, multiWavelengthLosses: {}, status: '<b>PASS</b>', mechanicalFractureRisk: false, hasMacroBendSignature: false, differential1550vs1310Db: -1 });
  const rep = M.generateMacroBendWhatsAppReport({ status: 'WARNING_EXCESSIVE_BEND', location: 'A\n*Forged*', differential1550vs1310Db: -0.5, timestamp: 'junk' });
  const nullRep = M.generateMacroBendWhatsAppReport(null);
  return svg.includes('<svg') && !forged.includes('<script>') && !forged.includes('NaN') && !rep.includes('BEND RADIUS PASS') && !rep.includes('+-') && !rep.includes('\n*Forged*') && nullRep.includes('NOT VERIFIED');
  })());
});

// Midspan 8-14
test('8 midspan blade/wall/loop invalid-missing-Infinity FAIL finite', () => { assert.ok((() => {
  const base = { cableType: 'STRANDED_LOOSE_TUBE', slitterTool: 'ROTARY_MICROMETER', totalCores: 48, bufferTubeCount: 4, tappedTubeIndex: 1, tappedCoreCount: 12, tubeOuterDiameterMm: 2.2, tubeWallThicknessMm: 0.4, bladeDepthMm: 0.34, slackLoopRadiusMm: 38 };
  const cases = [{ ...base, bladeDepthMm: 0 }, { ...base, bladeDepthMm: 'x' }, { ...base, tubeWallThicknessMm: Infinity }, { ...base, slackLoopRadiusMm: Infinity }, { ...base, bladeDepthMm: undefined }, { ...base, slackLoopRadiusMm: 0 }];
  return cases.every(c => { const r = D.calculateMidspanAccessMetrics(c); return r.status === 'FAIL' && r.invalidInput === true && finite(r.clearanceMicrons, r.optimalBladeDepthMm, r.macroBendPenaltyDb); });
  })());
});
test('9 midspan Urdu digits + lowercase cable/tool parse PASS', () => { assert.ok((() => {
  const r = D.calculateMidspanAccessMetrics({ cableType: 'stranded_loose_tube', slitterTool: 'rotary_micrometer', totalCores: '۴۸', bufferTubeCount: '۴', tappedTubeIndex: '۱', tappedCoreCount: '۱۲', tubeOuterDiameterMm: '۲.۲', tubeWallThicknessMm: '۰.۴', bladeDepthMm: '۰.۳۴', slackLoopRadiusMm: '۳۸' });
  return r.status === 'PASS' && r.totalCores === 48 && r.clearanceMicrons === 60;
  })());
});
test('10 midspan unknown cable/tool worst-case never PASS', () => { assert.ok((() => {
  const r = D.calculateMidspanAccessMetrics({ cableType: 'TYPO', slitterTool: 'TYPO', totalCores: 48, bufferTubeCount: 4, tappedTubeIndex: 1, tappedCoreCount: 12, tubeWallThicknessMm: 0.4, bladeDepthMm: 0.34, slackLoopRadiusMm: 38 });
  return r.status === 'FAIL' && r.invalidInput === true && r.minBendRadiusMm === 30;
  })());
});
test('11 midspan blade tolerance counted: 0.39+0.05 ring cutter is deep FAIL', () => { assert.ok((() => {
  const r = D.calculateMidspanAccessMetrics({ cableType: 'STRANDED_LOOSE_TUBE', slitterTool: 'RING_CUTTER_GUARD', totalCores: 48, bufferTubeCount: 4, tappedTubeIndex: 1, tappedCoreCount: 12, tubeWallThicknessMm: 0.4, bladeDepthMm: 0.39, slackLoopRadiusMm: 38 });
  const safe = D.calculateMidspanAccessMetrics({ cableType: 'STRANDED_LOOSE_TUBE', slitterTool: 'ROTARY_MICROMETER', totalCores: 48, bufferTubeCount: 4, tappedTubeIndex: 1, tappedCoreCount: 12, tubeWallThicknessMm: 0.4, bladeDepthMm: 0.34, slackLoopRadiusMm: 38 });
  return r.isBladeTooDeep === true && r.status === 'FAIL' && safe.status === 'PASS' && safe.clearanceMicrons === 60;
  })());
});
test('12 midspan counts: tapped tube > tubes, tapped 0, Infinity cores FAIL finite', () => { assert.ok((() => {
  const base = { cableType: 'STRANDED_LOOSE_TUBE', slitterTool: 'ROTARY_MICROMETER', totalCores: 48, bufferTubeCount: 4, tappedTubeIndex: 1, tappedCoreCount: 12, tubeWallThicknessMm: 0.4, bladeDepthMm: 0.34, slackLoopRadiusMm: 38 };
  const a = D.calculateMidspanAccessMetrics({ ...base, tappedTubeIndex: 99 });
  const b = D.calculateMidspanAccessMetrics({ ...base, tappedCoreCount: 0 });
  const c = D.calculateMidspanAccessMetrics({ ...base, totalCores: Infinity });
  return [a, b, c].every(r => r.status === 'FAIL' && finite(r.totalCores, r.expressCoreCount, r.coresPerTube));
  })());
});
test('13 midspan SVG/report forged+unknown status not green PASS, null safe', () => { assert.ok((() => {
  const svg = D.renderMidspanAccessSvg({ cableName: '<script>x</script>', status: 'WHATEVER', statusLabel: 'Safe', toolName: '<b>t</b>', expressTubeCount: 1, expressCoreCount: 2, slackLoopRadiusMm: 38, tappedCoreCount: 1, tubeWallThicknessMm: 0.4, bladeDepthMm: 0.34, optimalBladeDepthMm: 0.34, clearanceMicrons: 60 }, { width: Infinity, height: 'x' });
  const rep = D.formatMidspanAccessWhatsApp(null);
  const forged = D.formatMidspanAccessWhatsApp({ area: 'A\n*Forged*', metrics: { status: 'WHATEVER', statusLabel: 'Safe PASS' } });
  return !svg.includes('<script>') && !svg.includes('Infinity') && !svg.includes('#10b981') && rep.includes('NOT VERIFIED') && !forged.includes('\n*Forged*') && !forged.includes('✅');
  })());
});
test('14 midspan CSV formula-injection + junk safe; store junk filtered cap', () => { assert.ok((() => {
  const csv = D.generateMidspanAccessCsv([null, 'x', { id: '=2+5', area: '@evil', technician: '+cmd', notes: '-x\r\ny', metrics: { status: 'PASS' } }]);
  const s = store({ [D.MIDSPAN_ACCESS_STORAGE_KEY]: JSON.stringify([null, { id: 'keep' }, 5]) });
  const loaded = D.loadMidspanAccessAuditLog(s);
  let nonArray = true; try { D.generateMidspanAccessCsv('junk'); } catch { nonArray = false; }
  return csv.includes("'=2+5") && csv.includes("'@evil") && loaded.length === 1 && nonArray;
  })());
});

// Tube 15-20
test('15 tube unknown size smallest spec + critical, numeric/Urdu size parse', () => { assert.ok((() => {
  const u = T.calculateTubeShavingParameters({ tubeSize: '9.9', material: 'PBT', ambientTemp: 22, bladeCycles: 1, measuredMinor: 1.8, measuredMajor: 1.8 });
  const n = T.calculateTubeShavingParameters({ tubeSize: 2, material: 'PBT', ambientTemp: 22, bladeCycles: 1, measuredMinor: 2, measuredMajor: 2 });
  const ur = T.calculateTubeShavingParameters({ tubeSize: '۲.۸', material: 'pbt', ambientTemp: 25, bladeCycles: 1, measuredMinor: 2.8, measuredMajor: 2.8 });
  return u.wallThicknessMm === 0.30 && u.overallRating.includes('Critical') && u.invalidInput === true && n.tubeSize === '2.0' && n.wallThicknessMm === 0.35 && ur.tubeSize === '2.8';
  })());
});
test('16 tube unknown/non-string material no crash, never Low Risk', () => { assert.ok((() => {
  const a = T.calculateTubeShavingParameters({ tubeSize: '2.0', material: 'TYPO', ambientTemp: 22, bladeCycles: 1, measuredMinor: 2, measuredMajor: 2 });
  const b = T.calculateTubeShavingParameters({ tubeSize: '2.0', material: 42, ambientTemp: 22, bladeCycles: 1, measuredMinor: 2, measuredMajor: 2 });
  return !a.overallRating.includes('Low Risk') && !b.overallRating.includes('Low Risk') && a.invalidInput === true;
  })());
});
test('17 tube temp/cycles string-Urdu parse; NaN/Infinity temp critical', () => { assert.ok((() => {
  const cold = T.calculateTubeShavingParameters({ tubeSize: '2.0', material: 'PBT', ambientTemp: '۷', bladeCycles: '۸۵', measuredMinor: 2, measuredMajor: 2 });
  const bad = T.calculateTubeShavingParameters({ tubeSize: '2.0', material: 'PBT', ambientTemp: NaN, bladeCycles: 1, measuredMinor: 2, measuredMajor: 2 });
  const inf = T.calculateTubeShavingParameters({ tubeSize: '2.0', material: 'PBT', ambientTemp: Infinity, bladeCycles: 1, measuredMinor: 2, measuredMajor: 2 });
  return cold.thermalRisk === 'critical' && cold.bladeRisk === 'critical' && bad.thermalRisk === 'critical' && inf.thermalRisk === 'critical' && bad.overallRating.includes('Critical');
  })());
});
test('18 tube measured swapped/zero/garbage/Infinity ovality critical; string parse', () => { assert.ok((() => {
  const swapped = T.calculateTubeShavingParameters({ tubeSize: '2.0', ambientTemp: 22, bladeCycles: 1, measuredMinor: 2.10, measuredMajor: 1.86 });
  const zero = T.calculateTubeShavingParameters({ tubeSize: '2.0', ambientTemp: 22, bladeCycles: 1, measuredMinor: 0, measuredMajor: 2 });
  const str = T.calculateTubeShavingParameters({ tubeSize: '2.0', ambientTemp: 22, bladeCycles: 1, measuredMinor: '۱.۹۵', measuredMajor: '۲.۰۵' });
  return swapped.ovalityPercent === 12 && swapped.ovalityRisk === 'critical' && zero.ovalityRisk === 'critical' && zero.overallRating.includes('Critical') && str.ovalityPercent === 5;
  })());
});
test('19 tube fiber/window/cycles invalid finite; SVG forged safe no NaN', () => { assert.ok((() => {
  const r = T.calculateTubeShavingParameters({ tubeSize: '2.0', ambientTemp: 22, bladeCycles: -5, fiberCount: -3, measuredMinor: 2, measuredMajor: 2, windowLengthCm: Infinity });
  const svg = T.renderTubeCrossSectionSvg({ wallThicknessMm: 'x', nominalDiameterMm: NaN, maxBladeDepthMm: Infinity, fiberCount: 'x', riskScore: NaN, tubeSize: '<script>x</script>', material: '<b>m</b>', ratingColor: 'red"/><script>x</script>', bladePenetrationPercent: NaN, effectiveMarginMm: NaN, ovalityPercent: NaN, ambientTempC: NaN, bladeCycles: NaN });
  return finite(r.fiberCount, r.recommendedTrayLoops, r.bladeCycles) && r.fiberCount >= 1 && !r.overallRating.includes('Low Risk') && !svg.includes('<script>') && !svg.includes('NaN');
  })());
});
test('20 tube save zero kept, CSV formula+junk safe, summary junk safe', () => { assert.ok((() => {
  T.clearTubeShavingHistory();
  const e = T.saveTubeShavingRecord({ location: '=evil', ambientTempC: 0, ovalityPercent: 0, riskScore: 0, bladeCycles: 0, windowLengthCm: 0 });
  const csv = T.exportTubeShavingReportCsv([null, { location: '=2+5', timestamp: 'a"b', overallRating: '@x', technicianNote: '+y' }]);
  const sum = T.generateTubeShavingSummary([null, { riskScore: '65', bladeCycles: '80', tubeSize: '2.8' }, { riskScore: Infinity }]);
  let nonArray = true; try { T.exportTubeShavingReportCsv('junk'); T.generateTubeShavingSummary('junk'); } catch { nonArray = false; }
  T.clearTubeShavingHistory();
  return e.ambientTempC === 0 && e.windowLengthCm === 0 && csv.includes("'=2+5") && finite(sum.avgRiskScore) && sum.highRiskCount >= 1 && nonArray;
  })());
});

