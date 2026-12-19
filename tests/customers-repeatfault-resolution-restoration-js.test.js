// Customers list JS batch (slot-customers-js-next22): repeat-fault-flag,
// resolution-confirmation and restoration-time guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validRepeatFaultDate,
  normalizeRepeatFaultSettings,
  normalizeRepeatFaultTicket,
  buildRepeatFaultFlags,
  repeatFaultSummary,
  repeatFaultHtml,
  repeatFaultCsv,
} from '../repeat-fault-flag.js';
import {
  validResolutionDate,
  addResolutionDays,
  normalizeReopenWindowDays,
  normalizeConfirmationTicket,
  normalizeConfirmationTicketList,
  resolvedConfirmationTickets,
  resolutionDateFor,
  reopenDecision,
  reopenResolvedTicket,
  normalizeFollowUpLinkList,
  followUpLinksFor,
  buildConfirmationDraft,
  buildConfirmationRows,
  confirmationSummary,
  confirmationSummaryText,
  confirmationHtml,
  confirmationCsv,
} from '../resolution-confirmation.js';
import {
  validRestorationTimeDate,
  validRestorationTimeDatetime,
  normalizeRestorationTimeList,
  recordRestorationTime,
  removeRestorationTime,
  findRestorationTime,
  ticketsWithoutRestorationTime,
  restorationTimeCsv,
} from '../restoration-time.js';

const T = (o = {}) => ({
  id: 'T1', customerId: 'C1', customerName: 'Ahmed', mohalla: 'Bani',
  category: 'no_connection', reportedDate: '2026-11-01', ...o,
});
const RT = (o = {}) => ({
  id: 'RT-1', ticketRef: 'TKT-101', reportedAt: '2026-11-01T09:00',
  restoredAt: '2026-11-01T12:20', restoredBy: 'Saad', note: 'Splice repaired.', ...o,
});

test('1 repeat-fault: Urdu-digit dates land in the window, year 0000 rejected', () => {
  assert.equal(validRepeatFaultDate('۲۰۲۶-۱۱-۰۱'), '2026-11-01');
  assert.equal(validRepeatFaultDate('0000-01-01'), null);
  const flags = buildRepeatFaultFlags(
    [T(), T({ id: 'T2', reportedDate: '۲۰۲۶-۱۱-۰۲' }), T({ id: 'T3', reportedDate: '2026-11-03' })],
    { today: '۲۰۲۶-۱۱-۱۰' },
  );
  assert.equal(flags.length, 1);
});

test('2 repeat-fault: category separator/case variants fold to one category', () => {
  const flags = buildRepeatFaultFlags([
    T({ category: 'No Connection' }),
    T({ id: 'T2', category: 'no-connection', reportedDate: '2026-11-02' }),
    T({ id: 'T3', category: ' NO_CONNECTION ', reportedDate: '2026-11-03' }),
  ], { today: '2026-11-10' });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].category, 'no_connection');
});

test('3 repeat-fault: customer id aliases merge, numeric id canonicalises', () => {
  const flags = buildRepeatFaultFlags([
    T({ customerId: ' c1 ' }),
    T({ id: 'T2', customerId: 'C1', reportedDate: '2026-11-02' }),
    T({ id: 'T3', customerId: 'C-1', reportedDate: '2026-11-03' }),
  ], { today: '2026-11-10' });
  assert.equal(flags.length, 1);
  assert.equal(normalizeRepeatFaultTicket(T({ customerId: 123 })).customerId, '123');
});

test('4 repeat-fault: placeholder customer id dropped, real name/mohalla win', () => {
  const flags = buildRepeatFaultFlags([
    T({ customerId: 'N/A' }),
    T({ id: 'T2', customerId: '-', reportedDate: '2026-11-02' }),
    T({ id: 'T3', customerId: 'n/a', reportedDate: '2026-11-03' }),
    T({ id: 'T4', customerName: 'N/A', mohalla: '-' }),
    T({ id: 'T5', reportedDate: '2026-11-02' }),
    T({ id: 'T6', reportedDate: '2026-11-03' }),
  ], { today: '2026-11-10' });
  assert.equal(flags.length, 1);
  assert.equal(flags[0].customerName, 'Ahmed');
  assert.equal(flags[0].mohalla, 'Bani');
});

