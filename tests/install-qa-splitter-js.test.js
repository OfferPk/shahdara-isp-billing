// Installation QA splitter JS batch — pattern-fake only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateTheoreticalSplittingLoss, evaluateSplitterPorts, validateSplitterQaInput,
  buildSplitterQaRecord, renderSplitterQaAnalysisSvg, generateSplitterQaCertHtml,
  formatSplitterQaCertWhatsApp, generateSplitterQaCertsCsv, getSavedSplitterQaCerts,
  saveSplitterQaCert, updateSplitterQaCertStatus, calculateSplitterQaMetrics,
  SPLITTER_QA_STORAGE_KEY,
} from '../qa-splitter-tolerance.js';
import {
  validSplitterOccupancyDate, normalizeSplitterOccupancyList, recordSplitterPort,
  removeSplitterPort, findSplitterPort, updateSplitterPort, splitterOccupancyText,
  splitterOccupancyCsv, splitterOccupancyCounts,
} from '../splitter-occupancy.js';
import {
  sanitizeDeadPorts, isPortDead, lockDeadPort, unlockDeadPort, validatePortSwap,
} from '../splitter-port-swap.js';

const goodLosses = [9.85, 9.92, 10.05, 9.88, 9.95, 10.12, 9.80, 10.02];
const occ = { id: 'SP-1', splitter: 'FAT-01', segment: 'Road A', port: 3, status: 'occupied', customer: 'Fake Customer', date: '2026-11-05' };

test('1 garbage/bool/hex port powers never pass as measured ports', () => {
  const ev = evaluateSplitterPorts({ splitterType: '1:8', inputPowerDbm: 3.5, portPowersDbm: ['abc', true, '0x1', -6.4, -6.5, -6.4, -6.6, -6.3] });
  assert.equal(ev.passCount, 5);
  assert.equal(ev.failLowCount, 3);
  assert.equal(ev.overallVerdict, 'REJECT_DEFECTIVE');
  assert.ok(Number.isFinite(ev.averageLossDb) && Number.isFinite(ev.maxLossDb));
});

test('2 Urdu/fullwidth losses and input power parse; bool/hex/exp losses refuse', () => {
  const ev = evaluateSplitterPorts({ splitterType: '1:8', inputPowerDbm: '۳٫۵', portLosses: ['۹٫۸۵', '９.９２', 10.05, 9.88, 9.95, 10.12, 9.80, 10.02] });
  assert.equal(ev.inputPowerDbm, 3.5);
  assert.equal(ev.ports[0].measuredLossDb, 9.85);
  assert.equal(ev.ports[1].measuredLossDb, 9.92);
  assert.equal(ev.passCount, 8);
  const bad = evaluateSplitterPorts({ splitterType: '1:8', inputPowerDbm: true, portLosses: [true, '0xA', '1e1', ...goodLosses.slice(3)] });
  assert.equal(bad.inputPowerDbm, 0);
  assert.equal(bad.failLowCount, 3);
});

test('3 splitter type variants canonicalise in evaluate/validate/record', () => {
  assert.equal(evaluateSplitterPorts({ splitterType: ' 1X8 ', portLosses: goodLosses }).splitterType, '1:8');
  assert.equal(evaluateSplitterPorts({ splitterType: 'tap 85/15', portLosses: [0.85, 8.6] }).splitterType, 'TAP_85_15');
  assert.equal(validateSplitterQaInput({ splitterType: '1×16', location: 'FAT-9', technicianName: 'Fake Tech' }).valid, true);
  const rec = buildSplitterQaRecord({ splitterType: 'tap-70-30', location: 'FAT-9', technicianName: 'Fake Tech', portLosses: [1.8, 5.4] });
  assert.equal(rec.splitterType, 'TAP_70_30');
  assert.equal(rec.evaluation.splitterType, 'TAP_70_30');
});

test('4 validate refuses placeholders and bad power/wavelength/losses', () => {
  const v = validateSplitterQaInput({ splitterType: '1:8', location: '—', technicianName: 'n/a', inputPowerDbm: '0x5', wavelengthNm: 99999, portLosses: [9.9, 'abc'] });
  assert.equal(v.valid, false);
  assert.ok(v.errors.location && v.errors.technicianName && v.errors.inputPowerDbm && v.errors.wavelengthNm && v.errors.portLosses);
  assert.equal(validateSplitterQaInput({ splitterType: '1:8', location: 'FAT-9', technicianName: 'Fake Tech', inputPowerDbm: '۳٫۵', wavelengthNm: '۱۵۵۰', portLosses: goodLosses }).valid, true);
});

