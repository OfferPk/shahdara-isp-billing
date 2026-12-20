import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCustomersByDuesBand, duesBandTotalCents, normalizeDuesBandFilter } from '../dues-band-filter.js';
import { duesBreakdownByMonth, duesBreakdownSectionHtml } from '../dues-breakdown-by-month.js';
import {
  validCombinedMonth, validCombinedDate, combinedDuesAmountCents,
  normalizeConnectionDues, connectionsForCustomer, buildCombinedDuesView,
  allocateCombinedPayment, formatCombinedCents, combinedDuesSummaryText,
  combinedDuesHtml, combinedDuesCsv,
} from '../combined-dues.js';

// Pattern-fake fixtures only. Dues band/breakdown/combined re-audit: 20 counted fixes.
const allocByMonth = (map) => ({ forMonth: (id, month) => ({ billAmountCents: 200000, balanceDueCents: map[month] ?? 0 }) });

test('fix1 band duplicate id: out-of-band first copy never hides in-band copy', () => {
  const rows = [{ id: 'C1', bills: [{ month: '2026-09' }] }, { id: 'c1', bills: [{ month: '2026-10' }] }];
  const ctx = { allocations: allocByMonth({ '2026-09': 0, '2026-10': 150000 }) };
  assert.equal(filterCustomersByDuesBand(rows, '1001-2000', ctx).length, 1);
  assert.equal(duesBandTotalCents(rows, '1001-2000', ctx), 150000);
});
test('fix2 band plain-word synonyms fold', () => {
  assert.deepEqual(['zero', 'no-dues', 'nothing', 'above-2000', 'under-1000'].map((v) => normalizeDuesBandFilter(v)),
    ['none', 'none', 'none', 'over-2000', 'up-to-1000']);
});
test('fix3 band numeric id variants are one customer', () => {
  assert.equal(filterCustomersByDuesBand([{ id: 7 }, { id: '007' }, { id: '7.0' }, { id: 8 }], 'all').length, 2);
});
test('fix4 breakdown gone bills: flag 1/on, opted-out, throwing getter', () => {
  const cust = { id: 'C1', bills: [{ month: '2026-08', archived: 1 }, { month: '2026-09', deleted: 'on' }, { month: '2026-10', status: 'opted-out' }, { month: '2026-11' }, { month: '2026-12', get deleted() { throw new Error('x'); } }] };
  assert.deepEqual(duesBreakdownByMonth(cust, allocByMonth({})).rows.map((r) => r.month), ['2026-11', '2026-12']);
});
test('fix5 breakdown throwing label getter falls back', () => {
  const html = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, { get heading() { throw new Error('x'); } });
  assert.ok(html.includes('Dues by month'));
});
test('fix6 breakdown manual amount Arabic separator cents', () => {
  assert.equal(duesBreakdownByMonth({ id: 'C1', bills: [] }, null, '١٬٥٠٠').manualBaqayaCents, 1500);
});
test('fix7 breakdown projection Arabic decimal amount', () => {
  const html = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, undefined,
    { targetMonth: '2027-01', projectedDue: '١٥٠٠٫٥٠', status: 'active' });
  assert.ok(html.includes('Projected') && html.includes('1,500.50'));
});
test('fix8 breakdown totals clamp at safe-integer ceiling', () => {
  const big = Number.MAX_SAFE_INTEGER;
  const alloc = { forMonth: () => ({ billAmountCents: big, balanceDueCents: big }) };
  const view = duesBreakdownByMonth({ id: 'C1', bills: [{ month: '2026-10' }, { month: '2026-11' }] }, alloc, big);
  assert.equal(view.totalStillOwedCents, big);
  assert.equal(view.profileTotalCents, big);
});
test('fix9 combined forge marks collapse, object/boolean id refused', () => {
  const row = normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', label: 'House\nFAKE\u202eROW', amount: 100 });
  assert.equal(row.label, 'House FAKEROW');
  assert.equal(normalizeConnectionDues({ id: {}, customer: 'CUST-1', amount: 100 }), null);
  assert.equal(normalizeConnectionDues({ id: true, customer: 'CUST-1', amount: 100 }), null);
});
test('fix10 combined month/date year 0000 refused, Urdu digits fold', () => {
  assert.equal(validCombinedMonth('0000-10'), false);
  assert.equal(validCombinedMonth('۲۰۲۶-۱۰'), true);
  assert.equal(validCombinedDate('0000-01-01'), false);
  assert.equal(validCombinedDate('۲۰۲۶-۱۰-۰۵'), true);
});
test('fix11 combined grouped/Arabic/fullwidth amount strings, unsafe cents refused', () => {
  assert.equal(combinedDuesAmountCents({ amount: '1,500.50' }), 150050);
  assert.equal(combinedDuesAmountCents({ amount: '١٥٠٠٫٥٠' }), 150050);
  assert.equal(combinedDuesAmountCents({ amount: '１５００' }), 150000);
  assert.equal(combinedDuesAmountCents({ amountCents: 2 ** 60 }), null);
});
test('fix12 combined outstanding string cents are read', () => {
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', amount: 1500, outstandingCents: '100000' }).outstandingCents, 100000);
});
test('fix13 combined duplicate connection counts once', () => {
  const view = buildCombinedDuesView('CUST-1', [
    { id: 'C-1', customer: 'CUST-1', amount: 1000 },
    { id: ' c-1 ', customer: 'CUST-1', amount: 1000 },
    { id: 'C-2', customer: 'CUST-1', amount: 500 },
  ]);
  assert.equal(view.connectionCount, 2);
  assert.equal(view.totalOutstandingCents, 150000);
});
test('fix14 combined gone connections excluded', () => {
  const view = buildCombinedDuesView('CUST-1', [
    { id: 'C-1', customer: 'CUST-1', amount: 1000, archived: true },
    { id: 'C-2', customer: 'CUST-1', amount: 500, status: 'deleted' },
    { id: 'C-3', customer: 'CUST-1', amount: 700 },
  ]);
  assert.equal(view.connectionCount, 1);
  assert.equal(view.totalOutstandingCents, 70000);
});
test('fix15 combined customer match is canonical', () => {
  assert.equal(connectionsForCustomer([
    { id: 'C-1', customer: 'CUST-1', amount: 100 },
    { id: 'C-2', customer: 'cust-2', amount: 100 },
  ], ' cust-1 ').length, 1);
});
test('fix16 combined custom order canonical ids and separators', () => {
  const rows = [{ id: 'C-HOUSE', customer: 'CUST-1', month: '2026-10', amount: 1000 }, { id: 'C-SHOP', customer: 'CUST-1', month: '2026-11', amount: 1000 }];
  const alloc = allocateCombinedPayment({ customer: 'CUST-1', amount: 100 }, rows, { order: 'c-shop;\nc-house', orderReason: 'Shop first' });
  assert.deepEqual(alloc.orderUsed, ['C-SHOP', 'C-HOUSE']);
});
test('fix17 combined null options and throwing getters never crash', () => {
  const rows = [{ id: 'C-1', customer: 'CUST-1', amount: 1000 }];
  const a = allocateCombinedPayment({ customer: 'CUST-1', amount: 100 }, rows, null);
  assert.equal(a.allocatedTotalCents, 10000);
  const b = normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', get amount() { throw new Error('x'); }, amountCents: 50000 });
  assert.equal(b.amountCents, 50000);
});
test('fix18 combined unsafe cents never print as money', () => {
  assert.equal(formatCombinedCents(2 ** 60), '—');
  assert.equal(formatCombinedCents(150050), 'Rs. 1500.50');
});
test('fix19 combined CSV formula injection and CR quoting', () => {
  const view = { customer: 'CUST-1', totalAmountCents: 20000, totalOutstandingCents: 20000, connections: [
    { connectionId: 'C-1', label: '=SUM(A1:A9)', month: '', amountCents: 10000, outstandingCents: 10000 },
    { connectionId: 'C-2', label: 'A\rB', month: '', amountCents: 10000, outstandingCents: 10000 },
  ] };
  const csv = combinedDuesCsv(view);
  assert.ok(csv.includes("'=SUM"));
  assert.ok(csv.includes('"A\rB"'));
});
test('fix20 combined forged view never crashes or forges a line', () => {
  const s = combinedDuesSummaryText({ customer: 'CUST\nFAKE', connectionCount: 99, totalOutstandingCents: 100, totalAmountCents: 100, connections: 'nope' });
  assert.ok(!s.includes('\n'));
  assert.equal(typeof combinedDuesHtml({ customer: 'CUST-1', connections: 'nope', totalOutstandingCents: 0 }), 'string');
  assert.equal(typeof combinedDuesCsv({ customer: 'CUST-1', connections: null, totalAmountCents: 0, totalOutstandingCents: 0 }), 'string');
});
