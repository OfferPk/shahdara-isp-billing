// Add Customer lifecycle-journey / change-confirmation / first-run JS batch.
// 18 verified fixes; pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLifecycleJourney, resolveLifecycleStatus, lifecycleJourneyHtml } from '../lifecycle-journey.js';
import {
  normalizeChangeConfirmation, normalizeChangeConfirmationList,
  markChangeConfirmationSent, changeConfirmationCsv,
} from '../change-confirmation.js';
import {
  sanitizeBusinessName, validateOwnerPhone, businessSetupChecklist,
  isFreshBusiness, emptyBusinessHtml, shortcutActionFromUrl,
  manifestShortcutAlignment, DEFAULT_BUSINESS_NAME,
} from '../first-run.js';

const draft = (over = {}) => ({
  id: 'CC-1', customerId: 'Cust A', changeDate: '2026-11-01',
  agreedChange: 'Move to 50 Mbps', appliesFrom: '2026-12-01',
  unchanged: ['Mohalla'], sent: false, sentDate: '', ...over,
});

test('1 Urdu/Arabic digits fold in journey dates, draft dates and owner phone', () => {
  assert.equal(buildLifecycleJourney({ addedOn: '۲۰۲۶-۰۱-۱۵' }).events[0].date, '2026-01-15');
  assert.equal(normalizeChangeConfirmation(draft({ changeDate: '۲۰۲۶-۱۱-۰۱' })).changeDate, '2026-11-01');
  assert.equal(validateOwnerPhone('۰۳۰۰۱۲۳۴۵۶۷').valid, true);
});

test('2 garbage-suffix and impossible journey dates are dropped, timestamps kept', () => {
  assert.equal(buildLifecycleJourney({ addedOn: '2026-01-15XYZ' }).events.length, 0);
  assert.equal(buildLifecycleJourney({ addedOn: '2026-02-30' }).events.length, 0);
  assert.equal(buildLifecycleJourney({ addedOn: '2026-01-15T10:00:00Z' }).events[0].date, '2026-01-15');
});

test('3 placeholder text is empty everywhere', () => {
  assert.equal(normalizeChangeConfirmation(draft({ id: 'not set' })), null);
  assert.equal(normalizeChangeConfirmation(draft({ customerId: 'N/A' })), null);
  const journey = buildLifecycleJourney({ packageHistory: [{ date: '2026-01-01', oldPackage: 'A', newPackage: 'B', staffName: 'N/A' }] });
  assert.ok(!journey.events[0].detail.includes('N/A'));
  assert.equal(sanitizeBusinessName('not set'), DEFAULT_BUSINESS_NAME);
  assert.equal(businessSetupChecklist({ receiptFooter: { footerText: 'not set' } }).steps[2].done, false);
});

test('4 shaped values never forge money, phone or a fresh business', () => {
  const journey = buildLifecycleJourney({ packageHistory: [{ date: '2026-01-01', oldPackage: 'A', newPackage: 'B', oldMonthlyRate: true, newMonthlyRate: [500] }] });
  assert.ok(journey.events[0].detail.includes('not set → not set'));
  assert.equal(validateOwnerPhone(['03001234567']).valid, false);
  assert.equal(isFreshBusiness({ customerCount: [] }), false);
  assert.equal(isFreshBusiness({ customerCount: '' }), false);
  assert.equal(buildLifecycleJourney({ id: { forged: true } }).customerId, null);
});

test('5 service status and disconnect reason fold case and spelling', () => {
  assert.equal(resolveLifecycleStatus({ serviceStatus: 'Active' }).key, 'active');
  assert.ok(resolveLifecycleStatus({ archived: true, disconnectReason: 'Temporary Travel' }).detail.includes('Temporary travel'));
  assert.equal(buildLifecycleJourney({ serviceStatusHistory: [{ status: 'Offline', at: '2026-01-01' }] }).events.length, 1);
});

test('6 blank, negative and hex money refused; measured zero and Urdu money kept', () => {
  const money = (v) => buildLifecycleJourney({ packageHistory: [{ date: '2026-01-01', oldPackage: 'A', newPackage: 'B', oldMonthlyRate: v, newMonthlyRate: 0 }] }).events[0].detail;
  assert.ok(money(' ').includes('not set → PKR 0'));
  assert.ok(money(-500).includes('not set'));
  assert.ok(money('0x10').includes('not set'));
  assert.ok(money('۵۰۰').includes('PKR 500'));
});

