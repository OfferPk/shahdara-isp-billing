// Installation OTDR trace/deadzone/launch re-audit JS batch — 20 pins, pattern-fake data only.
// Probe on original modules: 0/20; patched: 20/20.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as tr from '../nav-otdr-trace.js';
import * as dz from '../nav-otdr-deadzone.js';
import * as lc from '../nav-otdr-launch-cable.js';
const checks = [];
const t = (name, fn) => test(name, () => assert.ok(fn()));
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };
const boom = (obj, key) => { Object.defineProperty(obj, key, { enumerable: true, get() { throw new Error('boom'); } }); return obj; };
const TW = '\u0640';

// TRACE 1-7
t('1 trace fullwidth wavelength/pulse/distance/loss/corridor', () => {
  tr.resetOtdrMobileState(); tr.setOtdrSelectedWavelength('１５５０'); tr.setOtdrSelectedPulseWidth('５０');
  const ok = tr.getOtdrSelectedWavelength() === 1550 && tr.getOtdrSelectedPulseWidth() === 50;
  tr.setOtdrSelectedCorridor('ｏｔｄｒ－ｃｒ－０１');
  const corr = { id: 'fake-1', totalLengthKm: 2, baseWavelength: 1310, basePulseWidthNs: 30, events: [{ id: 'e1', type: 'splice', distanceMeters: '１０００', lossDb: '０．４２', landmark: 'Fake Pole' }] };
  const ev = tr.calculateOtdrTracePhysics(corr, { storage: store() });
  const sel = tr.getOtdrSelectedCorridor(); tr.resetOtdrMobileState();
  return ok && sel === 'otdr-cr-01' && ev.events[0].distanceMeters === 1000 && ev.events[0].effectiveLoss === 0.42;
});
t('2 trace compound placeholder refused/fallback', () => {
  const s = store();
  const a = tr.recordOtdrEventResolution('(unknown)', 'ev-5', 'Fake Tech', 0.05, 'x', s);
  const b = tr.recordOtdrEventResolution('otdr-cr-01', 'not-set', 'Fake Tech', 0.05, 'x', s);
  const r = tr.recordOtdrEventResolution('otdr-cr-01', 'ev-5', '(unknown)', 0.05, 'unknown / n/a', s);
  const ev = tr.calculateOtdrTracePhysics({ id: 'fake-1', totalLengthKm: 2, events: [{ id: 'e1', type: 'splice', distanceMeters: 100, lossDb: 0.1, landmark: '(not set).' }] }, { storage: store() });
  return a === null && b === null && r.technicianName === 'Lineman On-Duty' && r.notes === 'Re-cleaved and re-spliced on site' && ev.events[0].landmark === 'Field point';
});
t('3 trace tatweel tech/landmark/area', () => {
  const s = store();
  const r = tr.recordOtdrEventResolution('otdr-cr-01', 'ev-5', `Fake${TW} Tech`, 0.05, 'ok', s);
  const ev = tr.calculateOtdrTracePhysics({ id: 'fake-1', totalLengthKm: 2, events: [{ id: 'e1', type: 'splice', distanceMeters: 100, lossDb: 0.1, landmark: `Fake${TW} Pole` }] }, { storage: store() });
  tr.resetOtdrMobileState();
  const sum = tr.calculateOtdrMobileSummary({ customers: [{ id: 'c1', area: `Shahdara${TW} Town` }], bills: [{ customerId: 'c1', balance: 100 }] }, { storage: store() });
  return r.technicianName === 'Fake Tech' && ev.events[0].landmark === 'Fake Pole' && sum.corridors[0].linkedSubscribers === 1 && sum.corridors[0].linkedDues === 100;
});
t('4 trace getter event/customer/bill drops alone', () => {
  const badEv = boom({ id: 'e9', type: 'splice', lossDb: 0.1, landmark: 'Fake Bad' }, 'distanceMeters');
  const ev = tr.calculateOtdrTracePhysics({ id: 'fake-1', totalLengthKm: 2, events: [badEv, { id: 'e1', type: 'splice', distanceMeters: 100, lossDb: 0.1, landmark: 'Fake Pole' }] }, { storage: store() });
  const badCust = boom({ id: 'c9' }, 'area');
  const badBill = boom({ customerId: 'c1' }, 'balance');
  tr.resetOtdrMobileState();
  const sum = tr.calculateOtdrMobileSummary({ customers: [badCust, { id: 'c1', area: 'Shahdara Town' }], bills: [badBill, { customerId: 'c1', balance: 250 }] }, { storage: store() });
  return ev.events.length === 2 && ev.events[1].distanceMeters === 100 && sum.corridors[0].linkedSubscribers === 1 && sum.corridors[0].linkedDues === 250;
});
t('5 trace canonical corridor/event resolution + legacy key', () => {
  const s = store();
  tr.recordOtdrEventResolution('OTDR-CR-01', 'EV-05', 'Fake Tech', 0.04, 'ok', s);
  const ev = tr.calculateOtdrTracePhysics(tr.SHAHDARA_OTDR_CORRIDORS[0], { storage: s });
  const s2 = store(); s2.setItem(tr.OTDR_TRACE_STORAGE_KEY, JSON.stringify({ 'otdr-cr-01_ev-5': { corridorId: 'otdr-cr-01', eventId: 'ev-5', resolvedLossDb: 0.04 } }));
  const ev2 = tr.calculateOtdrTracePhysics(tr.SHAHDARA_OTDR_CORRIDORS[0], { storage: s2 });
  tr.resetOtdrMobileState(); tr.setOtdrSelectedCorridor('otdr-cr-1');
  const sel = tr.getOtdrSelectedCorridor(); tr.resetOtdrMobileState();
  const e5 = ev.events.find(e => e.id === 'ev-5'); const e5b = ev2.events.find(e => e.id === 'ev-5');
  return e5.isResolved === true && e5.status === 'Resolved' && e5b.isResolved === true && sel === 'otdr-cr-01';
});
t('6 trace unit suffix parse, bogus/exp refused', () => {
  tr.resetOtdrMobileState(); tr.setOtdrSelectedWavelength('1550nm'); tr.setOtdrSelectedPulseWidth('50ns');
  const ok = tr.getOtdrSelectedWavelength() === 1550 && tr.getOtdrSelectedPulseWidth() === 50;
  const ev = tr.calculateOtdrTracePhysics({ id: 'fake-1', totalLengthKm: 2, events: [{ id: 'e1', type: 'splice', distanceMeters: '1000m', lossDb: '0.42dB', landmark: 'Fake Pole' }, { id: 'e2', type: 'splice', distanceMeters: '1e3', lossDb: '0.1xyz', landmark: 'Fake Two' }] }, { storage: store() });
  tr.setOtdrSelectedWavelength('1550xyz');
  const bogus = tr.getOtdrSelectedWavelength(); tr.resetOtdrMobileState();
  return ok && ev.events[0].distanceMeters === 1000 && ev.events[0].effectiveLoss === 0.42 && ev.events[1].distanceMeters === 0 && ev.events[1].effectiveLoss === 0 && bogus === 1310;
});
t('7 trace written archived + punctuation type/status', () => {
  tr.resetOtdrMobileState();
  const sum = tr.calculateOtdrMobileSummary({ customers: [
    { id: 'c1', area: 'Shahdara Town', isArchived: 'false' },
    { id: 'c2', area: 'Shahdara Town', isArchived: 'ہاں' },
    { id: 'c3', area: 'Shahdara Town', isArchived: 'true.' },
    { id: 'c4', area: 'Shahdara Town', isArchived: 'no' }],
    bills: [{ customerId: 'C-001', balance: 100 }, { customerId: 'c4', balance: 50 }] }, { storage: store() });
  const ev = tr.calculateOtdrTracePhysics({ id: 'fake-1', totalLengthKm: 2, events: [{ id: 'e1', type: 'Break.', distanceMeters: 100, lossDb: 1, landmark: 'Fake Break' }, { id: 'e1', type: 'Break.', distanceMeters: 100, lossDb: 1, landmark: 'Fake Break' }] }, { storage: store() });
  const order = tr.generateOtdrDispatchOrder({ code: 'FAKE', name: 'Fake', area: 'Fake Area' }, { wavelength: 1310, pulseWidth: 30, cumulativeLossDb: 1, events: [{ type: 'Break', distanceMeters: 100, effectiveLoss: 1, status: 'Fiber Break.', landmark: 'Fake Pole' }] });
  return sum.corridors[0].linkedSubscribers === 2 && sum.corridors[0].linkedDues === 150 && ev.events.length === 1 && ev.events[0].status === 'Fiber Break' && order.includes('CRITICAL BREAK DETECTED');
});

