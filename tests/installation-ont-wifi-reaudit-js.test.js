// Installation ONT/Wi-Fi re-audit JS batch — 20 pins, pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../nav-ont-diagnostics.js';
import * as W from '../nav-wifi-survey.js';
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const t = (name, fn) => test(name, () => assert.ok(fn()));
// ONT 1-10
t('1 ont fullwidth', () => O.evaluateOntRxPower('－１８．５').id === 'OPTIMAL' && O.evaluateOntTxPower('２．４').id === 'OPTIMAL' && O.evaluateOntVoltage('３．３１').id === 'OPTIMAL');
t('2 ont compound placeholder', () => { const e = O.recordOntDiagnosticLog({ customerName: '(unknown)', ontModel: 'unknown model', serialNumber: 'not-set' }, store()); const r = O.generateOntDiagnosticsWhatsAppReport({}, { customerName: 'unknown customer' }); return e.customerName === 'Shahdara Subscriber' && e.ontModel !== 'unknown model' && e.serialNumber !== 'not-set' && !r.includes('unknown customer'); });
t('3 ont tatweel', () => { const e = O.recordOntDiagnosticLog({ customerName: 'احمـــد', serialNumber: 'HWTCــ123' }, store()); return !e.customerName.includes('ـ') && !e.serialNumber.includes('ـ'); });
t('4 ont tx-only diagnosis', () => { const d = O.diagnoseOntHealth({ rxPowerDbm: -18.5, txPowerDbm: 0.1, laserBiasMa: 15, temperatureC: 38, supplyVoltageV: 3.3 }); return d.faultCount === 1 && d.diagnosisCategory !== 'HEALTHY_NORMAL' && !d.primaryFault.startsWith('None'); });
t('5 ont getter', () => { const m = { txPowerDbm: 2.4, laserBiasMa: 15, temperatureC: 38, supplyVoltageV: 3.3 }; Object.defineProperty(m, 'rxPowerDbm', { get() { throw new Error('boom'); } }); const d = O.diagnoseOntHealth(m); const ld = { customerName: 'Fake One' }; Object.defineProperty(ld, 'serialNumber', { get() { throw new Error('boom'); } }); const e = O.recordOntDiagnosticLog(ld, store()); const meta = {}; Object.defineProperty(meta, 'customerName', { get() { throw new Error('boom'); } }); const r = O.generateOntDiagnosticsWhatsAppReport({}, meta); return d.details.temp.id === 'OPTIMAL' && e.customerName === 'Fake One' && r.includes('Shahdara Subscriber'); });
t('6 ont unit suffix', () => O.evaluateOntRxPower('-18.5 dBm').id === 'OPTIMAL' && O.evaluateOntLaserBias('15 mA').id === 'OPTIMAL' && O.evaluateOntTemperature('38 °C').id === 'OPTIMAL' && O.evaluateOntVoltage('3.31 V').id === 'OPTIMAL' && O.evaluateOntRxPower('-18.5 xyz').id === 'LOS');
t('7 ont punctuated enum', () => { const e = O.recordOntDiagnosticLog({ statusGrade: '(critical fault).', diagnosisCategory: '(healthy_normal).' }, store()); return e.statusGrade === 'CRITICAL FAULT' && e.diagnosisCategory === 'HEALTHY_NORMAL'; });
t('8 ont store sanitize', () => { const s = store(); s.setItem(O.ONT_DIAGNOSTICS_STORAGE_KEY, JSON.stringify([null, 'x', 42, { id: 'a' }])); const got = O.getOntDiagnosticsStore(s); const s2 = store(); O.saveOntDiagnosticsStore([null, { id: 'b' }, 'y', ...Array.from({ length: 60 }, (_, i) => ({ id: 'z' + i }))], s2); const saved = O.getOntDiagnosticsStore(s2); return got.length === 1 && got[0].id === 'a' && saved.length === 50 && saved.every(x => x && typeof x === 'object'); });
t('9 ont history escape', () => {
  const s = store(); s.setItem(O.ONT_DIAGNOSTICS_STORAGE_KEY, JSON.stringify([{ customerName: '<script>x</script>', ontModel: '<b>M</b>', serialNumber: 'S1', timestamp: new Date().toISOString(), compositeScore: 90, rxPowerDbm: -18, laserBiasMa: 15 }]));
  const kids = []; const historyList = { innerHTML: '', appendChild: li => kids.push(li) };
  globalThis.document = { getElementById: id => id === 'ontDiagHistoryList' ? historyList : null, querySelectorAll: () => [], createElement: () => ({ className: '', innerHTML: '' }) };
  try { O.setupMobileOntDiagnosticsModal({ storage: s }); } finally { delete globalThis.document; }
  return kids.length === 1 && !kids[0].innerHTML.includes('<script>') && kids[0].innerHTML.includes('&lt;script&gt;');
});
t('10 ont preset canonical', () => {
  const inputs = {}; ['ontDiagRxPower','ontDiagTxPower','ontDiagLaserBias','ontDiagTemp','ontDiagVoltage'].forEach(id => inputs[id] = { value: '', addEventListener() {} });
  globalThis.document = { getElementById: id => inputs[id] || null, querySelectorAll: () => [], createElement: () => ({}) };
  let ctl; try { ctl = O.setupMobileOntDiagnosticsModal({ storage: store() }); ctl.applyPreset('(preset_weak_rx).'); } finally { delete globalThis.document; }
  return Number(inputs.ontDiagRxPower.value) === -28.2;
});