test('5 repeat-fault: duplicate ticket id counts once, deleted/archived never flag', () => {
  assert.equal(buildRepeatFaultFlags(
    [T(), T({ id: ' t1 ', reportedDate: '2026-11-02' }), T({ id: 'T2', reportedDate: '2026-11-03' })],
    { today: '2026-11-10' },
  ).length, 0);
  assert.equal(buildRepeatFaultFlags([
    T(),
    T({ id: 'T2', reportedDate: '2026-11-02', deleted: 'yes' }),
    T({ id: 'T3', reportedDate: '2026-11-03', archived: true }),
  ], { today: '2026-11-10' }).length, 0);
});

test('6 repeat-fault: settings fold Urdu digits, boolean junk falls back whole', () => {
  assert.deepEqual(normalizeRepeatFaultSettings({ threshold: '۲', windowDays: '۳۰' }), { threshold: 2, windowDays: 30 });
  assert.deepEqual(normalizeRepeatFaultSettings({ threshold: true, windowDays: 30 }), { threshold: 3, windowDays: 60 });
});

test('7 repeat-fault: CSV formula/CR guard, damaged flags never crash exports', () => {
  const flags = buildRepeatFaultFlags([
    T({ customerName: '=cmd', mohalla: 'a\rb' }),
    T({ id: 'T2', customerName: '=cmd', mohalla: 'a\rb', reportedDate: '2026-11-02' }),
    T({ id: 'T3', customerName: '=cmd', mohalla: 'a\rb', reportedDate: '2026-11-03' }),
  ], { today: '2026-11-10' });
  const csv = repeatFaultCsv(flags);
  assert.ok(csv.includes("'=cmd"));
  assert.equal(csv.includes('\r'), false);
  assert.equal(csv.split('\n').length, 2);
  const damaged = [null, { customerId: 'C9', count: 'x', tickets: null, ticketIds: null, category: 'nope' }, 'junk'];
  assert.equal(typeof repeatFaultHtml(damaged), 'string');
  assert.equal(typeof repeatFaultCsv(damaged), 'string');
  assert.equal(repeatFaultSummary(damaged).flags, 1);
});

test('8 resolution: status/category spellings canonicalise, resolved never reads open', () => {
  const kept = normalizeConfirmationTicket(T({ status: ' Resolved ', category: 'No-Connection' }));
  assert.equal(kept.status, 'resolved');
  assert.equal(kept.category, 'no_connection');
  assert.equal(resolvedConfirmationTickets([T({ status: 'RESOLVED' }), T({ id: 'T2', status: 'in-progress' })]).length, 1);
  assert.equal(normalizeConfirmationTicket(T({ status: 'in progress' })).status, 'in_progress');
});

test('9 resolution: Urdu-digit dates/window fold, year 0000 and absurd window rejected', () => {
  assert.equal(validResolutionDate('۲۰۲۶-۱۱-۰۵'), '2026-11-05');
  assert.equal(validResolutionDate('0000-01-01'), null);
  assert.equal(normalizeReopenWindowDays('۷'), 7);
  assert.equal(normalizeReopenWindowDays(99999), 7);
  const decision = reopenDecision(
    T({ status: 'resolved' }),
    [{ ticketId: 'T1', resolvedDate: '۲۰۲۶-۱۱-۰۵' }],
    '۲۰۲۶-۱۱-۱۰', '۷',
  );
  assert.equal(decision.eligible, true);
});

test('10 resolution: ticket id alias/numeric matches across records, reopen and links', () => {
  assert.equal(resolutionDateFor([{ ticketId: 123, resolvedDate: '2026-11-05' }], ' 123 '), '2026-11-05');
  const reopened = reopenResolvedTicket(
    [T({ id: 'T-1', status: 'resolved' })], 't 1', '2026-11-10', 7,
    [{ ticketId: 't1', resolvedDate: '2026-11-05' }],
  );
  assert.equal(reopened[0].status, 'open');
  assert.equal(followUpLinksFor([{ oldTicketId: 'T-1', newTicketId: 'T9' }], 't 1').length, 1);
});

test('11 resolution: duplicate ticket rows collapse, self/placeholder links dropped', () => {
  assert.equal(normalizeConfirmationTicketList([
    T({ status: 'resolved' }),
    T({ id: ' t1 ', status: 'resolved', note: 'other' }),
  ]).length, 1);
  assert.equal(normalizeFollowUpLinkList([
    { oldTicketId: 'T1', newTicketId: 't-1' },
    { oldTicketId: 'N/A', newTicketId: 'T9' },
    { oldTicketId: 'T1', newTicketId: '-' },
  ]).length, 0);
});

test('12 resolution: future resolution date is unknown, add-days overflow is null', () => {
  const decision = reopenDecision(
    T({ status: 'resolved' }),
    [{ ticketId: 'T1', resolvedDate: '2026-11-20' }],
    '2026-11-10', 7,
  );
  assert.equal(decision.eligible, 'unknown');
  assert.equal(addResolutionDays('2026-11-05', 999999999), null);
});

