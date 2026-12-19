// Installation ONT/Wi-Fi/fiber-probe JS batch pins (pattern-fake data only).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateOntRxPower, evaluateOntTxPower, evaluateOntLaserBias, evaluateOntTemperature,
  evaluateOntVoltage, diagnoseOntHealth, recordOntDiagnosticLog, getOntDiagnosticsStore,
  renderMobileOntDiagnosticsSvg, generateOntDiagnosticsWhatsAppReport, ONT_DIAGNOSTICS_STORAGE_KEY
} from '../nav-ont-diagnostics.js';
import {
  calculateEstimatedRssi, calculateChannelInterferencePenalty, evaluateWifiSignalQuality,
  recordWifiSurvey, renderMobileWifiSurveySvg, generateWifiSurveyReport
} from '../nav-wifi-survey.js';
import {
  evaluateDefectZone, evaluateIec61300Criteria, remediateConnectorCleaning,
  recordFiberProbeAudit, clearFiberProbeStore, renderMobileFiberProbeSvg,
  generateFiberProbeWhatsAppReport
} from '../nav-fiber-probe.js';

const store = () => {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
};

test('ONT evaluators normalise Urdu digits and signs', () => {
  assert.equal(evaluateOntRxPower('−۱۸٫۵').id, 'OPTIMAL');
  assert.equal(evaluateOntTxPower('۲٫۴').id, 'OPTIMAL');
  assert.equal(evaluateOntLaserBias('۱۵').id, 'OPTIMAL');
  assert.equal(evaluateOntTemperature('۳۸').id, 'OPTIMAL');
  assert.equal(evaluateOntVoltage('۳٫۳۱').id, 'OPTIMAL');
});

test('ONT bool/blank/hex/null never coerce into a reading', () => {
  assert.equal(evaluateOntRxPower(true).id, 'LOS');
  assert.equal(evaluateOntTxPower('').id, 'UNKNOWN');
  assert.equal(evaluateOntLaserBias('0x10').id, 'UNKNOWN');
  assert.equal(evaluateOntTemperature(null).id, 'UNKNOWN');
  assert.equal(evaluateOntVoltage([]).id, 'UNKNOWN');
});

test('ONT low bias/temp are not labelled burnout/thermal shutdown', () => {
  assert.equal(evaluateOntLaserBias(2).id, 'LOW_BIAS');
  assert.equal(evaluateOntLaserBias(-5).id, 'LOW_BIAS');
  assert.equal(evaluateOntTemperature(0).id, 'LOW_TEMP');
  assert.equal(evaluateOntTemperature(-5).id, 'LOW_TEMP');
});

test('ONT diagnose/report survive null, NaN and forged name lines', () => {
  assert.ok(diagnoseOntHealth(null).faultCount >= 1);
  const report = generateOntDiagnosticsWhatsAppReport(null, { customerName: 'Fake\n*Customer:* Forged' });
  assert.ok(!report.includes('NaN'));
  assert.ok(!report.includes('\n*Customer:* Forged'));
});

test('ONT record refuses placeholder/bool, clamps score and caps store at 50', () => {
  const s = store();
  s.setItem(ONT_DIAGNOSTICS_STORAGE_KEY, JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ id: 'x' + i }))));
  const entry = recordOntDiagnosticLog({ customerName: 'N/A', serialNumber: 'n/a', rxPowerDbm: true, compositeScore: 250 }, s);
  assert.notEqual(entry.customerName, 'N/A');
  assert.notEqual(entry.serialNumber, 'n/a');
  assert.equal(entry.rxPowerDbm, 0);
  assert.equal(entry.compositeScore, 100);
  assert.equal(getOntDiagnosticsStore(s).length, 50);
  assert.ok(recordOntDiagnosticLog(null, store()).id);
});

test('ONT svg shows measured 0.0 dBm instead of a healthy gauge and survives null', () => {
  const svg = renderMobileOntDiagnosticsSvg({ rxPowerDbm: 0, txPowerDbm: 2.4, laserBiasMa: 15, temperatureC: 38, supplyVoltageV: 3.3 });
  assert.ok(svg.includes('0.0 dBm'));
  assert.ok(!svg.includes('-18.5 dBm'));
  assert.ok(renderMobileOntDiagnosticsSvg(null).includes('<svg'));
});

test('Wi-Fi Urdu digits parse for RSSI, channel and distance', () => {
  const ev = evaluateWifiSignalQuality('−۵۸', -95, 'BAND_2_4GHZ', '۳', 1);
  assert.equal(ev.rssiDbm, -58);
  assert.equal(ev.interference.isRecommended, false);
  assert.ok(calculateEstimatedRssi({ distanceMeters: '۲' }) >= -50);
});

test('Wi-Fi bool/hex RSSI is unknown and zero distance/tx clamp instead of defaulting', () => {
  assert.equal(evaluateWifiSignalQuality(true).rssiDbm, -60);
  assert.equal(evaluateWifiSignalQuality('0x10').rssiDbm, -60);
  assert.ok(calculateEstimatedRssi({ distanceMeters: 0 }) > calculateEstimatedRssi({ distanceMeters: 5 }));
  assert.ok(calculateEstimatedRssi({ txPowerDbm: 0, distanceMeters: 5 }) < calculateEstimatedRssi({ txPowerDbm: 20, distanceMeters: 5 }));
});

