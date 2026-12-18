// Dues List defaulter-risk / dues-band / dues-breakdown JS batch —
// 20 verified fixes. Pattern-fake data only; no real customer record.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDefaulter,
  classifyCustomerDefaulter,
  classifyDefaulterFromMonths,
  deriveDefaulterInputs,
  waadaReliabilityScore,
  computeFirstLate,
  segmentTemplateType,
  segmentStudioTemplateId,
  segmentLabelKey,
  defaulterSegmentChipHtml,
  defaulterSegmentLabel,
} from '../defaulter-risk-segment.js';
import {
  normalizeDuesBandFilter,
  duesBandFilterLabel,
  duesBandForCents,
  duesBandFilterMatches,
  filterCustomersByDuesBand,
  duesBandTotalCents,
} from '../dues-band-filter.js';
import {
  duesBreakdownByMonth,
  duesBreakdownSectionHtml,
} from '../dues-breakdown-by-month.js';

const noAlloc = { forMonth: () => null };
const allocMap = (m) => ({ forMonth: (id, month) => m[month] ?? null });

test('1 risk: string/Urdu-digit counts classify, boolean is not a count', () => {
  assert.equal(classifyDefaulter({}, { monthsWithArrears: '۲', brokenWaada: 0, reliability: 100, firstLate: false }).segment, 'chronic');
  assert.equal(waadaReliabilityScore({ kept: '4', total: '5' }), 80);
  assert.equal(classifyDefaulter({}, { monthsWithArrears: 1, brokenWaada: '0', reliability: '۸۰', firstLate: true }).segment, 'polite');
  assert.notEqual(classifyDefaulter({}, { monthsWithArrears: 1, brokenWaada: true, reliability: 100, firstLate: false }).segment, 'chronic');
});

test('2 risk: month-key variants fold once, year 0000 refused, datetime current month read', () => {
  const c = { id: 'C1', bills: [{ month: '2026-11-01', dueAmount: 1500 }, { month: '۲۰۲۶-۱۲​', dueAmount: 1500 }, { month: '0000-01', dueAmount: 9000 }] };
  const d = deriveDefaulterInputs(c, { customers: [c] }, '2026-12-18', noAlloc);
  assert.deepEqual(d.unpaidMonths, ['2026-11', '2026-12']);
  assert.equal(d.outstanding, 3000);
  assert.equal(computeFirstLate(['2026-12-01'], '2026-12-18', 0), true);
  assert.equal(classifyDefaulterFromMonths({ id: 'C1' }, { outstanding: 1500, unpaidMonths: ['2026-12', '2026-12-01', '۲۰۲۶-۱۲'], todayStr: '2026-12-18' }).derived.monthsWithArrears, 1);
});

test('3 risk: grouped/fullwidth amounts read, fractional cent refused', () => {
  const mk = (amt) => ({ id: 'C1', bills: [{ month: '2026-12', dueAmount: amt }] });
  assert.equal(deriveDefaulterInputs(mk('1,500'), { customers: [] }, '2026-12-18', noAlloc).outstanding, 1500);
  assert.equal(deriveDefaulterInputs(mk('１５００'), { customers: [] }, '2026-12-18', noAlloc).outstanding, 1500);
  assert.equal(deriveDefaulterInputs(mk(10.999), { customers: [] }, '2026-12-18', noAlloc).outstanding, 0);
  assert.equal(classifyDefaulterFromMonths({ id: 'C1' }, { outstanding: '۱,۵۰۰', unpaidMonths: ['2026-12'], todayStr: '2026-12-18' }).derived.outstanding, 1500);
});

test('4 risk: FREE/deleted/opt-out population variants excluded', () => {
  const mk = (x) => ({ id: 'C1', bills: [{ month: '2026-12', dueAmount: 1500 }], ...x });
  const st = (c) => ({ customers: [c] });
  assert.equal(classifyCustomerDefaulter(mk({ isFreeConnection: 'true' }), st(mk({})), '2026-12-18', noAlloc), null);
  assert.equal(classifyCustomerDefaulter(mk({ status: 'deleted' }), st(mk({})), '2026-12-18', noAlloc), null);
  assert.equal(classifyCustomerDefaulter(mk({ optOut: true }), st(mk({})), '2026-12-18', noAlloc), null);
  assert.notEqual(classifyCustomerDefaulter(mk({}), st(mk({})), '2026-12-18', noAlloc), null);
});

