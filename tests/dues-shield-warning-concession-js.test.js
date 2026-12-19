// Dues shield/warning/concession JS batch pins (20 fixes).
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isShielded,
  isValidShieldDate,
  sanitizeDoNotSuspendReason,
  sanitizeDoNotSuspendUntil
} from '../suspension-shield.js';
import {
  openSuspensionFor,
  suspendedWarningLineText
} from '../suspended-warning.js';
import {
  buildConcessionSuggestion,
  buildUptimeConcessionSuggestion,
  concessionAmountFor,
  concessionBadgeText,
  concessionReasonFor,
  netDueAfterConcession,
  roundedConcessionSuggestion,
  sanitizeConcessionAmount,
  suggestConcession
} from '../concession-helper.js';

const shielded = (overrides = {}) => ({
  doNotSuspendUntil: '2026-12-31',
  doNotSuspendReason: 'student_exams',
  ...overrides
});

test('1 shield: Urdu-digit until/today honoured and normalized', () => {
  assert.equal(sanitizeDoNotSuspendUntil('۲۰۲۶-۱۲-۳۱'), '2026-12-31');
  assert.equal(isShielded(shielded({ doNotSuspendUntil: '۲۰۲۶-۱۲-۳۱' }), '۲۰۲۶-۱۲-۱۹'), true);
});

test('2 shield: reason enum variant honoured, display phrase still refused', () => {
  assert.equal(sanitizeDoNotSuspendReason(' STUDENT-EXAMS '), 'student_exams');
  assert.equal(sanitizeDoNotSuspendReason('Student Exams'), '');
});

test('3 shield: slash date honoured, year-0000 refused', () => {
  assert.equal(sanitizeDoNotSuspendUntil('2026/12/31'), '2026-12-31');
  assert.equal(isValidShieldDate('0000-01-01'), false);
});

test('4 shield: fullwidth digits and bidi marks folded', () => {
  assert.equal(sanitizeDoNotSuspendUntil('‎２０２６-１２-３１‏'), '2026-12-31');
});

test('5 shield: ISO datetime until honoured by its date part', () => {
  assert.equal(sanitizeDoNotSuspendUntil('2026-12-31T23:59:00'), '2026-12-31');
  assert.equal(isShielded(shielded({ doNotSuspendUntil: '2026-12-31T00:00:00+05:00' }), '2026-12-19'), true);
});

test('6 warning: status case/space variant honoured, closed never warns', () => {
  assert.notEqual(openSuspensionFor([{ status: ' Open ', customerId: 'C1', date: '2026-12-01' }], 'C1'), null);
  assert.equal(openSuspensionFor([{ status: 'CLOSED', customerId: 'C1' }], 'C1'), null);
});

test('7 warning: deleted/archived rows skipped, false-string still warns', () => {
  const rows = [
    { status: 'open', customerId: 'C1', deleted: true, date: '2026-12-01' },
    { status: 'open', customerId: 'C1', date: '2026-12-02' }
  ];
  assert.equal(openSuspensionFor(rows, 'C1').date, '2026-12-02');
  assert.notEqual(openSuspensionFor([{ status: 'open', customerId: 'C1', archived: 'false' }], 'C1'), null);
  assert.equal(openSuspensionFor([{ status: 'open', customerId: 'C1', archived: 'yes' }], 'C1'), null);
});

test('8 warning: customer id digit variant matches, placeholder never matches', () => {
  assert.notEqual(openSuspensionFor([{ status: 'open', customerId: 123 }], '۱۲۳'), null);
  assert.equal(openSuspensionFor([{ status: 'open', customerId: '-' }], '-'), null);
  assert.equal(openSuspensionFor([{ status: 'open', customerId: 'n/a' }], 'N/A'), null);
});

test('9 warning: Urdu-digit date shown normalized, year-0000 hidden', () => {
  assert.ok(suspendedWarningLineText({ date: '۲۰۲۶-۱۲-۰۱' }).includes('since 2026-12-01'));
  assert.ok(!suspendedWarningLineText({ date: '0000-01-01' }).includes('0000'));
});

test('10 warning: blank/placeholder/line-forge labels cleaned to fallback', () => {
  assert.ok(suspendedWarningLineText({ date: '2026-12-01' }, { suspended: '   ', reconnection: 'n/a' }).startsWith('Service suspended'));
  assert.ok(!suspendedWarningLineText({}, { suspended: 'Band\nFORGED', reconnection: 'ok' }).includes('\n'));
});

test('11 concession amount: Urdu/grouped honoured, bool/hex/array/exponent refused', () => {
  assert.equal(sanitizeConcessionAmount('۱,۵۰۰'), 1500);
  assert.equal(sanitizeConcessionAmount(true), 0);
  assert.equal(sanitizeConcessionAmount('0x10'), 0);
  assert.equal(sanitizeConcessionAmount([500]), 0);
  assert.equal(sanitizeConcessionAmount('1e3'), 0);
});

