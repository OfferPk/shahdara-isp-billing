/**
 * customers-loyalty-js.test.js — Customers loyalty/achievements JS batch.
 * 20 verified fixes over achievements.js + loyalty-retention.js:
 * duplicate award/customer/complaint rows, Urdu-digit and padded
 * dates, impossible calendar days, archived/ended exclusions, and
 * row-text forge guards. Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS_KEY, loadAchievements, saveAchievements } from '../achievements.js';
import {
  customerTenure, loyaltyInfoForCustomer, complaintMonthOf, ticketMonthOf,
  countComplaintsInMonth, downtimeMinutesInMonth,
  buildAtRiskLoyalCustomers, buildLoyaltySummary
} from '../loyalty-retention.js';

const REF = new Date('2026-12-18T10:00:00Z');
const loyal = (overrides = {}) => ({
  id: 'c1', customerNumber: 7, name: 'Fake One', mohalla: 'Fake Mohalla',
  connectionDate: '2024-01-15', addedOn: '2024-01-15',
  serviceStatus: 'active', archived: false, incidents: [], serviceStatusHistory: [],
  ...overrides
});
const twoComplaints = {
  complaints: [
    { id: 'k1', customerId: 'c1', reportedAt: '2026-12-05T10:00' },
    { id: 'k2', customerId: 'c1', reportedAt: '2026-12-06T10:00' }
  ]
};
function withStore(fn) {
  const store = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  try { return fn(store); } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
}

test('fix1: duplicate award ids collapse to one celebration record', () => {
  assert.deepEqual(saveAchievements({ achieved: ['days-100', 'days-100', 'days-365'] }).achieved,
    ['days-100', 'days-365']);
});

test('fix2: award id padding/case/invisible variants recover to the known id', () => {
  assert.deepEqual(saveAchievements({ achieved: [' Days-100 ', 'days-365\u200b', '\u202edays-100'] }).achieved,
    ['days-100', 'days-365']);
});

test('fix3: legacy array and single-string achieved shapes read as the list', () => {
  assert.deepEqual(saveAchievements(['days-100']).achieved, ['days-100']);
  assert.deepEqual(saveAchievements({ achieved: 'days-100' }).achieved, ['days-100']);
});

test('fix4: BOM/invisible-wrapped stored register loads instead of resetting', () => {
  withStore((store) => {
    store.set(ACHIEVEMENTS_KEY, '\ufeff{"achieved":["days-100"]}\u200b');
    assert.deepEqual(loadAchievements().achieved, ['days-100']);
    store.set(ACHIEVEMENTS_KEY, '["days-365","days-365"]');
    assert.deepEqual(loadAchievements().achieved, ['days-365']);
  });
});

test('fix5: Urdu-digit connection/added dates prove tenure', () => {
  assert.equal(loyaltyInfoForCustomer(loyal({ connectionDate: '۲۰۲۴-۰۱-۱۵' }), REF).isLoyal, true);
  assert.equal(loyaltyInfoForCustomer(
    loyal({ connectionDate: '', addedOn: '۲۰۲۴-۰۱-۱۵' }), REF).isLoyal, true);
});

test('fix6: padded datetime-shaped connection date proves tenure', () => {
  assert.equal(loyaltyInfoForCustomer(
    loyal({ connectionDate: ' 2024-01-15T09:30:00 ' }), REF).isLoyal, true);
});

test('fix7: string/epoch/garbage reference dates never crash tenure', () => {
  assert.equal(loyaltyInfoForCustomer(loyal(), '2026-12-18T10:00:00Z').isLoyal, true);
  assert.equal(typeof loyaltyInfoForCustomer(loyal(), 'garbage').isLoyal, 'boolean');
  assert.ok(customerTenure(loyal(), REF.getTime()).months >= 12);
});

test('fix8: Urdu-digit complaint/ticket datetimes land in their month', () => {
  assert.equal(complaintMonthOf({ reportedAt: ' ۲۰۲۶-۱۲-۰۵T۱۰:۰۰ ' }), '2026-12');
  assert.equal(ticketMonthOf({ createdAt: '۲۰۲۶-۱۲-۰۵ ۱۰:۰۰' }), '2026-12');
});

test('fix9: impossible calendar days and times are not a complaint month', () => {
  assert.equal(complaintMonthOf({ reportedAt: '2026-02-30T10:00' }), null);
  assert.equal(ticketMonthOf({ createdAt: '2026-12-32T10:00' }), null);
  assert.equal(complaintMonthOf({ reportedAt: '2026-12-05T99:99' }), null);
  assert.equal(complaintMonthOf({ reportedAt: '2024-02-29T10:00' }), '2024-02');
  assert.equal(complaintMonthOf({ reportedAt: '2026-02-29T10:00' }), null);
});

test('fix10: epoch createdAt counts; bare year/free text never guesses a month', () => {
  assert.equal(complaintMonthOf({ createdAt: Date.parse('2026-12-05T10:00:00Z') }), '2026-12');
  assert.equal(complaintMonthOf({ createdAt: '2026' }), null);
  assert.equal(complaintMonthOf({ createdAt: 'Dec 2026' }), null);
});

test('fix11: customer id variants match; bool/blank ids never match', () => {
  const rows = { complaints: [{ id: 'k1', customerId: 'c1', reportedAt: '2026-12-05T10:00' }] };
  assert.equal(countComplaintsInMonth({ id: ' C1\u200b' }, rows, '2026-12').total, 1);
  assert.equal(countComplaintsInMonth({ id: true },
    { complaints: [{ id: 'k1', customerId: 'true', reportedAt: '2026-12-05T10:00' }] }, '2026-12').total, 0);
  assert.equal(countComplaintsInMonth({ id: '  ' },
    { complaints: [{ id: 'k1', customerId: '  ', reportedAt: '2026-12-05T10:00' }] }, '2026-12').total, 0);
});

test('fix12: duplicated complaint/ticket ledger rows count once', () => {
  assert.equal(countComplaintsInMonth(loyal(), { complaints: [
    { id: 'k1', customerId: 'c1', reportedAt: '2026-12-05T10:00' },
    { id: ' K1 ', customerId: 'c1', reportedAt: '2026-12-06T10:00' }] }, '2026-12').total, 1);
  assert.equal(countComplaintsInMonth(loyal(), { tickets: [
    { id: 9, customerId: 'c1', createdAt: '2026-12-05T10:00' },
    { id: '9', customerId: 'c1', createdAt: '2026-12-06T10:00' }] }, '2026-12').total, 1);
  assert.equal(countComplaintsInMonth(loyal(), { complaints: [
    { customerId: 'c1', reportedAt: '2026-12-05T10:00' },
    { customerId: 'c1', reportedAt: '2026-12-06T10:00' }] }, '2026-12').total, 2);
});

test('fix13: Urdu-digit/padded/full-date month argument normalizes', () => {
  const rows = { complaints: [{ id: 'k1', customerId: 'c1', reportedAt: '2026-12-05T10:00' }] };
  assert.equal(countComplaintsInMonth(loyal(), rows, ' ۲۰۲۶-۱۲ ').total, 1);
  assert.equal(countComplaintsInMonth(loyal(), rows, '2026-12-18').total, 1);
});

test('fix14: downtime reads an Urdu-digit month and guards malformed input', () => {
  const c = loyal({ incidents: [{ offlineAt: '2026-12-05T00:00', restoredAt: '2026-12-05T13:20', note: '' }] });
  assert.equal(downtimeMinutesInMonth(c, '۲۰۲۶-۱۲', REF), 800);
  assert.equal(downtimeMinutesInMonth(c, '2026-13', REF), 0);
  assert.equal(downtimeMinutesInMonth(c, 'garbage', REF), 0);
});

test('fix15: archived spellings stay out of the at-risk panel', () => {
  for (const archived of ['true', 1, 'yes', 'Archived']) {
    assert.equal(buildAtRiskLoyalCustomers(
      { customers: [loyal({ archived })] }, twoComplaints, REF).length, 0, String(archived));
  }
});

test('fix16: serviceStatus case/padding variants still flag a churn risk', () => {
  assert.equal(buildAtRiskLoyalCustomers(
    { customers: [loyal({ serviceStatus: ' Active\u200b' })] }, twoComplaints, REF).length, 1);
  assert.equal(buildAtRiskLoyalCustomers(
    { customers: [loyal({ serviceStatus: 'OFFLINE' })] }, twoComplaints, REF).length, 1);
});

test('fix17: an ended connection is history, not an at-risk loyal customer', () => {
  assert.equal(buildAtRiskLoyalCustomers(
    { customers: [loyal({ cancellationDate: '2026-06-01' })] }, twoComplaints, REF).length, 0);
  assert.equal(buildAtRiskLoyalCustomers(
    { customers: [loyal({ expiryDate: '2026-06-01' })] }, twoComplaints, REF).length, 0);
});

test('fix18: a duplicated customer row appears once in the panel', () => {
  assert.equal(buildAtRiskLoyalCustomers(
    { customers: [loyal(), loyal()] }, twoComplaints, REF).length, 1);
  assert.equal(buildAtRiskLoyalCustomers(
    { customers: [loyal(), loyal({ id: ' C1 ' })] }, twoComplaints, REF).length, 1);
});

test('fix19: row text forge marks strip, bool number nulls, Urdu numbers sort', () => {
  const [row] = buildAtRiskLoyalCustomers({ customers: [loyal({
    name: 'Fake\nOne\u202eX\u200b', mohalla: 'Fake\rMohalla', customerNumber: true
  })] }, twoComplaints, REF);
  assert.equal(row.customerName, 'Fake OneX');
  assert.equal(row.mohalla, 'Fake Mohalla');
  assert.equal(row.customerNumber, null);
  const complaints = { complaints: [
    { id: 'k1', customerId: 'c2', reportedAt: '2026-12-05T10:00' },
    { id: 'k2', customerId: 'c2', reportedAt: '2026-12-06T10:00' },
    { id: 'k3', customerId: 'c3', reportedAt: '2026-12-05T10:00' },
    { id: 'k4', customerId: 'c3', reportedAt: '2026-12-06T10:00' }] };
  const rows = buildAtRiskLoyalCustomers({ customers: [
    loyal({ id: 'c3', customerNumber: '۱۰' }), loyal({ id: 'c2', customerNumber: '۲' })
  ] }, complaints, REF);
  assert.deepEqual(rows.map((r) => r.customerId), ['c2', 'c3']);
});

test('fix20: loyalty summary ignores null rows and duplicate customers', () => {
  assert.equal(buildLoyaltySummary(
    [null, { customerId: 'c1' }, { customerId: ' C1 ' }, 'x', {}]).count, 2);
  assert.equal(buildLoyaltySummary(null).count, 0);
});