// WiFi 11-20
t('11 wifi fullwidth', () => { const ev = W.evaluateWifiSignalQuality('－５８', -95, 'BAND_2_4GHZ', '６', 1); return ev.rssiDbm === -58 && ev.interference.isRecommended === true; });
t('12 wifi compound placeholder', () => { const r = W.recordWifiSurvey({ customerName: '(unknown)', area: 'unknown area', ssidName: 'not-set', rssiDbm: -58 }, store()); const rep = W.generateWifiSurveyReport({ customerName: 'unknown customer', rssiDbm: -58 }); return r.customerName === 'Shahdara Subscriber' && r.area !== 'unknown area' && r.ssidName !== 'not-set' && !rep.includes('unknown customer'); });
t('13 wifi tatweel', () => { const r = W.recordWifiSurvey({ customerName: 'احمـــد', ssidName: 'Shahــdara', area: 'شاہــدرہ', rssiDbm: -58 }, store()); return !r.customerName.includes('ـ') && !r.ssidName.includes('ـ') && !r.area.includes('ـ'); });
t('14 wifi band canonical', () => W.evaluateWifiSignalQuality(-42, -95, '(band-5ghz).', 36, 1).estimatedThroughputMbps > 300 && W.evaluateWifiSignalQuality(-42, -95, '5 GHz', 36, 1).estimatedThroughputMbps > 300 && W.recordWifiSurvey({ bandId: 'bogus', rssiDbm: -58 }, store()).bandId === 'BAND_2_4GHZ');
t('15 wifi room/obstacle canonical', () => { const r = W.recordWifiSurvey({ roomId: 'bedroom-2', obstacleId: '(concrete slab).', rssiDbm: -68 }, store()); return r.roomId === 'BEDROOM_2' && r.obstacleId === 'CONCRETE_SLAB'; });
t('16 wifi getter', () => { const e = { customerName: 'Fake One', rssiDbm: -58 }; Object.defineProperty(e, 'ssidName', { get() { throw new Error('boom'); } }); const r = W.recordWifiSurvey(e, store()); const rec = { rssiDbm: -58 }; Object.defineProperty(rec, 'customerName', { get() { throw new Error('boom'); } }); const rep = W.generateWifiSurveyReport(rec); const svgRec = {}; Object.defineProperty(svgRec, 'rssiDbm', { get() { throw new Error('boom'); } }); const svg = W.renderMobileWifiSurveySvg(svgRec); return r.customerName === 'Fake One' && rep.includes('Shahdara Subscriber') && svg.includes('<svg'); });
t('17 wifi unit suffix', () => { const ev = W.evaluateWifiSignalQuality('-58 dBm', -95, 'BAND_2_4GHZ', 'Ch 6', 1); const r = W.recordWifiSurvey({ rssiDbm: '-58 dBm', distanceMeters: '8 m', channelNumber: 'Ch 11' }, store()); return ev.rssiDbm === -58 && ev.interference.isRecommended === true && r.distanceMeters === 8 && r.channelNumber === 11; });
t('18 wifi absurd rssi', () => { const ev = W.evaluateWifiSignalQuality(0); const svg = W.renderMobileWifiSurveySvg({ rssiDbm: 10, channelNumber: 6 }); return ev.rssiDbm === -60 && ev.grade.id !== 'EXCELLENT' && !svg.includes('10 dBm') && W.evaluateWifiSignalQuality(-30).grade.id === 'EXCELLENT'; });
t('19 wifi absurd/forged channel', () => { const r = W.recordWifiSurvey({ bandId: 'BAND_5GHZ', channelNumber: 999, rssiDbm: -58 }, store()); const r2 = W.recordWifiSurvey({ channelNumber: 0, rssiDbm: -58 }, store()); const ev = W.evaluateWifiSignalQuality(-58, -95, 'BAND_2_4GHZ', '3\nForged', 1); return r.channelNumber === 36 && r2.channelNumber === 6 && !ev.warnings.join(' ').includes('Forged'); });
t('20 wifi absurd distance', () => { const r = W.recordWifiSurvey({ distanceMeters: 9999, rssiDbm: -58 }, store()); const rep = W.generateWifiSurveyReport({ distanceMeters: 9999, rssiDbm: -58 }); return r.distanceMeters === 50 && rep.includes('50 meters') && !rep.includes('9999'); });