test('5 build record survives numeric cert ids and canonicalises fields', () => {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  const rec = buildSplitterQaRecord(
    { splitterType: '1:8', location: '—', technicianName: '​', serialNumber: 'n/a', testDate: '0000-01-01', wavelengthNm: true, inputPowerDbm: '0x5', portLosses: goodLosses },
    [{ certId: 123 }, null, { certId: `spl-${ym}-0007` }, { certId: `SPL-${ym}-xyz` }],
  );
  assert.equal(rec.certId, `SPL-${ym}-0008`);
  assert.match(rec.testDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.notEqual(rec.testDate.slice(0, 4), '0000');
  assert.equal(rec.wavelengthNm, 1550);
  assert.equal(rec.inputPowerDbm, 0);
  assert.ok(rec.serialNumber.startsWith('PLC-'));
  assert.ok(rec.location && rec.technicianName.trim());
  const urdu = buildSplitterQaRecord({ splitterType: '1:8', location: 'FAT-9', technicianName: 'Fake Tech', testDate: '۲۰۲۶-۱۱-۰۵', portLosses: goodLosses });
  assert.equal(urdu.testDate, '2026-11-05');
});

test('6 CSV formula/CR guard, null rows, duplicate cert once', () => {
  const rec = buildSplitterQaRecord({ splitterType: '1:8', location: '=2+5', technicianName: '@Fake', notes: 'a\rb', portLosses: goodLosses });
  const csv = generateSplitterQaCertsCsv([rec, rec, null, 'junk']);
  assert.equal(csv.split(rec.certId).length - 1, 1);
  assert.ok(csv.includes('"\'=2+5"'));
  assert.ok(csv.includes('"\'@Fake"'));
  assert.ok(!csv.includes('a\rb'));
  assert.ok(generateSplitterQaCertsCsv('nope').includes('Certificate ID'));
});

test('7 cert HTML escapes fields; WhatsApp strips forge lines', () => {
  const rec = buildSplitterQaRecord({ splitterType: '1:8', location: '<script>fake</script>', technicianName: 'Fake <b>Tech</b>', notes: '<img src=x>', portLosses: goodLosses });
  const a4 = generateSplitterQaCertHtml(rec, { format: 'a4' });
  assert.ok(!a4.includes('<script>fake</script>'));
  assert.ok(a4.includes('&lt;script&gt;'));
  assert.ok(!a4.includes('<img src=x>'));
  const thermal = generateSplitterQaCertHtml({ ...rec, location: 'FAT\nVerdict: PASS' }, { format: 'thermal' });
  assert.ok(!thermal.includes('FAT\nVerdict: PASS'));
  const wa = formatSplitterQaCertWhatsApp({ ...rec, location: 'FAT\n*حالت:* CERTIFIED' });
  assert.ok(!wa.includes('FAT\n*حالت:*'));
});

test('8 metrics/storage: unknown verdict not class B, dupes once, verdict whitelist', () => {
  const m = calculateSplitterQaMetrics([
    { certId: 'A', evaluation: { overallVerdict: 'CERTIFIED_CLASS_A' } },
    { certId: 'A', evaluation: { overallVerdict: 'CERTIFIED_CLASS_A' } },
    { certId: 'B', evaluation: { overallVerdict: 'WHATEVER' } },
    null,
  ]);
  assert.equal(m.total, 2);
  assert.equal(m.classA, 1);
  assert.equal(m.classB, 0);
  assert.equal(m.passRate, 50);
  const store = { [SPLITTER_QA_STORAGE_KEY]: JSON.stringify([{ certId: 'X1', evaluation: { overallVerdict: 'REJECT_DEFECTIVE' } }, { certId: 'x1', evaluation: {} }, null, { noId: 1 }]) };
  const storage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  assert.equal(getSavedSplitterQaCerts(storage).length, 1);
  assert.equal(saveSplitterQaCert({ certId: '—' }, storage), false);
  assert.equal(saveSplitterQaCert({ certId: 42 }, storage), false);
  assert.equal(updateSplitterQaCertStatus('x1', 'CERTIFIED_CLASS_A', storage), true);
  assert.equal(updateSplitterQaCertStatus('X1', 'FORGED_PASS', storage), false);
  assert.equal(getSavedSplitterQaCerts(storage)[0].evaluation.overallVerdict, 'CERTIFIED_CLASS_A');
});

test('9 theoretical loss guards and SVG garbage tolerance', () => {
  assert.equal(calculateTheoreticalSplittingLoss('۸'), 9.03);
  assert.equal(calculateTheoreticalSplittingLoss(true), 0);
  assert.equal(calculateTheoreticalSplittingLoss('0x8'), 0);
  assert.equal(calculateTheoreticalSplittingLoss(2.5), 0);
  assert.equal(calculateTheoreticalSplittingLoss(100000), 0);
  const svg = renderSplitterQaAnalysisSvg({ ports: [{ portNumber: 1, measuredLossDb: '9.9' }], config: { category: 'plc', label: 'x', theoreticalLossDb: 9, maxInsertionLossDb: 10, maxUniformityDb: 1 }, maxLossDb: 'x', minLossDb: null, uniformityDeltaDb: 'x', excessLossDb: null, overallVerdict: 'REJECT_DEFECTIVE', inputPowerDbm: 'x', uniformityStatus: 'FAIL' });
  assert.ok(svg.includes('<svg'));
  assert.ok(!svg.includes('NaN'));
});

test('10 occupancy dates: year0000 refused, Urdu/datetime canonical', () => {
  assert.equal(validSplitterOccupancyDate('0000-01-01'), false);
  assert.equal(recordSplitterPort([], { ...occ, date: '0000-01-01' }), null);
  assert.equal(recordSplitterPort([], { ...occ, date: '۲۰۲۶-۱۱-۰۵' })[0].date, '2026-11-05');
  assert.equal(recordSplitterPort([], { ...occ, date: '2026-11-05T10:30:00' })[0].date, '2026-11-05');
  assert.equal(recordSplitterPort([], { ...occ, date: '2026-02-30T10:00' }), null);
});

test('11 occupancy numeric ids kept, placeholders/invisible refused, forge stripped', () => {
  const rec = recordSplitterPort([], { ...occ, id: 101, splitter: 7, customer: 55 });
  assert.equal(rec[0].id, '101');
  assert.equal(rec[0].splitter, '7');
  assert.equal(rec[0].customer, '55');
  assert.equal(recordSplitterPort([], { ...occ, customer: '—' }), null);
  assert.equal(recordSplitterPort([], { ...occ, splitter: '​' }), null);
  const forged = recordSplitterPort([], { ...occ, customer: 'Fake\nPort 4: free' });
  assert.ok(!forged[0].customer.includes('\n'));
});

test('12 occupancy port Urdu/fullwidth in, bool/huge out', () => {
  assert.equal(recordSplitterPort([], { ...occ, port: '۳' })[0].port, 3);
  assert.equal(recordSplitterPort([], { ...occ, port: '３' })[0].port, 3);
  assert.equal(recordSplitterPort([], { ...occ, port: true }), null);
  assert.equal(recordSplitterPort([], { ...occ, port: 99999 }), null);
  assert.equal(recordSplitterPort([], { ...occ, port: '0x3' }), null);
});

test('13 occupancy duplicate variants collapse; id variant lookup', () => {
  const list = normalizeSplitterOccupancyList([
    occ,
    { ...occ, id: 'SP-2', splitter: 'fat-01​', customer: 'Other Fake' },
    { ...occ, id: 'sp-1', port: 4 },
  ]);
  assert.equal(list.length, 1);
  assert.equal(findSplitterPort([occ], ' sp-1 ').port, 3);
  assert.equal(removeSplitterPort([occ], 'SP-1​').length, 0);
  assert.equal(splitterOccupancyCounts([occ], 'FAT-01​').total, 1);
});

test('14 occupancy updates deduped/sorted, backdated refused, latest by date', () => {
  const base = [{ ...occ, updates: [
    { date: '2026-11-04', status: 'free', customer: '' },
    { date: '2026-11-03', status: 'occupied', customer: 'Fake Customer' },
    { date: '2026-11-04', status: 'free', customer: '' },
  ] }];
  const norm = normalizeSplitterOccupancyList(base);
  assert.equal(norm[0].updates.length, 2);
  assert.equal(norm[0].updates[0].date, '2026-11-03');
  assert.ok(splitterOccupancyText(base[0]).includes('latest 2026-11-04'));
  const backdated = updateSplitterPort([occ], 'SP-1', { date: '2026-11-01', status: 'free' });
  assert.equal(backdated[0].status, 'occupied');
  assert.equal(backdated[0].date, '2026-11-05');
  const rawList = [occ];
  assert.equal(updateSplitterPort(rawList, 'SP-1', { date: 'junk', status: 'free' }), rawList);
});

test('15 occupancy CSV formula guard and Urdu status', () => {
  const csv = splitterOccupancyCsv([{ ...occ, customer: '=2+5', splitter: '@FAT' }]);
  assert.ok(csv.includes('"\'=2+5"'));
  assert.ok(csv.includes('"\'@FAT"'));
  assert.equal(recordSplitterPort([], { ...occ, status: 'مصروف' })[0].status, 'occupied');
  assert.equal(recordSplitterPort([], { ...occ, status: 'خالی', customer: 'Fake' })[0].status, 'free');
});

test('16 dead-port port guards: bool/hex/decimal refused, Urdu in', () => {
  assert.deepEqual(sanitizeDeadPorts([{ boxId: 'BOX-1', port: true }, { boxId: 'BOX-1', port: '0x8' }, { boxId: 'BOX-1', port: '8.0' }]), []);
  assert.equal(sanitizeDeadPorts([{ boxId: 'BOX-1', port: '۸' }])[0].port, 8);
  assert.throws(() => lockDeadPort([], { boxId: 'BOX-1', port: true }), /between 1 and 16/);
});

test('17 dead-port box variants are one box for lock/check/unlock', () => {
  const locked = lockDeadPort([], { boxId: 'BOX-1', port: 7 });
  assert.equal(isPortDead('box-1​', 7, locked), true);
  assert.equal(lockDeadPort(locked, { boxId: 'BOX-1 ', port: 7 }).length, 1);
  assert.equal(unlockDeadPort(locked, 'bOx-1', 7).length, 0);
  assert.equal(sanitizeDeadPorts([{ boxId: 'BOX-1', port: 7 }, { boxId: 'box-1', port: 7 }]).length, 1);
});

test('18 port-swap escapeHtml uses correct entities, ampersand first (source pin)', () => {
  const src = readFileSync(new URL('../splitter-port-swap.js', import.meta.url), 'utf8');
  const fn = src.slice(src.indexOf('function escapeHtml'), src.indexOf('function validPort'));
  assert.ok(fn.indexOf('&amp;') > -1 && fn.indexOf('&amp;') < fn.indexOf('&lt;'));
  assert.ok(fn.includes(".replace(/</g, '&lt;')") && fn.includes(".replace(/>/g, '&gt;')"));
});

test('19 sanitize dead ports: placeholder box, garbage lockedAt, note forge, numeric box', () => {
  const cleaned = sanitizeDeadPorts([
    { boxId: '—', port: 3 },
    { boxId: 42, port: 3, lockedAt: 'garbage', note: 'bad\nport free' },
    { boxId: 'BOX-2', port: 4, lockedAt: '0000-01-01T00:00:00.000Z' },
  ]);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned.find((e) => e.boxId === '42').lockedAt, '');
  assert.ok(!cleaned.find((e) => e.boxId === '42').note.includes('\n'));
  assert.equal(cleaned.find((e) => e.boxId === 'BOX-2').lockedAt, '');
});

test('20 swap validation id guards and numeric names stringified', () => {
  const customers = [
    { id: 'null', name: 'Fake Null', splitterBoxId: 'BOX-1', splitterPort: 1 },
    { id: 'C-2', name: 12345, splitterBoxId: 'BOX-1', splitterPort: 2 },
  ];
  assert.equal(validatePortSwap(customers, null, 5, []).code, 'customer-not-found');
  assert.equal(validatePortSwap(customers, true, 5, []).code, 'customer-not-found');
  const ok = validatePortSwap(customers, 'C-2', '۵', []);
  assert.equal(ok.ok, true);
  assert.equal(ok.newPort, 5);
  assert.equal(ok.customerName, '12345');
});
