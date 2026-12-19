import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validGeneratorFuelDate, normalizeGeneratorFuel, normalizeGeneratorFuelList,
  findGeneratorFuel, upsertGeneratorFuel, removeGeneratorFuel,
  generatorFuelsForSite, generatorFuelCounts, generatorFuelCsv,
} from '../generator-fuel-log.js';
import {
  validKitPowerDate, normalizeKitPowerList, recordKitPower, removeKitPower,
  findKitPower, kitPowerItems, kitPowerLastCharge, kitPowerVisits,
  kitPowerStale, kitPowerHtml, kitPowerCsv,
} from '../kit-power.js';

const r = (o = {}) => ({ id: 'GF-1', site: 'Main Site 1', date: '2026-11-01', fuelAdded: 20, levelAfterFill: 45, runningHours: 10, note: 'ok', ...o });
const e = (o = {}) => ({ id: 'KP-1', item: 'Power Bank A', kit: 'Kit 1', dateCharged: '2026-03-01', visit: 'Visit 1', condition: 'good', ...o });

test('1 generator: Urdu-digit date folds to ASCII', () => {
  assert.equal(normalizeGeneratorFuel(r({ date: '۲۰۲۶-۱۱-۰۱' })).date, '2026-11-01');
});
test('2 generator: single-digit month/day canonicalises, nonsense years refused', () => {
  assert.equal(validGeneratorFuelDate('2026-1-5'), '2026-01-05');
  assert.equal(validGeneratorFuelDate('0000-01-01'), null);
  assert.equal(validGeneratorFuelDate('9999-12-31'), null);
  assert.equal(validGeneratorFuelDate('1900-01-01'), '1900-01-01');
  assert.equal(validGeneratorFuelDate('2199-12-31'), '2199-12-31');
  assert.equal(validGeneratorFuelDate('2026-02-30'), null);
});
test('3 generator: Urdu-digit and comma-grouped amounts read', () => {
  assert.equal(normalizeGeneratorFuel(r({ fuelAdded: '۲۰' })).fuelAdded, 20);
  assert.equal(normalizeGeneratorFuel(r({ fuelAdded: '1,200' })).fuelAdded, 1200);
  assert.equal(normalizeGeneratorFuel(r({ runningHours: '۱۰' })).runningHours, 10);
});
test('4 generator: plain-decimal amounts only', () => {
  for (const bad of ['0x10', '0b101', '1e2', '+20', '20.', '.5', 'Infinity']) {
    assert.equal(normalizeGeneratorFuel(r({ fuelAdded: bad })), null, bad);
  }
});
test('5 generator: unsafe huge amount refused', () => {
  assert.equal(normalizeGeneratorFuel(r({ fuelAdded: 1e21 })), null);
  assert.equal(normalizeGeneratorFuel(r({ levelAfterFill: 1e21 })), null);
});
test('6 generator: archived/deleted fills excluded, never block active same id', () => {
  assert.equal(normalizeGeneratorFuelList([r({ archived: true })]).length, 0);
  assert.equal(normalizeGeneratorFuelList([r({ isDeleted: 'yes' })]).length, 0);
  assert.equal(normalizeGeneratorFuelList([r({ status: ' Archived ' })]).length, 0);
  assert.equal(normalizeGeneratorFuelList([r({ archived: true }), r()]).length, 1);
  assert.equal(upsertGeneratorFuel([], r({ deleted: true })).length, 0);
});
test('7 generator: exact duplicate fill deduped, different figures count', () => {
  assert.equal(normalizeGeneratorFuelList([r(), r({ id: 'GF-2' })]).length, 1);
  assert.equal(upsertGeneratorFuel([r()], r({ id: 'GF-2' })).length, 1);
  assert.equal(normalizeGeneratorFuelList([r(), r({ id: 'GF-2', fuelAdded: 25 })]).length, 2);
});
test('8 generator: duplicate id is case-insensitive', () => {
  assert.equal(normalizeGeneratorFuelList([r(), r({ id: 'gf-1', date: '2026-11-02' })]).length, 1);
  assert.equal(upsertGeneratorFuel([r()], r({ id: 'gf-1', fuelAdded: 99 }))[0].fuelAdded, 20);
});
test('9 generator: site whitespace/Urdu-digit name is the same site', () => {
  const list = [r({ site: 'Main  Site\n1' }), r({ id: 'GF-2', site: 'Main Site 1', date: '2026-11-02' })];
  assert.deepEqual(generatorFuelCounts(list), { fills: 2, sites: 1 });
  assert.equal(generatorFuelsForSite([r()], 'Main Site ۱').length, 1);
});
test('10 generator: numeric id/note kept, find/remove read Urdu-digit ids', () => {
  assert.equal(normalizeGeneratorFuel(r({ id: 123 })).id, '123');
  assert.equal(normalizeGeneratorFuel(r({ note: 123 })).note, '123');
  assert.equal(findGeneratorFuel([r()], 'GF-۱').id, 'GF-1');
  assert.equal(removeGeneratorFuel([r()], 'gf-1').length, 0);
});
test('11 generator: CSV formula defused and CR cell quoted', () => {
  const csv = generatorFuelCsv([r({ site: '=2+5', note: 'a\rb' })]);
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes('"a\rb"'));
});
test('12 kit: Urdu-digit/single-digit date canonicalises, nonsense years refused', () => {
  assert.equal(validKitPowerDate('۲۰۲۶-۰۳-۰۱'), true);
  assert.equal(normalizeKitPowerList([e({ dateCharged: '2026-3-1' })])[0].dateCharged, '2026-03-01');
  assert.equal(validKitPowerDate('0000-01-01'), false);
  assert.equal(validKitPowerDate('9999-12-31'), false);
  assert.equal(validKitPowerDate('2026-02-30'), false);
});
test('13 kit: archived/deleted entries excluded, never block active same id', () => {
  assert.equal(normalizeKitPowerList([e({ archived: true })]).length, 0);
  assert.equal(normalizeKitPowerList([e({ status: 'deleted' })]).length, 0);
  assert.equal(normalizeKitPowerList([e({ archived: true }), e()]).length, 1);
  assert.equal(recordKitPower([], e({ isArchived: 'true' })), null);
});
test('14 kit: exact duplicate charge and case-insensitive duplicate id refused', () => {
  assert.equal(normalizeKitPowerList([e(), e({ id: 'KP-2' })]).length, 1);
  assert.equal(recordKitPower([e()], e({ id: 'KP-2' })), null);
  assert.equal(normalizeKitPowerList([e(), e({ id: 'kp-1', dateCharged: '2026-03-02' })]).length, 1);
  assert.equal(normalizeKitPowerList([e(), e({ id: 'KP-2', condition: 'weak' })]).length, 2);
});
test('15 kit: item whitespace/Urdu-digit name is the same item', () => {
  assert.deepEqual(kitPowerItems([e({ item: 'Power  Bank\nA' }), e({ id: 'KP-2', item: 'Power Bank A', dateCharged: '2026-03-02' })]), ['Power Bank A']);
  assert.deepEqual(kitPowerItems([e({ item: 'Bank ۱' }), e({ id: 'KP-2', item: 'Bank 1', dateCharged: '2026-03-02' })]), ['Bank 1']);
});
test('16 kit: numeric id/visit/condition kept, find/remove read Urdu-digit ids', () => {
  assert.equal(normalizeKitPowerList([e({ id: 123 })])[0].id, '123');
  const row = normalizeKitPowerList([e({ visit: 123, condition: 45 })])[0];
  assert.equal(row.visit, '123'); assert.equal(row.condition, '45');
  assert.equal(findKitPower([e()], 'KP-۱').id, 'KP-1');
  assert.equal(removeKitPower([e()], 'kp-1').length, 0);
});
test('17 kit: HTML single-quote escape and CSV formula guard', () => {
  assert.ok(kitPowerHtml(e({ condition: "a'b" })).includes('a&#39;b'));
  const csv = kitPowerCsv([e({ item: '=2+5' })]);
  assert.ok(csv.includes("'=2+5"));
});
test('18 kit: stale reads Urdu as-of/interval, refuses hex/boolean/fractional interval', () => {
  assert.deepEqual(kitPowerStale([e()], '۲۰۲۶-۰۳-۲۰', '۷'), ['Power Bank A']);
  assert.deepEqual(kitPowerStale([e()], '2026-03-20', '0x7'), []);
  assert.deepEqual(kitPowerStale([e()], '2026-03-20', true), []);
  assert.deepEqual(kitPowerStale([e()], '2026-03-20', 7.5), []);
  assert.deepEqual(kitPowerStale([e()], '2026-03-08', 7), []);
});
test('19 kit: last charge for a named item never borrows a longer-named item', () => {
  const list = [e(), e({ id: 'KP-2', item: 'Power Bank A2', dateCharged: '2026-03-09', visit: 'Visit 2' })];
  assert.equal(kitPowerLastCharge(list, 'Power Bank A').id, 'KP-1');
  assert.deepEqual(kitPowerVisits(list, 'Power Bank A'), ['Visit 1']);
});
test('20 kit: visits dedupe case-insensitively, first wins', () => {
  const list = [e(), e({ id: 'KP-2', dateCharged: '2026-03-02', visit: 'visit 1' })];
  assert.deepEqual(kitPowerVisits(list, 'Power Bank A'), ['Visit 1']);
});
