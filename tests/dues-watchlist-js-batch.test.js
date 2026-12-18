import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validWatchlistDate, normalizeOverdueWatchlistList, watchlistActive,
  findOverdueWatchlistEntry, recordOverdueWatchlistEntry,
  removeOverdueWatchlistEntry, watchlistOverdueReviews,
  overdueWatchlistEntryText, overdueWatchlistCsv,
} from '../overdue-watchlist.js';
import {
  normalizePreDueWindowDays, addPreDueDays, buildPreDueReminderQueue,
  logReminderSent, reminderSentAt, preDueReminderHtml, preDueReminderCsv,
} from '../pre-due-reminders.js';
import {
  validShiftDate, normalizeShiftRule, normalizeShiftRuleList,
  findShiftRule, shiftRuleCsv,
} from '../due-date-shift.js';

// Pattern-fake data only. 20 verified fixes: probe on the original
// modules failed 0/20, after the batch 20/20.
const base = { id: 'OW-1', customer: 'Ahmed Raza', amountOverdueCents: 500000, reason: 'Two months', reviewDate: '2026-11-10', owner: 'Saad' };

test('1 watchlist numeric id records and finds', () => {
  const list = recordOverdueWatchlistEntry([], { ...base, id: 101 });
  assert.equal(list[0].id, '101');
  assert.equal(findOverdueWatchlistEntry(list, 101).customer, 'Ahmed Raza');
});

test('2 watchlist duplicate id case/ZWSP/Urdu-digit variant kept once', () => {
  const list = normalizeOverdueWatchlistList([base, { ...base, id: 'ow-\u200b1', customer: 'Bilal' }, { ...base, id: 'OW-١', customer: 'Sara' }]);
  assert.equal(list.length, 1);
});

test('3 watchlist duplicate active customer ZWSP/spacing variant refused', () => {
  assert.equal(recordOverdueWatchlistEntry([base], { ...base, id: 'OW-2', customer: 'ahmed\u200b  raza' }), null);
});

test('4 watchlist year 0000 and bad time refused, valid datetime date kept', () => {
  assert.equal(validWatchlistDate('0000-01-01'), false);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, reviewDate: '2026-11-10T25:00' }), null);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, reviewDate: '2026-11-10T09:30' })[0].reviewDate, '2026-11-10');
});

test('5 watchlist amount guards: fractional cent refused, grouped/fullwidth kept, bool refused', () => {
  assert.equal(recordOverdueWatchlistEntry([], { ...base, amountOverdueCents: undefined, amountOverdue: 10.999 }), null);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, amountOverdueCents: undefined, amountOverdue: '1,500' })[0].amountOverdueCents, 150000);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, amountOverdueCents: undefined, amountOverdue: '１５００' })[0].amountOverdueCents, 150000);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, amountOverdueCents: true }), null);
});

test('6 watchlist placeholder customer refused, placeholder reason/owner fall back', () => {
  assert.equal(recordOverdueWatchlistEntry([], { ...base, customer: 'N/A' }), null);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, customer: '\u200b' }), null);
  const list = recordOverdueWatchlistEntry([], { ...base, reason: '—', owner: 'unknown' });
  assert.equal(list[0].reason, 'No reason noted.');
  assert.equal(list[0].owner, 'No owner noted.');
});

test('7 watchlist deleted/opt-out/archived entries are not active', () => {
  const list = [
    { ...base, status: 'deleted' },
    { ...base, id: 'OW-2', customer: 'Bilal', optOut: true },
    { ...base, id: 'OW-3', customer: 'Sara', archived: true },
  ];
  assert.equal(watchlistActive(list).length, 0);
});

test('8 watchlist newline/bidi forge collapsed, CSV carries no CR', () => {
  const list = recordOverdueWatchlistEntry([], { ...base, customer: 'Ahmed\nFake\u202eRow', reason: 'late\rpaid' });
  assert.equal(list[0].customer, 'Ahmed FakeRow');
  assert.equal(overdueWatchlistCsv(list).includes('\r'), false);
  assert.equal(overdueWatchlistEntryText(list[0]).includes('\n'), false);
});

test('9 watchlist Urdu-digit as-of and removal date fold to ASCII', () => {
  assert.equal(watchlistOverdueReviews([base], '۲۰۲۶-۱۱-۱۰').length, 0);
  assert.equal(removeOverdueWatchlistEntry([base], 'OW-1', '۲۰۲۶-۱۱-۱۵')[0].removedDate, '2026-11-15');
});

test('10 pre-due Urdu-digit today and datetime due date, bad time excluded', () => {
  const q = buildPreDueReminderQueue({
    today: '۲۰۲۶-۱۱-۰۳', windowDays: 3,
    bills: [
      { customerId: 'c1', customerName: 'Ahmed', dueDate: '2026-11-05T09:00', balanceDue: 1500, billMonth: '2026-11' },
      { customerId: 'c2', customerName: 'Bilal', dueDate: '2026-11-05T99:00', balanceDue: 900, billMonth: '2026-11' },
    ],
  });
  assert.equal(q.valid, true);
  assert.equal(q.rows.length, 1);
  assert.equal(q.rows[0].dueDate, '2026-11-05');
});

