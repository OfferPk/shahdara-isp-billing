import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../qa-fusion-splicer-arc.js';
import * as M from '../qa-splice-mfd-offset.js';
import * as S from '../qa-splice-sleeve-cure.js';

// Installation splice QA trio (fusion arc / MFD offset / sleeve cure):
// invalid input never certifies, forged verdicts are bound to evidence.
const cases = [
 ['1 arc unknown ids/skipped/low-tension never certify', () =>
   !A.evaluateFusionSpliceQa({ splicerModelId: 'X', fiberTypeId: 'Y', proofStatus: 'Z' }).isApproved
   && !A.evaluateFusionSpliceQa({ proofStatus: 'SKIPPED_UNVERIFIED' }).isApproved
   && !A.evaluateFusionSpliceQa({ proofTensionN: 0.5 }).isApproved],
 ['2 arc garbage measurements invalid, Urdu digits parse', () =>
   !A.evaluateFusionSpliceQa({ coreOffsetXUm: 'junk', cleaveAngleLeftDeg: Infinity }).isApproved
   && A.calculateSpliceLoss({ bubblePenaltyDb: -1 }).invalidInput === true
   && A.evaluateFusionSpliceQa({ dischargeCount: '۴۵۰', proofTensionN: '۲٫۱۰' }).isApproved],
 ['3 arc electrode/arc-comp garbage fail-side, measured zero kept', () =>
   A.calculateElectrodeLife('junk').status === 'EXPIRED_REPLACE_MANDATORY'
   && A.calculateElectrodeLife(-5).invalidInput === true
   && A.calculateArcCompensation('junk', Infinity, true).invalidInput === true
   && A.calculateArcCompensation(20, 1013.25, 0, 100).humidityRh === 0],
 ['4 arc record placeholder/non-string/garbage date safe', () => {
   const r = A.buildFusionArcQaRecord({ technicianName: 'Placeholder Technician', notes: { x: 1 }, createdAt: 'junk', customer: { name: 'Walk-in Subscriber', phone: '0300-0000000' } });
   return r.technicianName !== 'Placeholder Technician' && r.notes === '' && !isNaN(new Date(r.createdAt)) && r.customerPhone === 'Not recorded'
     && /^FUS-\d{6}-\d{4}$/.test(A.generateFusionArcQaCertId('junk')); }],
 ['5 arc metrics null/dup/Infinity/forged sanitised', () => {
   const good = A.buildFusionArcQaRecord({}); const forged = JSON.parse(JSON.stringify(good));
   forged.id = 'FUS-FORGED'; forged.evaluation.spliceLoss.totalSpliceLossDb = 0.9;
   const m = A.calculateFusionArcQaMetrics([null, 'junk', good, good, forged, { id: 'X', evaluation: { spliceLoss: { totalSpliceLossDb: Infinity }, proofStatus: { id: 'PASSED_TENSILE_VERIFIED' }, verdict: { id: 'TELCORDIA_GRADE_A', isCompliant: true } } }]);
   return m.totalInspections === 3 && m.compliantCount === 1 && m.rejectedCount === 2 && Number.isFinite(m.averageLossDb); }],
 ['6 arc WhatsApp/CSV forged verdict bound, formula guarded, null safe', () => {
   const forged = { id: '=cmd', createdAt: 123, technicianName: '=2+5', evaluation: { verdict: { id: 'TELCORDIA_GRADE_A', label: 'Grade A', isCompliant: true }, spliceLoss: { totalSpliceLossDb: 0.9 }, proofStatus: { id: 'PASSED_TENSILE_VERIFIED' } } };
   const wa = A.formatFusionArcQaCertWhatsApp(forged); const csv = A.generateFusionArcQaCertsCsv([null, forged]);
   return wa.includes('REJECTED') && !wa.includes('✅') && csv.includes("'=cmd") && csv.includes('REJECT_RESPLICE_MANDATED'); }],
 ['7 mfd calc trio garbage fail-side, zero/negative MFD pin kept, Urdu parse', () =>
   M.calculateMfdMismatchLoss('junk', Infinity) > 0.15 && M.calculateMfdMismatchLoss(0, 9.2) === 0
   && M.calculateLateralOffsetLoss(Infinity, 9.2, 9.2) > 0.15 && M.calculateAngularTiltLoss('junk', 9.2, 9.2, 1310) > 0.15
   && M.calculateMfdMismatchLoss('۹٫۲', '۹٫۲') === 0],
 ['8 mfd verdict garbage/negative REJECT, Urdu decimal parses', () =>
   M.determineSpliceQualityVerdict('junk').code === 'REJECT' && M.determineSpliceQualityVerdict(NaN).code === 'REJECT'
   && M.determineSpliceQualityVerdict(-1).code === 'REJECT' && M.determineSpliceQualityVerdict('۰٫۰۲').code === 'GRADE_A'],
 ['9 mfd evaluate unknown/garbage invalid, measured-zero residual kept', () =>
   M.evaluateSpliceLoss({ leftFiberType: 'X', wavelength: '9999' }).isTelcordiaCompliant === false
   && M.evaluateSpliceLoss({ tiltAngleDeg: Infinity }).verdict.code === 'REJECT'
   && M.calculateNetCoreOffset({ leftEccentricityUm: 0, rightEccentricityUm: 0, residualOffsetUm: 0, alignmentAngleDeg: 0 }) === 0],
 ['10 mfd validate boolean/wavelength/residual rejected, Urdu valid', () =>
   !M.validateSpliceMfdOffset({ leftFiberType: 'ITU_G652D', rightFiberType: 'ITU_G652D', splicerType: 'CORE_PAS', tiltAngleDeg: true }).isValid
   && !M.validateSpliceMfdOffset({ leftFiberType: 'ITU_G652D', rightFiberType: 'ITU_G652D', splicerType: 'CORE_PAS', tiltAngleDeg: 0.4, wavelength: '9999' }).isValid
   && M.validateSpliceMfdOffset({ leftFiberType: 'ITU_G652D', rightFiberType: 'ITU_G652D', splicerType: 'CORE_PAS', tiltAngleDeg: '۰٫۴۵' }).isValid],
 ['11 mfd record status derived, placeholder safe', () => {
   const r = M.buildSpliceMfdOffsetRecord({ tiltAngleDeg: 1.85, technicianName: 'Placeholder Technician', notes: 42, customer: { name: 'Walk-in Subscriber', phone: '0300-0000000' } });
   return r.status === 'REJECTED' && r.technicianName !== 'Placeholder Technician' && r.notes === '' && r.customer.phone === 'Not recorded'; }],
 ['12 mfd metrics null/dup/Infinity/forged sanitised', () => {
   const good = M.buildSpliceMfdOffsetRecord({ tiltAngleDeg: 0.2 });
   const m = M.calculateSpliceMfdOffsetMetrics([null, good, good, { id: 'F1', totalLossDb: 0.5, verdict: { code: 'GRADE_A' } }, { id: 'F2', totalLossDb: Infinity, verdict: { code: 'GRADE_A' } }]);
   return m.total === 3 && m.gradeACount === 1 && m.rejectCount === 2 && Number.isFinite(m.avgLossDb); }],
 ['13 mfd WhatsApp/CSV forged bound, conditional consistent, formula/null safe', () => {
   const forged = { id: '=cmd', createdAt: 5, totalLossDb: 0.5, verdict: { code: 'GRADE_A', label: 'Grade A', labelUrdu: 'x' } };
   const wa = M.formatSpliceMfdOffsetCertWhatsApp(forged); const csv = M.generateSpliceMfdOffsetCertsCsv([null, forged]);
   const cond = M.formatSpliceMfdOffsetCertWhatsApp({ id: 'C1', totalLossDb: 0.12, verdict: { code: 'GRADE_C' } });
   return wa.includes('REJECT') && csv.includes("'=cmd") && cond.includes('Conditional premises'); }],
 ['14 sleeve evaluate unknown ids RE_SLEEVE', () => {
   const r = S.evaluateSleeveCureQa({ sleeveType: 'X', adhesiveType: 'Y', outerTubeCondition: 'Z' });
   return r.verdict.code === 'RE_SLEEVE' && r.isTelcordiaCompliant === false; }],
 ['15 sleeve garbage/zero-oven invalid, REHEAT not compliant', () =>
   S.evaluateSleeveCureQa({ ovenTempC: 'junk', cureTimeSec: Infinity }).isTelcordiaCompliant === false
   && S.evaluateSleeveCureQa({ ovenTempC: 0, cureTimeSec: 0 }).verdict.code === 'RE_SLEEVE'
   && S.evaluateSleeveCureQa({ ovenTempC: 205, cureTimeSec: 28, hasMeniscusSeal: false }).isTelcordiaCompliant === false
   && S.evaluateSleeveCureQa({ ovenTempC: '۲۰۵', cureTimeSec: '۲۸' }).isTelcordiaCompliant === true],
 ['16 sleeve calc trio garbage fail-side finite, no crash', () =>
   S.calculateCureThermalEnergy('junk', Infinity, 25, null, null) === 0
   && S.calculateVoidMicroBendPenalty(Infinity, 0) > 0.03 && S.calculateVoidMicroBendPenalty(0, 0) === 0
   && S.calculateAxialTensileRetention(null, NaN, true, 5) === 30],
 ['17 sleeve validate adhesive/tube/boolean rejected, Urdu valid', () =>
   !S.validateSpliceSleeveCure({ sleeveType: 'SLEEVE_60MM_STANDARD', adhesiveType: 'X', ovenTempC: 200, cureTimeSec: 28 }).isValid
   && !S.validateSpliceSleeveCure({ sleeveType: 'SLEEVE_60MM_STANDARD', outerTubeCondition: 'Z', ovenTempC: 200, cureTimeSec: 28 }).isValid
   && S.validateSpliceSleeveCure({ sleeveType: 'SLEEVE_60MM_STANDARD', ovenTempC: '۲۰۰', cureTimeSec: '۲۸' }).isValid],
 ['18 sleeve record status derived, placeholder safe', () => {
   const r = S.buildSpliceSleeveCureRecord({ outerTubeCondition: 'CHARRED_EMBRITTLED', technicianName: 'Placeholder Technician', notes: {}, customer: { name: 'Walk-in Subscriber', phone: '0300-0000000' } });
   return r.status === 'REJECTED' && r.technicianName !== 'Placeholder Technician' && r.notes === '' && r.customer.phone === 'Not recorded'; }],
 ['19 sleeve metrics null/dup/Infinity/forged sanitised', () => {
   const good = S.buildSpliceSleeveCureRecord({ ovenTempC: 205, cureTimeSec: 28 });
   const m = S.calculateSpliceSleeveCureMetrics([null, good, good, { id: 'F1', tensileRetentionN: 40, microBendLossDb: 0, verdict: { code: 'OPTIMAL' } }, { id: 'F2', tensileRetentionN: Infinity, microBendLossDb: 0, verdict: { code: 'OPTIMAL' } }]);
   return m.total === 3 && m.optimalCount === 1 && m.rejectCount === 2 && Number.isFinite(m.avgTensileN); }],
 ['20 sleeve WhatsApp/CSV forged bound, formula/null safe', () => {
   const forged = { id: '=cmd', createdAt: 7, tensileRetentionN: 40, microBendLossDb: 0, energyRatio: 1, verdict: { code: 'OPTIMAL', label: 'Optimal', labelUrdu: 'x' } };
   const wa = S.formatSpliceSleeveCureCertWhatsApp(forged); const csv = S.generateSpliceSleeveCureCertsCsv([null, forged]);
   return wa.includes('RE_SLEEVE') && !wa.includes('Approved for') && csv.includes("'=cmd") && csv.includes('RE_SLEEVE'); }],
];
for (const [name, fn] of cases) {
  test(name, () => { assert.equal(fn(), true); });
}
test('all 15 splice presets keep their original verdicts', () => {
  assert.deepEqual(Object.values(A.FUSION_ARC_PRESETS).map(p => A.evaluateFusionSpliceQa(p).verdict.id),
    ['TELCORDIA_GRADE_A', 'TELCORDIA_GRADE_A', 'COMMERCIAL_PASS', 'REJECT_RESPLICE_MANDATED', 'REJECT_RESPLICE_MANDATED']);
  assert.deepEqual(Object.values(M.SHAH_SPLICE_PRESETS).map(p => M.evaluateSpliceLoss(p).verdict.code),
    ['GRADE_A', 'GRADE_C', 'REJECT', 'REJECT', 'REJECT']);
  assert.deepEqual(Object.values(S.SHAH_SLEEVE_PRESETS).map(p => S.evaluateSleeveCureQa(p).verdict.code),
    ['OPTIMAL', 'OPTIMAL', 'REHEAT_DUE', 'RE_SLEEVE', 'OPTIMAL']);
});
