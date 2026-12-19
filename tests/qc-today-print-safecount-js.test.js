import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDashboardTodayCard, renderDashboardTodayCard } from '../dashboard-today-card.js';
import { calculatePrintSummary, renderPrintSummary } from '../dashboard-print-summary.js';
import {
  validSafeCountDate, normalizeSafeCount, normalizeSafeCountList,
  findSafeCount, removeSafeCount, safeCountCsv,
} from '../safe-count.js';

const REF = new Date('2026-11-08T12:00:00Z');
const cust = (over = {}) => ({
  id: 'C1', name: 'Fake A', archived: false,
  bills: [{ id: 'B1', month: '2026-11', dueAmount: 1000, dueDate: '2026-11-08', payments: [] }],
  ...over,
});
const els = () => {
  const map = {};
  return { map, doc: { getElementById: (id) => (map[id] ??= { textContent: '' }) } };
};

test('1 today: archived "false"/FREE is a live customer, dues due today count', () => {
  assert.equal(calculateDashboardTodayCard({ customers: [cust({ archived: 'false' })] }, REF).duesDueTodayCents, 100000);
  assert.equal(calculateDashboardTodayCard({ customers: [cust({ archived: 'FREE' })] }, REF).duesDueTodayCents, 100000);
  assert.equal(calculateDashboardTodayCard({ customers: [cust({ archived: 'true' })] }, REF).duesDueTodayCents, 0);
});

test('2 today: duplicate customer, bill and payment rows count once', () => {
  const paid = cust({ bills: [{ id: 'B1', month: '2026-11', dueAmount: 1000, dueDate: '2026-11-08', payments: [{ id: 'P1', amount: 500, date: '2026-11-08', method: 'Cash' }, { id: 'P1', amount: 500, date: '2026-11-08', method: 'Cash' }] }] });
  const summary = calculateDashboardTodayCard({ customers: [paid, paid] }, REF);
  assert.equal(summary.todayCollectedCents, 50000);
  assert.equal(summary.todayPaymentCount, 1);
  assert.equal(summary.duesDueTodayCents, 50000);
  assert.equal(summary.duesDueTodayCount, 1);
  const dupBill = cust({ bills: [cust().bills[0], cust().bills[0]] });
  assert.equal(calculateDashboardTodayCard({ customers: [dupBill] }, REF).duesDueTodayCount, 1);
});

test('3 today: damaged rows never crash the card', () => {
  assert.equal(calculateDashboardTodayCard({ customers: [null, cust()] }, REF).duesDueTodayCents, 100000);
  assert.equal(calculateDashboardTodayCard({ customers: [cust({ bills: [null, cust().bills[0]] })] }, REF).duesDueTodayCents, 100000);
  assert.equal(calculateDashboardTodayCard({ customers: { a: cust() } }, REF).duesDueTodayCents, 0);
  assert.equal(calculateDashboardTodayCard(null, REF).today, '2026-11-08');
});

test('4 today: Urdu-digit and padded due dates are due today', () => {
  const urdu = cust({ bills: [{ id: 'B1', month: '2026-11', dueAmount: 1000, dueDate: '۲۰۲۶-۱۱-۰۸', payments: [] }] });
  assert.equal(calculateDashboardTodayCard({ customers: [urdu] }, REF).duesDueTodayCents, 100000);
  const padded = cust({ bills: [{ id: 'B1', month: '2026-11', dueAmount: 1000, dueDate: ' 2026-11-08 ', payments: [] }] });
  assert.equal(calculateDashboardTodayCard({ customers: [padded] }, REF).duesDueTodayCents, 100000);
});

test('5 today: Urdu-digit due amount counts; boolean and unsafe-huge amounts never do', () => {
  const urdu = cust({ bills: [{ id: 'B1', month: '2026-11', dueAmount: '۱۰۰۰', dueDate: '2026-11-08', payments: [] }] });
  assert.equal(calculateDashboardTodayCard({ customers: [urdu] }, REF).duesDueTodayCents, 100000);
  const bool = cust({ bills: [{ id: 'B1', month: '2026-11', dueAmount: true, dueDate: '2026-11-08', payments: [] }] });
  assert.equal(calculateDashboardTodayCard({ customers: [bool] }, REF).duesDueTodayCents, 0);
  const huge = cust({ bills: [{ id: 'B1', month: '2026-11', dueAmount: 1e21, dueDate: '2026-11-08', payments: [] }] });
  assert.equal(calculateDashboardTodayCard({ customers: [huge] }, REF).duesDueTodayCents, 0);
});

test('6 today render: damaged figures read PKR 0 and a clamped count, never Not set', () => {
  const { map, doc } = els();
  renderDashboardTodayCard(doc, { today: '2026-11-08', todayCollectedCents: NaN, todayPaymentCount: -2.5, duesDueTodayCents: Infinity });
  assert.equal(map.dtcTodayCollected.textContent, 'PKR 0');
  assert.equal(map.dtcTodayCount.textContent, '0');
  assert.equal(map.dtcDuesDueToday.textContent, 'PKR 0');
});

test('7 print: null or damaged state reads five zeroes, never throws', () => {
  const zero = { today: '2026-11-08', month: '2026-11', todayCollectedCents: 0, monthCollectedCents: 0, totalDuesCents: 0, overdueTotalCents: 0, cashInHandCents: 0 };
  assert.deepEqual(calculatePrintSummary(null, REF, null), zero);
  assert.deepEqual(calculatePrintSummary({ customers: { a: cust() } }, REF, null), zero);
});

