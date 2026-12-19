import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCustomersByDuesBand, normalizeDuesBandFilter, duesBandFilterMatches } from '../dues-band-filter.js';
import { duesBreakdownByMonth, duesBreakdownSectionHtml } from '../dues-breakdown-by-month.js';
import { setLiveWaada, clearLiveWaadaIfMatched } from '../waada-write.js';

// Pattern-fake fixtures only. Dues re-audit batch: 20 counted fixes.
test('fix1 placeholder ids never dedupe distinct customers', () => {
  assert.equal(filterCustomersByDuesBand([{ id: 'null' }, { id: 'NULL' }, { id: '-' }, { id: 'n/a' }, { id: 'undefined' }], 'all').length, 5);
});
test('fix2 opted-out status customers are gone', () => {
  assert.deepEqual(filterCustomersByDuesBand([{ id: 'C1', status: 'opted-out' }, { id: 'C2', status: 'opted out' }, { id: 'C9' }], 'all').map((c) => c.id), ['C9']);
});
test('fix3 flag strings 1/on are gone, 0/off stay live', () => {
  assert.deepEqual(filterCustomersByDuesBand([{ id: 'C1', archived: '1' }, { id: 'C2', deleted: 'on' }, { id: 'C3', archived: '0' }, { id: 'C4', deleted: 'off' }], 'all').map((c) => c.id), ['C3', 'C4']);
});
test('fix4 throwing id/status getters never crash the list', () => {
  assert.equal(filterCustomersByDuesBand([{ get id() { throw new Error('x'); } }, { id: 'C9', get status() { throw new Error('x'); } }], 'all').length, 2);
});
test('fix5 compact band spellings fold', () => {
  assert.deepEqual(['over2000', 'upto1000', '1001to2000'].map((v) => normalizeDuesBandFilter(v)), ['over-2000', 'up-to-1000', '1001-2000']);
});
test('fix6 array rows are not customers', () => {
  assert.equal(filterCustomersByDuesBand([[], { id: 'C1' }], 'all').length, 1);
});
test('fix7 throwing allocations getter reads as nothing owed', () => {
  assert.equal(duesBandFilterMatches({ id: 'C1' }, 'none', { get allocations() { throw new Error('x'); } }), true);
});
test('fix8 Feb 29 only in a leap year', () => {
  assert.deepEqual(duesBreakdownByMonth({ id: 'C1', bills: [{ month: '2025-02-29' }, { month: '2024-02-29' }] }, null).rows.map((r) => r.month), ['2024-02']);
});
test('fix9 throwing summary field is not priced, never settled', () => {
  const row = duesBreakdownByMonth({ id: 'C1', bills: [{ month: '2026-01' }] }, { forMonth: () => ({ get billAmountCents() { throw new Error('x'); }, balanceDueCents: 0 }) }).rows[0];
  assert.equal(row.priced, false);
  assert.equal(row.settled, false);
});
test('fix10 formatter returning null falls back, never prints null', () => {
  assert.ok(!duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, () => null).includes('null'));
});
test('fix11 negative billed figure is not priced, never settled', () => {
  const row = duesBreakdownByMonth({ id: 'C1', bills: [{ month: '2026-01' }] }, { forMonth: () => ({ billAmountCents: -5000, balanceDueCents: 3000 }) }).rows[0];
  assert.equal(row.priced, false);
  assert.equal(row.settled, false);
});
test('fix12 paused/free projection variants stay held', () => {
  for (const status of ['paused-plan', 'free_plan', 'on pause']) {
    assert.ok(!duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, undefined, { targetMonth: '2026-02', projectedDue: 1000, status }).includes('Projected'), status);
  }
});
test('fix13 throwing bills getter reads as no bills', () => {
  assert.equal(duesBreakdownByMonth({ id: 'C1', get bills() { throw new Error('x'); } }, null).rows.length, 0);
});
test('fix14 projection Urdu grouped amount folds', () => {
  assert.ok(duesBreakdownSectionHtml({ id: 'C1', bills: [] }, null, 0, {}, undefined, { targetMonth: '2026-02', projectedDue: '۱٬۰۰۰', status: 'active' }).includes('Projected'));
});
test('fix15 numeric customer id mirrors and clears', () => {
  assert.equal(setLiveWaada({ id: 123 }, [], { promiseDate: '2026-12-25', promiseAmount: 1000 }).mirrorStatus, 'written');
  assert.equal(clearLiveWaadaIfMatched({ id: 123, promiseDate: '2026-12-25', promiseAmount: 1000 }, { customer: '123', promisedDate: '2026-12-25', amountPromised: 1000 }).promiseDate, undefined);
});
test('fix16 clear folds Urdu date and grouped amount', () => {
  assert.equal(clearLiveWaadaIfMatched({ id: 'C1', promiseDate: '2026-12-25', promiseAmount: 1000 }, { customer: 'C1', promisedDate: '۲۰۲۶-۱۲-۲۵', amountPromised: '۱٬۰۰۰' }).promiseDate, undefined);
});
test('fix17 boolean promise amount is never Rs 1', () => {
  assert.equal(clearLiveWaadaIfMatched({ id: 'C1', promiseDate: '2026-12-25', promiseAmount: true }, { customer: 'C1', promisedDate: '2026-12-25', amountPromised: 1 }).promiseDate, '2026-12-25');
});
test('fix18 null options throw the clean invalid-date error', () => {
  assert.throws(() => setLiveWaada({ id: 'C1' }, [], null), /Promise date must be YYYY-MM-DD/);
});
test('fix19 a broken record never clears the live promise', () => {
  assert.equal(clearLiveWaadaIfMatched({ id: 'C1', promiseDate: '2026-12-25', promiseAmount: 1000 }, { customer: 'C1', promisedDate: '2026-12-25', amountPromised: 1000, status: 'broken' }).promiseDate, '2026-12-25');
});
test('fix20 bidi-marked customer id folds in mirror and clear', () => {
  assert.equal(setLiveWaada({ id: '\u200bC1\u200f' }, [], { promiseDate: '2026-12-25', promiseAmount: 1000 }).records[0].customer, 'C1');
  assert.equal(clearLiveWaadaIfMatched({ id: 'C1', promiseDate: '2026-12-25', promiseAmount: 1000 }, { customer: '\u200bC1', promisedDate: '2026-12-25', amountPromised: 1000 }).promiseDate, undefined);
});
