/**
 * install-vehicle-js.test.js — Installation vehicle-fuel / fuel-
 * efficiency / power-status JS batch pins. Pattern-fake data only.
 * 1 Urdu digits fold (vehicle date/fuel/cost, power notedAt, fuel month)
 * 2 hex/bool/array/exponent numerics refused, comma-grouped accepted
 * 3 archived/deleted entries excluded in all three modules
 * 4 duplicate follow-ups deduped
 * 5 CSV formula cells guarded in vehicle + power exports
 * 6 float fuel totals rounded (0.1 + 0.2 = 0.3)
 * 7 visits deduped case-insensitively; year 0000 refused
 * 8 power HTML normalizes raw rows (no blank/undefined cells)
 * 9 power filename refuses impossible dates; seconds > 59 refused
 * 10 site whitespace collapsed (one site, not two)
 * 11 fuel month 2026-13/2026-00 falls back, never a phantom month
 * 12 impossible payment/resolved dates never count; Urdu payment date counts
 * 13 duplicate payment id and duplicate visit id count once
 * 14 duplicate roznamcha day petrol sums instead of overwriting
 * 15 negative/hex/bool payment amounts never count as collections
 * 16 fuel card clamps negative/NaN summary figures
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVehicleFuelList, addVehicleFuelFollowUp, vehicleFuelCsv,
  vehicleFuelMonthlyTotal, validVehicleFuelDate,
} from '../vehicle-fuel.js';
import {
  normalizePowerEntry, normalizePowerLog, powerCsv, powerLogHtml,
  latestPowerStatePerSite, powerFilename, normalizeNotedAt,
} from '../power-status-log.js';
import {
  buildFuelEfficiency, normalizeFuelMonth, fuelEfficiencyCardHtml, fuelPetrolCategory,
} from '../fuel-efficiency-tracker.js';

const base = { id: 'v1', vehicle: 'Bike-1', date: '2026-12-10', fuelLitres: 5, cost: 1000, visits: ['Job A'] };
const pb = { id: 'p1', site: 'Main Site', state: 'out', notedAt: '2026-12-10T10:00', note: 'x' };
const REF = new Date('2026-12-15T00:00:00Z');

test('1 Urdu digits fold in all three modules', () => {
  assert.equal(normalizeVehicleFuelList([{ ...base, date: '۲۰۲۶-۱۲-۱۰', fuelLitres: '۵', cost: '۱۰۰۰' }]).length, 1);
  assert.equal(normalizePowerEntry({ ...pb, notedAt: '۲۰۲۶-۱۲-۱۰T۱۰:۰۰' }).notedAt, '2026-12-10T10:00');
  assert.equal(normalizeFuelMonth('۲۰۲۶-۱۲', REF), '2026-12');
});

test('2 hex/bool/array/exponent numerics refused, comma accepted', () => {
  for (const bad of ['0x10', true, [5], '1e3']) {
    assert.equal(normalizeVehicleFuelList([{ ...base, fuelLitres: bad }]).length, 0, String(bad));
  }
  assert.equal(normalizeVehicleFuelList([{ ...base, cost: '1,000' }])[0].costCents, 100000);
  assert.equal(normalizeVehicleFuelList([{ ...base, odometer: '0x10' }]).length, 0);
});

test('3 archived/deleted excluded everywhere', () => {
  assert.equal(normalizeVehicleFuelList([{ ...base, archived: true }]).length, 0);
  assert.equal(normalizeVehicleFuelList([{ ...base, deleted: true }]).length, 0);
  assert.equal(normalizePowerLog([{ ...pb, archived: true }]).length, 0);
  const s = buildFuelEfficiency({ state: { customers: [{ id: 'c1', archived: true, bills: [{ id: 'b1', payments: [{ id: 'p1', date: '2026-12-05', amount: 100 }] }] }] } }, '2026-12', REF);
  assert.equal(s.fieldCollections, 0);
});

test('4 duplicate follow-ups deduped', () => {
  const once = addVehicleFuelFollowUp([base], 'v1', '2026-12-11', 'note');
  assert.equal(addVehicleFuelFollowUp(once, 'v1', '2026-12-11', 'note')[0].followUps.length, 1);
});

test('5 CSV formula cells guarded', () => {
  assert.ok(vehicleFuelCsv([{ ...base, vehicle: '=2+5' }]).includes('"\'=2+5"'));
  assert.ok(powerCsv([{ ...pb, site: '=2+5', note: '@cmd' }]).includes("'=2+5"));
  assert.ok(powerCsv([{ ...pb, note: '@cmd' }]).includes("'@cmd"));
});

test('6 float fuel total rounded', () => {
  const total = vehicleFuelMonthlyTotal(
    [{ ...base, id: 'a', fuelLitres: 0.1 }, { ...base, id: 'b', fuelLitres: 0.2 }], 'Bike-1', '2026-12');
  assert.equal(total.fuelLitres, 0.3);
});

test('7 visits case-deduped, year 0000 refused', () => {
  assert.deepEqual(normalizeVehicleFuelList([{ ...base, visits: ['Job A', 'job a'] }])[0].visits, ['Job A']);
  assert.equal(validVehicleFuelDate('0000-01-01'), false);
  assert.equal(normalizeNotedAt('0000-01-01'), null);
});

test('8 power HTML normalizes raw rows', () => {
  assert.ok(powerLogHtml([{ site: 'S', state: 'out' }]).includes('No power notes'));
  assert.ok(powerLogHtml([pb]).includes('Power out'));
});

test('9 filename impossible date undated, seconds >59 refused', () => {
  assert.equal(powerFilename('2026-02-30'), 'power-status-log-undated.csv');
  assert.equal(normalizeNotedAt('2026-12-10T10:00:99'), null);
});

test('10 site whitespace collapsed', () => {
  assert.equal(latestPowerStatePerSite([pb, { ...pb, id: 'p2', site: 'Main  Site', state: 'mains' }]).length, 1);
});

test('11 phantom fuel months fall back', () => {
  assert.equal(normalizeFuelMonth('2026-13', REF), '2026-12');
  assert.equal(normalizeFuelMonth('2026-00', REF), '2026-12');
});

test('12 impossible dates never count, Urdu payment date counts', () => {
  const bad = buildFuelEfficiency({ state: { customers: [{ id: 'c1', bills: [{ id: 'b1', payments: [{ id: 'p1', date: '2026-12-99', amount: 500 }] }] }] } }, '2026-12', REF);
  assert.equal(bad.fieldCollections, 0);
  const urdu = buildFuelEfficiency({ state: { customers: [{ id: 'c1', bills: [{ id: 'b1', payments: [{ id: 'p1', date: '۲۰۲۶-۱۲-۰۵', amount: 500 }] }] }] } }, '2026-12', REF);
  assert.equal(urdu.fieldCollections, 1);
  const resolved = buildFuelEfficiency({ complaints: [{ id: 'cmp1', status: 'Resolved', resolvedAt: '2026-12-99T10:00' }] }, '2026-12', REF);
  assert.equal(resolved.resolvedTickets, 0);
});

test('13 duplicate payment/visit ids count once', () => {
  const pay = { id: 'p1', date: '2026-12-05', amount: 500 };
  const s = buildFuelEfficiency({ state: { customers: [{ id: 'c1', bills: [{ id: 'b1', payments: [pay, { ...pay }] }] }] } }, '2026-12', REF);
  assert.equal(s.fieldCollections, 1);
  const v = buildFuelEfficiency({ saadVisits: [
    { id: 'v1', date: '2026-12-05', type: 'splicing' },
    { id: 'v1', date: '2026-12-05', type: 'splicing' },
  ] }, '2026-12', REF);
  assert.equal(v.saadVisits, 1);
});

test('14 duplicate roznamcha day petrol sums', () => {
  const cat = fuelPetrolCategory();
  const day = (amount) => ({ date: '2026-12-05', outflows: [{ category: cat, amount }] });
  assert.equal(buildFuelEfficiency({ roznamchaDays: [day(300), day(200)] }, '2026-12', REF).petrolTotal, 500);
});

test('15 negative/hex/bool payments never count', () => {
  const s = buildFuelEfficiency({ state: { customers: [{ id: 'c1', bills: [{ id: 'b1', payments: [
    { id: 'p1', date: '2026-12-05', amount: -500 },
    { id: 'p2', date: '2026-12-05', amount: '0x10' },
    { id: 'p3', date: '2026-12-05', amount: true },
  ] }] }] } }, '2026-12', REF);
  assert.equal(s.fieldCollections, 0);
  assert.equal(s.fieldCollectionAmount, 0);
});

test('16 fuel card clamps negative/NaN figures', () => {
  const html = fuelEfficiencyCardHtml(
    { petrolTotal: -50, fieldCollections: -2, totalJobs: -1, fuelCostPerJob: NaN, unmatchedFuelDays: [] }, 'en');
  assert.ok(!html.includes('-50') && !html.includes('-2') && !html.includes('NaN'));
});
