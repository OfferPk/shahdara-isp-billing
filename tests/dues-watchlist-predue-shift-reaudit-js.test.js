import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeOverdueWatchlistList, watchlistActive,
  recordOverdueWatchlistEntry,
} from '../overdue-watchlist.js';
import {
  buildPreDueReminderQueue, buildPreDueReminderDraft,
  reminderSentAt, preDueReminderHtml, preDueReminderCsv,
} from '../pre-due-reminders.js';
import { normalizeShiftRule } from '../due-date-shift.js';

// Pattern-fake data only. Re-audit batch: probe on the original
// modules failed 0/20, after the batch 20/20.
const base = { id: 'OW-1', customer: 'Ahmed Raza', amountOverdueCents: 500000, reason: 'Two months', reviewDate: '2026-11-10', owner: 'Saad' };
const bill = (id, x = {}) => ({ customerId: id, customerName: 'Ahmed', dueDate: '2026-11-05', balanceDue: 500, billMonth: '2026-11', ...x });
const queue = (bills) => buildPreDueReminderQueue({ today: '2026-11-03', windowDays: 3, bills });
const rule = (x = {}) => ({ id: 'R-1', direction: 'forward', closedWeekdays: [0], holidays: [], effectiveDate: '2026-01-01', ...x });

test('1 watchlist voided/settled status and 1/on flags are not active', () => {
  const list = [
    { ...base, status: 'voided' },
    { ...base, id: 'OW-2', customer: 'Bilal', status: 'settled' },
    { ...base, id: 'OW-3', customer: 'Sara', archived: '1' },
    { ...base, id: 'OW-4', customer: 'Omar', deleted: 'on' },
  ];
  assert.equal(watchlistActive(list).length, 0);
});

test('2 watchlist lakh, Arabic and fullwidth money separators parse', () => {
  const cents = (amountOverdue) => recordOverdueWatchlistEntry([], { ...base, amountOverdueCents: undefined, amountOverdue })[0].amountOverdueCents;
  assert.equal(cents('1,00,000'), 10000000);
  assert.equal(cents('١٬٥٠٠'), 150000);
  assert.equal(cents('1，500'), 150000);
});

test('3 watchlist tbd placeholder customer refused, reason falls back', () => {
  assert.equal(recordOverdueWatchlistEntry([], { ...base, customer: 'TBD' }), null);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, reason: 'tbd' })[0].reason, 'No reason noted.');
});

test('4 watchlist NFC variant duplicate customer refused', () => {
  const first = { ...base, customer: 'Cafe\u0301 Raza' };
  assert.equal(recordOverdueWatchlistEntry([first], { ...base, id: 'OW-2', customer: 'Café Raza' }), null);
});

test('5 watchlist reserved ids refused', () => {
  assert.equal(recordOverdueWatchlistEntry([], { ...base, id: '__proto__' }), null);
  assert.equal(recordOverdueWatchlistEntry([], { ...base, id: 'constructor' }), null);
});

test('6 watchlist throwing getter entry skipped, list survives', () => {
  const bad = { ...base, id: 'OW-9', customer: 'Bilal' };
  Object.defineProperty(bad, 'amountOverdueCents', { get() { throw new Error('x'); } });
  assert.equal(normalizeOverdueWatchlistList([base, bad]).length, 1);
});

test('7 watchlist forged cents field falls back to plain amount', () => {
  const list = recordOverdueWatchlistEntry([], { ...base, amountOverdueCents: true, amountOverdue: 1500 });
  assert.equal(list[0].amountOverdueCents, 150000);
});

test('8 pre-due voided/reversed/on-archived bills excluded', () => {
  const q = queue([bill('c1', { status: 'voided' }), bill('c2', { status: 'reversed' }), bill('c3', { archived: 'on' }), bill('c4')]);
  assert.deepEqual(q.rows.map((r) => r.customerId), ['c4']);
});