test('5 risk: deleted bill month is not arrears', () => {
  const c = { id: 'C1', bills: [{ month: '2026-11', dueAmount: 1500, status: 'deleted' }, { month: '2026-12', dueAmount: 1500 }] };
  const alloc = allocMap({ '2026-11': { balanceDueCents: 150000 }, '2026-12': { balanceDueCents: 150000 } });
  const d = deriveDefaulterInputs(c, { customers: [c] }, '2026-12-18', alloc);
  assert.deepEqual(d.unpaidMonths, ['2026-12']);
  assert.equal(d.outstanding, 1500);
});

test('6 risk: segment id variants normalize everywhere', () => {
  assert.equal(segmentTemplateType(' Chronic '), 'disconnection');
  assert.equal(segmentStudioTemplateId('CHRONIC', { brokenWaada: '1' }), 'brokenWaada');
  assert.equal(segmentLabelKey('polite​'), 'riskseg_polite');
  assert.ok(defaulterSegmentChipHtml({ segment: 'CHRONIC' }, 'en').includes('badge-danger'));
  assert.ok(defaulterSegmentLabel({ segment: ' Polite ' }, 'en').includes('Polite Reminder'));
});

test('7 risk: throwing allocation lookup falls back to bill amount', () => {
  const c = { id: 'C1', bills: [{ month: '2026-12', dueAmount: 1500 }] };
  const boom = { forMonth() { throw new Error('boom'); } };
  assert.equal(deriveDefaulterInputs(c, { customers: [c] }, '2026-12-18', boom).outstanding, 1500);
});

test('8 band: filter aliases normalize to the four bands', () => {
  assert.equal(normalizeDuesBandFilter('up_to_1000'), 'up-to-1000');
  assert.equal(normalizeDuesBandFilter('up to 1000'), 'up-to-1000');
  assert.equal(normalizeDuesBandFilter('over 2000'), 'over-2000');
  assert.equal(normalizeDuesBandFilter('1001–2000'), '1001-2000');
  assert.equal(normalizeDuesBandFilter('up-to-١٠٠٠'), 'up-to-1000');
  assert.equal(normalizeDuesBandFilter('none​'), 'none');
  assert.equal(duesBandFilterLabel('over_2000'), 'Over Rs 2,000');
});

test('9 band: fraction of a cent above an edge crosses it, string/boolean stay nothing owed', () => {
  assert.equal(duesBandForCents(0.4), 'up-to-1000');
  assert.equal(duesBandForCents(100000.4), '1001-2000');
  assert.equal(duesBandForCents(200000.4), 'over-2000');
  assert.equal(duesBandForCents('1500'), 'none');
  assert.equal(duesBandForCents(true), 'none');
});

test('10 band: duplicate customer id variants listed once', () => {
  const list = [{ id: 'C-1', bills: [] }, { id: 'c-1', bills: [] }, { id: 'C-١', bills: [] }, { id: 'C-​1', bills: [] }, { id: 7, bills: [] }, { id: '٧', bills: [] }, { id: ' C-2 ', bills: [] }];
  assert.equal(filterCustomersByDuesBand(list, 'all', { allocations: noAlloc }).length, 3);
});

test('11 band: archived/deleted/opt-out customers never listed or totalled', () => {
  const alloc = allocMap({ '2026-12': { balanceDueCents: 250000 } });
  const mk = (x) => ({ id: 'C1', bills: [{ month: '2026-12' }], ...x });
  assert.equal(duesBandFilterMatches(mk({ archived: true }), 'over-2000', { allocations: alloc }), false);
  assert.equal(duesBandFilterMatches(mk({ status: 'deleted' }), 'all', { allocations: alloc }), false);
  assert.equal(filterCustomersByDuesBand([mk({ optOut: true }), { id: 'C2', bills: [{ month: '2026-12' }] }], 'over-2000', { allocations: alloc }).length, 1);
  assert.equal(duesBandTotalCents([mk({ archived: 'yes' })], 'over-2000', { allocations: alloc }), 0);
});

test('12 band: throwing allocation lookup reads as nothing owed', () => {
  const boom = { forMonth() { throw new Error('boom'); } };
  const c = { id: 'C1', bills: [{ month: '2026-12' }] };
  assert.equal(duesBandFilterMatches(c, 'none', { allocations: boom }), true);
  assert.equal(duesBandTotalCents([c], 'all', { allocations: boom }), 0);
});

test('13 band: total ceils fractional cents and caps at safe integer', () => {
  const frac = { forMonth: () => ({ balanceDueCents: 100000.4 }) };
  const mk = (id) => ({ id, bills: [{ month: '2026-12' }] });
  assert.equal(duesBandTotalCents([mk('A'), mk('B')], 'all', { allocations: frac }), 200002);
  const huge = { forMonth: () => ({ balanceDueCents: 9007199254740991 }) };
  assert.equal(duesBandTotalCents([mk('A'), mk('B'), mk('C')], 'all', { allocations: huge }), Number.MAX_SAFE_INTEGER);
});

