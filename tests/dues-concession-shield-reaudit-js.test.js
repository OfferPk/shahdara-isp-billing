// Dues concession-helper/suspension-shield re-audit pins (20 fixes).
// Pattern-fake data only. Stored-form rescue: compound placeholder,
// fallback fields, slash/dot month, Rs money, getter isolation,
// absurd-hours clamp, canonical shield date/reason shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConcessionSuggestion,
  buildUptimeConcessionSuggestion,
  concessionBadgeText,
  concessionReasonFor,
  netDueAfterConcession,
  roundedConcessionSuggestion,
  sanitizeConcessionAmount,
  suggestConcession
} from '../concession-helper.js';
import {
  isShielded,
  sanitizeDoNotSuspendReason,
  sanitizeDoNotSuspendUntil,
  sanitizeShieldFields
} from '../suspension-shield.js';

const complaint72 = [{ customerId: 'CUST-1', reportedAt: '2026-12-05T10:00', downtimeHours: 72 }];

test('1 concession: compound placeholder reason refused, pure Urdu kept', () => {
  const a = buildConcessionSuggestion({ id: 'CUST-1' }, { month: 'n/a', concessionReason: 'N/A - outage' }, []);
  const b = buildConcessionSuggestion({ id: 'CUST-1' }, { month: 'n/a', concessionReason: 'رعایت' }, []);
  assert.equal(a.existingReason, '');
  assert.equal(b.existingReason, 'رعایت');
});

test('2 concession: fallback fields rescue, placeholder primary skipped', () => {
  const r = buildConcessionSuggestion({ id: 'CUST-1' },
    { month: '2026-12', dueAmount: 'n/a', due_amount: 3000, concessionAmount: 'unknown', concession_amount: 300, concessionReason: '-', concession_reason: 'Outage Reaayat' },
    complaint72);
  assert.equal(r.suggestedAmount, 300);
  assert.equal(r.existingAmount, 300);
  assert.equal(r.existingReason, 'Outage Reaayat');
  assert.equal(r.alreadyApplied, true);
});

test('3 concession: slash/dot/datetime/single-digit month honoured', () => {
  for (const month of ['2026/12', '2026.12', '2026-12-05']) {
    const r = buildConcessionSuggestion({ id: 'CUST-1' }, { month, dueAmount: 3000 }, complaint72);
    assert.equal(r.month, '2026-12');
    assert.equal(r.suggestedAmount, 300);
  }
  assert.equal(buildConcessionSuggestion({ id: 'CUST-1' }, { month: '2026-2', dueAmount: 3000 }, []).month, '2026-02');
  assert.equal(buildConcessionSuggestion({ id: 'CUST-1' }, { month: '2026-02-30', dueAmount: 3000 }, []).month, '');
});

test('4 concession: Rs/PKR/space-grouped/tatweel/fullwidth money, hex/exponent refused', () => {
  assert.equal(sanitizeConcessionAmount('Rs 1,500'), 1500);
  assert.equal(sanitizeConcessionAmount('PKR 2 000/-'), 2000);
  assert.equal(sanitizeConcessionAmount('１，５００'), 1500);
  assert.equal(sanitizeConcessionAmount('۱ـ۵۰۰'), 1500);
  assert.equal(sanitizeConcessionAmount('0x10'), 0);
  assert.equal(sanitizeConcessionAmount('1e3'), 0);
});

test('5 concession: throwing getter isolated, fallback id/reason rescued', () => {
  const bill = { month: '2026-12', dueAmount: 3000, concession_reason: 'Outage' };
  Object.defineProperty(bill, 'concessionAmount', { get() { throw new Error('boom'); } });
  Object.defineProperty(bill, 'concessionReason', { get() { throw new Error('boom'); } });
  const customer = { customer_id: 'CUST-1' };
  Object.defineProperty(customer, 'id', { get() { throw new Error('boom'); } });
  const r = buildConcessionSuggestion(customer, bill, complaint72);
  assert.equal(r.existingAmount, 0);
  assert.equal(r.existingReason, 'Outage');
  assert.equal(r.customerId, 'CUST-1');
});