test('11 pre-due numeric customer id and exact duplicate bill counted once', () => {
  const bill = { customerId: 42, customerName: 'Ahmed', dueDate: '2026-11-05', balanceDue: 1500, billMonth: '2026-11' };
  const q = buildPreDueReminderQueue({ today: '2026-11-03', windowDays: 3, bills: [bill, { ...bill }] });
  assert.equal(q.rows.length, 1);
  assert.equal(q.rows[0].customerId, '42');
  assert.equal(q.rows[0].amount, 1500);
  assert.equal(q.rows[0].billCount, 1);
});

test('12 pre-due balance guards: bool/hex/fractional-cent out, Urdu/grouped in', () => {
  const mk = (id, bal) => ({ customerId: id, customerName: id, dueDate: '2026-11-05', balanceDue: bal, billMonth: '2026-11' });
  const q = buildPreDueReminderQueue({
    today: '2026-11-03', windowDays: 3,
    bills: [mk('c-bool', true), mk('c-hex', '0x10'), mk('c-urdu', '۱۵۰۰'), mk('c-group', '1,500'), mk('c-frac', 100.999)],
  });
  assert.deepEqual(q.rows.map((r) => r.customerId).sort(), ['c-group', 'c-urdu']);
  assert.equal(q.totalAmount, 3000);
});

test('13 pre-due cancelled/opt-out/archived bills excluded', () => {
  const mk = (id, x) => ({ customerId: id, customerName: id, dueDate: '2026-11-05', balanceDue: 500, billMonth: '2026-11', ...x });
  const q = buildPreDueReminderQueue({
    today: '2026-11-03', windowDays: 3,
    bills: [mk('c1', { status: 'cancelled' }), mk('c2', { optOut: true }), mk('c3', { archived: true }), mk('c4', {})],
  });
  assert.deepEqual(q.rows.map((r) => r.customerId), ['c4']);
});

test('14 pre-due CSV formula and CR guard', () => {
  const q = buildPreDueReminderQueue({
    today: '2026-11-03', windowDays: 3,
    bills: [{ customerId: 'c1', customerName: '=2+5', mohalla: 'Bani\rFake', dueDate: '2026-11-05', balanceDue: 500, billMonth: '2026-11' }],
  });
  const csv = preDueReminderCsv(q);
  assert.ok(csv.includes("'=2+5"));
  assert.equal(csv.includes('\r'), false);
});

test('15 pre-due window Urdu digit, bool fallback, huge clamp, add-days guard', () => {
  assert.equal(normalizePreDueWindowDays('۷'), 7);
  assert.equal(normalizePreDueWindowDays(true), 3);
  assert.ok(normalizePreDueWindowDays(99999) <= 366);
  assert.equal(addPreDueDays('2026-11-03', NaN), null);
  assert.equal(addPreDueDays('2026-11-03', 1.5), null);
});

test('16 pre-due send log: garbage time refused, latest by time, numeric id, channel forge', () => {
  let log = logReminderSent([], { customerId: 42, sentAt: 'hello', channel: 'whatsapp' });
  assert.equal(log.length, 0);
  log = logReminderSent(log, { customerId: 42, sentAt: '2026-11-03T10:00:00.000Z', channel: 'whats\napp' });
  assert.equal(log[0].customerId, '42');
  assert.equal(log[0].channel.includes('\n'), false);
  log = [...log, { customerId: '42', sentAt: '2026-11-02T09:00:00.000Z', channel: 'sms' }];
  assert.equal(reminderSentAt(log, 42), '2026-11-03T10:00:00.000Z');
});

test('17 shift numeric rule id, duplicate variant once, find by variant', () => {
  const rule = { id: 7, direction: 'forward', closedWeekdays: [0], holidays: [], effectiveDate: '2026-01-01' };
  const list = normalizeShiftRuleList([rule, { ...rule, id: '٧' }, { ...rule, id: ' 7 ' }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, '7');
  assert.equal(findShiftRule(list, '٧').id, '7');
});

test('18 shift direction alias and weekday names/fullwidth', () => {
  const rule = normalizeShiftRule({ id: 'R-1', direction: 'backward', closedWeekdays: ['Sunday', '６', 'sat'], holidays: [], effectiveDate: '2026-01-01' });
  assert.equal(rule.direction, 'back');
  assert.deepEqual(rule.closedWeekdays, [0, 6]);
});

test('19 shift deleted/archived rule refused, year 0000 refused', () => {
  assert.equal(normalizeShiftRule({ id: 'R-1', direction: 'forward', closedWeekdays: [0], effectiveDate: '2026-01-01', status: 'deleted' }), null);
  assert.equal(validShiftDate('0000-01-01'), null);
  assert.equal(normalizeShiftRuleList([{ id: 'R-2', direction: 'forward', closedWeekdays: [0], effectiveDate: '2026-01-01', archived: true }]).length, 0);
});

test('20 shift forge collapsed and CSV no CR; malformed pre-due queue HTML does not crash', () => {
  const rule = normalizeShiftRule({ id: 'R-1', name: 'Shop\nFake\u202e', direction: 'forward', closedWeekdays: [0], effectiveDate: '2026-01-01', note: 'x\ry' });
  assert.equal(rule.name, 'Shop Fake');
  assert.equal(shiftRuleCsv([rule]).includes('\r'), false);
  assert.equal(typeof preDueReminderHtml({ valid: true }), 'string');
});