// DEADZONE 8-13
t('8 deadzone fullwidth/punct pulse + fullwidth lengths', () => {
  const a = dz.calculateDeadZoneMetrics({ pulseId: 'ＰＵＬＳＥ＿３０ＮＳ', fiberLengthMeters: '１０００', launchLengthMeters: '３００', hasLaunchCable: true, wavelengthNm: '１５５０' });
  const b = dz.calculateDeadZoneMetrics({ pulseId: 'pulse-30ns', fiberLengthMeters: 1000 });
  const c = dz.calculateDeadZoneMetrics({ pulseId: 'pulse-999ns', fiberLengthMeters: 1000 });
  return a.pulseWidthNs === 30 && a.fiberLengthMeters === 1000 && a.launchLengthMeters === 300 && a.wavelengthNm === 1550 && b.pulseWidthNs === 30 && c.pulseWidthNs === 3;
});
t('9 deadzone compound placeholder save/whatsapp', () => {
  dz.clearDeadZoneAudits();
  const r = dz.saveDeadZoneAudit({ location: '(unknown)', notes: 'unknown / n/a' });
  const wa = dz.generateDeadzoneWhatsAppReport(null, { location: 'not-set', technician: '(unknown)' });
  dz.clearDeadZoneAudits();
  return r.location === 'Shahdara ISP Field Network' && r.notes === '' && wa.includes('*Location:* Shahdara ISP Field Network') && wa.includes('*Tech:* Technician');
});
t('10 deadzone tatweel location/tech/verdict', () => {
  dz.clearDeadZoneAudits();
  const r = dz.saveDeadZoneAudit({ location: `Fake${TW} Town`, notes: 'ok' });
  const wa = dz.generateDeadzoneWhatsAppReport({ pulseWidthNs: 30, edzMeters: 3.5, adzMeters: 12, dynamicRangeDb: 24.5, fiberLengthMeters: 1000, launchLengthMeters: 300, hasLaunchCable: true, launchAdequacyVerdict: `ADEQ${TW}UATE`, firstConnectorTestable: true }, { location: 'Fake Town', technician: `Fake${TW} Tech` });
  dz.clearDeadZoneAudits();
  return r.location === 'Fake Town' && wa.includes('*Tech:* Fake Tech') && wa.includes('Launch Cable Status: *ADEQUATE*') && !wa.includes(TW);
});
t('11 deadzone getter options/metrics/csv-row drops alone', () => {
  const badOpts = boom({ pulseId: 'PULSE_30NS', launchLengthMeters: 300, hasLaunchCable: true }, 'fiberLengthMeters');
  const m = dz.calculateDeadZoneMetrics(badOpts);
  const badMetrics = boom({ pulseWidthNs: 30, adzMeters: 12, hasLaunchCable: true, launchLengthMeters: 300, fiberLengthMeters: 1000, launchAdequacyVerdict: 'ADEQUATE', firstConnectorTestable: true }, 'edzMeters');
  const svg = dz.renderOtdrDeadzoneTraceSvg(badMetrics, {});
  const badRow = boom({ timestamp: '2026-01-01', pulseWidthNs: 30 }, 'location');
  const csv = dz.exportDeadZoneAuditsCsv([badRow, { timestamp: '2026-01-02', location: 'Fake Town', pulseWidthNs: 30, edzMeters: 3.5, adzMeters: 12, fiberLengthMeters: 1000, launchLengthMeters: 300, launchAdequacyVerdict: 'ADEQUATE', firstConnectorTestable: true, dynamicRangeDb: 24.5, notes: 'ok' }]);
  return m.pulseWidthNs === 30 && m.fiberLengthMeters === 100 && svg.includes('<svg') && !svg.includes('NaN') && csv.includes('Fake Town') && csv.includes('2026-01-01');
});
t('12 deadzone written bool launch/testable csv/whatsapp', () => {
  const m = dz.calculateDeadZoneMetrics({ pulseId: 'PULSE_30NS', fiberLengthMeters: 1000, launchLengthMeters: 300, hasLaunchCable: 'yes.', hasTailCable: 'ہاں' });
  const m2 = dz.calculateDeadZoneMetrics({ pulseId: 'PULSE_30NS', fiberLengthMeters: 1000, launchLengthMeters: 300, hasLaunchCable: 'false.', hasTailCable: 'no' });
  const csv = dz.exportDeadZoneAuditsCsv([
    { timestamp: '2026-01-01', location: 'Fake A', launchAdequacyVerdict: 'ADEQUATE', firstConnectorTestable: 'false' },
    { timestamp: '2026-01-02', location: 'Fake B', launchAdequacyVerdict: 'ADEQUATE', firstConnectorTestable: 'true.' }]);
  const wa = dz.generateDeadzoneWhatsAppReport({ pulseWidthNs: 30, hasLaunchCable: 'yes.', launchLengthMeters: 300, launchAdequacyVerdict: 'ADEQUATE', firstConnectorTestable: 'ہاں' }, {});
  return m.hasLaunchCable === true && m.hasTailCable === true && m2.hasLaunchCable === false && m2.hasTailCable === false &&
    csv.includes('"FALSE"') && csv.includes('"TRUE"') && wa.includes('YES (CLEARED)') && wa.includes('300 m');
});
t('13 deadzone unit suffix + verdict punct + fullwidth csv formula', () => {
  const m = dz.calculateDeadZoneMetrics({ pulseId: 'PULSE_30NS', fiberLengthMeters: '1000m', launchLengthMeters: '300m', hasLaunchCable: true, wavelengthNm: '1550nm' });
  const svg = dz.renderOtdrDeadzoneTraceSvg({ pulseWidthNs: 30, edzMeters: 3.5, adzMeters: 12, hasLaunchCable: true, launchLengthMeters: 300, fiberLengthMeters: 1000, launchAdequacyVerdict: 'adequate.', firstConnectorTestable: true }, {});
  const csv = dz.exportDeadZoneAuditsCsv([{ timestamp: '2026-01-01', location: '＝2+2', launchAdequacyVerdict: 'adequate.', firstConnectorTestable: true, notes: '＠SUM(A1)' }]);
  return m.fiberLengthMeters === 1000 && m.launchLengthMeters === 300 && m.wavelengthNm === 1550 &&
    svg.includes('Verdict: ADEQUATE') && csv.includes('"\'=2+2"') && csv.includes('"\'@SUM(A1)"') && csv.includes('"ADEQUATE"');
});

