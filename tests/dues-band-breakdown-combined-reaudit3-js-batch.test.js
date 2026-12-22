import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCustomersByDuesBand, normalizeDuesBandFilter, duesBandForCents } from '../dues-band-filter.js';
import { duesBreakdownByMonth, duesBreakdownSectionHtml } from '../dues-breakdown-by-month.js';
import {
  validCombinedMonth, combinedDuesAmountCents, normalizeConnectionDues,
  normalizeConnectionDuesList, allocateCombinedPayment, combinedDuesHtml, combinedDuesCsv,
} from '../combined-dues.js';

// Pattern-fake fixtures only. Dues band/breakdown/combined re-audit 3: 20 counted fixes.
const alloc = (map) => ({ forMonth: (id, month) => ({ billAmountCents: 200000, balanceDueCents: map[month] ?? 0 }) });

test('fix1 band bracket/quoted/punctuated spellings normalize', () => {
  assert.deepEqual(['[over-2000].', '"up-to-1000"', '(1001-2000)', 'over 2000 rupees.'].map((v) => normalizeDuesBandFilter(v)),
    ['over-2000', 'up-to-1000', '1001-2000', 'over-2000']);
});
test('fix2 band Urdu labels normalize', () => {
  assert.deepEqual(['کوئی بقایا نہیں', '۱٬۰۰۰ روپے تک', '۱٬۰۰۱ تا ۲٬۰۰۰ روپے', '۲٬۰۰۰ روپے سے اوپر'].map((v) => normalizeDuesBandFilter(v)),
    ['none', 'up-to-1000', '1001-2000', 'over-2000']);
});
test('fix3 band bracket/tatweel id dedupe, stored spelling kept', () => {
  const r = filterCustomersByDuesBand([{ id: '[C9001].' }, { id: 'C9001' }, { id: 'Cـ9002' }, { id: 'C9002' }], 'all');
  assert.equal(r.length, 2); assert.equal(r[0].id, '[C9001].');
});
test('fix4 band compound placeholder ids never dedupe distinct customers', () => {
  assert.equal(filterCustomersByDuesBand([{ id: 'null/unknown' }, { id: 'null/unknown' }, { id: 'n/a - none' }, { id: 'n/a - none' }], 'all').length, 4);
});
test('fix5 band gone bracket flag, Urdu haan, compound and Urdu-stop status', () => {
  const rows = [{ id: 'C1', deleted: '(yes)' }, { id: 'C2', archived: 'ہاں' }, { id: 'C3', status: 'deleted/archived' }, { id: 'C4', status: 'حذف شدہ۔' }, { id: 'C9' }];
  assert.deepEqual(filterCustomersByDuesBand(rows, 'all').map((c) => c.id), ['C9']);
});
test('fix6 band fallback customerId dedupes, numeric id kept', () => {
  assert.equal(filterCustomersByDuesBand([{ customerId: 'C9001' }, { id: 'c9001' }, { customer_id: 42 }, { id: '042' }, { id: 'C9' }], 'all').length, 3);
  assert.equal(duesBandForCents('1500'), 'none');
});
test('fix7 breakdown single-digit slash/dot/dash months canonical and merge', () => {
  const v = duesBreakdownByMonth({ id: 'C1', bills: [{ month: '2026-9' }, { month: '2026/9/5' }, { month: '2026.10.5' }] }, alloc({}));
  assert.deepEqual(v.rows.map((r) => r.month), ['2026-09', '2026-10']);
});
test('fix8 breakdown bracket month and fallback billMonth fields', () => {
  const v = duesBreakdownByMonth({ id: 'C1', bills: [{ month: '[2026-09].' }, { billMonth: '2026-10' }, { billingMonth: '2026-11' }] }, alloc({}));
  assert.deepEqual(v.rows.map((r) => r.month), ['2026-09', '2026-10', '2026-11']);
});
test('fix9 breakdown manual Urdu rupee, colon and fullwidth amounts', () => {
  assert.deepEqual(['۱٬۵۰۰ روپے', 'PKR: 1,500', 'Ｒｓ 500'].map((v) => duesBreakdownByMonth({ id: 'C1', bills: [] }, null, v).manualBaqayaCents),
    [150000, 150000, 50000]);
});
test('fix10 breakdown compound placeholder labels fall back, pure Urdu kept', () => {
  const h = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, { heading: 'null/unknown', none: 'n/a - none', total: 'unknown/null' });
  assert.ok(h.includes('Dues by month') && h.includes('No bills recorded yet.') && h.includes('Total still owed'));
  assert.ok(duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, { heading: 'مہینہ وار بقایا' }).includes('مہینہ وار بقایا'));
});
test('fix11 breakdown fallback summary and customer fields', () => {
  const v = duesBreakdownByMonth({ customerId: '[C1].', bills: [{ month: '2026-09' }] },
    { forMonth: (id) => (id === 'C1' ? { billedCents: 200000, balanceCents: 50000 } : null) });
  assert.equal(v.customerId, 'C1'); assert.equal(v.rows[0].billedCents, 200000); assert.equal(v.rows[0].stillOwedCents, 50000);
});
test('fix12 breakdown projection single-digit month, Urdu rupee, bracket-held status', () => {
  const ok = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, undefined, { targetMonth: '2027-1', projectedDue: '۱۰۰۰ روپے', status: 'active' });
  const held = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, undefined, { targetMonth: '2027-01', projectedDue: 1000, status: '(paused)' });
  assert.ok(ok.includes('Jan 2027 Projected: PKR 1,000')); assert.ok(!held.includes('Projected'));
});
test('fix13 breakdown formatter compound placeholder falls back, Urdu kept', () => {
  const h = duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, () => 'null/unknown');
  assert.ok(h.includes('PKR 0') && !h.includes('null/unknown'));
  assert.ok(duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, () => 'کوئی بقایا نہیں').includes('کوئی بقایا نہیں'));
});
test('fix14 combined bracket/tatweel id and customer dedupe, label view, Urdu kept', () => {
  const rows = normalizeConnectionDuesList([
    { id: '[C-1].', customer: '[CUST-1]', label: '[House].', amount: 100 },
    { id: 'C-1', customer: 'CUST-1', label: 'Other', amount: 100 },
    { id: 'Cـ-2', customer: 'CUST-1', label: 'دکان', amount: 100 },
    { id: 'C-2', customer: 'cust-1', label: 'Shop', amount: 100 }]);
  assert.equal(rows.length, 2); assert.equal(rows[0].label, 'House'); assert.equal(rows[1].label, 'دکان');
});
test('fix15 combined compound placeholder refused/cleared, pure Urdu kept', () => {
  assert.equal(normalizeConnectionDues({ id: 'null/unknown', customer: 'CUST-1', amount: 100 }), null);
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'n/a - none', amount: 100 }), null);
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', label: 'unknown/null', amount: 100 }).label, '');
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', label: 'گھر', amount: 100 }).label, 'گھر');
});
test('fix16 combined Urdu rupee, colon and fullwidth amounts', () => {
  assert.deepEqual([{ amount: '۱٬۵۰۰ روپے' }, { amount: 'PKR: 500' }, { amount: 'Ｒｓ 250' }].map((v) => combinedDuesAmountCents(v)),
    [150000, 50000, 25000]);
});
test('fix17 combined fallback connectionId/customerId/name fields', () => {
  const r = normalizeConnectionDues({ connectionId: 'C-1', customerId: 'CUST-1', name: 'House', amount: 100 });
  assert.equal(r.id, 'C-1'); assert.equal(r.customer, 'CUST-1'); assert.equal(r.label, 'House');
});
test('fix18 combined month single-digit/bracket canonical in normalize, strict validator kept', () => {
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', month: '2026-9', amount: 100 }).month, '2026-09');
  assert.equal(normalizeConnectionDues({ id: 'C-1', customer: 'CUST-1', month: '[2026/10].', amount: 100 }).month, '2026-10');
  assert.equal(validCombinedMonth('2026-9'), false);
});
test('fix19 combined custom order bracket id, compound reason refused, payment bracket view', () => {
  const rows = [{ id: 'C-HOUSE', customer: 'CUST-1', month: '2026-09', amount: 1000 }, { id: 'C-SHOP', customer: 'CUST-1', month: '2026-10', amount: 1000 }];
  const a = allocateCombinedPayment({ id: '[PAY-1].', customer: '[CUST-1]', amount: 100 }, rows, { order: ['[c-shop].'], orderReason: 'Shop first' });
  assert.equal(a.orderUsed[0], 'C-SHOP'); assert.equal(a.paymentId, 'PAY-1');
  assert.equal(allocateCombinedPayment({ customer: 'CUST-1', amount: 100 }, rows, { order: ['C-SHOP'], orderReason: 'null/unknown' }), null);
});
test('fix20 combined HTML/CSV bracket label view and canonical allocation match', () => {
  const view = { customer: '[CUST-1].', totalAmountCents: 10000, totalOutstandingCents: 10000, connections: [
    { connectionId: '[C-1].', label: '[House].', month: '2026-09', amountCents: 10000, outstandingCents: 10000 }] };
  const a = { amountCents: 5000, allocatedTotalCents: 5000, unallocatedCents: 0, lines: [{ connectionId: 'C-1', allocatedCents: 5000, remainingCents: 5000 }] };
  assert.ok(combinedDuesHtml(view, a).includes('>House<'));
  assert.ok(combinedDuesCsv(view, a).includes('CUST-1,House,2026-09,10000,10000,5000,5000'));
});
