// Customers directory JS batch — 20 verified fixes across
// default-customers.js, roster-quick-filters.js and roster-scale.js.
// Pattern-fake data only; no real customer records.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planDefaultCustomerAdditions,
  applyDefaultCustomerRoster
} from '../default-customers.js';
import {
  normalizeRosterPill,
  buildRosterPillSummary,
  applyRosterPillFilter
} from '../roster-quick-filters.js';
import {
  archivedRosterPage,
  buildRetentionView,
  retentionYearCsv,
  retentionViewHtml
} from '../roster-scale.js';

const M = 'BANII';

test('1 roster guard: non-array roster and null items never crash', () => {
  assert.deepEqual(planDefaultCustomerAdditions([], null), []);
  assert.equal(planDefaultCustomerAdditions([], [null, 'x', { name: 'Test One', mohalla: M }]).length, 1);
});

test('2 placeholder roster entries are never planned', () => {
  assert.equal(planDefaultCustomerAdditions([], [
    { name: '  ', mohalla: M }, { name: 'Unknown', mohalla: M },
    { name: 'نامعلوم', mohalla: M }, { name: '​', mohalla: M },
    { name: 'Test Two', mohalla: ' ' }, { name: 'Test Three', mohalla: M }
  ]).length, 2);
});

test('3 inactive existing records do not satisfy the roster', () => {
  assert.equal(planDefaultCustomerAdditions([
    { name: 'Test Four', mohalla: M, deleted: true },
    { name: 'Test Five', mohalla: M, status: 'merged' },
    { name: 'Test Six', mohalla: M, archived: 'archived' },
    { name: 'Test Seven', mohalla: M, archived: 'false' }
  ], [
    { name: 'Test Four', mohalla: M }, { name: 'Test Five', mohalla: M },
    { name: 'Test Six', mohalla: M }, { name: 'Test Seven', mohalla: M }
  ]).length, 3);
});

test('4 name variants (ZWSP/tatweel/Arabic-yeh/Urdu digits) satisfy the roster', () => {
  assert.equal(planDefaultCustomerAdditions([
    { name: 'Test​ Eight', mohalla: M }, { name: 'علـي رضا ۲', mohalla: M }
  ], [
    { name: 'Test Eight', mohalla: M }, { name: 'علی رضا 2', mohalla: M }
  ]).length, 0);
});

test('5 duplicate existing rows (same id) count once', () => {
  assert.equal(planDefaultCustomerAdditions([
    { id: 102, name: 'Test Nine', mohalla: M },
    { id: '102', name: 'Test Nine', mohalla: M }
  ], [{ name: 'Test Nine', mohalla: M }, { name: 'Test Nine', mohalla: M }]).length, 1);
});

test('6 free-flag variants and cleaned addition names', () => {
  const additions = planDefaultCustomerAdditions([], [
    { name: 'Test\nTen​', mohalla: M, free: 'true' },
    { name: 'Test Eleven', mohalla: M, free: 'false' }
  ]);
  assert.equal(additions[0].free, true);
  assert.equal(additions[0].name, 'Test Ten');
  assert.equal(additions[1].free, false);
});

test('7 marker Urdu-digit version, invalid date/settings, first-valid nameUrdu', () => {
  const marked = { customers: [], settings: { defaultCustomersImport: { rosterVersion: '۲' } } };
  assert.equal(applyDefaultCustomerRoster(marked), marked);
  const applied = applyDefaultCustomerRoster({ customers: [], settings: 'junk' }, 'not-a-date', [
    { name: 'Test Twelve', mohalla: M, nameUrdu: '​' },
    { name: 'Test Twelve', mohalla: M, nameUrdu: 'ٹیسٹ بارہ' }
  ]);
  assert.equal(applied.customers.length, 2);
  assert.equal(applied.customers[0].nameUrdu, 'ٹیسٹ بارہ');
  assert.equal(typeof applied.settings.defaultCustomersImport.doneAt, 'string');
});