test('12 concession rate/hours: Urdu honoured, bool/hex refused', () => {
  assert.equal(concessionAmountFor('۳۰۰۰', '۷۲'), 300);
  assert.equal(concessionAmountFor(true, 72), 0);
  assert.equal(concessionAmountFor('0xbb8', 72), 0);
  assert.equal(concessionAmountFor(3000, true), 0);
});

test('13 concession never exceeds the package rate', () => {
  assert.equal(concessionAmountFor(3000, 2000), 3000);
  assert.equal(suggestConcession({ packageRate: 3000, downtimeHours: 2000 }).suggestedAmount, 3000);
});

test('14 concession threshold: Urdu honoured, bool falls back to 12', () => {
  assert.equal(suggestConcession({ packageRate: 3000, downtimeHours: 20, thresholdHours: '۲۴' }).eligible, false);
  assert.equal(suggestConcession({ packageRate: 3000, downtimeHours: 20, thresholdHours: true }).thresholdHours, 12);
});

test('15 concession reason hours cleaned', () => {
  assert.equal(concessionReasonFor(-5), 'Outage Reaayat: 0h offline');
  assert.equal(concessionReasonFor('۵۴.۱۲۳۴'), 'Outage Reaayat: 54.12h offline');
});

test('16 net due: Urdu honoured, bool/hex refused', () => {
  assert.equal(netDueAfterConcession('۳۰۰۰', '۵۰۰'), 2500);
  assert.equal(netDueAfterConcession(true, 0), 0);
  assert.equal(netDueAfterConcession('0xbb8', 0), 0);
  assert.equal(netDueAfterConcession(3000, true), 3000);
});

test('17 concession badge: junk figures cleaned, Urdu honoured', () => {
  const junk = concessionBadgeText({ downtimeHours: NaN, suggestedAmount: Infinity });
  assert.ok(!/NaN|Infinity|PKR -|Downtime: -/.test(junk));
  assert.ok(concessionBadgeText({ downtimeHours: '۷۲', suggestedAmount: '۳۰۰' }).includes('72 hrs'));
});

test('18 rounded suggestion: damaged amount/mode never throws, Urdu raw honoured', () => {
  assert.equal(roundedConcessionSuggestion({ suggestedAmount: -2419 }, { enabled: true, mode: 'junk' }).suggestedAmount, 0);
  assert.equal(roundedConcessionSuggestion({ suggestedAmount: '۲,۴۱۹' }, { enabled: true }).suggestedAmount, 2400);
});

test('19 build suggestion: placeholder month safe, Urdu month honoured, existing cleaned', () => {
  const damaged = buildConcessionSuggestion(
    { id: 'C1' },
    { month: 'n/a', dueAmount: 3000, concessionAmount: true, concessionReason: 'n/a' },
    []
  );
  assert.equal(damaged.month, '');
  assert.equal(damaged.existingAmount, 0);
  assert.equal(damaged.existingReason, '');
  const urdu = buildConcessionSuggestion(
    { id: 'C1' },
    { month: '۲۰۲۶-۱۲', dueAmount: 3000 },
    [{ customerId: 'C1', reportedAt: '2026-12-05T10:00', downtimeHours: 72 }]
  );
  assert.equal(urdu.month, '2026-12');
  assert.equal(urdu.suggestedAmount, 300);
});

test('20 uptime suggestion: damaged month/reference safe, Urdu month honoured', () => {
  const customer = {
    id: 'c1',
    customerNumber: 101,
    name: 'Synthetic Customer',
    packageSpeed: '5 Mbps',
    connectionDate: '2026-08-01',
    addedOn: '2026-08-01',
    serviceStatus: 'active',
    serviceStatusHistory: [],
    incidents: [{
      id: 'inc-54',
      reportedAt: '2026-10-05T10:05',
      offlineAt: '2026-10-05T10:00',
      restoredAt: '2026-10-07T16:00',
      note: 'Fiber cut on the main road',
      createdAt: '2026-10-05T10:05',
      corrections: []
    }],
    monthlyPriceSchedule: [{ effectiveMonth: '2026-08', amount: 3000, recordedAt: '2026-08-01T00:00' }],
    bills: []
  };
  const damaged = buildUptimeConcessionSuggestion(customer, { month: '-', dueAmount: 3000 }, { referenceDate: 'junk' });
  assert.equal(damaged.month, '');
  assert.equal(damaged.suggestedAmount, 0);
  const urdu = buildUptimeConcessionSuggestion(
    customer,
    { month: '۲۰۲۶-۱۰', dueAmount: 3000 },
    { referenceDate: new Date('2026-11-10T12:00:00+05:00') }
  );
  assert.equal(urdu.month, '2026-10');
  assert.equal(urdu.offlineMinutes, 3240);
  assert.equal(urdu.suggestedAmount, 225);
});
