import fs from 'fs';
const dir='..';
const F = await import(dir + '/qa-fast-connector.js');
const G = await import(dir + '/qa-ferrule-geometry.js');
const S = await import(dir + '/qa-fosc-seal-inspection.js');
import test from 'node:test';
import assert from 'node:assert/strict';
let n=0; const ck=(name,fn)=>test((++n)+' '+name,()=>assert.ok(fn()));
const goodFast = { connectorModelId:'HUAWEI_FAST_SC', polishTypeId:'SC_APC', gelConditionId:'PRISTINE_FRESH', fiberGapUm:0.5, angularMismatchDeg:0.25, tensileLoadN:45, slippageMm:0 };
const goodFerr = { connectorType:'SC_APC', rocMm:8.4, apexOffsetUm:14.2, fiberHeightNm:18, angleDeg:8.04, springForceN:8, matingCycles:15 };
const goodFosc = { enclosureTypeId:'DOME_FOSC_400_B4', sealingTechId:'COLD_SILICONE_GEL_BLOCK', environmentId:'SUBMERGED_MANHOLE_SUMP', cableTypeId:'FEEDER_ARMORED_CST', waterHeadMeters:2.5, initialPressureKpa:70, finalPressureKpa:69.2, testDurationHours:12, tempInitialC:26, tempFinalC:25, reentryCount:2, measuredClampRetentionN:680 };

