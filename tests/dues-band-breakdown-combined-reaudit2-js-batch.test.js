import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCustomersByDuesBand, normalizeDuesBandFilter } from '../dues-band-filter.js';
import { duesBreakdownByMonth, duesBreakdownSectionHtml } from '../dues-breakdown-by-month.js';
import {
  validCombinedMonth, validCombinedDate, combinedDuesAmountCents,
  normalizeConnectionDues, defaultConnectionOrder, buildCombinedDuesView,
  allocateCombinedPayment, formatCombinedCents, combinedDuesSummaryText, combinedDuesCsv,
} from '../combined-dues.js';

// Pattern-fake fixtures only. Dues band/breakdown/combined re-audit 2: 19 counted fixes.
const alloc = (map) => ({ forMonth: (id, month) => ({ billAmountCents: 200000, balanceDueCents: map[month] ?? 0 }) });

test('fix1 band label-form spellings normalize to their band', () => {
  assert.deepEqual(['Rs 1,001-2,000', '1001-2000 PKR', 'Up to Rs 1,000', 'Over Rs. 2,000', 'Owes nothing'].map((v) => normalizeDuesBandFilter(v)),
    ['1001-2000', '1001-2000', 'up-to-1000', 'over-2000', 'none']);
});
test('fix2 band gone variants: y/enabled/2 flags, punctuated and Urdu status, state fallback', () => {
  const rows = [{ id: 'C1', deleted: 'y' }, { id: 'C2', archived: 'enabled' }, { id: 'C3', deleted: 2 },
    { id: 'C4', status: 'deleted.' }, { id: 'C5', status: '—', state: 'archived' }, { id: 'C6', status: 'حذف شدہ' }, { id: 'C9' }];
  assert.deepEqual(filterCustomersByDuesBand(rows, 'all').map((c) => c.id), ['C9']);
});
test('fix3 band punctuated placeholder ids never dedupe distinct customers', () => {
  assert.equal(filterCustomersByDuesBand([{ id: 'null.' }, { id: 'null.' }, { id: '—' }, { id: '—' }, { id: 'C9' }], 'all').length, 5);
});
test('fix4 band fullwidth id variant is the same customer once', () => {
  assert.equal(filterCustomersByDuesBand([{ id: 'Ｃ9001' }, { id: 'C9001' }, { id: 'C9002' }], 'all').length, 2);
});
test('fix5 breakdown slash/dot months read and merge with the dash month', () => {
  const view = duesBreakdownByMonth({ id: 'C1', bills: [{ month: '2026/11' }, { month: '2026.11' }, { month: '2026-12' }] }, alloc({}));
  assert.deepEqual(view.rows.map((r) => r.month), ['2026-11', '2026-12']);
});
test('fix6 breakdown manual cents: plus sign, .00 tail, currency rupees', () => {
  assert.deepEqual(['+1500', '1,500.00', 'Rs 1,500'].map((v) => duesBreakdownByMonth({ id: 'C1', bills: [] }, null, v).manualBaqayaCents),
    [1500, 1500, 150000]);
});
test('fix7 breakdown projection held on punctuated status and state fallback', () => {
  for (const proj of [{ status: 'paused.' }, { status: 'free-connection' }, { status: '—', state: 'paused' }]) {
    const html = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, undefined,
      { targetMonth: '2027-01', projectedDue: 1000, ...proj });
    assert.ok(!html.includes('Projected'), JSON.stringify(proj));
  }
});
test('fix8 breakdown formatter returning an object falls back, never prints it', () => {
  assert.ok(!duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, () => ({})).includes('[object'));
});
test('fix9 breakdown placeholder labels fall back to the real words', () => {
  const html = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, { heading: '—', none: 'null', total: 'unknown' });
  assert.ok(html.includes('Dues by month') && html.includes('No bills recorded yet.') && html.includes('Total still owed'));
});
test('fix10 breakdown gone bill variants never show a month', () => {
  const cust = { id: 'C1', bills: [{ month: '2026-08', deleted: 'y' }, { month: '2026-09', status: 'archived!' },
    { month: '2026-10', status: '—', state: 'deleted' }, { month: '2026-11' }] };
  assert.deepEqual(duesBreakdownByMonth(cust, alloc({})).rows.map((r) => r.month), ['2026-11']);
});
test('fix11 combined placeholder id/customer refused, placeholder label cleared', () => {
  assert.equal(normalizeConnectionDues({ id: 'null', customer: 'CUST-1', amount: 100 }), null);
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'unknown', amount: 100 }), null);
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', label: '—', amount: 100 }).label, '');
});
test('fix12 combined amount currency, plus, leading-dot and slash forms', () => {
  assert.deepEqual([{ amount: 'Rs 1,500' }, { amount: '+1500' }, { amount: '.50' }, { amount: '1500/-' }]
    .map((v) => combinedDuesAmountCents(v)), [150000, 150000, 50, 150000]);
});
test('fix13 combined slash month/date read, month stored canonical', () => {
  assert.equal(validCombinedMonth('2026/09'), true);
  assert.equal(validCombinedDate('2026/09/05'), true);
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', month: '2026/09', amount: 100 }).month, '2026-09');
});
test('fix14 combined cents print grouped', () => {
  assert.equal(formatCombinedCents(15000000), 'Rs. 150,000.00');
  assert.equal(formatCombinedCents(150050), 'Rs. 1500.50');
});
test('fix15 combined CSV fullwidth, zero-width and spaced formulas stay inert', () => {
  const view = { customer: 'CUST-1', totalAmountCents: 30000, totalOutstandingCents: 30000, connections: [
    { connectionId: 'C-1', label: '＝SUM(A1)', month: '', amountCents: 10000, outstandingCents: 10000 },
    { connectionId: 'C-2', label: '\u200b=SUM(A1)', month: '', amountCents: 10000, outstandingCents: 10000 },
    { connectionId: 'C-3', label: ' =SUM(A1)', month: '', amountCents: 10000, outstandingCents: 10000 }] };
  const csv = combinedDuesCsv(view);
  assert.ok(!csv.includes(',＝SUM') && !csv.includes(',\u200b=') && !csv.includes(', ='));
  assert.equal((csv.match(/'=SUM/g) || []).length, 3);
});
test('fix16 combined tie order is natural: C2 before C10', () => {
  assert.deepEqual(defaultConnectionOrder([
    { id: 'C10', customer: 'CUST-1', month: '2026-09', amount: 100 },
    { id: 'C2', customer: 'CUST-1', month: '2026-09', amount: 100 }]), ['C2', 'C10']);
});
test('fix17 combined forged view totals recompute from its rows', () => {
  const view = { customer: 'CUST-1', totalAmountCents: 999999, totalOutstandingCents: 888888, connections: [
    { connectionId: 'C-1', label: 'House', month: '2026-09', amountCents: 10000, outstandingCents: 5000 }] };
  assert.ok(combinedDuesSummaryText(view).includes('Rs. 50.00'));
  assert.ok(combinedDuesCsv(view).includes('COMBINED TOTAL,,10000,5000'));
});
test('fix18 combined custom order naming nobody usable records no reason', () => {
  const a = allocateCombinedPayment({ customer: 'CUST-1', amount: 100 },
    [{ id: 'C-1', customer: 'CUST-1', month: '2026-09', amount: 1000 }],
    { order: ['C-NOPE'], orderReason: 'Shop first' });
  assert.deepEqual(a.orderUsed, ['C-1']);
  assert.equal(a.orderReason, '');
});
test('fix19 combined gone variants excluded from the view', () => {
  const view = buildCombinedDuesView('CUST-1', [
    { id: 'C-1', customer: 'CUST-1', amount: 100, deleted: 'y' },
    { id: 'C-2', customer: 'CUST-1', amount: 100, status: 'archived.' },
    { id: 'C-3', customer: 'CUST-1', amount: 100, status: '—', state: 'deleted' },
    { id: 'C-4', customer: 'CUST-1', amount: 100 }]);
  assert.equal(view.connectionCount, 1);
});
