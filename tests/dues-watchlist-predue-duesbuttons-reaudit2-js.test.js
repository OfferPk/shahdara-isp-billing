// Dues overdue group re-audit 2 pin: overdue-watchlist + pre-due-reminders
// + add-payment-dues-buttons (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOverdueWatchlistList, findOverdueWatchlistEntry, removeOverdueWatchlistEntry,
  watchlistOverdueReviews, watchlistForCustomer, overdueWatchlistCsv, validWatchlistDate,
} from '../overdue-watchlist.js';
import {
  buildPreDueReminderQueue, buildPreDueReminderDraft, logReminderSent, reminderSentAt,
  addPreDueDays, formatPreDueDate, formatPreDueAmount, preDueReminderCsv, isValidPreDueDate,
} from '../pre-due-reminders.js';
import { addPaymentDuesFigures } from '../add-payment-dues-buttons.js';

const E = (o = {}) => ({ id: 'W1', customer: 'Pattern Fake', amountOverdue: 1500, reason: 'Dummy reason', reviewDate: '2026-12-25', owner: 'Dummy Owner', ...o });
const bill = (o = {}) => ({ id: 'B1', customerId: 'C1', customerName: 'Pattern Fake', mohalla: 'Dummy Mohalla', balanceDue: 1500, dueDate: '2026-12-22', billMonth: '2026-12', ...o });
const queue = (bills, today = '2026-12-21') => buildPreDueReminderQueue({ today, windowDays: 3, bills });