test('6 concession: absurd hours clamp to 720 for display', () => {
  assert.equal(concessionReasonFor(99999), 'Outage Reaayat: 720h offline');
  assert.ok(concessionBadgeText({ downtimeHours: 99999, suggestedAmount: 3000 }).includes('720 hrs'));
  assert.equal(suggestConcession({ packageRate: 3000, downtimeHours: 99999 }).downtimeHours, 720);
});

test('7 concession: rounded enabled/mode stored variants, nahi stays off', () => {
  assert.equal(roundedConcessionSuggestion({ suggestedAmount: 2419 }, { enabled: 'yes', mode: 'Down.' }).suggestedAmount, 2400);
  assert.equal(roundedConcessionSuggestion({ suggestedAmount: 2419 }, { enabled: 'haan', mode: 'nearest' }).suggestedAmount, 2400);
  assert.equal(roundedConcessionSuggestion({ suggestedAmount: 2419 }, { enabled: 'nahi', mode: 'down' }).suggestedAmount, 2419);
});

test('8 concession: suggest fallback keys, compound placeholder rate rejected', () => {
  const r = suggestConcession({ package_rate: 'Rs 3,000', downtime_hours: '72', threshold_hours: '24' });
  assert.equal(r.eligible, true);
  assert.equal(r.suggestedAmount, 300);
  assert.equal(r.thresholdHours, 24);
  const bad = suggestConcession({ packageRate: 'N/A - 3000', downtimeHours: 72 });
  assert.equal(bad.suggestedAmount, 0);
  assert.equal(bad.eligible, false);
});

test('9 concession: net due Rs/space-grouped money', () => {
  assert.equal(netDueAfterConcession('Rs 3,000', 'PKR 500/-'), 2500);
  assert.equal(netDueAfterConcession('3 000', '۵۰۰'), 2500);
});

test('10 concession: uptime path fallback fields and slash month', () => {
  const customer = { id: 'CUST-1', customerNumber: 101, name: 'Pattern Fake', packageSpeed: '5 Mbps',
    connectionDate: '2026-08-01', addedOn: '2026-08-01', serviceStatus: 'active', serviceStatusHistory: [],
    incidents: [{ id: 'inc-1', reportedAt: '2026-10-05T10:05', offlineAt: '2026-10-05T10:00', restoredAt: '2026-10-07T16:00', note: 'cut', createdAt: '2026-10-05T10:05', corrections: [] }],
    monthlyPriceSchedule: [{ effectiveMonth: '2026-08', amount: 3000, recordedAt: '2026-08-01T00:00' }], bills: [] };
  const r = buildUptimeConcessionSuggestion(customer,
    { month: '2026/10', due_amount: 3000, concession_amount: 225, concession_reason: 'Outage' },
    { referenceDate: new Date('2026-11-10T12:00:00+05:00') });
  assert.equal(r.month, '2026-10');
  assert.equal(r.suggestedAmount, 225);
  assert.equal(r.existingAmount, 225);
  assert.equal(r.existingReason, 'Outage');
});

test('11 shield: compound placeholder primary, fallback rescue', () => {
  const r = sanitizeShieldFields({ doNotSuspendUntil: 'N/A - 2026-12-31', shieldUntil: '2026-12-31',
    doNotSuspendReason: 'unknown - exams', shieldReason: 'student_exams' });
  assert.equal(r.doNotSuspendUntil, '2026-12-31');
  assert.equal(r.doNotSuspendReason, 'student_exams');
});