test('8 print: a duplicate customer row keeps the five figures consistent', () => {
  const overdue = { id: 'C1', archived: false, bills: [{ id: 'B1', month: '2026-10', dueAmount: 1000, dueDate: '2026-10-08', payments: [] }] };
  const summary = calculatePrintSummary({ customers: [overdue, overdue] }, REF, null);
  assert.equal(summary.totalDuesCents, 100000);
  assert.equal(summary.overdueTotalCents, 100000);
});

test('9 print: archived "false" is live in every figure', () => {
  const live = { id: 'C1', archived: 'false', bills: [{ id: 'B1', month: '2026-10', dueAmount: 1000, dueDate: '2026-10-08', payments: [] }] };
  const summary = calculatePrintSummary({ customers: [live] }, REF, null);
  assert.equal(summary.totalDuesCents, 100000);
  assert.equal(summary.overdueTotalCents, 100000);
});

test('10 print: an invalid or string reference date reads zeroes, never throws', () => {
  for (const bad of ['junk', '2026-11-08', new Date('junk'), null]) {
    const summary = calculatePrintSummary({ customers: [] }, bad, null);
    assert.equal(summary.today, '');
    assert.equal(summary.month, '');
    assert.equal(summary.totalDuesCents, 0);
  }
});

test('11 print render: damaged figures read PKR 0; Urdu-digit cents fold', () => {
  const { map, doc } = els();
  renderPrintSummary(doc, { today: '2026-11-08', todayCollectedCents: NaN, monthCollectedCents: Infinity, totalDuesCents: true, overdueTotalCents: '۱۲۳', cashInHandCents: undefined });
  assert.equal(map.ppsTodayCollected.textContent, 'PKR 0');
  assert.equal(map.ppsMonthCollected.textContent, 'PKR 0');
  assert.equal(map.ppsTotalDues.textContent, 'PKR 0');
  assert.equal(map.ppsOverdueTotal.textContent, 'PKR 1.23');
  assert.equal(map.ppsCashInHand.textContent, 'PKR 0');
});

const base = { id: 'SC-1', date: '2026-11-02', countedBy: 'Saad', countedAmount: 45200, expectedAmount: 45200, varianceNote: '' };

test('12 safe count: Urdu and fullwidth digit amounts are whole rupees', () => {
  assert.equal(normalizeSafeCount({ ...base, countedAmount: '۴۵۲۰۰', expectedAmount: '۴۵۲۰۰' }).countedAmount, 45200);
  assert.equal(normalizeSafeCount({ ...base, countedAmount: '４５２００', expectedAmount: '４５２００' }).countedAmount, 45200);
});

test('13 safe count: an Urdu-digit date folds to the canonical date', () => {
  assert.equal(validSafeCountDate('۲۰۲۶-۱۱-۰۲'), true);
  assert.equal(normalizeSafeCount({ ...base, date: '۲۰۲۶-۱۱-۰۲' }).date, '2026-11-02');
});

test('14 safe count: placeholder id or counter is refused', () => {
  assert.equal(normalizeSafeCount({ ...base, id: 'n/a' }), null);
  assert.equal(normalizeSafeCount({ ...base, countedBy: 'unknown' }), null);
  assert.equal(normalizeSafeCount({ ...base, countedBy: '-' }), null);
});

test('15 safe count: a placeholder variance note explains nothing and is refused', () => {
  assert.equal(normalizeSafeCount({ ...base, countedAmount: 1, varianceNote: 'n/a' }), null);
  assert.equal(normalizeSafeCount({ ...base, countedAmount: 1, varianceNote: 'نامعلوم' }), null);
  assert.notEqual(normalizeSafeCount({ ...base, countedAmount: 1, varianceNote: 'cable paid, receipt kept' }), null);
});

test('16 safe count: unsafe-huge amounts are refused, variance never silently zero', () => {
  assert.equal(normalizeSafeCount({ ...base, countedAmount: '99999999999999999999', expectedAmount: '99999999999999999998', varianceNote: 'x' }), null);
  assert.equal(normalizeSafeCount({ ...base, countedAmount: 1e21, expectedAmount: 1e21 }), null);
});

test('17 safe count: year 0000 and far-future years are not count dates', () => {
  assert.equal(validSafeCountDate('0000-11-02'), false);
  assert.equal(normalizeSafeCount({ ...base, date: '0000-11-02' }), null);
  assert.equal(validSafeCountDate('9999-11-02'), false);
});

test('18 safe count CSV: formula-opening text cells are guarded, numbers stay numbers', () => {
  const csv = safeCountCsv([{ ...base, id: '=2+2', countedBy: '+Saad', countedAmount: 1, expectedAmount: 2, varianceNote: '@SUM(A1)' }]);
  assert.ok(csv.includes(`"'=2+2"`), csv);
  assert.ok(csv.includes(`"'+Saad"`), csv);
  assert.ok(csv.includes(`"'@SUM(A1)"`), csv);
  assert.ok(csv.includes(`"-1"`), csv);
});

test('19 safe count: bidi and control marks are stripped from names and notes', () => {
  const clean = normalizeSafeCount({ ...base, countedBy: 'Saad\u202Eevil', countedAmount: 1, varianceNote: 'paid\u2066 out' });
  assert.equal(clean.countedBy, 'Saad evil');
  assert.equal(clean.varianceNote, 'paid out');
});

test('20 safe count: id identity is case-folded for dedupe, find and remove', () => {
  assert.equal(normalizeSafeCountList([base, { ...base, id: 'sc-1' }]).length, 1);
  assert.equal(findSafeCount([base], 'sc-1').id, 'SC-1');
  assert.equal(removeSafeCount([base], 'SC-1'.toLowerCase()).length, 0);
});