test('14 breakdown: month variants fold once, year 0000 refused', () => {
  const c = { id: 'CUST-1', bills: [{ month: '2026-12-01' }, { month: '۲۰۲۶-۱۱​' }, { month: '2026-12' }, { month: '0000-01' }] };
  assert.deepEqual(duesBreakdownByMonth(c, noAlloc, 0).rows.map((r) => r.month), ['2026-11', '2026-12']);
});

test('15 breakdown: string summary cents read, garbage balance never settled', () => {
  const c = { id: 'CUST-1', bills: [{ month: '2026-12' }] };
  const ok = duesBreakdownByMonth(c, allocMap({ '2026-12': { billAmountCents: '300000', balanceDueCents: '١٠٠٠٠٠' } }), 0);
  assert.equal(ok.rows[0].priced, true);
  assert.equal(ok.rows[0].stillOwedCents, 100000);
  assert.equal(ok.rows[0].settled, false);
  const bad = duesBreakdownByMonth(c, allocMap({ '2026-12': { billAmountCents: 300000, balanceDueCents: true } }), 0);
  assert.equal(bad.rows[0].priced, false);
  assert.equal(bad.rows[0].settled, false);
});

test('16 breakdown: manual amount string/Urdu/grouped read, fractional cent refused', () => {
  const c = { id: 'CUST-1', bills: [] };
  assert.equal(duesBreakdownByMonth(c, noAlloc, '50000').manualBaqayaCents, 50000);
  assert.equal(duesBreakdownByMonth(c, noAlloc, '٥٠,٠٠٠').manualBaqayaCents, 50000);
  assert.equal(duesBreakdownByMonth(c, noAlloc, 50000.5).manualBaqayaCents, 0);
  assert.equal(duesBreakdownByMonth(c, noAlloc, true).manualBaqayaCents, 0);
});

test('17 breakdown: cancelled bill month excluded', () => {
  const c = { id: 'CUST-1', bills: [{ month: '2026-11', status: 'cancelled' }, { month: '2026-12' }] };
  const v = duesBreakdownByMonth(c, allocMap({ '2026-11': { billAmountCents: 100000, balanceDueCents: 100000 }, '2026-12': { billAmountCents: 100000, balanceDueCents: 50000 } }), 0);
  assert.deepEqual(v.rows.map((r) => r.month), ['2026-12']);
  assert.equal(v.totalStillOwedCents, 50000);
});

test('18 breakdown: projection variants read, paused/free omitted, paisa shown', () => {
  const c = { id: 'CUST-1', bills: [{ month: '2026-12' }] };
  const alloc = allocMap({ '2026-12': { billAmountCents: 100050, balanceDueCents: 100050 } });
  const h1 = duesBreakdownSectionHtml(c, alloc, 0, {}, undefined, { targetMonth: '2027-01-01', projectedDue: '١٠٠٠', status: 'active' });
  assert.ok(h1.includes('PKR 1,000.50 Due'));
  assert.ok(h1.includes('Jan 2027 Projected: PKR 1,000'));
  const h2 = duesBreakdownSectionHtml(c, alloc, 0, {}, undefined, { targetMonth: '2027-01', projectedDue: 1000, state: ' Paused ' });
  assert.ok(!h2.includes('Projected'));
  const h3 = duesBreakdownSectionHtml(c, alloc, 0, {}, undefined, { targetMonth: '2027-01', projectedDue: 1000, status: 'FREE' });
  assert.ok(!h3.includes('Projected'));
});

test('19 breakdown: heading forge collapsed, throwing formatter falls back', () => {
  const c = { id: 'CUST-1', bills: [] };
  const h = duesBreakdownSectionHtml(c, noAlloc, 50000, { heading: 'Dues\nFake‮Row' }, () => { throw new Error('fmt'); });
  assert.ok(!h.includes('\n'));
  assert.ok(!h.includes('‮'));
  assert.ok(h.includes('Dues FakeRow'));
  assert.ok(h.includes('PKR 500'));
});

test('20 breakdown: throwing allocations not priced, customer id variant folds', () => {
  const c = { id: ' CUST-١​ ', bills: [{ month: '2026-12' }] };
  const boom = { forMonth() { throw new Error('boom'); } };
  const v = duesBreakdownByMonth(c, boom, 50000);
  assert.equal(v.customerId, 'CUST-1');
  assert.equal(v.rows[0].priced, false);
  assert.equal(v.profileTotalCents, 50000);
});