test('12 shield: fallback field spellings honoured', () => {
  const a = sanitizeShieldFields({ do_not_suspend_until: '2026-12-31', do_not_suspend_reason: 'medical_emergency' });
  const b = sanitizeShieldFields({ shield_until: '2026-12-31', shield_reason: 'owner_approved' });
  assert.deepEqual(a, { doNotSuspendUntil: '2026-12-31', doNotSuspendReason: 'medical_emergency' });
  assert.deepEqual(b, { doNotSuspendUntil: '2026-12-31', doNotSuspendReason: 'owner_approved' });
});

test('13 shield: tatweel/fullwidth separator date honoured', () => {
  assert.equal(sanitizeDoNotSuspendUntil('2026／12／31'), '2026-12-31');
  assert.equal(sanitizeDoNotSuspendUntil('2026－12－31'), '2026-12-31');
  assert.equal(sanitizeDoNotSuspendUntil('۲۰۲۶ـ-۱۲ـ-۳۱'), '2026-12-31');
});

test('14 shield: single-digit month/day canonical, impossible refused', () => {
  assert.equal(sanitizeDoNotSuspendUntil('2026-2-5'), '2026-02-05');
  assert.equal(sanitizeDoNotSuspendUntil('2026-2-30'), null);
});

test('15 shield: reason separator variants, display phrase still refused', () => {
  assert.equal(sanitizeDoNotSuspendReason('student.exams'), 'student_exams');
  assert.equal(sanitizeDoNotSuspendReason('student/exams'), 'student_exams');
  assert.equal(sanitizeDoNotSuspendReason('student_exams.'), 'student_exams');
  assert.equal(sanitizeDoNotSuspendReason('STUDENT＿EXAMS'), 'student_exams');
  assert.equal(sanitizeDoNotSuspendReason('Student Exams'), '');
});

test('16 shield: throwing getter isolated, fallback pair shields', () => {
  const customer = { shieldUntil: '2026-12-31', shieldReason: 'student_exams' };
  Object.defineProperty(customer, 'doNotSuspendUntil', { get() { throw new Error('boom'); } });
  Object.defineProperty(customer, 'doNotSuspendReason', { get() { throw new Error('boom'); } });
  assert.equal(isShielded(customer, '2026-12-19'), true);
});

test('17 shield: today stored shapes honoured', () => {
  const c = { doNotSuspendUntil: '2026-12-31', doNotSuspendReason: 'student_exams' };
  assert.equal(isShielded(c, '2026／12／19'), true);
  assert.equal(isShielded(c, '2026-12-19.'), true);
  assert.equal(isShielded({ doNotSuspendUntil: '2026-02-05', doNotSuspendReason: 'student_exams' }, '2026-2-5'), true);
});

test('18 shield: bracket, trailing dot and Date stored shapes', () => {
  assert.equal(sanitizeDoNotSuspendUntil('(2026-12-31)'), '2026-12-31');
  assert.equal(sanitizeDoNotSuspendUntil(new Date('2026-12-31T00:00:00Z')), '2026-12-31');
  assert.equal(sanitizeDoNotSuspendUntil('2026-12-31.'), '2026-12-31');
});

test('19 shield: absurd year refused, sane far year kept', () => {
  assert.equal(sanitizeDoNotSuspendUntil('9999-12-31'), null);
  assert.equal(sanitizeDoNotSuspendUntil('2100-12-31'), '2100-12-31');
  assert.equal(isShielded({ doNotSuspendUntil: '9999-12-31', doNotSuspendReason: 'student_exams' }, '2026-12-19'), false);
});

test('20 shield: nested shield object rescue', () => {
  assert.deepEqual(sanitizeShieldFields({ shield: { until: '2026-12-31', reason: 'student_exams' } }),
    { doNotSuspendUntil: '2026-12-31', doNotSuspendReason: 'student_exams' });
  assert.deepEqual(sanitizeShieldFields({ doNotSuspend: { until: '2026-12-31', reason: 'owner_approved' } }),
    { doNotSuspendUntil: '2026-12-31', doNotSuspendReason: 'owner_approved' });
});
