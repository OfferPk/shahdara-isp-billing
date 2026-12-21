// Dues overdue group re-audit pin: overdue-watchlist + pre-due-reminders
// + add-payment-dues-buttons (16 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOverdueWatchlistList, findOverdueWatchlistEntry,
  removeOverdueWatchlistEntry, watchlistTotalOverdueCents, overdueWatchlistCsv,
} from '../overdue-watchlist.js';
import {
  buildPreDueReminderQueue, buildPreDueReminderDraft, logReminderSent,
  reminderSentAt, addPreDueDays, preDueReminderHtml,
} from '../pre-due-reminders.js';
import { addPaymentDuesFigures } from '../add-payment-dues-buttons.js';

const entry = (o = {}) => ({ id: 'W1', customer: 'Dummy Customer', amountOverdue: 1500, reason: 'Dummy reason', reviewDate: '2026-12-25', owner: 'Dummy Owner', ...o });
const bill = (o = {}) => ({ id: 'B1', customerId: 'C1', customerName: 'Dummy Customer', mohalla: 'Dummy Mohalla', balanceDue: 1500, dueDate: '2026-12-22', billMonth: '2026-12', ...o });
const queue = (bills) => buildPreDueReminderQueue({ today: '2026-12-21', windowDays: 3, bills });

