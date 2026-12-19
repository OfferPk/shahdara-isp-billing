// Dues JS batch: package-reminder counter, feeder-host credit and
// seasonal downgrade guards. Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePackageReminders, sanitizePackageReminderCount,
  packageReminderCount, recordPackageReminderSent, setPackageReminderCount
} from '../package-reminder-counter.js';
import {
  sanitizeFeederHostCreditPKR, clampFeederHostCredit,
  isFeederHost, eligibleFeederHostCredit
} from '../feeder-host-credit.js';
import {
  sanitizeSeasonalFields, hasSeasonalTriple,
  validateSeasonalFields, seasonalPriceFor
} from '../seasonal-downgrade.js';

test('reminder: invalid clock stamp dropped, count kept', () => {
  assert.deepEqual(sanitizePackageReminders({ count: 3, lastSentAt: '2026-12-19T99:99:00Z' }), { count: 3 });
});
test('reminder: invalid seconds/offset stamp dropped', () => {
  assert.deepEqual(sanitizePackageReminders({ count: 3, lastSentAt: '2026-12-19T06:00:60Z' }), { count: 3 });
  assert.deepEqual(sanitizePackageReminders({ count: 3, lastSentAt: '2026-12-19T06:00:00+99:99' }), { count: 3 });
});
test('reminder: far-future stamp dropped, count kept', () => {
  assert.deepEqual(sanitizePackageReminders({ count: 3, lastSentAt: '9999-12-19T06:00:00Z' }), { count: 3 });
});
test('reminder: fullwidth digit count folds', () => {
  assert.equal(sanitizePackageReminderCount('１２'), 12);
  assert.equal(packageReminderCount(setPackageReminderCount({ id: 'x-test' }, '７')), 7);
});
test('reminder: Urdu-digit stamp folds and is kept', () => {
  assert.deepEqual(
    sanitizePackageReminders({ count: 2, lastSentAt: '۲۰۲۶-۱۲-۱۹T۰۶:۰۰:۰۰Z' }),
    { count: 2, lastSentAt: '2026-12-19T06:00:00Z' }
  );
});
test('reminder: record honours an ISO-string now', () => {
  const after = recordPackageReminderSent({ id: 'x-test' }, { now: '2026-12-19T06:00:00.000Z' });
  assert.equal(after.packageReminders.lastSentAt, '2026-12-19T06:00:00.000Z');
  assert.equal(packageReminderCount(after), 1);
});

const hostRows = (archived) => ([
  { id: 'a-test', archived, feederHostCreditPKR: 300 },
  { id: 'b-test', archived: false, upstreamCustomerId: 'a-test' }
]);
test('feeder: boolean credit is 0, never Rs 1', () => {
  assert.equal(sanitizeFeederHostCreditPKR(true), 0);
});
test('feeder: array credit is 0', () => {
  assert.equal(sanitizeFeederHostCreditPKR([300]), 0);
});
test('feeder: Urdu-digit credit folds', () => {
  assert.equal(sanitizeFeederHostCreditPKR('۳۰۰'), 300);
});
test('feeder: hex/scientific/huge credit is 0', () => {
  assert.equal(sanitizeFeederHostCreditPKR('0x12c'), 0);
  assert.equal(sanitizeFeederHostCreditPKR('3e2'), 0);
  assert.equal(sanitizeFeederHostCreditPKR(1e21), 0);
});
test('feeder: comma-grouped credit parses, bad grouping is 0', () => {
  assert.equal(sanitizeFeederHostCreditPKR('1,200'), 1200);
  assert.equal(sanitizeFeederHostCreditPKR('12,00'), 0);
});
test("feeder: archived 'false' host stays eligible, 'true' does not", () => {
  assert.equal(isFeederHost(hostRows('false'), hostRows('false')[0]), true);
  assert.equal(eligibleFeederHostCredit(hostRows('false'), hostRows('false')[0]), 300);
  assert.equal(isFeederHost(hostRows('true'), hostRows('true')[0]), false);
});
test('feeder: clamp fee parses strictly (boolean 0, Urdu folds)', () => {
  assert.equal(clampFeederHostCredit(300, true), 0);
  assert.equal(clampFeederHostCredit(300, '۲۵۰'), 250);
});

const triple = (overrides = {}) => ({
  seasonalRatePKR: 500, seasonalUntilMonth: '2027-03', restorePackageRatePKR: 3000, ...overrides
});
test('seasonal: sub-paisa rate is inert, never a Rs 0 bill', () => {
  assert.equal(hasSeasonalTriple(triple({ seasonalRatePKR: 0.004 })), false);
  assert.ok(validateSeasonalFields(triple({ seasonalRatePKR: '0.004' })));
});
test('seasonal: boolean/array rate is inert', () => {
  assert.equal(hasSeasonalTriple(triple({ seasonalRatePKR: true })), false);
  assert.equal(hasSeasonalTriple(triple({ seasonalRatePKR: [500] })), false);
});
test('seasonal: Urdu-digit rates are valid', () => {
  assert.deepEqual(sanitizeSeasonalFields(triple({ seasonalRatePKR: '۵۰۰', restorePackageRatePKR: '۳۰۰۰' })), triple());
});
test('seasonal: month space/Urdu digits normalize', () => {
  assert.equal(sanitizeSeasonalFields(triple({ seasonalUntilMonth: ' ۲۰۲۷-۰۳ ' })).seasonalUntilMonth, '2027-03');
  assert.equal(seasonalPriceFor(triple(), ' ۲۰۲۷-۰۳ '), 500);
});
test('seasonal: whitespace-only window is a valid clear', () => {
  assert.equal(validateSeasonalFields({ seasonalRatePKR: ' ', seasonalUntilMonth: ' ', restorePackageRatePKR: '3000' }), null);
});
test('seasonal: hex/scientific/huge rate is inert', () => {
  assert.equal(hasSeasonalTriple(triple({ seasonalRatePKR: '0x1f4' })), false);
  assert.equal(hasSeasonalTriple(triple({ seasonalRatePKR: '5e2' })), false);
  assert.equal(hasSeasonalTriple(triple({ seasonalRatePKR: 1e21 })), false);
});
test('seasonal: comma-grouped restore rate parses', () => {
  assert.equal(sanitizeSeasonalFields(triple({ restorePackageRatePKR: '3,000' })).restorePackageRatePKR, 3000);
});