ck('CSS F1 dark installations pill pressed gehra text rule', () => {
  const css = fs.readFileSync(new URL('../dark-contrast.css', import.meta.url), 'utf8');
  return /\[data-theme="dark"\][^{]*\.installations-pill\[aria-pressed="true"\][^{]*\{[^}]*color:\s*(#14241f|var\(--dk-bg\))/.test(css);
});
ck('Fast evaluate unknown model/polish/gel + garbage/Infinity/bool numeric certify nahi, Urdu digit parse', () => {
  const bad = F.evaluateFastConnectorQa({ ...goodFast, connectorModelId:'NOPE', polishTypeId:'NOPE', gelConditionId:'NOPE' });
  const bad2 = F.evaluateFastConnectorQa({ ...goodFast, fiberGapUm:'garbage', tensileLoadN:Infinity, slippageMm:true });
  const neg = F.evaluateFastConnectorQa({ ...goodFast, fiberGapUm:-5, slippageMm:-1 });
  const urdu = F.evaluateFastConnectorQa({ ...goodFast, fiberGapUm:'۰.۵', tensileLoadN:'۴۵' });
  return bad.verdict.id === 'RE_TERMINATE_MANDATED' && bad.invalidInput === true
    && bad2.verdict.id === 'RE_TERMINATE_MANDATED' && neg.verdict.id === 'RE_TERMINATE_MANDATED'
    && urdu.verdict.id === 'CERTIFIED_PASS';
});
ck('Fast Fresnel/mechanical calc invalid fail-side finite, Urdu parse', () => {
  return F.calculateFresnelReturnLoss('garbage', Infinity, true, 'x') <= 25
    && F.calculateFresnelReturnLoss(true, true, true, 0) <= 25
    && F.calculateMechanicalSpliceLoss('garbage', Infinity, true, 'x') > 0.75
    && F.calculateMechanicalSpliceLoss(-5, -2, -1, -1) > 0.75
    && F.calculateMechanicalSpliceLoss('۱', '۰.۴', 0, 0.2) < 0.35;
});
ck('Fast validate placeholder/Infinity/bool/unknown-id reject, Urdu valid', () => {
  const base = { customerName:'Pattern Fake', route:'FAT-XX Port 01', technicianName:'Fake Tech', fiberGapUm:1, angularMismatchDeg:0.4, tensileLoadN:45, slippageMm:0 };
  return !F.validateFastConnectorInput({ ...base, customerName:'N/A', technicianName:'Not set' }).isValid
    && !F.validateFastConnectorInput({ ...base, tensileLoadN:Infinity, slippageMm:true }).isValid
    && !F.validateFastConnectorInput({ ...base, connectorModelId:'NOPE' }).isValid
    && F.validateFastConnectorInput({ ...base, fiberGapUm:'۱', tensileLoadN:'۴۵' }).isValid;
});
ck('Fast record measured-zero tensile default nahi, seq max+1, notes non-string crash nahi', () => {
  const zero = F.buildFastConnectorRecord({ customerName:'Pattern Fake', route:'FAT-XX', technicianName:'Fake Tech', fiberGapUm:0.5, angularMismatchDeg:0.2, tensileLoadN:0, slippageMm:0, notes:123 }, { fastConnectorCerts: [] });
  const now = new Date(); const ym = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}`;
  const rec = F.buildFastConnectorRecord({ customerName:'Pattern Fake', route:'FAT-XX', technicianName:'Fake Tech', fiberGapUm:0.5, angularMismatchDeg:0.2, tensileLoadN:45, slippageMm:0 },
    { fastConnectorCerts: [{ id:`FST-${ym}-0007` }, { id:`FST-${ym}-0002` }] });
  return zero.analysis.tensileLoadN === 0 && zero.status === 'RE_TERMINATE_MANDATED' && rec.id.endsWith('-0008');
});
ck('Fast metrics null/junk/dup/Infinity safe, empty passRate 0', () => {
  const m = F.calculateFastConnectorMetrics([null, 'junk', { id:'A1', customerName:'Fake', route:'R', technicianName:'T', status:'CERTIFIED_PASS', analysis:{ insertionLossDb:Infinity, returnLossDb:60 } },
    { id:'A1', customerName:'Fake', route:'R', technicianName:'T', status:'CERTIFIED_PASS', analysis:{ insertionLossDb:0.2, returnLossDb:60 } }], { searchQuery:'fake' });
  return m.total === 1 && Number.isFinite(m.avgInsertionLossDb) && F.calculateFastConnectorMetrics([]).passRatePercent === 0;
});
ck('Fast WhatsApp forged verdict + CSV formula/null safe', () => {
  const cert = { id:'FST-FAKE-1', customerName:'=2+5', route:'FAT-XX', connectorModelName:'M', polishTypeName:'SC/APC', gelConditionName:'G', technicianName:'T',
    analysis:{ insertionLossDb:2.5, returnLossDb:20, tensileLoadN:5, slippageMm:2, polish:{ minReturnLossDb:58 }, gel:{ name:'G' }, verdict:{ code:'CERTIFIED_PASS', actionRequired:'Ship it', recommendationUrdu:'ok' } } };
  const wa = F.formatFastConnectorCertWhatsApp(cert);
  const csv = F.generateFastConnectorCertsCsv([cert, null]);
  return !wa.includes('CERTIFIED_PASS') && wa.includes('RE_TERMINATE') && csv.includes("'=2+5") && csv.split('\r\n').length >= 2;
});
ck('Ferrule evaluate unknown type/garbage/Infinity/bool/negative-apex FAIL, Urdu parse', () => {
  const bad = G.evaluateFerruleGeometry({ ...goodFerr, connectorType:'NOPE' });
  const bad2 = G.evaluateFerruleGeometry({ ...goodFerr, rocMm:'garbage', apexOffsetUm:Infinity, fiberHeightNm:true });
  const neg = G.evaluateFerruleGeometry({ ...goodFerr, apexOffsetUm:-50 });
  const urdu = G.evaluateFerruleGeometry({ ...goodFerr, rocMm:'۸.۴', apexOffsetUm:'۱۴.۲' });
  return bad.overallVerdict === 'FAIL' && bad.invalidInput === true && bad2.overallVerdict === 'FAIL'
    && neg.overallVerdict === 'FAIL' && urdu.overallVerdict === 'PASS_GRADE_A';
});
ck('Ferrule evaluate angle/spring/mating explicit invalid FAIL (missing default pin barqarar)', () => {
  return G.evaluateFerruleGeometry({ ...goodFerr, angleDeg:'garbage' }).overallVerdict === 'FAIL'
    && G.evaluateFerruleGeometry({ ...goodFerr, springForceN:Infinity }).overallVerdict === 'FAIL'
    && G.evaluateFerruleGeometry({ ...goodFerr, matingCycles:-5 }).overallVerdict === 'FAIL'
    && G.evaluateFerruleGeometry({ connectorType:'SC_APC', rocMm:8.4, apexOffsetUm:14.2, fiberHeightNm:18 }).verdictStatus === 'PASS';
});
ck('Ferrule record placeholder/non-string/forged-status/garbage-timestamp safe', () => {
  const r = G.buildFerruleGeometryRecord({ ...goodFerr, apexOffsetUm:74.8, fiberHeightNm:-65, serialNumber:'N/A', location:123, inspectorName:'Not set', status:'APPROVED', timestamp:'garbage-date' });
  return r.serialNumber !== 'N/A' && typeof r.location === 'string' && r.inspectorName !== 'Not set'
    && r.status !== 'APPROVED' && !Number.isNaN(Date.parse(r.timestamp));
});
ck('Ferrule metrics null/dup/Infinity/forged-pass safe', () => {
  const m = G.calculateFerruleGeometryMetrics([null, 'junk',
    { certId:'A1', verdictStatus:'PASS', overallVerdict:'PASS_GRADE_A', apexOffsetUm:Infinity, airGapNm:500, isPhysicalContact:false },
    { certId:'A1', verdictStatus:'PASS', overallVerdict:'PASS_GRADE_A', apexOffsetUm:10, airGapNm:0, isPhysicalContact:true }]);
  return m.total === 1 && m.passCount === 0 && Number.isFinite(m.avgApexOffsetUm);
});
ck('Ferrule WhatsApp forged PASS air-gap par FAIL, null safe', () => {
  const wa = G.formatFerruleGeometryCertWhatsApp({ verdictStatus:'PASS', overallVerdict:'PASS_GRADE_A', certId:'FG-FAKE', timestamp:new Date().toISOString(), location:'Fake', inspectorName:'Fake', connectorLabel:'SC/APC', serialNumber:'SN-FAKE', rocMm:8, apexOffsetUm:10, fiberHeightNm:0, airGapNm:400, isPhysicalContact:false, hertzianStressMpa:500, estimatedOrlDb:20, estimatedIlDb:2, diagnosticSummary:'x', recommendation:'y' });
  return wa.includes('FAIL') && !wa.includes('PASS GRADE A') && typeof G.formatFerruleGeometryCertWhatsApp(null) === 'string';
});
ck('Ferrule CSV formula/null/non-array safe', () => {
  const csv = G.generateFerruleGeometryCertsCsv([{ certId:'FG-1', timestamp:'2026-01-01', connectorType:'SC_APC', connectorLabel:'L', serialNumber:'=2+5', location:'Fake', inspectorName:'Fake', rocMm:8, apexOffsetUm:10, fiberHeightNm:0, airGapNm:0, isPhysicalContact:true, hertzianStressMpa:500, estimatedOrlDb:65, estimatedIlDb:0.1, overallVerdict:'PASS_GRADE_A', status:'APPROVED', diagnosticSummary:'x', recommendation:'y' }, null]);
  return csv.includes("'=2+5") && typeof G.generateFerruleGeometryCertsCsv(null) === 'string';
});
ck('FOSC physics unknown ids/garbage/Infinity/bool FAILED, Urdu parse', () => {
  const bad = S.calculateFoscSealPhysics({ ...goodFosc, enclosureTypeId:'NOPE', sealingTechId:'NOPE', environmentId:'NOPE', cableTypeId:'NOPE' });
  const bad2 = S.calculateFoscSealPhysics({ ...goodFosc, finalPressureKpa:'garbage', measuredClampRetentionN:Infinity, waterHeadMeters:true });
  const urdu = S.calculateFoscSealPhysics({ ...goodFosc, initialPressureKpa:'۷۰', finalPressureKpa:'۶۹.۲', measuredClampRetentionN:'۶۸۰' });
  return bad.verdict.id === 'FAILED_SEAL_BREACH_HAZARD' && bad.invalidInput === true
    && bad2.verdict.id === 'FAILED_SEAL_BREACH_HAZARD' && urdu.verdict.id === 'CERTIFIED_IP68_HERMETIC_PASS';
});
ck('FOSC physics final>initial/temp absurd/duration Infinity/reentry garbage FAILED', () => {
  return S.calculateFoscSealPhysics({ ...goodFosc, finalPressureKpa:90 }).verdict.id === 'FAILED_SEAL_BREACH_HAZARD'
    && S.calculateFoscSealPhysics({ ...goodFosc, tempFinalC:-300 }).verdict.id === 'FAILED_SEAL_BREACH_HAZARD'
    && S.calculateFoscSealPhysics({ ...goodFosc, testDurationHours:Infinity }).verdict.id === 'FAILED_SEAL_BREACH_HAZARD'
    && S.calculateFoscSealPhysics({ ...goodFosc, reentryCount:'garbage' }).verdict.id === 'FAILED_SEAL_BREACH_HAZARD'
    && S.calculateFoscSealPhysics({ ...goodFosc, measuredClampRetentionN:0 }).verdict.id === 'FAILED_SEAL_BREACH_HAZARD';
});
ck('FOSC validate placeholder/Infinity/bool/final>initial reject, Urdu valid', () => {
  const base = { subscriberName:'Fake Closure', waterHeadMeters:2.5, initialPressureKpa:70, finalPressureKpa:69.2, testDurationHours:12, measuredClampRetentionN:650 };
  return !S.validateFoscSealInput({ ...base, subscriberName:'N/A' }).isValid
    && !S.validateFoscSealInput({ ...base, finalPressureKpa:Infinity, measuredClampRetentionN:true }).isValid
    && !S.validateFoscSealInput({ ...base, finalPressureKpa:90 }).isValid
    && S.validateFoscSealInput({ ...base, initialPressureKpa:'۷۰', finalPressureKpa:'۶۹.۲' }).isValid;
});
ck('FOSC record placeholder/forged-status/garbage-createdAt safe', () => {
  const r = S.buildFoscSealCertRecord({ ...goodFosc, finalPressureKpa:20, subscriberName:'N/A', technicianName:'Not set', status:'VERIFIED_AUDIT', createdAt:'garbage-date', id:'N/A' });
  return r.subscriberName !== 'N/A' && r.technicianName !== 'Not set' && r.status !== 'VERIFIED_AUDIT'
    && !Number.isNaN(Date.parse(r.createdAt)) && r.id !== 'N/A';
});
ck('FOSC metrics null/dup/Infinity/forged-pass safe', () => {
  const m = S.calculateFoscSealMetrics([null, 'junk',
    { id:'A1', analysis:{ verdict:{ id:'CERTIFIED_IP68_HERMETIC_PASS' }, hourlyLeakRateKpaHr:Infinity, clampRetentionSafetyFactor:2 } },
    { id:'A1', analysis:{ verdict:{ id:'CERTIFIED_IP68_HERMETIC_PASS' }, hourlyLeakRateKpaHr:0.01, clampRetentionSafetyFactor:2 } }]);
  return m.totalCertificates === 1 && m.passedCertificates === 0 && Number.isFinite(m.avgHourlyLeakRate);
});
ck('FOSC WhatsApp forged pass leak-high par fail, verdict-missing crash nahi', () => {
  const rec = S.buildFoscSealCertRecord({ ...goodFosc, subscriberName:'Fake Closure' });
  rec.analysis = { ...rec.analysis, hourlyLeakRateKpaHr:5, clampRetentionSafetyFactor:0.2, netIngressSafetyMarginKpa:-50, verdict:{ id:'CERTIFIED_IP68_HERMETIC_PASS', name:'Certified IP68 Hermetic Sealed', description:'ok' } };
  const wa = S.formatFoscSealCertWhatsApp(rec);
  const rec2 = S.buildFoscSealCertRecord({ ...goodFosc, subscriberName:'Fake Closure' }); delete rec2.analysis.verdict;
  return !wa.includes('Certified IP68 Hermetic') && typeof S.formatFoscSealCertWhatsApp(rec2) === 'string';
});
ck('FOSC CSV formula/null/createdAt-nonstring safe', () => {
  const rec = S.buildFoscSealCertRecord({ ...goodFosc, subscriberName:'=2+5' }); rec.createdAt = 12345;
  const csv = S.generateFoscSealCertsCsv([rec, null]);
  return csv.includes("'=2+5") && typeof S.generateFoscSealCertsCsv(null) === 'string';
});
