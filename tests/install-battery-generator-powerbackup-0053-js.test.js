// Slot 6 Installation re-audit pin (2026-12-21 00:53 PKT cycle):
// battery-runtime + generator-fuel-log + power-backup-monitor, the
// oldest untouched Installation power trio (last touched 2026-12-18).
// 20 counted guards: fullwidth, tatweel/ZW, placeholder, dead/retired,
// absurd, note-canonical, CSV-formula and comma-grouping. Dummy only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBatteryRuntimeRecord, normalizeBatteryRuntimeList,
  formatBatteryRuntime, batteryRuntimeCsv,
} from '../battery-runtime.js';
import {
  normalizeGeneratorFuel, normalizeGeneratorFuelList, generatorFuelCsv,
} from '../generator-fuel-log.js';
import {
  sanitizeUpsNodes, cleanFedZones, formatBatteryDuration,
  formatRatedHours, createUpsNode,
} from '../power-backup-monitor.js';

const bat = (o = {}) => ({ id: 'B1', unit: 'Site A UPS', date: '2026-12-01', runtimeMinutes: 90, note: 'ok', ...o });
const gen = (o = {}) => ({ id: 'G1', site: 'Site A', date: '2026-12-01', fuelAdded: 20, levelAfterFill: 50, runningHours: 100, note: 'ok', ...o });
const node = (o = {}) => ({ nodeId: 'UPS-101', name: 'Main OLT', kind: 'OLT', ratedBatteryHours: 4, fedZones: ['Zone One'], outage: null, history: [], createdAt: '2026-12-01T00:00:00.000Z', ...o });

test('1 battery fullwidth date/runtime/id/unit fold', () => {
  const r = normalizeBatteryRuntimeRecord(bat({ id: 'Ｂ１', unit: 'Site ２ UPS', date: '２０２６－１２－０１', runtimeMinutes: '９０' }));
  assert.equal(r.runtimeMinutes, 90);
  assert.equal(r.date, '2026-12-01');
});
test('2 battery tatweel/ZW unit duplicate merges', () => {
  assert.equal(normalizeBatteryRuntimeList([bat(), bat({ id: 'B2', unit: 'Siteـ A\u200b UPS' })]).length, 1);
});
test('3 battery placeholder unit/id refused', () => {
  assert.equal(normalizeBatteryRuntimeRecord(bat({ unit: 'Nـ/A' })), null);
  assert.equal(normalizeBatteryRuntimeRecord(bat({ id: '—' })), null);
});
test('4 battery absurd runtime over a week refused', () => {
  assert.equal(normalizeBatteryRuntimeRecord(bat({ runtimeMinutes: 999999 })), null);
  assert.equal(formatBatteryRuntime(999999), '');
  assert.equal(formatBatteryRuntime(90), '1h 30m');
});
test('5 battery note canonical, case-insensitive duplicate', () => {
  assert.equal(normalizeBatteryRuntimeList([bat({ note: 'OK\n  fine ۱۲' }), bat({ id: 'B2', note: 'ok fine 12' })]).length, 1);
});
test('6 battery retired/dead/archived-string refused', () => {
  assert.equal(normalizeBatteryRuntimeRecord(bat({ status: 'retired' })), null);
  assert.equal(normalizeBatteryRuntimeRecord(bat({ archived: 'archived' })), null);
  assert.equal(normalizeBatteryRuntimeRecord(bat({ status: 'dead' })), null);
});
test('7 battery CSV formula defused, comma misgroup refused', () => {
  assert.ok(batteryRuntimeCsv([bat({ note: ' =2+2' })]).includes("'=2+2"));
  assert.equal(normalizeBatteryRuntimeRecord(bat({ runtimeMinutes: '1,2,3' })), null);
  assert.equal(normalizeBatteryRuntimeRecord(bat({ runtimeMinutes: '1,080' })).runtimeMinutes, 1080);
});
test('8 generator fullwidth date/amount/site fold', () => {
  assert.equal(normalizeGeneratorFuel(gen({ site: 'Site ２', date: '２０２６－１２－０１', fuelAdded: '２０' })).fuelAdded, 20);
});
test('9 generator tatweel/ZW duplicate, placeholder refused', () => {
  assert.equal(normalizeGeneratorFuelList([gen(), gen({ id: 'G2', site: 'Siteـ A\u200b' })]).length, 1);
  assert.equal(normalizeGeneratorFuel(gen({ site: 'unknown' })), null);
});
test('10 generator absurd fuel/level/hours refused', () => {
  assert.equal(normalizeGeneratorFuel(gen({ fuelAdded: 999999999 })), null);
  assert.equal(normalizeGeneratorFuel(gen({ levelAfterFill: 999999999 })), null);
  assert.equal(normalizeGeneratorFuel(gen({ runningHours: 999999999 })), null);
});
test('11 generator note canonical duplicate', () => {
  assert.equal(normalizeGeneratorFuelList([gen({ note: 'OK\n fine' }), gen({ id: 'G2', note: 'ok fine' })]).length, 1);
});
test('12 generator inactive/deleted-string refused', () => {
  assert.equal(normalizeGeneratorFuel(gen({ status: 'inactive' })), null);
  assert.equal(normalizeGeneratorFuel(gen({ deleted: 'deleted' })), null);
});
test('13 generator CSV formula defused, comma misgroup refused', () => {
  assert.ok(generatorFuelCsv([gen({ note: '\uFEFF=2+2' })]).includes("'=2+2"));
  assert.equal(normalizeGeneratorFuel(gen({ fuelAdded: '1,2,3' })), null);
});
test('14 power fullwidth nodeId/hours/kind fold', () => {
  const n = sanitizeUpsNodes([node({ nodeId: 'ＵＰＳ－１０１', kind: 'ＯＬＴ', ratedBatteryHours: '４' })])[0];
  assert.equal(n.nodeId, 'UPS-101');
  assert.equal(n.kind, 'OLT');
  assert.equal(n.ratedBatteryHours, 4);
});
test('15 power gone variants refused', () => {
  assert.equal(sanitizeUpsNodes([node({ isArchived: true })]).length, 0);
  assert.equal(sanitizeUpsNodes([node({ archived: 'true' })]).length, 0);
  assert.equal(sanitizeUpsNodes([node({ status: 'retired' })]).length, 0);
});
test('16 power placeholder name/id refused, zone dropped', () => {
  assert.equal(sanitizeUpsNodes([node({ name: 'N/A' })]).length, 0);
  assert.equal(sanitizeUpsNodes([node({ nodeId: '—' })]).length, 0);
  assert.deepEqual(cleanFedZones(['—', 'Zone One', 'N/A']), ['Zone One']);
});
test('17 power tatweel/ZW zone dedupe', () => {
  assert.deepEqual(cleanFedZones(['Zoneـ One', 'Zone\u200b One']), ['Zone One']);
});
test('18 power duration hex/exponent refused, Arabic decimal hours', () => {
  assert.equal(formatBatteryDuration('0x10'), '0m');
  assert.equal(formatBatteryDuration('1e3'), '0m');
  assert.equal(formatBatteryDuration('90'), '1h 30m');
  assert.equal(formatRatedHours('٤٫٥'), '4.5');
});
test('19 power numeric complaintId kept as text', () => {
  const n = sanitizeUpsNodes([node({ outage: { startedAt: '2026-12-01T00:00:00.000Z', complaintId: 123 } })])[0];
  assert.equal(n.outage.complaintId, '123');
});
test('20 power placeholder create refused', () => {
  assert.throws(() => createUpsNode({ name: '—', ratedBatteryHours: 4 }, []), /name first/);
});