test('1 watchlist punctuated/Urdu placeholder refused or fallback', () => {
  assert.equal(normalizeOverdueWatchlistList([entry({ customer: 'unknown.' })]).length, 0);
  assert.equal(normalizeOverdueWatchlistList([entry({ id: 'نامعلوم۔' })]).length, 0);
  assert.equal(normalizeOverdueWatchlistList([entry({ reason: 'نامعلوم۔' })])[0].reason, 'No reason noted.');
  assert.equal(normalizeOverdueWatchlistList([entry({ owner: 'unknown.' })])[0].owner, 'No owner noted.');
});
test('2 watchlist canonical id/customer duplicate, find, remove', () => {
  assert.equal(normalizeOverdueWatchlistList([entry({ id: '007' }), entry({ id: '7', customer: 'Other Dummy' })]).length, 1);
  assert.equal(normalizeOverdueWatchlistList([entry({ customer: 'احمد' }), entry({ id: 'W2', customer: 'احمـد' })]).length, 1);
  assert.ok(findOverdueWatchlistEntry([entry({ id: 'AB-1' })], 'ab-1.'));
  assert.equal(removeOverdueWatchlistEntry([entry({ id: '007' })], '7', '2026-12-26')[0].removedDate, '2026-12-26');
});
test('3 watchlist slash date canonical, bad offset refused', () => {
  assert.equal(normalizeOverdueWatchlistList([entry({ reviewDate: '2026/12/25' })])[0].reviewDate, '2026-12-25');
  assert.equal(normalizeOverdueWatchlistList([entry({ reviewDate: '2026-12-25T10:00:00+99:99' })]).length, 0);
});
test('4 watchlist gone aliases stay gone', () => {
  assert.equal(normalizeOverdueWatchlistList([entry({ deleted: 'yes.' })]).length, 0);
  assert.equal(normalizeOverdueWatchlistList([entry({ status: 'deleted.' })]).length, 0);
  assert.equal(normalizeOverdueWatchlistList([entry({ archived: 'ہاں' })]).length, 0);
});
test('5 watchlist lakh-space amount and total cap', () => {
  assert.equal(normalizeOverdueWatchlistList([entry({ amountOverdue: '1 00 000' })])[0].amountOverdueCents, 10000000);
  const total = watchlistTotalOverdueCents([
    entry({ amountOverdueCents: Number.MAX_SAFE_INTEGER }),
    entry({ id: 'W2', customer: 'Other Dummy', amountOverdueCents: Number.MAX_SAFE_INTEGER }),
  ]);
  assert.ok(Number.isSafeInteger(total));
});
test('6 watchlist csv fullwidth formula guard and getter list survives', () => {
  assert.ok(overdueWatchlistCsv([entry({ customer: '＝2+2' })]).includes("'＝2+2"));
  const bad = [];
  Object.defineProperty(bad, '0', { get() { throw new Error('x'); } });
  bad.length = 1;
  assert.ok(Array.isArray(normalizeOverdueWatchlistList(bad)));
});
test('7 predue NFC tatweel SHY cleaning', () => {
  const q = queue([bill({ customerName: 'احمـد\u00ad Dummy', mohalla: 'Cafe\u0301 Mohalla' })]);
  assert.equal(q.rows[0].customerName, 'احمد Dummy');
  assert.equal(q.rows[0].mohalla, 'Café Mohalla');
});
test('8 predue punctuated placeholder and slash due date', () => {
  assert.equal(queue([bill({ customerId: 'unknown.' })]).rows.length, 0);
  assert.equal(queue([bill({ customerName: 'unknown.', dueDate: '2026/12/22' })]).rows[0].customerName, '—');
  assert.equal(queue([bill({ dueDate: '2026/12/22' })]).rows[0].dueDate, '2026-12-22');
});
test('9 predue bad offset refused and year overflow null', () => {
  assert.equal(queue([bill({ dueDate: '2026-12-22T10:00:00+99:99' })]).rows.length, 0);
  assert.equal(addPreDueDays('9999-12-31', 1), null);
  assert.equal(addPreDueDays('2026-12-21', 999999), null);
});
test('10 predue lakh-space balance and canonical duplicate bill', () => {
  assert.equal(queue([bill({ balanceDue: '1 00 000' })]).rows[0].amount, 100000);
  assert.equal(queue([bill({ customerId: 'Aـ1' }), bill({ customerId: 'A1' })]).counts.includedBills, 1);
});
test('11 predue send-log leading-zero duplicate and channel placeholder', () => {
  let log = logReminderSent([], { customerId: '007', sentAt: '2026-12-21T10:00:00Z', channel: 'unknown.' });
  log = logReminderSent(log, { customerId: '7', sentAt: '2026-12-21T10:00:00Z', channel: 'whatsapp' });
  assert.equal(log.length, 1);
  assert.equal(log[0].channel, 'whatsapp');
  assert.equal(reminderSentAt(log, '7'), '2026-12-21T10:00:00Z');
});
test('12 predue draft variant alias and getter row html survives', () => {
  const row = { customerName: 'Dummy', amount: 1500, dueDate: '2026-12-22' };
  assert.equal(buildPreDueReminderDraft(row, 'urdu.').variant, 'urdu');
  assert.equal(buildPreDueReminderDraft(row, 'اردوـ').variant, 'urdu');
  const bad = { customerId: 'C9', amount: 1500, dueDate: '2026-12-22', daysLeft: 1, mohalla: 'M' };
  Object.defineProperty(bad, 'customerName', { get() { throw new Error('x'); } });
  assert.equal(typeof preDueReminderHtml({ valid: true, rows: [bad] }, []), 'string');
});
test('13 buttons lakh comma grouping', () => {
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '1,00,000' }), { full: 100000, half: 50000 });
});
test('14 buttons tatweel SHY NBSP fullwidth dot', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: '1\u00a0000' }).full, 1000);
  assert.equal(addPaymentDuesFigures({ fullDues: '1500．50' }).full, 1500.5);
  assert.equal(addPaymentDuesFigures({ fullDues: '1\u0640,500\u00ad' }).full, 1500);
});
test('15 buttons punctuated currency alias', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: 'PKR. 1,500' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ fullDues: 'Rs /- 1,500' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ fullDues: '1,500 Rs /-' }).full, 1500);
});
test('16 buttons getter-throw input fills nothing', () => {
  const inp = {};
  Object.defineProperty(inp, 'fullDues', { get() { throw new Error('x'); } });
  assert.deepEqual(addPaymentDuesFigures(inp), { full: null, half: null });
});
