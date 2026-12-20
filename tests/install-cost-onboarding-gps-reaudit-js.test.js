// Installation cost/onboarding/gps-pin JS re-audit batch — 20 counted
// fixes. Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInstallationCost, buildLifetimeInstallationSummary,
  buildMonthlyInstallationSummary, buildTotalInstallationSummary,
} from '../installation-cost.js';
import {
  ONBOARDING_STEP_IDS, normalizeOnboardingTick, onboardingSummaryText,
  pendingOnboardingList, findOnboardingTicks,
} from '../onboarding-checklist.js';
import {
  normalizeGpsPin, formatGpsCoords, sortEntriesByNearest,
  setSplitterBoxPin, getSplitterBoxPin, captureCurrentPosition,
} from '../gps-pin-helper.js';

test('C1 fullwidth fee digits fold', () => {
  assert.equal(calculateInstallationCost({ connectionFee: '８０００' }).connectionFee, 8000);
});
test('C2 arabic thousand/decimal separators fold', () => {
  assert.equal(calculateInstallationCost({ connectionFee: '٨٬٠٠٠٫٥٠' }).connectionFee, 8000.5);
});
test('C3 space/NBSP grouped fee folds', () => {
  assert.equal(calculateInstallationCost({ connectionFee: '8 000' }).connectionFee, 8000);
  assert.equal(calculateInstallationCost({ connectionFee: '8 000' }).connectionFee, 8000);
});
test('C4 archived 1-string/number excluded from lifetime', () => {
  const r = buildLifetimeInstallationSummary([
    { id: 'A', connectionFee: 8000, archived: '1' },
    { id: 'B', connectionFee: 8000, archived: 1 },
    { id: 'C', connectionFee: 8000 },
  ]);
  assert.equal(r.totalCustomers, 1);
  assert.equal(r.connectionFees, 8000);
});
test('C5 monthly summary month urdu/fullwidth digits fold', () => {
  const rows = [{ id: 'A', addedOn: '2026-12-01', connectionFee: 8000 }];
  assert.equal(buildMonthlyInstallationSummary(rows, '۲۰۲۶-۱۲').installCount, 1);
  assert.equal(buildMonthlyInstallationSummary(rows, '２０２６-１２').installCount, 1);
});
test('C6 dedupe fullwidth/bidi id variants are one customer', () => {
  const r = buildTotalInstallationSummary([
    { id: 'C1', connectionFee: 1000 }, { id: 'Ｃ１', connectionFee: 2000 },
    { id: 'C​2', connectionFee: 3000 }, { id: 'c2', connectionFee: 4000 },
  ]);
  assert.equal(r.totalCustomers, 2);
  assert.equal(r.connectionFees, 6000);
});
test('C7 getter-throw customer does not crash monthly summary', () => {
  const evil = { id: 'E1', connectionFee: 8000 };
  Object.defineProperty(evil, 'bills', { get() { throw new Error('x'); } });
  Object.defineProperty(evil, 'addedOn', { get() { throw new Error('x'); } });
  const r = buildMonthlyInstallationSummary(
    [evil, { id: 'A', addedOn: '2026-12-01', connectionFee: 8000 }], '2026-12');
  assert.equal(r.installCount, 1);
});
test('O1 camelCase step id firstBill folds', () => {
  assert.equal(normalizeOnboardingTick({ stepId: 'firstBill', completed: true }).stepId, 'first_bill');
});
test('O2 ISO datetime tick keeps its date part', () => {
  assert.equal(normalizeOnboardingTick(
    { stepId: 'survey', completed: true, date: '2026-12-20T10:30:00+05:00' }).date, '2026-12-20');
});
test('O3 duplicate checklist rows: last wins', () => {
  const all = ONBOARDING_STEP_IDS.map((id) => ({ stepId: id, completed: true }));
  const rows = [{ customerId: 'C1', ticks: [] }, { customerId: 'c1', ticks: all }];
  assert.ok(onboardingSummaryText(rows).includes('1 of 1 fully'));
  assert.equal(pendingOnboardingList(rows).length, 0);
  assert.ok(findOnboardingTicks(rows, 'C1').every((x) => x.completed));
});
test('O4 pending forged derived fields are overwritten', () => {
  const r = pendingOnboardingList([{
    customerId: 'C1', customerName: 'Fake', done: 99,
    progressPercent: 100, complete: true, ticks: [],
  }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].done, 0);
  assert.equal(r[0].progressPercent, 0);
  assert.equal(r[0].complete, false);
});
test('O5 getter-throw entry does not crash pending list', () => {
  const evil = { customerId: 'E1' };
  Object.defineProperty(evil, 'ticks', { get() { throw new Error('x'); } });
  const r = pendingOnboardingList([evil, { customerId: 'C1', customerName: 'Fake', ticks: [] }]);
  assert.ok(r.some((e) => e.customerId === 'C1'));
});
test('O6 status with punctuation still counts as gone', () => {
  assert.equal(pendingOnboardingList(
    [{ customerId: 'C1', customerName: 'Fake', status: 'archived.', ticks: [] }]).length, 0);
  assert.ok(onboardingSummaryText(
    [{ customerId: 'C1', status: 'deleted!', ticks: [] }]).includes('No onboarding'));
});
test('O7 NFC/NFD customer id variants dedupe in pending', () => {
  const r = pendingOnboardingList([
    { customerId: 'Café-1', customerName: 'Fake', ticks: [] },
    { customerId: 'Café-1', customerName: 'Fake', ticks: [] },
  ]);
  assert.equal(r.length, 1);
});
test('G1 fullwidth coordinates fold', () => {
  assert.deepEqual(normalizeGpsPin({ lat: '３３.６０００', lng: '７３.０５００' }),
    { lat: 33.6, lng: 73.05 });
});
test('G2 arabic decimal separator coordinates fold', () => {
  assert.equal(normalizeGpsPin({ lat: '٣٣٫٦', lng: '٧٣٫٠٥' }).lat, 33.6);
});
test('G3 blank gpsLat/gpsLng fall back to lat/lng pair', () => {
  assert.deepEqual(normalizeGpsPin({ gpsLat: '', lat: 33.6, gpsLng: '  ', lng: 73.05 }),
    { lat: 33.6, lng: 73.05 });
});
test('G4 getter-throw pin reads as no pin, never crashes', () => {
  const evil = { lng: 73.05 };
  Object.defineProperty(evil, 'gpsLat', { get() { throw new Error('x'); } });
  Object.defineProperty(evil, 'lat', { get() { throw new Error('x'); } });
  assert.equal(normalizeGpsPin(evil), null);
  assert.equal(formatGpsCoords(evil), '');
});
test('G5 sort matches case/fullwidth id; numeric box id stores', () => {
  const r = sortEntriesByNearest([{ id: 'c1' }],
    [{ id: 'Ｃ１', gpsLat: 33.6, gpsLng: 73.05 }], { lat: 33.6, lng: 73.05 });
  assert.equal(r[0].distanceMeters, 0);
  const store = { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
  assert.notEqual(setSplitterBoxPin(101, { lat: 33.6, lng: 73.05 }, store), null);
  assert.equal(getSplitterBoxPin('101', store).lat, 33.6);
});
test('G6 capture settles on coords getter throw; urdu error code folds', async () => {
  const evilPos = {};
  Object.defineProperty(evilPos, 'coords', { get() { throw new Error('x'); } });
  const r1 = await captureCurrentPosition({ getCurrentPosition(ok) { ok(evilPos); } });
  assert.equal(r1.ok, false);
  const r2 = await captureCurrentPosition(
    { getCurrentPosition(ok, err) { err({ code: '١' }); } });
  assert.equal(r2.reason, 'denied');
});