test('W1 slash/dot/single date canonical, strict validator stays', () => {
  assert.equal(normalizeOverdueWatchlistList([E({ reviewDate: '2026/12/5' })])[0].reviewDate, '2026-12-05');
  assert.equal(normalizeOverdueWatchlistList([E({ reviewDate: '2026.12.6' })])[0].reviewDate, '2026-12-06');
  assert.equal(watchlistOverdueReviews([E({ reviewDate: '2026-12-05' })], '2026/12/6').length, 1);
  assert.equal(validWatchlistDate('2026-12-5'), false);
  assert.equal(validWatchlistDate('2026/12/05'), false);
});
test('W2 bracket/fullwidth id+customer dedupe/find, stored spelling kept', () => {
  assert.equal(normalizeOverdueWatchlistList([E(), E({ id: '[w1].', customer: 'Other Fake' })]).length, 1);
  assert.equal(normalizeOverdueWatchlistList([E(), E({ id: 'W2', customer: '[pattern fake].' })]).length, 1);
  assert.equal(findOverdueWatchlistEntry([E({ id: 'Ｗ１' })], '[w1].').id, 'Ｗ1');
});
test('W3 Rs/PKR/Urdu amount', () => {
  assert.equal(normalizeOverdueWatchlistList([E({ amountOverdue: 'Rs. 1,500' })])[0].amountOverdueCents, 150000);
  assert.equal(normalizeOverdueWatchlistList([E({ amountOverdue: '1500 PKR' })])[0].amountOverdueCents, 150000);
  assert.equal(normalizeOverdueWatchlistList([E({ amountOverdue: '۱٬۵۰۰ روپے' })])[0].amountOverdueCents, 150000);
});
test('W4 compound placeholder refused/fallback, pure Urdu kept', () => {
  assert.equal(normalizeOverdueWatchlistList([E({ customer: 'unknown / n/a' })]).length, 0);
  assert.equal(normalizeOverdueWatchlistList([E({ reason: 'null - unknown' })])[0].reason, 'No reason noted.');
  assert.equal(normalizeOverdueWatchlistList([E({ customer: 'احمد رضا', reason: 'کال کریں' })])[0].customer, 'احمد رضا');
});
test('W5 fallback fields', () => {
  const e = normalizeOverdueWatchlistList([{ id: 'W9', customerName: 'Pattern Fake', amount: 'Rs 900', review: '2026/12/5', ownerName: 'Dummy Owner', note: 'Dummy reason' }])[0];
  assert.deepEqual([e.customer, e.amountOverdueCents, e.reviewDate, e.owner, e.reason],
    ['Pattern Fake', 90000, '2026-12-05', 'Dummy Owner', 'Dummy reason']);
});
test('W6 bracket remove id + single-digit removed date', () => {
  assert.equal(removeOverdueWatchlistEntry([E()], '[w1].', '2026/12/6')[0].removedDate, '2026-12-06');
  assert.equal(watchlistForCustomer([E()], '[pattern').length, 1);
});
test('W7 CSV tatweel formula guard', () => {
  const csv = overdueWatchlistCsv([E({ customer: 'ـ=cmd' })]);
  assert.ok(csv.includes("'=cmd") && !csv.includes('ـ='));
});
test('P1 slash/dot/single due+today canonical, strict validator stays', () => {
  assert.equal(queue([bill({ dueDate: '2026/12/2' })], '2026.12.1').rows[0].dueDate, '2026-12-02');
  assert.equal(formatPreDueDate('2026/12/2'), '2 Dec 2026');
  assert.equal(addPreDueDays('2026/12/2', 1), '2026-12-03');
  assert.equal(isValidPreDueDate('2026-12-2'), false);
  assert.equal(isValidPreDueDate('2026/12/02'), false);
});
test('P2 bracket/fullwidth customer grouping, bracket name view', () => {
  assert.equal(queue([bill(), bill({ id: 'B2', customerId: '[c1].' })]).rows.length, 1);
  assert.equal(queue([bill({ customerId: 'Ｃ１' }), bill({ id: 'B2', customerId: 'c1' })]).rows.length, 1);
  assert.equal(queue([bill({ customerName: '[Pattern Fake].', mohalla: '[Dummy Mohalla].' })]).rows[0].customerName, 'Pattern Fake');
});
test('P3 Rs/PKR/Urdu balance + format', () => {
  assert.equal(queue([bill({ balanceDue: 'Rs. 1,500' })]).rows[0].amount, 1500);
  assert.equal(queue([bill({ balanceDue: '1500 روپے' })]).rows[0].amount, 1500);
  assert.equal(formatPreDueAmount('PKR 1,500'), 'PKR 1,500');
});
test('P4 compound placeholder name/mohalla/channel, pure Urdu kept', () => {
  const q = queue([bill({ customerName: 'unknown / null', mohalla: 'n/a - none' })]);
  assert.equal(q.rows[0].customerName, '—');
  assert.equal(q.rows[0].mohalla, '');
  assert.equal(logReminderSent([], { customerId: 'C1', sentAt: '2026-12-21', channel: 'unknown / null' })[0].channel, 'whatsapp');
  assert.equal(queue([bill({ customerName: 'احمد رضا' })]).rows[0].customerName, 'احمد رضا');
});
test('P5 fallback fields', () => {
  const q = queue([{ billId: 'B9', customer_id: 'C9', name: 'Pattern Fake', area: 'Dummy Mohalla', amountDue: 'Rs 900', due_date: '2026/12/2', month: '2026-12' }], '2026-12-01');
  assert.deepEqual([q.rows[0].customerId, q.rows[0].amount, q.rows[0].dueDate, q.rows[0].mohalla],
    ['C9', 900, '2026-12-02', 'Dummy Mohalla']);
});
test('P6 send-log bracket id + slash single sentAt canonical dedupe', () => {
  let log = logReminderSent([], { customerId: '[C1].', sentAt: '2026/12/1', channel: 'whatsapp' });
  log = logReminderSent(log, { customerId: 'c1', sentAt: '2026-12-01', channel: 'whatsapp' });
  assert.equal(log.length, 1);
  assert.equal(log[0].sentAt, '2026-12-01');
  assert.equal(reminderSentAt(log, '[c1].'), '2026-12-01');
});
test('P7 CSV tatweel formula guard + bracket draft variant', () => {
  const csv = preDueReminderCsv(queue([bill({ customerName: 'ـ=cmd' })]));
  assert.ok(csv.includes("'=cmd") && !csv.includes('ـ='));
  assert.equal(buildPreDueReminderDraft({ customerName: 'Pattern Fake', amount: 1500, dueDate: '2026-12-22' }, '[urdu].').variant, 'urdu');
});
test('B1 rupee sign amount', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: '₨ 1,500' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ fullDues: '1,500 ₨' }).half, 750);
});
test('B2 Urdu amount word', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: 'روپے ۱٬۵۰۰' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ fullDues: '1500 روپے' }).full, 1500);
});
test('B3 fullwidth currency letters', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: 'Ｒｓ． 1,500' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ fullDues: 'ＰＫＲ 1500' }).full, 1500);
});
test('B4 fallback fields after compound placeholder primary', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: 'unknown / n/a', balanceDue: 'Rs 1,500' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ duesAmount: 900 }).full, 900);
});
test('B5 colon currency spelling', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: 'PKR: 1,500' }).full, 1500);
  assert.equal(addPaymentDuesFigures({ fullDues: 'Rs:1500' }).full, 1500);
});
test('B6 rupees word grouped decimal', () => {
  assert.equal(addPaymentDuesFigures({ fullDues: 'rupees 1,500.50' }).full, 1500.5);
  assert.equal(addPaymentDuesFigures({ fullDues: '1,500 rupees' }).half, 750);
});