test('9 pre-due customerId case and leading-zero variants share one row', () => {
  const a = queue([bill('C1'), bill('c1', { billMonth: '2026-10' })]);
  assert.equal(a.rows.length, 1);
  assert.equal(a.rows[0].amount, 1000);
  const b = queue([bill('001'), bill('1', { billMonth: '2026-10' })]);
  assert.equal(b.rows.length, 1);
  assert.equal(b.rows[0].amount, 1000);
});

test('10 pre-due lakh and Arabic-separator balances included', () => {
  const q = queue([bill('c1', { balanceDue: '1,00,000' }), bill('c2', { balanceDue: '١٬٥٠٠' })]);
  assert.equal(q.rows.length, 2);
  assert.equal(q.totalAmount, 101500);
});

test('11 pre-due draft urdu-script and Urdu variant names', () => {
  const row = { customerName: 'Ahmed', amount: 500, dueDate: '2026-11-05' };
  assert.equal(buildPreDueReminderDraft(row, 'urdu-script').variant, 'urdu');
  assert.equal(buildPreDueReminderDraft(row, 'اردو').variant, 'urdu');
});

test('12 pre-due draft never shows a negative bill amount', () => {
  const draft = buildPreDueReminderDraft({ customerName: 'Ahmed', amount: -500, dueDate: '2026-11-05' });
  assert.equal(draft.text.includes('-500'), false);
});

test('13 pre-due CSV forged amount formula guarded', () => {
  const csv = preDueReminderCsv({ valid: true, rows: [{ customerName: 'Ahmed', mohalla: '', amount: '=2+5', dueDate: '2026-11-05', daysLeft: 2, billCount: 1, customerId: 'c1' }] });
  assert.ok(csv.includes("'=2+5"));
});

test('14 pre-due HTML forged daysLeft escaped', () => {
  const html = preDueReminderHtml({ valid: true, rows: [{ customerName: 'Ahmed', mohalla: '', amount: 500, dueDate: '2026-11-05', daysLeft: '<script>x</script>', billCount: 1, customerId: 'c1' }] });
  assert.equal(html.includes('<script>'), false);
});

test('15 pre-due sentAt latest compares instants across timezones', () => {
  const log = [
    { customerId: 'c1', sentAt: '2026-11-03T10:00+05:00', channel: 'whatsapp' },
    { customerId: 'c1', sentAt: '2026-11-03T06:00Z', channel: 'sms' },
  ];
  assert.equal(reminderSentAt(log, 'c1'), '2026-11-03T06:00Z');
});

test('16 shift voided rule and on flag refused', () => {
  assert.equal(normalizeShiftRule(rule({ status: 'voided' })), null);
  assert.equal(normalizeShiftRule(rule({ archived: 'on' })), null);
});

test('17 shift Urdu weekday names and dotted abbreviations', () => {
  assert.deepEqual(normalizeShiftRule(rule({ closedWeekdays: ['اتوار', 'جمعہ', 'sat.'] })).closedWeekdays, [0, 5, 6]);
});

test('18 shift stored string form for weekdays', () => {
  const clean = normalizeShiftRule(rule({ closedWeekdays: '0,6', holidays: ['2026-12-25'] }));
  assert.deepEqual(clean.closedWeekdays, [0, 6]);
  assert.deepEqual(clean.holidays, ['2026-12-25']);
});

test('19 shift next-day and previous-day direction aliases', () => {
  assert.equal(normalizeShiftRule(rule({ direction: 'next day' })).direction, 'forward');
  assert.equal(normalizeShiftRule(rule({ direction: 'previous day' })).direction, 'back');
});

test('20 shift tbd placeholder name and note dropped', () => {
  const clean = normalizeShiftRule(rule({ name: 'tbd', note: '--' }));
  assert.equal(clean.name, '');
  assert.equal(clean.note, '');
  assert.equal(clean.id, 'R-1');
});