test('Wi-Fi 5 GHz penalty is capped and neighbor counts floor/refuse bool', () => {
  assert.ok(calculateChannelInterferencePenalty(36, 'BAND_5GHZ', 100).penaltyDb <= 8);
  assert.equal(calculateChannelInterferencePenalty(6, 'BAND_2_4GHZ', 2.9).interferenceScore, 24);
  assert.equal(calculateChannelInterferencePenalty(6, 'BAND_2_4GHZ', true).interferenceScore, 0);
});

test('Wi-Fi band/room/obstacle case variants canonicalise', () => {
  assert.ok(evaluateWifiSignalQuality(-42, -95, 'band_5ghz', 36, 1).estimatedThroughputMbps > 300);
  const rec = recordWifiSurvey({ roomId: 'bedroom_2', obstacleId: 'concrete_slab', bandId: 'band_5ghz', rssiDbm: -68, channelNumber: 36 }, store());
  assert.equal(rec.roomId, 'BEDROOM_2');
  assert.equal(rec.obstacleId, 'CONCRETE_SLAB');
  assert.equal(rec.bandId, 'BAND_5GHZ');
});

test('Wi-Fi record survives null, keeps zero neighbors and refuses placeholders', () => {
  const rec = recordWifiSurvey({ customerName: 'N/A', ssidName: 'n/a', rssiDbm: -58, channelNumber: 6, neighborApCount: 0 }, store());
  assert.notEqual(rec.customerName, 'N/A');
  assert.notEqual(rec.ssidName, 'n/a');
  assert.equal(rec.snrDb, 37);
  assert.ok(recordWifiSurvey(null, store()).id);
});

test('Wi-Fi report survives invalid date/forged lines and svg shows real zero throughput', () => {
  const report = generateWifiSurveyReport({ customerName: 'Fake\n👤 Subscriber: Forged', timestamp: 'not-a-date', rssiDbm: -58 });
  assert.ok(!report.includes('\n👤 Subscriber: Forged'));
  const svg = renderMobileWifiSurveySvg({ rssiDbm: true, channelNumber: 6, estimatedThroughputMbps: 0 });
  assert.ok(svg.includes('-60 dBm'));
  assert.ok(!svg.includes('>75<'));
});

test('fiber-probe invalid coordinates are OUTSIDE, Urdu digits classify', () => {
  assert.equal(evaluateDefectZone(NaN, 0), 'OUTSIDE');
  assert.equal(evaluateDefectZone('abc', 0), 'OUTSIDE');
  assert.equal(evaluateDefectZone(true, 0), 'OUTSIDE');
  assert.equal(evaluateDefectZone('۲۰', 0), 'ZONE_B');
});

test('fiber-probe IEC survives null defect, type case and Urdu width', () => {
  const a = evaluateIec61300Criteria([null, { type: 'Scratch', xUm: 30, yUm: 0, widthUm: 4 }]);
  assert.equal(a.overallPass, false);
  assert.equal(a.zoneCounts.zoneB, 1);
  assert.equal(evaluateIec61300Criteria([{ type: 'dust', xUm: 30, yUm: 0, widthUm: '۶' }]).overallPass, false);
});

test('fiber-probe forged/string connector still yields finite loss', () => {
  const a = evaluateIec61300Criteria([], { baseInsertionLossDb: 'x', typicalReturnLossDb: NaN });
  assert.ok(Number.isFinite(a.estimatedInsertionLossDb));
  assert.ok(Number.isFinite(a.estimatedReturnLossDb));
  assert.equal(evaluateIec61300Criteria([], 'sc_upc').estimatedInsertionLossDb, 0.18);
});

test('fiber-probe cleaning honours removable spelling, method case and non-array input', () => {
  const kept = remediateConnectorCleaning([{ type: 'scratch', removable: 'false' }, { type: 'dust', removable: 'true' }, null], 'DRY_CLICK');
  assert.equal(kept.length, 1);
  assert.equal(kept[0].type, 'scratch');
  assert.equal(remediateConnectorCleaning(null).length, 0);
  assert.equal(remediateConnectorCleaning([{ type: 'Dust' }], 'dry_click').length, 0);
  assert.equal(remediateConnectorCleaning([{ type: 'oil', removable: true }], 'DRY_CLICK').length, 1);
});

test('fiber-probe record survives null, canonicalises grade/violations and refuses placeholders', () => {
  const s = store();
  clearFiberProbeStore(s);
  const out = recordFiberProbeAudit({ grade: 'pass', totalViolations: '۳', technician: 'N/A', locationArea: 'n/a' }, s);
  assert.equal(out[0].grade, 'PASS');
  assert.equal(out[0].totalViolations, 3);
  assert.notEqual(out[0].technician, 'N/A');
  assert.notEqual(out[0].locationArea, 'n/a');
  assert.ok(recordFiberProbeAudit(null, store()).length >= 1);
});

test('fiber-probe svg/report survive missing defects, injection and lowercase grade', () => {
  const svg = renderMobileFiberProbeSvg({ overallPass: true, grade: 'PASS' }, { connector: { id: '<script>x</script>' }, magnification: '<b>400X</b>' });
  assert.ok(!svg.includes('<script>'));
  assert.ok(!svg.includes('<b>400X</b>'));
  const report = generateFiberProbeWhatsAppReport({ grade: 'pass', locationArea: 'Fake\n📍 *Location / Node:* Forged' });
  assert.ok(report.includes('PASSED'));
  assert.ok(!report.includes('\n📍 *Location / Node:* Forged'));
  assert.ok(!report.includes('undefined'));
});
