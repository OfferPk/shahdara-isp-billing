import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../nav-fiber-cleaver.js';
import * as F from '../nav-fusion-splice.js';
import * as V from '../nav-vfl-tracer.js';
const getter = (obj, key) => Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('getter boom'); } });
const store = (init = {}) => { let m = { ...init }; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; };
const TAT = 'ـ';
test('1 cleaver fullwidth model/defect canonical', () => { assert.ok((() => {
  const d = C.calculateCleaverPositionDynamics({ modelId: 'ＳＵＭＩＴＯＭＯ＿ＦＣ６Ｓ', observedDefect: 'ｃｏｒｅ＿ｓｈａｔｔｅｒ', measuredCleaveAngle: 0.4 });
  return d.modelId === 'SUMITOMO_FC6S' && d.totalPositions === 24 && d.observedDefectKey === 'CORE_SHATTER' && d.cleaveQuality === 'CRITICAL_DEFECT';
})()); });
test('2 cleaver fullwidth decimal/exponent numbers', () => { assert.ok((() => {
  const d = C.calculateCleaverPositionDynamics({ measuredCleaveAngle: '０．９', currentPosition: '３', positionCleaves: '１ｅ３' });
  const neg = C.calculateCleaverPositionDynamics({ measuredCleaveAngle: '－２' });
  return d.measuredCleaveAngle === 0.9 && d.currentPosition === 3 && d.positionCleaves === 1000 && neg.measuredCleaveAngle === 0.4;
})()); });
test('3 cleaver compound placeholder fallback, single/Urdu kept', () => { assert.ok((() => {
  const m = C.calculateCleaverAuditMetrics({}, { technicianName: 'n/a — unknown', cleaverSerial: 'unknown / none', targetArea: 'tbd - pending', targetSubscriber: 'a' });
  const u = C.calculateCleaverAuditMetrics({}, { technicianName: 'شاہدرہ' });
  return m.technicianName === 'Shahdara Field Tech' && m.cleaverSerial === 'FJK-CT50-PK-8841' && m.targetArea === 'Shahdara Town' && m.targetSubscriber === 'a' && u.technicianName === 'شاہدرہ';
})()); });
test('4 cleaver getter params/options/metrics safe', () => { assert.ok((() => {
  let ok = true, d, m, rep, svg;
  try { d = C.calculateCleaverPositionDynamics(getter({ measuredCleaveAngle: 0.4 }, 'modelId')); } catch { ok = false; }
  try { m = C.calculateCleaverAuditMetrics({}, getter({}, 'technicianName')); } catch { ok = false; }
  try { const base = C.calculateCleaverAuditMetrics({}); rep = C.generateCleaverAuditReport(getter({ ...base }, 'modelName')); svg = C.renderCleaverDialSvg(getter({ ...base }, 'modelName')); } catch { ok = false; }
  return ok && d.modelId === 'FUJIKURA_CT50' && Number.isFinite(d.totalWearPct) && m.technicianName === 'Shahdara Field Tech' && !rep.includes('undefined') && svg.includes('<svg') && !svg.includes('NaN');
})()); });
test('5 cleaver absurd fullwidth angle/counts invalid finite', () => { assert.ok((() => {
  const d = C.calculateCleaverPositionDynamics({ measuredCleaveAngle: '９９９', positionCleaves: 1e12, totalCleaves: 1e12 });
  return d.measuredCleaveAngle <= 10 && d.cleaveQuality === 'CRITICAL_DEFECT' && Number.isFinite(d.totalCleaves) && d.totalCleaves <= 10000000 && Number.isFinite(d.positionWearPct) && !d.recommendation.includes('Infinity');
})()); });
test('6 cleaver csv fullwidth formula, placeholder/bidi stripped', () => { assert.ok((() => {
  const csv = C.exportCleaverAuditsCsv([{ modelName: '＝cmd', technicianName: 'n/a — unknown', targetArea: 'X\u202Eevil' }]);
  const rep = C.generateCleaverAuditReport(C.calculateCleaverAuditMetrics({}, { technicianName: 'X\u202Eevil' }));
  return csv.includes("'＝cmd") && !csv.includes('n/a — unknown') && !csv.includes('\u202E') && !rep.includes('\u202E');
})()); });
test('7 cleaver tatweel/zero-width model/defect canonical', () => { assert.ok((() => {
  const d = C.calculateCleaverPositionDynamics({ modelId: `SUMITO${TAT}MO_FC6S`, observedDefect: 'HACKLE\u200b_CHIP', measuredCleaveAngle: 0.4 });
  const ph = C.calculateCleaverPositionDynamics({ observedDefect: 'n/a', measuredCleaveAngle: 1.4 });
  return d.modelId === 'SUMITOMO_FC6S' && d.observedDefectKey === 'HACKLE_CHIP' && ph.observedDefectKey === 'HACKLE_CHIP';
})()); });
test('8 fusion fullwidth fiber/sleeve/closure canonical', () => { assert.ok((() => {
  const r = F.recordSpliceAudit({ spliceLossDb: 0.02, leftCleaveDeg: 0.5, rightCleaveDeg: 0.6, proofTestPassed: true, fiberTypeId: 'ｂｉｆ＿ｇ６５７ａ１', alignModeId: 'ｃｌａｄ＿ｆｉｘｅｄ', sleeveTypeId: 'ｓｌｅｅｖｅ＿４０ｍｍ', sleeveStatusId: 'ｂｕｂｂｌｅ＿ｉｎｃｌｕｓｉｏｎ', closureId: 'ｃｌｏｓ－ｂｋ－０３' }, store());
  return r.fiberTypeId === 'BIF_G657A1' && r.alignModeId === 'CLAD_FIXED' && r.sleeveTypeId === 'SLEEVE_40MM' && r.sleeveStatusId === 'BUBBLE_INCLUSION' && r.overallPass === false && r.area === 'Begum Kot';
})()); });
test('9 fusion fullwidth decimal, written flag', () => { assert.ok((() => {
  return F.evaluateSpliceQuality('０．０２', '０．５', '０．６', 'true.', 'CURED_SOLID').overallPass === true
    && F.evaluateSpliceQuality(0.02, 0.5, 0.6, 'yes!', 'CURED_SOLID').overallPass === true
    && F.evaluateSpliceQuality(0.02, 0.5, 0.6, 'ｔｒｕｅ', 'CURED_SOLID').overallPass === true
    && F.evaluateSpliceQuality(0.02, 0.5, 0.6, 'false.', 'CURED_SOLID').overallPass === false
    && F.evaluateSpliceQuality(0.02, 0.5, 0.6, 'maybe', 'CURED_SOLID').overallPass === false;
})()); });
test('10 fusion compound placeholder notes fallback, Urdu kept', () => { assert.ok((() => {
  const rep = F.generateSpliceWhatsAppReport({ spliceLossDb: 0.02, proofTestPassed: true, linemanNotes: 'n/a — unknown' });
  const ur = F.generateSpliceWhatsAppReport({ spliceLossDb: 0.02, proofTestPassed: true, linemanNotes: 'شاہدرہ نوٹ' });
  const single = F.recordSpliceAudit({ spliceLossDb: 0.02, proofTestPassed: true, linemanNotes: 'a' }, store());
  return !rep.includes('n/a — unknown') && rep.includes('Arc alignment nominal') && ur.includes('شاہدرہ نوٹ') && single.linemanNotes === 'a';
})()); });
test('11 fusion getter entry/report/store safe', () => { assert.ok((() => {
  let ok = true, r, rep, rows;
  try { r = F.recordSpliceAudit(getter({ proofTestPassed: true }, 'spliceLossDb'), store()); } catch { ok = false; }
  try { rep = F.generateSpliceWhatsAppReport(getter({ spliceLossDb: 0.02, proofTestPassed: true }, 'linemanNotes')); } catch { ok = false; }
  try { const s = store(); F.saveSpliceAuditStore([getter({ spliceLossDb: 0.02 }, 'id'), { id: 'b' }], s); rows = F.getSpliceAuditStore(s); } catch { ok = false; }
  return ok && r.overallPass === false && r.spliceLossDb === null && !rep.includes('undefined') && rows.length === 1 && rows[0].id === 'b';
})()); });
test('12 fusion absurd cleave/offset never passes, finite', () => { assert.ok((() => {
  const e = F.evaluateSpliceQuality(0.02, 999, 0.6, true, 'CURED_SOLID');
  const r = F.recordSpliceAudit({ spliceLossDb: 0.02, leftCleaveDeg: 999, rightCleaveDeg: 0.6, coreOffsetUm: 999, proofTestPassed: true }, store());
  return e.overallPass === false && r.overallPass === false && r.leftCleaveDeg <= 5 && r.coreOffsetUm <= 2.5 && Number.isFinite(F.calculateEstimatedSpliceLoss({ leftCleaveDeg: '９９９', coreOffsetUm: '９９９' }));
})()); });
test('13 fusion tatweel closure/fiber, canonical duplicate id once', () => { assert.ok((() => {
  const r = F.recordSpliceAudit({ spliceLossDb: 0.02, proofTestPassed: true, closureId: `clos${TAT}-bk-03`, fiberTypeId: 'BIF_G657\u200bA1' }, store());
  const s = store({ [F.FUSION_SPLICE_STORAGE_KEY]: JSON.stringify([{ id: 'a' }, { id: 'ａ' }, { id: 'a\u200b' }, { id: 'b' }]) });
  const rows = F.getSpliceAuditStore(s);
  return r.area === 'Begum Kot' && r.fiberTypeId === 'BIF_G657A1' && rows.length === 2 && rows[0].id === 'a';
})()); });
test('14 fusion fullwidth core/tray, report UTC label', () => { assert.ok((() => {
  const r = F.recordSpliceAudit({ spliceLossDb: 0.02, proofTestPassed: true, inboundCoreNumber: '３', outboundCoreNumber: '５', trayNumber: '２' }, store());
  const rep = F.generateSpliceWhatsAppReport({ spliceLossDb: 0.02, proofTestPassed: true, timestamp: '2026-01-01T00:00:00.000Z' });
  return r.inboundCoreNumber === 3 && r.inboundFiberName === 'Green' && r.outboundCoreNumber === 5 && r.trayNumber === 2 && rep.includes('2026-01-01 00:00:00 UTC') && !rep.includes(' PKT');
})()); });
test('15 vfl fullwidth fault/laser/cabinet canonical', () => { assert.ok((() => {
  const r = V.recordVflTestLog({ coreNumber: 5, totalCores: 48, faultCondition: 'ｆｉｂｅｒ＿ｂｒｅａｋ', laserMode: 'ｐｕｌｓｅ＿１ｈｚ', powerMw: 10, cabinetId: 'ｃａｂ－ｂｋ－０６' }, store());
  return r.faultCondition === 'FIBER_BREAK' && r.laserMode === 'PULSE_1HZ' && r.cabinetId === 'cab-bk-06';
})()); });
test('16 vfl fullwidth core/total/power numbers', () => { assert.ok((() => {
  const a = V.resolveFiberCoreFromNumber('２７', '４８');
  const r = V.recordVflTestLog({ coreNumber: '５', totalCores: '４８', faultCondition: 'CONTINUITY_OK', powerMw: '１ｅ１' }, store());
  return a.coreNumber === 27 && a.tubeColor.name === 'Green' && a.fiberColor.name === 'Green' && r.coreNumber === 5 && r.powerMw === 10 && r.faultCondition === 'CONTINUITY_OK';
})()); });
test('17 vfl placeholder notes, fullwidth/tatweel color canonical', () => { assert.ok((() => {
  const r = V.recordVflTestLog({ faultCondition: 'MACROBEND', powerMw: 10, tubeColorName: 'Ｒｅｄ', fiberColorName: `Bl${TAT}ue`, linemanNotes: 'n/a — unknown' }, store());
  const ur = V.recordVflTestLog({ coreNumber: 5, faultCondition: 'MACROBEND', powerMw: 10, linemanNotes: 'شاہدرہ نوٹ' }, store());
  return r.tubeColorName === 'Red' && r.fiberColorName === 'Blue' && r.linemanNotes === '' && ur.linemanNotes === 'شاہدرہ نوٹ';
})()); });
test('18 vfl getter reading/report/store safe', () => { assert.ok((() => {
  let ok = true, r, rep, rows;
  try { r = V.recordVflTestLog(getter({ coreNumber: 5, powerMw: 10 }, 'faultCondition'), store()); } catch { ok = false; }
  try { rep = V.generateVflFieldReport(getter({ coreNumber: 5, powerMw: 10 }, 'linemanNotes')); } catch { ok = false; }
  try { const s = store(); V.saveVflTestLogsStore([getter({ coreNumber: 5 }, 'id'), { id: 'b' }], s); rows = V.getVflTestLogsStore(s); } catch { ok = false; }
  return ok && r.faultCondition === 'UNKNOWN' && !rep.includes('undefined') && rows.length === 1 && rows[0].id === 'b';
})()); });
test('19 vfl absurd power/core invalid finite', () => { assert.ok((() => {
  const r = V.recordVflTestLog({ coreNumber: 5, faultCondition: 'CONTINUITY_OK', powerMw: 9999 }, store());
  const a = V.resolveFiberCoreFromNumber('９９９', '４８');
  return r.faultCondition === 'UNKNOWN' && r.powerMw === 0 && a.coreNumber === 48 && Number.isFinite(a.totalCores);
})()); });
test('20 vfl canonical duplicate + fullwidth fault svg/report', () => { assert.ok((() => {
  const s = store(); V.saveVflTestLogsStore([{ id: 'a' }, { id: 'ａ' }, { id: 'b' }], s);
  const s2 = store(); const base = { coreNumber: 5, totalCores: 48, faultCondition: 'MACROBEND', powerMw: 10, cabinetId: 'cab-sh-01' };
  V.recordVflTestLog(base, s2); V.recordVflTestLog({ ...base, cabinetId: 'ｃａｂ－ｓｈ－０１', faultCondition: 'ｍａｃｒｏｂｅｎｄ' }, s2);
  const svg = V.renderMobileVflLaserSvg({ coreNumber: 5, faultCondition: 'ｆｉｂｅｒ＿ｂｒｅａｋ', powerMw: 10 });
  return V.getVflTestLogsStore(s).length === 2 && V.getVflTestLogsStore(s2).length === 1 && svg.includes('FIBER BREAK') && !svg.includes('NaN');
})()); });