test('13 resolution: draft placeholders never pose as name/note/contact, variant folds', () => {
  const draft = buildConfirmationDraft(
    T({ status: 'resolved', customerName: 'N/A', note: '-' }),
    [{ ticketId: 'T1', resolvedDate: '2026-11-05' }],
    'URDU', { windowDays: 7, supportContact: 'N/A' },
  );
  assert.equal(draft.variant, 'urdu');
  assert.equal(draft.text.includes('N/A'), false);
  assert.ok(draft.text.includes('not recorded'));
  assert.equal(draft.text.includes('رابطہ'), false);
});

test('14 resolution: damaged rows never crash exports, CSV formula guarded', () => {
  const rows = buildConfirmationRows(
    [T({ status: 'resolved', customerName: '=cmd' })],
    [{ ticketId: 'T1', resolvedDate: '2026-11-05' }],
    '2026-11-10', 7,
  );
  assert.ok(confirmationCsv(rows).includes("'=cmd"));
  const damaged = [
    null,
    { ticket: null, decision: null, draft: null },
    { ticket: { id: 'T9', customerName: 'X', category: 'nope' }, decision: { eligible: true, daysSinceResolved: 'x' } },
  ];
  assert.equal(typeof confirmationHtml(damaged), 'string');
  assert.equal(typeof confirmationCsv(damaged), 'string');
  assert.equal(confirmationSummary(damaged).resolved, 1);
  assert.equal(
    confirmationSummaryText({ resolved: 'x', withinWindow: NaN, windowPassed: null, unknownWindow: undefined }).includes('NaN'),
    false,
  );
});

test('15 restoration: Urdu-digit datetime folds, year 0000 rejected, :00/space canonical', () => {
  assert.equal(validRestorationTimeDatetime('۲۰۲۶-۱۱-۰۱T۰۹:۰۰'), true);
  assert.equal(validRestorationTimeDate('0000-02-29'), false);
  const list = normalizeRestorationTimeList([RT({
    reportedAt: '2026-11-01 09:00:00',
    restoredAt: '۲۰۲۶-۱۱-۰۱T۱۲:۲۰',
  })]);
  assert.equal(list[0].reportedAt, '2026-11-01T09:00');
  assert.equal(list[0].restoredAt, '2026-11-01T12:20');
});

test('16 restoration: placeholder ref dropped, numeric id/ref canonicalise', () => {
  assert.equal(normalizeRestorationTimeList([RT({ ticketRef: 'N/A' })]).length, 0);
  const list = normalizeRestorationTimeList([RT({ id: 7, ticketRef: 101 })]);
  assert.equal(list[0].id, '7');
  assert.equal(list[0].ticketRef, '101');
});

test('17 restoration: id/ticket aliases find, remove and refuse a second record', () => {
  const list = normalizeRestorationTimeList([RT()]);
  assert.equal(findRestorationTime(list, ' rt 1 ').id, 'RT-1');
  assert.equal(removeRestorationTime(list, 'rt-1').length, 0);
  assert.equal(recordRestorationTime(list, RT({ id: 'RT-2', ticketRef: 'tkt 101' })).length, 1);
  assert.deepEqual(ticketsWithoutRestorationTime(['tkt 101', 'TKT-103'], list), ['TKT-103']);
});

test('18 restoration: duplicate and placeholder follow-ups collapse/drop', () => {
  const list = normalizeRestorationTimeList([RT({
    followups: [
      { date: '2026-11-02', note: 'Checked.' },
      { date: '۲۰۲۶-۱۱-۰۲', note: ' checked. ' },
      { date: '2026-11-03', note: 'N/A' },
    ],
  })]);
  assert.equal(list[0].followups.length, 1);
});

test('19 restoration: CSV quoted formula cells are guarded', () => {
  const csv = restorationTimeCsv([RT({ ticketRef: '=cmd', restoredBy: '+Saad', note: '@note' })]);
  assert.ok(csv.includes('"\'=cmd"'));
  assert.ok(csv.includes('"\'+Saad"'));
  assert.ok(csv.includes('"\'@note"'));
});

test('20 restoration: exception list drops placeholders, numeric ref is covered', () => {
  const list = normalizeRestorationTimeList([RT({ ticketRef: '101' })]);
  assert.deepEqual(
    ticketsWithoutRestorationTime(['N/A', '-', 101, { id: 'TKT-105' }, null], list),
    ['TKT-105'],
  );
});