test('7 skipped months keep only real months, deduped', () => {
  const hold = buildLifecycleJourney({ paused: false, pauseSkippedMonths: ['2026-13', 'garbage', '2026-01', '2026-01', 'not set'] });
  assert.ok(hold.undatedEvents[0].detail.includes('2026-01'));
  assert.ok(!hold.undatedEvents[0].detail.includes('2026-13'));
  assert.equal(hold.undatedEvents[0].detail.split('2026-01').length, 2);
});

test('8 exact duplicate journey entries appear once', () => {
  assert.equal(buildLifecycleJourney({ packageHistory: [
    { date: '2026-01-01', oldPackage: 'A', newPackage: 'B' },
    { date: '2026-01-01', oldPackage: 'A', newPackage: 'B' },
  ] }).events.length, 1);
  assert.equal(buildLifecycleJourney({ archived: true, disconnectHistory: [
    { archivedAt: '2026-01-01', disconnectReason: 'shifted' },
    { archivedAt: '2026-01-01', disconnectReason: 'shifted' },
  ] }).events.length, 1);
});

test('9 non-string labels fall back and label fill is prototype-safe', () => {
  assert.equal(resolveLifecycleStatus({ serviceStatus: 'active' }, { active: 123 }).label, 'Active');
  const detail = resolveLifecycleStatus(
    { archived: true, disconnectReason: 'shifted' },
    { disconnectedReason: 'X {constructor} {reason}' },
  ).detail;
  assert.ok(!detail.includes('function'));
});

test('10 forged journey shape renders safely', () => {
  const html = lifecycleJourneyHtml({ events: 'nope', undatedEvents: [null], currentStatus: null });
  assert.equal(typeof html, 'string');
});

test('11 sent state stays consistent with its date', () => {
  assert.equal(normalizeChangeConfirmation(draft({ sent: false, sentDate: '2026-11-04' })).sentDate, '');
  assert.equal(normalizeChangeConfirmation(draft({ sent: true, sentDate: '2026-10-01' })), null);
  assert.equal(markChangeConfirmationSent([draft()], 'CC-1', '2026-10-01')[0].sent, false);
});

test('12 CSV export guards formula cells', () => {
  assert.ok(changeConfirmationCsv([draft({ agreedChange: '=2+2' })]).includes("'=2+2"));
});

test('13 invisible marks cannot forge a second draft; unchanged dedupes', () => {
  assert.equal(normalizeChangeConfirmationList([draft(), draft({ id: 'CC\u200b-1', agreedChange: 'Other' })]).length, 1);
  assert.deepEqual(
    normalizeChangeConfirmation(draft({ unchanged: ['Mohalla', ' mohalla ', 'N/A'] })).unchanged,
    ['Mohalla'],
  );
});

test('14 an invalid settings phone falls back to the mirror phone', () => {
  const checklist = businessSetupChecklist({
    digitalSettings: { ownerPhone: '123' }, ownerWhatsappPhone: '03001234567',
  });
  assert.equal(checklist.steps[1].done, true);
});

test('15 owner phone accepts +92 trunk-zero and 0092 forms', () => {
  assert.equal(validateOwnerPhone('+92 0300 1234567').normalized, '03001234567');
  assert.equal(validateOwnerPhone('00923001234567').normalized, '03001234567');
});

test('16 forged checklist steps render safely and only true counts as done', () => {
  const html = emptyBusinessHtml({ checklist: { steps: [null, { label: 'X', detail: 'Y', done: 'yes' }] } });
  assert.ok(html.includes('0 of 2 steps done'));
});

test('17 shortcut URLs tolerate slash/query/space and a null manifest is safe', () => {
  assert.equal(shortcutActionFromUrl(' ./#add-customer/?x=1 '), 'add-customer');
  assert.equal(manifestShortcutAlignment(null).length, 4);
});

test('18 a resume date before the hold start is never promised', () => {
  const status = resolveLifecycleStatus({ paused: true, pauseStartDate: '2026-02-01', autoResumeDate: '2026-01-01' });
  assert.equal(status.key, 'on-hold');
  assert.ok(!status.detail.includes('resumes 2026-01-01'));
});
