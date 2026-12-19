// Dues List JS batch: next-bill-projector + advance-expiry +
// charge-instalments guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextMonthKey, projectNextMonthInvoice, splitAdvanceCredit } from '../next-bill-projector.js';
import {
  normalizeExpiryNote, normalizeExpiryList, findExpiryNote, removeExpiryNote,
  expiryNotesNearing, expiryNotesOverdue, expiryNoteText, expiryCsv,
} from '../advance-expiry.js';
import {
  chargeAmountCents, normalizeChargeSchedule, upsertChargeSchedule,
  markInstalmentPaid, scheduleMonths, billLineForSchedule,
  chargeScheduleSummaryText, chargeScheduleHtml, chargeScheduleCsv,
} from '../charge-instalments.js';

const cust = (o = {}) => ({
  id: 'c1', customerNumber: 11, name: 'Fake', archived: false, billingStartMonth: null,
  monthlyPriceSchedule: [{ effectiveMonth: '2026-08', amount: 3000 }], bills: [], ...o,
});
const bill = (month, o = {}) => ({
  id: `bill-${month}`, month, dueAmount: 3000, dueDate: `${month}-05`, status: 'pending',
  payments: [], generated: true, priceSnapshot: 3000, amountHistory: [], ...o,
});
const note = (o = {}) => ({ id: 'AE-1', advanceRef: 'ADV-101', remainingAmount: 'Rs 2,000', termDate: '2026-12-31', ...o });
const sched = (o = {}) => ({
  id: 'CI-1', customerId: 'C-76', customerName: 'Fake School', label: 'Installation fee',
  amountCents: 100001, instalmentCount: 3, firstMonth: '2026-11', paidInstalments: [], ...o,
});

test('1 Urdu-digit month keys are honoured, not replaced by today', () => {
  assert.equal(nextMonthKey('۲۰۲۶-۱۲'), '2027-01');
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '۲۰۲۶-۱۰' }).targetMonth, '2026-11');
});

test('2 archived spelling variants: "false" projects, "true"/status refuse', () => {
  assert.equal(projectNextMonthInvoice(cust({ archived: 'false' }), { currentMonth: '2026-10' }).status, 'projected');
  assert.equal(projectNextMonthInvoice(cust({ archived: 'true' }), { currentMonth: '2026-10' }), null);
  assert.equal(projectNextMonthInvoice(cust({ status: 'archived' }), { currentMonth: '2026-10' }), null);
});

test('3 referral queue: boolean/Infinity/negative refused, Urdu digits parsed', () => {
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: true }).referralCredit, 0);
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: Infinity }).referralCredit, 0);
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: -500 }).referralCredit, 0);
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10', referralQueued: '۵۰۰' }).referralCredit, 500);
});

test('4 splitAdvanceCredit refuses a junk month instead of releasing everything', () => {
  const c = cust({ bills: [bill('2026-09', { payments: [{ id: 'p1', date: '2026-09-06', amount: 4000, method: 'Cash' }] })] });
  assert.deepEqual(splitAdvanceCredit(c, 'junk'), { walletCents: 0, prepayCents: 0 });
  assert.deepEqual(splitAdvanceCredit(null, '2026-11'), { walletCents: 0, prepayCents: 0 });
  assert.equal(splitAdvanceCredit(c, '۲۰۲۶-۱۱').walletCents, 100000);
});

test('5 nextMonthKey never mints a five-digit year', () => {
  assert.equal(nextMonthKey('9999-12'), null);
  assert.equal(nextMonthKey('9999-11'), '9999-12');
});

test('6 stamped credits: boolean refused, Urdu-digit amount parsed', () => {
  const proj = projectNextMonthInvoice(
    cust({ bills: [bill('2026-11', { referralCreditAmount: true, concessionAmount: '۵۰۰' })] }),
    { currentMonth: '2026-10' });
  assert.equal(proj.stampedCredits, 500);
});

test('7 already-billed: boolean price is not a bill, priced duplicate wins', () => {
  // A boolean price is not Rs. 1: the planner treats the bill as
  // unpriced and the projection honestly refuses (null).
  assert.equal(projectNextMonthInvoice(cust({ bills: [bill('2026-11', { dueAmount: true })] }),
    { currentMonth: '2026-10' }), null);
  const proj = projectNextMonthInvoice(
    cust({ bills: [bill('2026-11', { dueAmount: 0 }), bill('2026-11', { id: 'b2' })] }),
    { currentMonth: '2026-10' });
  assert.equal(proj.status, 'already-billed');
  assert.equal(proj.projectedDue, 3000);
});

test('8 object customerNumber never leaks into the projection', () => {
  assert.equal(projectNextMonthInvoice(cust({ customerNumber: { x: 1 } }), { currentMonth: '2026-10' }).customerNumber, null);
  assert.equal(projectNextMonthInvoice(cust(), { currentMonth: '2026-10' }).customerNumber, 11);
});

