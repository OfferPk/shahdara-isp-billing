/**
 * add-customer-exit-winback-js.test.js — Add Customer exit/winback JS
 * batch, rebased after PR #2951 (Customers winback/exit, merge
 * ddfe2893) landed first on the same three files. Of the original 19
 * probe fixes, 6 were already fixed by #2951 and are dropped here
 * (Urdu-digit exit dates, exit CSV formula, exit forged view, queue
 * Urdu/datetime, queue forged/CSV, outcome variants/followups) —
 * counting them would be double-counting. The 13 below were
 * re-verified by probe against the new main (still failing) and are
 * the only fixes in this batch. Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../exit-reasons.js';
import * as Q from '../winback-queue.js';
import * as O from '../winback-outcome.js';

const ex = { customerId: 'c-1', customerName: 'Ali Raza', mohalla: 'Bani', reason: 'price', recordedDate: '2026-10-05', note: 'too costly' };
const wo = { id: 'WO-1', customer: 'Ahmed Raza', attemptDate: '2026-11-08', outcome: 'no answer', note: 'Called twice.' };

test('1 exit placeholder id refused; not-set name/mohalla/note blank', () => {
  assert.equal(E.normalizeExitRecord({ ...ex, customerId: 'N/A' }), null);
  assert.equal(E.normalizeExitRecord({ ...ex, customerId: 'not set' }), null);
  const clean = E.normalizeExitRecord({ ...ex, customerName: 'not set', mohalla: 'not set', note: 'not set' });
  assert.equal(clean.customerName, '');
  assert.equal(clean.mohalla, '');
  assert.equal(clean.note, '');
});

test('2 exit id bidi/ZW cleaning, duplicate id variant one record', () => {
  assert.equal(E.normalizeExitRecordList([ex, { ...ex, customerId: 'c\u200b-1', reason: 'other' }]).length, 1);
  assert.equal(E.findExitRecord([ex], ' c-1\u200b ').customerId, 'c-1');
  assert.equal(E.removeExitRecord([ex], 'c\u200b-1').length, 0);
});

test('3 exit non-string recordedDate forge refused, not undated', () => {
  assert.equal(E.normalizeExitRecord({ ...ex, recordedDate: 20261005 }), null);
  assert.equal(E.normalizeExitRecord({ ...ex, recordedDate: true }), null);
});

test('4 exit departed placeholder id dropped; not-set mohalla unassigned', () => {
  assert.equal(E.canonicalExitMohalla('not set').label, 'Unassigned');
  const view = E.buildMonthlyExitView([], [
    { id: 'c-9', name: 'Sana', mohalla: 'not set', area: 'Kishti' },
    { id: 'N/A', name: 'Ghost', mohalla: 'Bani' },
  ], '2026-10');
  assert.equal(view.noReason.total, 1);
  assert.equal(view.noReason.customers[0].mohalla, 'KISHTII');
});

test('5 queue placeholder former id dropped, not-set fallbacks, numeric id', () => {
  const queue = Q.buildWinbackQueue({
    formerCustomers: [
      { id: 'N/A', name: 'Ghost' },
      { id: 'c1', name: 'not set', customerName: 'Ali Raza', mohalla: 'not set', area: 'Bani', archivedAt: '2026-08-01' },
      { id: 7, name: 'Sana', archivedAt: '2026-09-01' },
    ],
    today: '2026-11-04',
  });
  assert.equal(queue.length, 2);
  assert.equal(queue.find((e) => e.customerId === 'c1').customerName, 'Ali Raza');
  assert.equal(queue.find((e) => e.customerId === 'c1').mohalla, 'Bani');
  assert.ok(queue.some((e) => e.customerId === '7'));
});

test('6 queue do-not-recontact id variant matching, placeholder mark no-op', () => {
  const queue = Q.buildWinbackQueue({
    formerCustomers: [{ id: 'c1', name: 'Ali Raza', archivedAt: '2026-08-01' }],
    doNotRecontactIds: ['c\u200b1'],
    today: '2026-11-04',
  });
  assert.equal(queue.length, 0);
  assert.deepEqual(Q.markDoNotRecontact([], 'N/A'), []);
  assert.equal(Q.markDoNotRecontact(['c1'], 'c\u200b1').length, 1);
  assert.deepEqual(Q.unmarkDoNotRecontact(['c1'], 'c\u200b1'), []);
});

test('7 queue numeric exit/save ids match numeric former id', () => {
  const queue = Q.buildWinbackQueue({
    formerCustomers: [{ id: 7, name: 'Ali', archivedAt: '2026-08-01' }],
    exitRecords: [{ customerId: '7', reason: 'repeated_faults', recordedDate: '2026-08-01' }],
    saveConversations: [{ customerId: 7, outcome: 'still_deciding', conversationDate: '2026-07-28' }],
    today: '2026-11-04',
  });
  assert.equal(queue[0].exitReason, 'repeated_faults');
  assert.equal(queue[0].saveOutcome, 'still_deciding');
});

test('8 draft not-set name omitted, variant case honoured, placeholder id null', () => {
  const draft = Q.buildRecontactDraft({ customerId: 'c1', customerName: 'not set' }, { whatChanged: 'not set', variant: 'URDU' });
  assert.equal(draft.variant, 'urdu');
  assert.ok(!draft.text.includes('not set'));
  assert.equal(Q.buildRecontactDraft({ customerId: 'N/A', customerName: 'Ali' }, {}), null);
});

test('9 send log forge cleaned and exact duplicate not double-appended', () => {
  let log = Q.logWinbackSend([], { customerId: 'c1', sentAt: 'garbage', variant: 'URDU', channel: 'not set' });
  log = Q.logWinbackSend(log, { customerId: 'c1', sentAt: 'garbage', variant: 'URDU', channel: 'not set' });
  assert.equal(log.length, 1);
  assert.equal(log[0].sentAt, '');
  assert.equal(log[0].variant, 'urdu');
  assert.equal(log[0].channel, 'whatsapp');
  assert.equal(Q.logWinbackSend([], { customerId: 'N/A', sentAt: '2026-11-04T10:00' }).length, 0);
  assert.equal(Q.findWinbackSends(log, 'c\u200b1').length, 1);
});

test('10 outcome not-set note refused, numeric id canonical', () => {
  assert.equal(O.recordWinbackOutcome([], { ...wo, note: 'not set' }).length, 0);
  assert.equal(O.recordWinbackOutcome([], { ...wo, id: 7 })[0].id, '7');
  assert.equal(O.findWinbackOutcome([{ ...wo, id: 7 }], '7').customer, 'Ahmed Raza');
});

test('11 outcome note bidi/newline cleaning', () => {
  const list = O.recordWinbackOutcome([], { ...wo, note: 'Called\u200b twice.\nNo reply.' });
  assert.equal(list[0].note, 'Called twice. No reply.');
  const noted = O.addWinbackOutcomeNote([wo], 'WO-1', '2026-11-11', 'Tried\u202E again.\nEvening.');
  assert.equal(noted[0].followups[0].note, 'Tried again. Evening.');
});

test('12 outcome year 0000 date refused', () => {
  assert.equal(O.validWinbackOutcomeDate('0000-01-01'), false);
  assert.equal(O.recordWinbackOutcome([], { ...wo, attemptDate: '0000-01-01' }).length, 0);
});

test('13 outcome duplicate attempt same customer+date+outcome one record', () => {
  assert.equal(O.normalizeWinbackOutcomeList([wo, { ...wo, id: 'WO-2', note: 'Again.' }]).length, 1);
  assert.equal(O.recordWinbackOutcome([wo], { ...wo, id: 'WO-2', note: 'Again.' }).length, 1);
});
