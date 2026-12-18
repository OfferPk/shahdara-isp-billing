/**
 * install-battery-js.test.js — Installation battery-runtime JS
 * batch guards. Pattern-fake figures only; no real customer data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validBatteryRuntimeDate,
  normalizeBatteryRuntimeRecord,
  normalizeBatteryRuntimeList,
  findBatteryRuntimeRecord,
  upsertBatteryRuntimeRecord,
  removeBatteryRuntimeRecord,
  runtimesForUnit,
  latestBatteryRuntime,
  unitLatestRuntimes,
  formatBatteryRuntime,
  batteryRuntimeSummaryText,
  batteryRuntimeHtml,
  batteryRuntimeCsv,
} from '../battery-runtime.js';

const record = (over = {}) => ({
  id: 'BAT-1',
  unit: 'Site A UPS',
  date: '2026-11-01',
  runtimeMinutes: 90,
  note: 'Held through the test',
  ...over,
});

test('Urdu-digit date folds, single-digit month/day canonicalises', () => {
  assert.equal(validBatteryRuntimeDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(validBatteryRuntimeDate('٢٠٢٦-١١-٠١'), '2026-11-01');
  assert.equal(validBatteryRuntimeDate('2026-1-5'), '2026-01-05');
  assert.equal(normalizeBatteryRuntimeRecord(record({ date: '۲۰۲۶-۱-۵' })).date, '2026-01-05');
  assert.equal(validBatteryRuntimeDate('2026-02-30'), null);
});

test('nonsense years refused, real boundary years pass', () => {
  assert.equal(validBatteryRuntimeDate('0000-01-01'), null);
  assert.equal(validBatteryRuntimeDate('9999-12-31'), null);
  assert.equal(validBatteryRuntimeDate('1899-12-31'), null);
  assert.equal(validBatteryRuntimeDate('1900-01-01'), '1900-01-01');
  assert.equal(validBatteryRuntimeDate('2199-12-31'), '2199-12-31');
});

test('Urdu-digit and comma-grouped runtime reads the same figure', () => {
  assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: '۹۰' })).runtimeMinutes, 90);
  assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: '۹۰٫۵' })).runtimeMinutes, 90.5);
  assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: '۱٬۲۰۰' })).runtimeMinutes, 1200);
  assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: '1,200' })).runtimeMinutes, 1200);
});

test('hex/binary/exponent/plus/bool/array runtime refused', () => {
  for (const bad of ['0x10', '0b11', '1e2', '+90', '90.', '.5', 'Infinity', true, [90], { v: 90 }, ' ']) {
    assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: bad })), null, String(bad));
  }
});

test('unsafe huge runtime refused; sub-minute formats plainly', () => {
  assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: 1e21 })), null);
  assert.equal(normalizeBatteryRuntimeRecord(record({ runtimeMinutes: '99999999999999999999' })), null);
  assert.equal(formatBatteryRuntime(1e21), '');
  assert.equal(formatBatteryRuntime(0.4), '<1 min');
  assert.equal(formatBatteryRuntime(45), '45 min');
});

test('archived/deleted record never counts and never blocks active', () => {
  for (const over of [{ archived: true }, { isArchived: 'true' }, { deleted: 1 },
    { isDeleted: 'yes' }, { status: ' Archived ' }, { status: 'deleted' }]) {
    assert.equal(normalizeBatteryRuntimeRecord(record(over)), null, JSON.stringify(over));
  }
  const list = normalizeBatteryRuntimeList([
    record({ archived: true, runtimeMinutes: 5 }),
    record({ runtimeMinutes: 90 }),
  ]);
  assert.equal(list.length, 1);
  assert.equal(list[0].runtimeMinutes, 90);
  assert.equal(upsertBatteryRuntimeRecord([], record({ archived: true })).length, 0);
  assert.equal(batteryRuntimeSummaryText([record({ status: 'archived' })]),
    'No battery runtime record yet.');
});

test('exact duplicate test under a new id deduped, second real test counts', () => {
  const dup = normalizeBatteryRuntimeList([record(), record({ id: 'BAT-2' })]);
  assert.deepEqual(dup.map((r) => r.id), ['BAT-1']);
  const second = normalizeBatteryRuntimeList([
    record(), record({ id: 'BAT-2', runtimeMinutes: 60, note: 'Evening retest' }),
  ]);
  assert.equal(second.length, 2);
  assert.equal(upsertBatteryRuntimeRecord([record()], record({ id: 'BAT-9' })).length, 1);
});

test('duplicate id is case-insensitive and Urdu-folded', () => {
  const list = normalizeBatteryRuntimeList([
    record(), record({ id: 'bat-1', date: '2026-11-02', runtimeMinutes: 30 }),
  ]);
  assert.equal(list.length, 1);
  assert.equal(upsertBatteryRuntimeRecord([record()],
    record({ id: 'BAT-۱', date: '2026-11-03', runtimeMinutes: 30 })).length, 1);
});

test('unit whitespace/newline collapses, Urdu-digit unit matches', () => {
  const list = [
    record({ unit: 'Site  A\nUPS' }),
    record({ id: 'BAT-2', unit: 'Site A UPS', date: '2026-11-02', runtimeMinutes: 60 }),
  ];
  assert.equal(unitLatestRuntimes(list).length, 1);
  assert.equal(runtimesForUnit(list, ' site   a ups ').length, 2);
  const urdu = [record({ unit: 'Site ۱ UPS' })];
  assert.equal(runtimesForUnit(urdu, 'Site 1 UPS').length, 1);
  assert.equal(unitLatestRuntimes(urdu)[0].unit, 'Site 1 UPS');
});

test('numeric id kept, find/remove read Urdu-digit and numeric id', () => {
  assert.equal(normalizeBatteryRuntimeRecord(record({ id: 123 })).id, '123');
  assert.equal(findBatteryRuntimeRecord([record()], 'BAT-۱').id, 'BAT-1');
  assert.equal(findBatteryRuntimeRecord([record({ id: 123 })], 123).id, '123');
  assert.deepEqual(removeBatteryRuntimeRecord([record()], 'bat-۱'), []);
  assert.equal(normalizeBatteryRuntimeRecord(record({ id: true })), null);
});

test('numeric note preserved as text, Urdu note digits preserved', () => {
  assert.equal(normalizeBatteryRuntimeRecord(record({ note: 123 })).note, '123');
  assert.equal(normalizeBatteryRuntimeRecord(record({ note: '۹۰ منٹ' })).note, '۹۰ منٹ');
});

test('latest tie: unitLatest and latestBatteryRuntime agree (id A-Z)', () => {
  const list = [
    record({ id: 'BAT-9', runtimeMinutes: 30, note: 'first in list' }),
    record({ id: 'BAT-2', runtimeMinutes: 60, note: 'id first' }),
  ];
  assert.equal(latestBatteryRuntime(list, 'Site A UPS').runtimeMinutes, 60);
  assert.equal(unitLatestRuntimes(list)[0].runtimeMinutes, 60);
});

test('html escapes single quote as well as markup', () => {
  const html = batteryRuntimeHtml([record({ note: "a'b <b>x</b>" })], 'Site A UPS');
  assert.ok(!html.includes("a'b"));
  assert.ok(html.includes('a&#39;b'));
  assert.ok(!html.includes('<b>x</b>'));
});

test('csv formula injection defused and CR cell quoted', () => {
  const csv = batteryRuntimeCsv([
    record({ unit: '=2+5', note: 'a\rX' }),
    record({ id: 'BAT-2', unit: '@Site B', date: '2026-11-02', note: '+note' }),
  ]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes('"a\rX"'));
  assert.ok(csv.includes("'@Site B"));
  assert.ok(csv.includes("'+note"));
  assert.equal(csv.split('\n').length, 3);
});
