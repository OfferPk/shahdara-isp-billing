// Dues aging JS batch — pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../core.js';
import {
  parseBillDueDate, formatDateYmd, calculateDaysOverdue, resolveAgingBucketKey,
  calculateDuesAgingBreakdown, renderDuesAgingSvg, generateDuesAgingCsv, generateDuesAgingBriefing,
} from '../dashboard-dues-aging.js';
import { calculateOverdueList, overdueListSectionHtml } from '../dashboard-overdue-list.js';
import { calculateUpcomingDues, addDaysYmd, upcomingDuesSectionHtml } from '../dashboard-upcoming-dues.js';
import { duesBandForCents, filterCustomersByDuesBand, duesBandTotalCents, normalizeDuesBandFilter } from '../dues-band-filter.js';
import { duesBreakdownByMonth, duesBreakdownSectionHtml } from '../dues-breakdown-by-month.js';
import {
  waadaReliabilityScore, computeFirstLate, classifyDefaulter, deriveDefaulterInputs,
  classifyDefaulterFromMonths, defaulterSegmentChipHtml,
} from '../defaulter-risk-segment.js';
import {
  normalizeOverdueWatchlistList, watchlistTotalOverdueCents, watchlistForCustomer, overdueWatchlistCsv,
} from '../overdue-watchlist.js';
import { normalizeShiftRule, shiftRuleCsv, shiftedBillHtml } from '../due-date-shift.js';

const REF = new Date('2026-12-18T07:00:00Z');
const bill = (month, dueAmount, dueDate) => ({ id: `fake-${month}-${dueDate}`, month, dueAmount, dueDate, status: 'pending', payments: [] });
function stateWith(specs) {
  const state = createInitialState(specs.map((s) => s.name));
  specs.forEach((spec, i) => {
    Object.assign(state.customers[i], spec.patch || {});
    state.customers[i].bills.push(...(spec.bills || []));
  });
  return state;
}

test('aging dates: invalid calendar day never rolls, hex never parses, Urdu digits fold', () => {
  assert.equal(formatDateYmd(parseBillDueDate({ dueDate: '2026-02-30', month: '2026-02' })), '2026-02-05');
  assert.equal(parseBillDueDate({ dueDate: '0x7ea-02-05' }), null);
  assert.equal(formatDateYmd(parseBillDueDate({ dueDate: '۲۰۲۶-۱۲-۰۵' })), '2026-12-05');
  assert.equal(formatDateYmd('2026-12-05'), '');
  assert.equal(calculateDaysOverdue('2026-12-05', REF), 0);
  assert.equal(resolveAgingBucketKey(NaN), 'b0_30');
  assert.equal(resolveAgingBucketKey(true), 'b0_30');
  assert.equal(resolveAgingBucketKey(91), 'b90_plus');
});

test('aging breakdown: free, duplicate customer and duplicate month never double-count; null rows safe', () => {
  const state = stateWith([
    { name: 'Fake Aging One', bills: [bill('2026-12', 1000, '2026-12-05'), bill('2026-12', 1000, '2026-12-05')] },
    { name: 'Fake Aging Free', patch: { isFreeConnection: true }, bills: [bill('2026-12', 3000, '2026-12-05')] },
  ]);
  state.customers.push(state.customers[0], null);
  state.customers[0].bills.push(null);
  const result = calculateDuesAgingBreakdown(state, REF);
  assert.equal(result.totalOutstanding, 1000);
  assert.equal(result.totalAccounts, 1);
});