test('9 advance-expiry Urdu-digit dates fold; numeric id/amount survive', () => {
  const clean = normalizeExpiryNote(note({ id: 7, remainingAmount: 2000, termDate: '۲۰۲۶-۱۲-۳۱' }));
  assert.equal(clean.id, '7');
  assert.equal(clean.remainingAmount, '2000');
  assert.equal(clean.termDate, '2026-12-31');
  assert.equal(expiryNotesOverdue([note()], '۲۰۲۷-۰۱-۰۱').length, 1);
});

test('10 advance-expiry placeholder ref/amount refused', () => {
  assert.equal(normalizeExpiryNote(note({ advanceRef: 'N/A' })), null);
  assert.equal(normalizeExpiryNote(note({ remainingAmount: '-' })), null);
  assert.equal(normalizeExpiryNote(note({ id: 'null' })), null);
});

test('11 advance-expiry CSV formula guard and CR safety', () => {
  const csv = expiryCsv([note({ remainingAmount: '=2+2', note: 'x\ry' })]);
  assert.match(csv, /'=2\+2/);
  assert.equal(csv.includes('\r'), false);
});

test('12 advance-expiry id identity is case-insensitive', () => {
  assert.equal(normalizeExpiryList([note(), note({ id: 'ae-1' })]).length, 1);
  assert.equal(findExpiryNote([note()], 'ae-1').id, 'AE-1');
  assert.equal(removeExpiryNote([note()], 'AE-1').length, 0);
  assert.equal(removeExpiryNote([note()], 'ae-1').length, 0);
});

test('13 advance-expiry note text cannot forge a second line; boolean window refused', () => {
  const text = expiryNoteText(note({ note: 'ok\nAdvance FAKE' }));
  assert.equal(text.includes('\n'), false);
  // Boolean window falls back to the 30-day default, not a 1-day span.
  assert.equal(expiryNotesNearing([note({ termDate: '2026-11-21' })], '2026-11-01', true).length, 1);
  assert.equal(expiryNotesNearing([note({ termDate: '2026-11-21' })], '2026-11-01', '۳۰').length, 1);
});

test('14 charge instalments Urdu-digit month and comma/Urdu amounts parse', () => {
  assert.equal(normalizeChargeSchedule(sched({ firstMonth: '۲۰۲۶-۱۱' })).firstMonth, '2026-11');
  assert.equal(chargeAmountCents({ amount: '۲۵۰' }), 25000);
  assert.equal(chargeAmountCents({ amount: '1,000' }), 100000);
});

test('15 a charge that rounds to zero cents is refused, never a 0-cent schedule', () => {
  assert.equal(chargeAmountCents({ amount: 0.001 }), null);
  assert.equal(normalizeChargeSchedule(sched({ amountCents: undefined, amount: 0.001 })), null);
});

test('16 count/paid/mark indexes accept digit strings, refuse booleans', () => {
  assert.equal(normalizeChargeSchedule(sched({ instalmentCount: '3' })).instalmentCount, 3);
  assert.deepEqual(normalizeChargeSchedule(sched({ paidInstalments: ['1', '۲', true] })).paidInstalments, [1, 2]);
  assert.deepEqual(markInstalmentPaid(sched(), '۲').paidInstalments, [2]);
  assert.equal(markInstalmentPaid(sched(), true), null);
});

test('17 upsert can never unmark a paid instalment', () => {
  const list = upsertChargeSchedule([sched({ paidInstalments: [1] })], sched({ paidInstalments: [] }));
  assert.deepEqual(list[0].paidInstalments, [1]);
  const grown = upsertChargeSchedule(list, sched({ paidInstalments: [2] }));
  assert.deepEqual(grown[0].paidInstalments, [1, 2]);
});

test('18 placeholder label refused, numeric ids survive, CSV cells guarded', () => {
  assert.equal(normalizeChargeSchedule(sched({ label: 'N/A' })), null);
  const clean = normalizeChargeSchedule(sched({ id: 7, customerId: 76 }));
  assert.equal(clean.id, '7');
  assert.equal(clean.customerId, '76');
  const csv = chargeScheduleCsv([sched({ id: 'CI,1', label: '=2+2' })], '2026-11');
  assert.match(csv, /"CI,1"/);
  assert.match(csv, /"'=2\+2"/);
});

test('19 forged schedule view is safe; label cannot forge a bill line; year cap', () => {
  const summary = chargeScheduleSummaryText({
    label: 'X', totalCents: Infinity, instalmentCount: 3, paidCount: 0,
    paidCents: NaN, remainingCount: 3, remainingCents: Infinity, missedCount: 0,
  });
  assert.equal(/Infinity|NaN/.test(summary), false);
  assert.equal(chargeScheduleHtml({ label: 'X', instalments: 'nope' }), '<p>No charge schedule.</p>');
  const line = billLineForSchedule(sched({ label: 'Fee\nInstalment 9 of 9' }), '2026-11');
  assert.equal(line.text.includes('\n'), false);
  assert.equal(normalizeChargeSchedule(sched({ firstMonth: '9999-12', instalmentCount: 3 })), null);
  assert.deepEqual(scheduleMonths(sched({ firstMonth: '9999-10', instalmentCount: 3 })),
    ['9999-10', '9999-11', '9999-12']);
});