test('8 pill id folds fullwidth/ZWSP/space', () => {
  assert.equal(normalizeRosterPill(' ＵＮＰＡＩＤ​ '), 'unpaid');
});

test('9 inactive variants leave every pill; archived:"false" stays', () => {
  const summary = buildRosterPillSummary([
    { id: 'a', archived: 'false', bills: [] }, { id: 'b', deleted: true, bills: [] },
    { id: 'c', status: 'cancelled', bills: [] }, { id: 'd', archived: 'archived', bills: [] },
    { id: 'e', optedOut: true, bills: [] }
  ], { forMonth: () => null, byPaymentId: new Map() }, { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(summary.pills.all.count, 1);
  assert.ok(summary.pills.all.memberIds.has('a'));
});

test('10 numeric/string ids are one customer across credit and filter', () => {
  const summary = buildRosterPillSummary([{ id: 102, bills: [] }], {
    forMonth: () => null,
    byPaymentId: new Map([['p1', { customerId: '102', unappliedCreditCents: 50000 }]])
  }, { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(summary.pills.credit.count, 1);
  assert.equal(summary.pills.credit.totalCents, 50000);
  assert.equal(applyRosterPillFilter([{ id: '102' }], summary, 'credit').length, 1);
});

test('11 arrears needs two DISTINCT due months (Urdu month folds)', () => {
  const allocations = {
    forMonth: () => ({ balanceDueCents: 300000, billAmountCents: 300000, sameMonthAppliedCents: 0 }),
    byPaymentId: new Map()
  };
  const summary = buildRosterPillSummary([
    { id: 'a', bills: [{ month: '2026-10' }, { month: '۲۰۲۶-۱۰' }, { month: ' 2026-10 ' }] },
    { id: 'b', bills: [{ month: '2026-09' }, { month: '۲۰۲۶-۱۰' }] }
  ], allocations, { month: '۲۰۲۶-۱۰', todayStr: '2026-10-29' });
  assert.equal(summary.pills.arrears.count, 1);
  assert.ok(summary.pills.arrears.memberIds.has('b'));
  assert.equal(summary.pills.unpaid.count, 2);
  assert.equal(summary.month, '2026-10');
});

test('12 engine cents guards keep totals numeric', () => {
  const summary = buildRosterPillSummary(
    [{ id: 'a', bills: [{ month: '2026-10' }] }, { id: 'b', bills: [{ month: '2026-10' }] }],
    {
      forMonth: (id) => id === 'a'
        ? { balanceDueCents: '300000', billAmountCents: 300000, sameMonthAppliedCents: 0 }
        : { balanceDueCents: Number.NaN, billAmountCents: true, sameMonthAppliedCents: 'x' },
      byPaymentId: new Map()
    }, { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(summary.pills.unpaid.count, 1);
  assert.equal(summary.pills.unpaid.totalCents, 300000);
  assert.equal(summary.pills.paid.count, 0);
});

test('13 zero-priced bill canonical priced Paid hai (Batch28); applied-string partial is not Unpaid', () => {
  const summary = buildRosterPillSummary(
    [{ id: 'a', bills: [{ month: '2026-10' }] }, { id: 'b', bills: [{ month: '2026-10' }] }],
    {
      forMonth: (id) => id === 'a'
        ? { balanceDueCents: 0, billAmountCents: 0 }
        : { balanceDueCents: 100000, billAmountCents: 300000, sameMonthAppliedCents: '200000' },
      byPaymentId: new Map()
    }, { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(summary.pills.paid.count, 1, 'zero-priced priced bill balance 0 = Paid');
  assert.equal(summary.pills.unpaid.count, 0);
});

test('14 waada promiseAmount Urdu/grouped parses, hex refuses', () => {
  const summary = buildRosterPillSummary([
    { id: 'w', bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: '۱٬۵۰۰' },
    { id: 'k', bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: '0x10' }
  ], {
    forMonth: () => ({ balanceDueCents: 300000, billAmountCents: 300000, sameMonthAppliedCents: 0 }),
    byPaymentId: new Map()
  }, { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(summary.pills.waada.count, 2);
  assert.equal(summary.pills.waada.totalCents, 150000);
});

test('15 paging integer/Urdu/Infinity/all-variant guards', () => {
  const list = Array.from({ length: 20 }, (_, i) => ({ id: i + 1 }));
  const page = archivedRosterPage(list, 1.9, 15.9);
  assert.equal(page.page, 1);
  assert.equal(page.pageSize, 15);
  assert.equal(page.startIndex, 0);
  assert.equal(archivedRosterPage(list, '۲', '۱۰').page, 2);
  assert.equal(archivedRosterPage(list, 1, Infinity).items.length, 20);
  assert.equal(archivedRosterPage(list, true, ' ALL ').items.length, 20);
});

test('16 invalid month keys out, Urdu month canonical in', () => {
  const view = buildRetentionView([{ id: 'a', bills: [
    { month: '2026-13', payments: [] }, { month: '2026-00', payments: [] },
    { month: '0000-01', payments: [] }, { month: '۲۰۲۵-۰۷', payments: [] }] }]);
  assert.equal(view.totalBillMonths, 1);
  assert.equal(view.oldestMonth, '2025-07');
  assert.equal(view.years[0].year, '2025');
});

test('17 impossible dates have no year; Urdu payment date counts in its year', () => {
  const view = buildRetentionView([{ id: 'a', archivedAt: '2026-02-30', bills: [
    { month: '2025-01', payments: [{ date: '۲۰۲۴-۰۱-۰۵', amount: 1 }, { date: '2025-13-01', amount: 1 }] }] }]);
  assert.ok(view.years.some((y) => y.year === '2024' && y.payments === 1));
  assert.ok(view.years.some((y) => y.year === '2025' && y.payments === 1));
  assert.ok(!view.years.some((y) => y.archivedCustomers > 0));
});

test('18 duplicate customer/bill rows count once; id-less rows each count', () => {
  const view = buildRetentionView([
    { id: 7, bills: [
      { month: '2025-01', payments: [{ date: '2025-01-05', amount: 1 }] },
      { month: '2025-01', payments: [{ date: '2025-01-05', amount: 1 }] }] },
    { id: '7', bills: [{ month: '2025-01', payments: [{ date: '2025-01-05', amount: 1 }] }] },
    { bills: [{ month: '2025-02', payments: [] }] },
    { bills: [{ month: '2025-02', payments: [] }] }
  ]);
  assert.equal(view.totalCustomers, 3);
  assert.equal(view.totalBillMonths, 3);
  assert.equal(view.totalPayments, 1);
  assert.equal(view.years[0].customers, 3);
});

test('19 CSV formula/CR/amount guards and Urdu year', () => {
  const csv = retentionYearCsv([{ id: 'a', customerNumber: '=1+1', name: '=HYPERLINK("x")\rBad', bills: [
    { month: '2025-01', dueAmount: '۳٬۰۰۰', payments: [{ amount: '۱٬۵۰۰' }, { amount: true }, { amount: {} }] }] }], '۲۰۲۵', { forMonth: () => ({ balanceDueCents: 150000 }) }); // Batch22: engine Balance Due
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes(`"'=HYPERLINK`));
  assert.ok(csv.includes('"3000","1","1500","No","","1500"')); // Batch11: invalid amounts out of count
});

test('20 retention HTML null rows, duplicate years, bad counts, policy guard', () => {
  const html = retentionViewHtml({ policy: { x: 1 }, years: [null, 'junk',
    { year: '2025', customers: 'x', billMonths: -2, payments: 3.9, archivedCustomers: null, oldestMonth: '2025-01', newestMonth: '2025-12' },
    { year: '2025', customers: 9, billMonths: 9, payments: 9, archivedCustomers: 9 }] });
  assert.equal((html.match(/data-retention-export-year/g) || []).length, 1);
  assert.ok(html.includes('No data is deleted automatically'));
  assert.ok(!html.includes('>x<'));
  assert.ok(!html.includes('-2'));
});