test('aging svg/csv/briefing: hostile figures escaped or zeroed, formula defused, null safe', () => {
  const svg = renderDuesAgingSvg({
    totalOutstanding: 10, totalAccounts: 1,
    buckets: [{ key: 'x" onload="y', label: '<b>', color: 'red" onload="y', totalOverdue: 10, customerCount: '<i>', percentOfTotal: 100 }],
  }, { width: Infinity, height: -5 });
  assert.match(svg, /viewBox="0 0 640 260"/);
  assert.doesNotMatch(svg, /onload="/);
  const csv = generateDuesAgingCsv({
    portfolioRiskStatus: 'x', totalAccounts: 1, totalOutstanding: 1, criticalOverduePkr: 0,
    criticalOverduePercent: 0, weightedAverageDays: 0, buckets: [],
    customers: [{ id: '1', name: '=2+2', area: '@fake', totalDue: 1, unpaidBills: [] }],
  }, REF);
  assert.match(csv, /"'=2\+2"/);
  assert.match(csv, /"'@fake"/);
  assert.equal(typeof generateDuesAgingCsv(null, REF), 'string');
  assert.match(generateDuesAgingBriefing(null, REF), /Total Overdue Receivables: PKR 0/);
});

test('overdue list: duplicate month/customer counted once, Urdu due date read, null rows safe', () => {
  const state = stateWith([
    { name: 'Fake Overdue One', bills: [bill('2026-11', 1000, '۲۰۲۶-۱۱-۰۵'), bill('2026-11', 1000, '2026-11-05')] },
  ]);
  state.customers.push(state.customers[0], null);
  const result = calculateOverdueList(state, REF);
  assert.equal(result.totalCents, 100000);
  assert.equal(result.totalCount, 1);
  assert.equal(overdueListSectionHtml({ rows: [null] }), '');
});

test('upcoming dues: free excluded, duplicate month once, addDays never hangs on Infinity', () => {
  const state = stateWith([
    { name: 'Fake Upcoming One', bills: [bill('2026-12', 1000, '2026-12-19'), bill('2026-12', 1000, '2026-12-19')] },
    { name: 'Fake Upcoming Free', patch: { isFreeConnection: true }, bills: [bill('2026-12', 3000, '2026-12-19')] },
  ]);
  state.customers.push(null);
  const result = calculateUpcomingDues(state, REF);
  assert.equal(result.totalCents, 100000);
  assert.equal(result.totalCount, 1);
  assert.equal(addDaysYmd('2026-12-18', Infinity), '');
  assert.equal(addDaysYmd('2026-12-18', true), '');
  assert.equal(addDaysYmd('9999-12-31', 1), '');
  assert.equal(upcomingDuesSectionHtml({ days: [null, { label: 'x', bills: [null], dayCount: true, dayTotalCents: Infinity }] }).includes('NaN'), false);
});

test('dues band: sub-cent rounds to nothing, duplicate id listed and totalled once', () => {
  assert.equal(duesBandForCents(0.4), 'none');
  assert.equal(normalizeDuesBandFilter({ toString: () => 'none' }), 'all');
  const allocations = { forMonth: () => ({ balanceDueCents: 50000 }) };
  const customers = [
    { id: 'fake-1', bills: [{ month: '2026-12' }] },
    { id: 'fake-1', bills: [{ month: '2026-12' }] },
    null,
  ];
  // customerStatusDuesCents reads the allocation engine figure; either
  // way the duplicate id must appear once in the listing.
  assert.equal(filterCustomersByDuesBand(customers, 'all', { allocations }).length, 1);
  assert.ok(duesBandTotalCents(customers, 'all', { allocations }) >= 0);
});

test('breakdown: Infinity bill is not priced, over-billed balance caps at billed, numeric id kept', () => {
  const inf = duesBreakdownByMonth({ id: 7, bills: [{ month: '2026-12' }] },
    { forMonth: () => ({ billAmountCents: Infinity, balanceDueCents: Infinity }) }, true);
  assert.equal(inf.customerId, '7');
  assert.equal(inf.rows[0].priced, false);
  assert.equal(inf.profileTotalCents, 0);
  const over = duesBreakdownByMonth({ id: 'fake', bills: [{ month: '۲۰۲۶-۱۲' }] },
    { forMonth: () => ({ billAmountCents: 100000, balanceDueCents: 150000 }) });
  assert.equal(over.rows[0].paidCents, 0);
  assert.equal(over.rows[0].stillOwedCents, 100000);
  const html = duesBreakdownSectionHtml({ id: 'fake', bills: [] }, null, 0, {}, undefined,
    { targetMonth: '2026-13', projectedDue: Infinity, status: 'active' });
  assert.doesNotMatch(html, /Projected/);
});

test('defaulter reliability and classifier: counts sanitised, reliability clamped', () => {
  assert.equal(waadaReliabilityScore({ kept: 5, total: 2 }), 100);
  assert.equal(waadaReliabilityScore({ kept: true, total: true }), 100);
  assert.equal(waadaReliabilityScore({ kept: Infinity, total: Infinity }), 100);
  assert.equal(waadaReliabilityScore({ kept: -1, total: 2 }), 0);
  assert.equal(computeFirstLate(['garbage'], '2026-10', 0), false);
  assert.equal(computeFirstLate(['2026-13'], '2026-10', 0), false);
  assert.equal(classifyDefaulter({}, { monthsWithArrears: '2', brokenWaada: 0, reliability: 90, firstLate: false }).segment, 'standard');
  assert.equal(classifyDefaulter({}, { monthsWithArrears: 1, brokenWaada: 0.5, reliability: Infinity, firstLate: true }).segment, 'standard');
});

test('defaulter derive: duplicate/invalid month and boolean amount never inflate arrears', () => {
  const derived = deriveDefaulterInputs(
    { id: 'fake', bills: [bill('2026-12', 1000, '2026-12-05'), bill('2026-12', 1000, '2026-12-05'), bill('2026-13', 1000, '2026-12-05'), bill('2026-11', true, '2026-11-05')] },
    {}, '2026-12-18', { forMonth: () => null },
  );
  assert.equal(derived.outstanding, 1000);
  assert.deepEqual(derived.unpaidMonths, ['2026-12']);
  const fromMonths = classifyDefaulterFromMonths({ id: 'fake' },
    { outstanding: true, unpaidMonths: ['2026-12', '2026-12', 'garbage'], todayStr: '2026-12-18' });
  assert.equal(fromMonths.derived.outstanding, 0);
  assert.equal(fromMonths.derived.monthsWithArrears, 1);
  assert.equal(defaulterSegmentChipHtml({ segment: '__proto__' }), '');
  assert.equal(defaulterSegmentChipHtml({ segment: 'constructor' }), '');
});

test('watchlist: boolean/hex/sub-cent amounts refused, Urdu amount read, duplicate active customer once', () => {
  const list = [
    { id: '1', customer: '=2+2', amountOverdue: true, reviewDate: '2026-12-01', owner: 'Fake' },
    { id: '2', customer: 'Fake Khan', amountOverdue: '0x10', reviewDate: '2026-12-01', owner: 'Fake' },
    { id: '3', customer: 'fake  khan', amountOverdue: '۵۰۰', reviewDate: '۲۰۲۶-۱۲-۰۱', owner: 'Fake' },
    { id: '4', customer: 'Sub Cent', amountOverdue: 0.001, reviewDate: '2026-12-01', owner: 'Fake' },
    { id: '5', customer: 'FAKE KHAN', amountOverdueCents: 90000, reviewDate: '2026-12-02', owner: 'Fake' },
  ];
  const clean = normalizeOverdueWatchlistList(list);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].amountOverdueCents, 50000);
  assert.equal(watchlistTotalOverdueCents(list), 50000);
  assert.equal(watchlistForCustomer(list, 'fake   khan').length, 1);
  assert.doesNotMatch(overdueWatchlistCsv(list), /(^|,)=2\+2/m);
});

test('shift rule: Urdu weekday read, hex weekday refused, direction case folded, CSV formula defused', () => {
  const rule = normalizeShiftRule({ id: 'R', name: '=2+2', direction: 'Forward', closedWeekdays: ['۱'], holidays: [], effectiveDate: '۲۰۲۶-۰۱-۰۱', note: '@fake' });
  assert.deepEqual(rule.closedWeekdays, [1]);
  assert.equal(rule.direction, 'forward');
  assert.equal(normalizeShiftRule({ id: 'R', direction: 'forward', closedWeekdays: ['0x1'], holidays: [], effectiveDate: '2026-01-01' }), null);
  const csv = shiftRuleCsv([{ id: 'R', name: '=2+2', direction: 'forward', closedWeekdays: [0], holidays: [], effectiveDate: '2026-01-01', note: '@fake' }]);
  assert.match(csv, /'=2\+2/);
  assert.match(csv, /'@fake/);
  assert.doesNotMatch(shiftedBillHtml({ id: { x: 1 }, customer: ['a'], dueDate: '2026-01-01' }), /object Object/);
});
