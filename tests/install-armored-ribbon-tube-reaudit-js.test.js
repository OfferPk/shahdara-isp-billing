/**
 * install-armored-ribbon-tube-reaudit-js.test.js — Slot 6
 * Installation re-audit 2026-12-20: qa-armored-cable-crush,
 * qa-ribbon-splice and qa-tube-slitting-access (untouched since
 * Oct 2026). 20 counted guards; dummy/pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as arm from '../qa-armored-cable-crush.js';
import * as rib from '../qa-ribbon-splice.js';
import * as tube from '../qa-tube-slitting-access.js';
function check(name, fn) { test(name, () => { assert.ok(fn()); }); }

const armBase = { armorTypeId: 'CST_SINGLE_STEEL', environmentId: 'URBAN_PAVEMENT_TRENCH', appliedCrushLoadNPer100mm: 1800, tupMassKg: 1, tupDropHeightM: 0.4, burialDepthM: 0.95, cableOuterDiameterMm: 12, hasConcreteProtectionSlab: false };
const armPass = v => v === 'CERTIFIED_OPTIMAL' || v === 'CONDITIONAL_PASS';
const ribBase = { route: 'Test Span 01', technicianName: 'Test Tech', fiberCount: 12, splicerId: 'FUJIKURA_90R12', wavelengthNm: 1310, pitchNominalUm: 250, pitchVariationUm: 1, cleaveLengthDiffUm: 2, arcBalanceFactor: 0.96 };
const ribPass = v => v !== 'RE_SPLICE_MANDATED';
const tubeBase = { customer: 'Test Feeder 01', route: 'Test Closure 01', toolId: 'PRECISION_MICROMETER_SLITTER', tubeTypeId: 'PBT_LOOSE_TUBE_2_5MM', bladeDepthMm: 0.35, shaveWindowLengthMm: 50, slackLoopRadiusMm: 40, isLiveTrafficOnTube: true };
const tubePass = v => v === 'CERTIFIED_OPTIMAL_ACCESS' || v === 'CONDITIONAL_PASS_CARE_REQUIRED';

// ARMORED 1 garbage crush load never certifies
check('arm1 garbage-load', () => !armPass(arm.evaluateArmoredCableCrush({ ...armBase, appliedCrushLoadNPer100mm: 'abc' }).verdict.id));
// ARMORED 2 negative depth / Infinity tup never certifies
check('arm2 negative-infinity', () => !armPass(arm.evaluateArmoredCableCrush({ ...armBase, burialDepthM: -2 }).verdict.id)
  && !armPass(arm.evaluateArmoredCableCrush({ ...armBase, tupMassKg: Infinity }).verdict.id));
// ARMORED 3 Urdu-digit load parsed as written
check('arm3 urdu-load', () => arm.evaluateArmoredCableCrush({ ...armBase, appliedCrushLoadNPer100mm: '۱۸۰۰' }).appliedCrushLoadNPer100mm === 1800);
// ARMORED 4 placeholder customer/route refused by validation
check('arm4 placeholder', () => !arm.validateArmoredCableCrushInput({ customer: '---', route: 'N/A\u200B', appliedCrushLoadNPer100mm: 1800, burialDepthM: 1, tupMassKg: 1 }).valid);
// ARMORED 5 unknown armor type never silently certifies as CST
check('arm5 unknown-armor', () => !armPass(arm.evaluateArmoredCableCrush({ ...armBase, armorTypeId: 'NOPE_ARMOR' }).verdict.id)
  && !arm.validateArmoredCableCrushInput({ customer: 'Test 01', route: 'Test Route 01', armorTypeId: 'NOPE_ARMOR', appliedCrushLoadNPer100mm: 1800, burialDepthM: 1, tupMassKg: 1 }).valid);
// ARMORED 6 CSV formula customer neutralized
check('arm6 csv-formula', () => {
  const csv = arm.generateArmoredCableCrushCertsCsv([{ certId: 'ARM-202612-0001', customer: '=2+2', route: 'Test', analysis: {} }]);
  return csv.includes("'=2+2") && !csv.includes('"=2+2"');
});
// ARMORED 7 metrics Infinity poison stays finite
check('arm7 metrics-finite', () => {
  const m = arm.calculateArmoredCableCrushMetrics([{ analysis: { verdict: { id: 'CERTIFIED_OPTIMAL' }, burialDepthM: Infinity, inducedLossDb: Infinity } }]);
  return Number.isFinite(m.avgBurialDepthM) && Number.isFinite(m.avgInducedLossDb) && Number.isFinite(m.passRatePercent);
});

// RIBBON 1 garbage pitch variation never certifies
check('rib1 garbage-pitch', () => !ribPass(rib.evaluateRibbonSpliceAnalysis({ ...ribBase, pitchVariationUm: 'abc' }).verdict.id));
// RIBBON 2 arc balance >1 / negative cleave never certifies
check('rib2 arc-cleave-range', () => !ribPass(rib.evaluateRibbonSpliceAnalysis({ ...ribBase, arcBalanceFactor: 1.5 }).verdict.id)
  && !ribPass(rib.evaluateRibbonSpliceAnalysis({ ...ribBase, cleaveLengthDiffUm: -5 }).verdict.id));
// RIBBON 3 Urdu-digit pitch parsed as written
check('rib3 urdu-pitch', () => rib.evaluateRibbonSpliceAnalysis({ ...ribBase, pitchVariationUm: '۱٫۵' }).pitchVariationUm === 1.5
  && rib.validateRibbonSpliceInput({ ...ribBase, pitchVariationUm: '۱٫۵' }).isValid);
// RIBBON 4 placeholder route/technician refused
check('rib4 placeholder', () => !rib.validateRibbonSpliceInput({ ...ribBase, route: '---', technicianName: '\u0640\u0640' }).isValid);
// RIBBON 5 absurd fiber count / unknown splicer refused, never certifies
check('rib5 absurd-unknown', () => !rib.validateRibbonSpliceInput({ ...ribBase, fiberCount: 999 }).isValid
  && !rib.validateRibbonSpliceInput({ ...ribBase, splicerId: 'NOPE' }).isValid
  && !ribPass(rib.evaluateRibbonSpliceAnalysis({ ...ribBase, fiberCount: 999 }).verdict.id));
// RIBBON 6 metrics search missing fields + Infinity poison safe
check('rib6 metrics-safe', () => {
  const m = rib.calculateRibbonSpliceMetrics([{ status: 'STANDARD_PASS', analysis: { metrics: { meanLossDb: Infinity, maxLossDb: Infinity } } }], { searchQuery: 'test' });
  return Number.isFinite(m.avgRibbonLossDb) && Number.isFinite(m.maxRecordedLossDb);
});
// RIBBON 7 CSV formula neutralized + string metrics do not crash
check('rib7 csv-safe', () => {
  const csv = rib.generateRibbonSpliceCertsCsv([{ id: 'RBN-202612-0001', route: '=2+2', technicianName: 'Test', analysis: { metrics: { meanLossDb: '0.03' }, skew: {}, verdict: {}, fiberResults: [] } }]);
  return csv.includes("'=2+2") && !csv.includes('"=2+2"');
});

// TUBE 1 garbage blade depth never certifies
check('tube1 garbage-blade', () => !tubePass(tube.evaluateTubeSlittingAccess({ ...tubeBase, bladeDepthMm: 'abc' }).verdict.id));
// TUBE 2 garbage slack radius never defaults into compliance
check('tube2 garbage-slack', () => !tubePass(tube.evaluateTubeSlittingAccess({ ...tubeBase, slackLoopRadiusMm: 'abc' }).verdict.id)
  && !tubePass(tube.evaluateTubeSlittingAccess({ ...tubeBase, shaveWindowLengthMm: Infinity }).verdict.id));
// TUBE 3 Urdu-digit blade depth parsed as written
check('tube3 urdu-blade', () => tube.evaluateTubeSlittingAccess({ ...tubeBase, bladeDepthMm: '۰٫۳' }).bladeDepthMm === 0.3);
// TUBE 4 placeholder + unknown tool refused / never certifies
check('tube4 placeholder-unknown', () => !tube.validateTubeSlittingInput({ ...tubeBase, customer: '---' }).valid
  && !tube.validateTubeSlittingInput({ ...tubeBase, toolId: 'NOPE_TOOL' }).valid
  && !tubePass(tube.evaluateTubeSlittingAccess({ ...tubeBase, toolId: 'NOPE_TOOL' }).verdict.id));
// TUBE 5 metrics Infinity finite + empty pass rate is 0 not 100
check('tube5 metrics-finite', () => {
  const m = tube.calculateTubeSlittingMetrics([{ analysis: { verdict: { id: 'CERTIFIED_OPTIMAL_ACCESS' }, inducedLossDb: Infinity } }]);
  return Number.isFinite(m.maxInducedLossSeen) && tube.calculateTubeSlittingMetrics([]).passRatePct === 0;
});
// TUBE 6 CSV formula neutralized + duplicate cert id canonical on save
check('tube6 csv-duplicate', () => {
  const csv = tube.generateTubeSlittingCertsCsv([{ certId: 'SLT-202612-0001', customer: '=2+2', route: 'Test', analysis: {} }]);
  const state = { tubeSlittingCerts: [{ certId: 'SLT-202612-0001' }] };
  const saved = tube.saveTubeSlittingCert({ certId: 'slt-202612-1' }, state);
  return csv.includes("'=2+2") && saved.length === 1;
});