// LAUNCH 14-20
t('14 launch fullwidth pulse/fiber/wavelength/spool', () => {
  const m = lc.calculateOtdrLaunchMetrics({ pulseWidthKey: 'ＰＵＬＳＥ＿３０ＮＳ', fiberTypeKey: 'Ｇ６５７Ａ１', wavelength: '１５５０', launchCableLengthM: '５００', futLengthM: '２４００', tailCableLengthM: '３００' });
  return m.pulse.durationNs === 30 && m.fiber.id === 'G657A1' && m.wavelength === 1550 && m.launchLenM === 500 && m.futLenM === 2400 && m.tailLenM === 300;
});
t('15 launch compound placeholder whatsapp/csv', () => {
  const wa = lc.formatOtdrLaunchWhatsApp(null, { area: '(unknown)', technicianName: 'not-set' });
  const csv = lc.generateOtdrLaunchCsv([{ timestamp: '2026-01-01', area: 'unknown / n/a', technicianName: '(not set).', wavelength: 1310 }]);
  return wa.includes('*Area / علاقہ:* Shahdara Out Plant') && wa.includes('*Technician:* OTDR Specialist') && !csv.includes('unknown / n/a') && !csv.includes('(not set)');
});
t('16 launch tatweel area/tech', () => {
  const wa = lc.formatOtdrLaunchWhatsApp(null, { area: `Fake${TW} Town`, technicianName: `Fake${TW} Tech` });
  const csv = lc.generateOtdrLaunchCsv([{ timestamp: '2026-01-01', area: `Fake${TW} Town`, technicianName: `Fake${TW} Tech`, wavelength: 1310 }]);
  return wa.includes('Fake Town') && wa.includes('Fake Tech') && !wa.includes(TW) && csv.includes('Fake Town') && !csv.includes(TW);
});
t('17 launch getter inputs/dyn/context/csv-row drops alone', () => {
  const badIn = boom({ futLengthM: 1000, tailCableLengthM: 300 }, 'launchCableLengthM');
  const m = lc.calculateOtdrLaunchMetrics(badIn);
  const badDyn = boom({ wavelength: 1550 }, 'futLenM');
  const wa = lc.formatOtdrLaunchWhatsApp(badDyn, boom({ technicianName: 'Fake Tech' }, 'area'));
  const badRow = boom({ timestamp: '2026-01-01', wavelength: 1310 }, 'area');
  const csv = lc.generateOtdrLaunchCsv([badRow, { timestamp: '2026-01-02', area: 'Fake Town', technicianName: 'Fake Tech', wavelength: 1310 }]);
  return m.launchLenM === 500 && m.futLenM === 1000 && wa.includes('1550nm') && wa.includes('Fake Tech') && csv.includes('Fake Town') && csv.includes('2026-01-01');
});
t('18 launch punctuation pulse/fiber keys, bogus default', () => {
  const a = lc.calculateOtdrLaunchMetrics({ pulseWidthKey: 'pulse-30ns', fiberTypeKey: 'G.657.A1' });
  const b = lc.calculateOtdrLaunchMetrics({ pulseWidthKey: 'pulse 100 ns', fiberTypeKey: 'g657-a2' });
  const c = lc.calculateOtdrLaunchMetrics({ pulseWidthKey: 'pulse-999ns', fiberTypeKey: 'G999' });
  return a.pulse.durationNs === 30 && a.fiber.id === 'G657A1' && b.pulse.durationNs === 100 && b.fiber.id === 'G657A2' && c.pulse.durationNs === 30 && c.fiber.id === 'G652D';
});
t('19 launch written bool pass/ghost/launch csv/whatsapp/svg', () => {
  const csv = lc.generateOtdrLaunchCsv([
    { timestamp: '2026-01-01', area: 'Fake A', ghostEchoDetected: 'false', qualityRating: 'EXCELLENT', isOverallPass: 'false' },
    { timestamp: '2026-01-02', area: 'Fake B', ghostEchoDetected: 'true.', qualityRating: 'EXCELLENT', isOverallPass: 'ہاں' }]);
  const base = lc.calculateOtdrLaunchMetrics({});
  const wa = lc.formatOtdrLaunchWhatsApp({ ...base, hasLaunchCable: 'false', hasTailCable: 'no', isOverallPass: 'false', ghostEchoDetected: 'false' }, {});
  const svg = lc.renderOtdrLaunchDiagramSvg({ ...base, hasLaunchCable: 'false' });
  return csv.includes('"NO"') && csv.includes('"FAIL"') && csv.includes('"YES"') && csv.includes('"PASS"') &&
    wa.includes('Missing (بلائنڈ زون)') && wa.includes('FAILED') && !wa.includes('GHOST ECHO ALERT') && svg.includes('NONE (BLIND)');
});
t('20 launch unit suffix + fullwidth csv formula + rating punct svg', () => {
  const m = lc.calculateOtdrLaunchMetrics({ launchCableLengthM: '500m', futLengthM: '2400m', tailCableLengthM: '300m', nearEndLossDb: '0.25dB', farEndLossDb: '0.28xyz', nearEndReflectanceDb: '-52dB', wavelength: '1550nm' });
  const csv = lc.generateOtdrLaunchCsv([{ timestamp: '2026-01-01', area: '＝2+2', technicianName: 'Fake Tech', wavelength: 1310 }]);
  const svg = lc.renderOtdrLaunchDiagramSvg({ ...lc.calculateOtdrLaunchMetrics({}), qualityRating: '(excellent)' });
  return m.launchLenM === 500 && m.futLenM === 2400 && m.tailLenM === 300 && m.nearEndLossDb === 0.25 && m.farEndLossDb === 0.28 && m.nearEndReflectanceDb === -52 && m.wavelength === 1550 &&
    csv.includes('"\'=2+2"') && svg.includes('>EXCELLENT<');
});

