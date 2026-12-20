// Slot5 Dues 2130: promise-payment-link + bill-reminder-tracker +
// nav-collection-rounds re-audit. Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStrictPromisePaymentLinkDate, normalizePromisePaymentLink,
  openPromisesForCustomer, promisePaymentLinkSelectOptions,
  paymentFulfillingPromise,
} from '../promise-payment-link.js';
import {
  billReminderMonthKey, sanitizeBillReminders, billReminderCount,
  nextBillReminderStage, recordBillReminderSent, billReminderButtonMarkup,
} from '../bill-reminder-tracker.js';
import {
  getFieldRouteProgress, markRouteStopCollected, saveFieldRouteNote,
  saveFieldRouteOutcome, moveRouteStop,
} from '../nav-collection-rounds.js';

const store = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, dump: () => m };
};
const promise = (extra = {}) => ({ id: 'CP-1', customer: 'C1', promisedDate: '2026-12-25', amountPromised: 3000, ...extra });

test('1 promise date year 0000 refused', () => {
  assert.equal(isStrictPromisePaymentLinkDate('0000-02-29'), false);
  assert.equal(isStrictPromisePaymentLinkDate('2024-02-29'), true);
});
test('2 promise amount fullwidth and comma groups read', () => {
  assert.equal(openPromisesForCustomer([promise({ amountPromised: '３,０００' })], 'C1')[0].amountPromised, 3000);
  assert.equal(openPromisesForCustomer([promise({ amountPromised: '3,000' })], 'C1')[0].amountPromised, 3000);
});
test('3 placeholder promise id and customer refused', () => {
  assert.equal(normalizePromisePaymentLink({ promiseId: 'null', date: '2026-12-20' }), null);
  assert.equal(openPromisesForCustomer([promise({ customer: 'N/A' })], 'N/A').length, 0);
});
test('4 throwing getters never crash promise reads', () => {
  assert.equal(normalizePromisePaymentLink({ get promiseId() { throw new Error('x'); }, date: '2026-12-20' }), null);
  assert.equal(openPromisesForCustomer([{ get id() { throw new Error('x'); } }], 'C1').length, 0);
});
test('5 duplicate promise id case variant counted once', () => {
  const rows = [promise(), promise({ id: 'cp-1' })];
  assert.equal(openPromisesForCustomer(rows, 'C1').length, 1);
  assert.equal((promisePaymentLinkSelectOptions(rows).match(/<option value="CP/g) || []).length, 1);
});
test('6 voided yes/on and cancelled status never fulfil', () => {
  const row = (extra) => ({ paymentId: 'a', date: '2026-12-20', promiseLink: { promiseId: 'CP-1', date: '2026-12-20' }, ...extra });
  assert.equal(paymentFulfillingPromise('CP-1', [row({ voided: 'yes' })]), null);
  assert.equal(paymentFulfillingPromise('CP-1', [row({ status: 'cancelled' })]), null);
});
test('7 promise picker earliest promised date first', () => {
  const html = promisePaymentLinkSelectOptions([
    promise({ id: 'CP-2', promisedDate: '2026-12-28' }),
    promise({ id: 'CP-1', promisedDate: '2026-12-21' }),
  ]);
  assert.ok(html.indexOf('CP-1') < html.indexOf('CP-2'));
});
test('8 bill month key invalid date falls back, never throws', () => {
  assert.match(billReminderMonthKey(new Date('junk')), /^\d{4}-\d{2}$/);
  assert.match(billReminderMonthKey('2026-12-20'), /^\d{4}-\d{2}$/);
});
test('9 reminder stamp impossible time refused', () => {
  assert.equal(sanitizeBillReminders({ '2026-12': { count: 1, lastSentAt: '2026-12-20T99:99' } })['2026-12'].lastSentAt, '');
  assert.equal(sanitizeBillReminders({ '2026-12': { count: 1, lastSentAt: '2026-12-20T23:59' } })['2026-12'].lastSentAt, '2026-12-20T23:59');
});
test('10 reminder month year 0000 refused', () => {
  assert.deepEqual(sanitizeBillReminders({ '0000-12': { count: 1 } }), {});
});
test('11 reminder note bidi marks stripped', () => {
  assert.equal(sanitizeBillReminders({ '2026-12': { count: 1, note: 'a\u202eb\u2066c' } })['2026-12'].note, 'abc');
});
test('12 throwing getters never crash reminder sanitize', () => {
  assert.deepEqual(sanitizeBillReminders({ '2026-12': { get count() { throw new Error('x'); } } }), {});
});
test('13 previous reminder note survives next send', () => {
  const c = recordBillReminderSent(
    { id: 'C1', billReminders: { '2026-12': { count: 1, note: 'purana note' } } },
    { month: '2026-12' },
  );
  assert.equal(c.billReminders['2026-12'].note, 'purana note');
  assert.equal(c.billReminders['2026-12'].count, 2);
});
test('14 reminder button placeholder id and on-flag hidden', () => {
  assert.equal(billReminderButtonMarkup({ id: 'null' }), '');
  assert.equal(billReminderButtonMarkup({ id: 'C1', isFreeConnection: 'on' }), '');
  assert.equal(billReminderButtonMarkup({ id: 'C1', archived: 'on' }), '');
});
test('15 Urdu/fullwidth month and stage fold to stored key', () => {
  const c = recordBillReminderSent({ id: 'C1' }, { month: '۲۰۲۶-۱۱' });
  assert.equal(billReminderCount(c, '2026-11'), 1);
  assert.equal(billReminderCount(c, '２０２６-１１'), 1);
  assert.equal(nextBillReminderStage('２'), 3);
});
test('16 route date Urdu digits fold to stored day', () => {
  const s = store({ shahdara_field_route_progress: JSON.stringify({ date: '2026-12-20', collectedIds: ['C1'] }) });
  assert.deepEqual(getFieldRouteProgress(s, '۲۰۲۶-۱۲-۲۰'), { date: '2026-12-20', collectedIds: ['C1'] });
});
test('17 route fullwidth customer id folds, no duplicate stop', () => {
  const s = store();
  markRouteStopCollected('C１', true, s, '2026-12-20');
  assert.deepEqual(markRouteStopCollected('C1', true, s, '2026-12-20').collectedIds, ['C1']);
});
test('18 route note bidi marks stripped', () => {
  assert.deepEqual(saveFieldRouteNote('C1', 'a\u202eb', store(), '2026-12-20'), { C1: 'ab' });
});
test('19 outcome throwing getter and object note safe', () => {
  const rec = saveFieldRouteOutcome('C1', { get outcome() { throw new Error('x'); } }, store(), '2026-12-20');
  assert.equal(rec.outcome, 'pending');
  const paid = saveFieldRouteOutcome('C1', { outcome: 'paid', note: { toString: () => '[object]' } }, store(), '2026-12-20');
  assert.equal(paid.note, '');
});
test('20 move stop placeholder/numeric id and direction case', () => {
  assert.deepEqual(moveRouteStop('null', 'up', 'All', ['C1', 'C2'], store()), ['C1', 'C2']);
  assert.deepEqual(moveRouteStop(5, 'UP', 'All', ['5', 'C2'], store()), ['5', 'C2']);
  assert.deepEqual(moveRouteStop('C2', ' Up ', 'All', ['C1', 'C2'], store()), ['C2', 'C1']);
});
