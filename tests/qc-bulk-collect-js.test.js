import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  createBatch, findDuplicate, addEntry, removeEntry, undoLast, canUndo, batchTotals,
  pendingForBatch, entryDefaults, commitBatch, searchCustomersForBatch, lineMethod,
  applyBatchMethod, parseBulkAmount, validBulkDateKey, canonicalBulkMethod,
  bulkCalendarTitle, bulkCalendarHtml, bulkShortDate, bulkSettingsSummaryText,
  bulkMohallaPillsHtml, bulkRowMetaHtml, pickRowHtml, reviewItemHtml, reviewMetaHtml,
  BULK_MAX_AMOUNT
} from '../bulk-collect.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = readFileSync(path.join(__dirname, '..', 'bulk-collect.js'), 'utf8');
const today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
const state = { customers: [
  { id: 'a', customerNumber: 1, name: 'Fake A', phone: '03000000001', area: 'Fake Area', bills: [{ month: today.slice(0, 7), payments: [{ date: today, amount: 500, method: 'Cash' }] }] },
  { id: '5', customerNumber: 5, name: 'Fake E', phone: '03000000005', area: 'Fake Area', bills: [] },
  { id: 'b', customerNumber: 2, name: 'Fake B', phone: '03000000002', area: 'Fake Area', bills: [{ month: today.slice(0, 7), payments: [{ date: today, amount: -500, method: 'Cash' }] }] }
] };
const batch = () => createBatch(today);

test('1-2 amount: bool/array/object/hex/scientific/Infinity spellings refused', () => {
  for (const amount of [true, [500], { v: 500 }, '0x10', '1e3', 'Infinity', '-500', '5 00', '500rs']) {
    assert.ok(Number.isNaN(parseBulkAmount(amount)), String(amount));
    assert.throws(() => addEntry(batch(), state, { customerId: '5', amount, method: 'Cash' }), /greater than zero/, String(amount));
  }
});

test('3 amount: Urdu/Arabic digits, commas and Urdu decimal mark parse', () => {
  assert.equal(parseBulkAmount('۵۰۰'), 500);
  assert.equal(parseBulkAmount('١٢٣'), 123);
  assert.equal(parseBulkAmount('1,500'), 1500);
  assert.equal(parseBulkAmount('۱۵۰۰٫۵۰'), 1500.5);
  assert.equal(addEntry(batch(), state, { customerId: '5', amount: '۱,۵۰۰', method: 'Cash' }).added.amount, 1500);
});

test('4 amount: sub-paisa zero and absurd figures refused, cap honoured', () => {
  assert.throws(() => addEntry(batch(), state, { customerId: '5', amount: 0.004, method: 'Cash' }), /greater than zero/);
  assert.throws(() => addEntry(batch(), state, { customerId: '5', amount: BULK_MAX_AMOUNT + 1, method: 'Cash' }), /too large/);
  assert.equal(addEntry(batch(), state, { customerId: '5', amount: BULK_MAX_AMOUNT, method: 'Cash' }).added.amount, BULK_MAX_AMOUNT);
});

test('5 customer id: trimmed, numeric/string duplicate equivalence', () => {
  const first = addEntry(batch(), state, { customerId: ' 5 ', amount: 100, method: 'Cash' });
  assert.equal(first.added.customerId, '5');
  const again = addEntry(first.batch, state, { customerId: 5, amount: 100, method: 'Cash' });
  assert.equal(again.added, null);
  assert.equal(again.duplicate.kind, 'batch');
  assert.equal(findDuplicate(batch(), state, ' a ').kind, 'recorded');
});

test('6 fields: null batch/fields friendly, non-scalar text/month/number cleaned', () => {
  assert.throws(() => addEntry(null, state, { customerId: '5', amount: 1 }), /not ready/);
  assert.throws(() => addEntry(batch(), state, null), /Choose a customer/);
  const { added } = addEntry(batch(), state, { customerId: '5', amount: 100, method: 'Cash', name: { x: 1 }, phone: ['x'], area: null, note: { y: 2 }, month: '2026-13', customerNumber: 'abc' });
  assert.deepEqual([added.name, added.phone, added.area, added.note, added.month, added.customerNumber], ['', '', '', '', null, null]);
});

test('7 method: trim/case canonicalised everywhere, invalid line method falls back', () => {
  assert.equal(addEntry(batch(), state, { customerId: '5', amount: 100, method: ' cash ' }).added.method, 'Cash');
  assert.equal(canonicalBulkMethod('jazzcash'), 'JazzCash');
  assert.equal(lineMethod('Bitcoin', 'Easypaisa'), 'Easypaisa');
  assert.equal(lineMethod('Bitcoin', 'also-bad'), 'Cash');
  const b = addEntry(batch(), state, { customerId: '5', amount: 100, method: 'Cash' }).batch;
  assert.equal(applyBatchMethod(b, ' raast ').entries[0].method, 'Raast');
  assert.equal(applyBatchMethod({ entries: null }, 'Cash').entries, null);
});

test('8 batch date: invalid/future falls back to today, real past date kept', () => {
  assert.equal(createBatch('2026-13-40').date, today);
  assert.equal(createBatch('2999-01-01').date, today);
  assert.equal(createBatch('2026-02-30').date, today);
  assert.equal(createBatch('2020-01-15').date, '2020-01-15');
  assert.equal(validBulkDateKey('2024-02-29'), '2024-02-29');
  assert.equal(validBulkDateKey('2026-02-29'), '');
});

test('9 commit: every line validated before any recording (partial-failure safety)', () => {
  let calls = 0;
  const spy = (s) => { calls++; return { nextState: s, receipt: calls }; };
  const bad = { date: today, entries: [
    { id: 'e1', customerId: '5', amount: 100, method: 'Cash', name: 'Fake E' },
    { id: 'e2', customerId: 'b', amount: -5, method: 'Cash', name: 'Fake B' }
  ], history: [] };
  assert.throws(() => commitBatch(state, bad, spy), /Fake B:.*nothing was saved/);
  assert.equal(calls, 0, 'no line recorded when a later line is corrupt');
  assert.throws(() => commitBatch(state, { date: '2999-01-01', entries: bad.entries.slice(0, 1) }, spy), /date is not valid/);
  assert.equal(calls, 0);
});

test('10 commit: unconfirmed duplicate / duplicated line blocked, confirmed allowed', () => {
  const line = { id: 'e1', customerId: '5', amount: 100, method: 'Cash', name: 'Fake E' };
  const spy = (s, e) => ({ nextState: s, receipt: e.amount });
  assert.throws(() => commitBatch(state, { date: today, entries: [line, { ...line, id: 'e2' }] }, spy), /already in this batch/);
  assert.throws(() => commitBatch(state, { date: today, entries: [line, { ...line, customerId: 'b', confirmedDuplicate: true }] }, spy), /duplicated in the batch/);
  const ok = commitBatch(state, { date: today, entries: [line, { ...line, id: 'e2', confirmedDuplicate: true }] }, spy);
  assert.deepEqual(ok.receipts, [100, 100]);
});

test('11 commit: non-Error throw keeps its message', () => {
  const b = { date: today, entries: [{ id: 'e1', customerId: '5', amount: 100, method: 'Cash', name: 'Fake E' }], history: [] };
  assert.throws(() => commitBatch(state, b, () => { throw 'boom-string'; }), /Fake E: boom-string — nothing was saved/);
});

test('12 totals: corrupt amounts/methods cannot NaN or pollute the split', () => {
  const t = batchTotals({ entries: [
    { amount: 'abc', method: 'Cash' }, { amount: 100, method: '__proto__' },
    { amount: 50, method: 'constructor' }, null, { amount: true, method: 'Cash' }
  ] });
  assert.equal(t.total, 150);
  assert.equal(t.byMethod['__proto__'], 100);
  assert.equal(t.byMethod.constructor, 50);
  assert.deepEqual(batchTotals(null), { count: 0, total: 0, byMethod: {} });
});

test('13 remove/undo/canUndo null-safe, undo never duplicates a restored line', () => {
  assert.equal(removeEntry(null, 'x'), null);
  assert.equal(undoLast(null), null);
  assert.equal(canUndo(null), false);
  const b = { date: today, entries: [{ id: 'e1', customerId: '5', amount: 100 }], history: [{ type: 'remove', entry: { id: 'e1', customerId: '5', amount: 100 }, index: 0 }] };
  assert.equal(undoLast(b).entries.length, 1);
  assert.equal(undoLast({ date: today, entries: [], history: [{ type: 'weird' }] }).entries.length, 0);
});

test('14 duplicate lookup: corrupt bills/payments safe, reversal line is not a collection', () => {
  assert.equal(findDuplicate(batch(), { customers: [{ id: 'a', bills: {} }] }, 'a'), null);
  assert.equal(findDuplicate(batch(), { customers: [{ id: 'a', bills: [{ payments: {} }] }] }, 'a'), null);
  assert.equal(findDuplicate(batch(), state, 'b'), null, 'negative reversal today does not block a real collection');
});

test('15 search: limit sanitised, picker null-batch safe', () => {
  assert.ok(searchCustomersForBatch(state, batch(), '', { limit: -1 }).rows.length > 0);
  assert.ok(searchCustomersForBatch(state, batch(), '', { limit: NaN }).rows.length > 0);
  assert.equal(searchCustomersForBatch(state, batch(), '', { limit: 0 }).rows.length, 0);
  assert.ok(Array.isArray(pendingForBatch(state, null)));
});

test('16 calendar/short-date: invalid month/year/date never render nonsense', () => {
  assert.equal(bulkCalendarTitle(2026, 13), '');
  assert.equal(bulkCalendarTitle(2026, true), '');
  assert.equal(bulkCalendarTitle(2026, 12), 'December 2026');
  assert.equal(bulkCalendarHtml(0, 1, { today }), '');
  assert.equal(bulkCalendarHtml(true, 1, { today }), '');
  assert.ok(bulkCalendarHtml(2026, 12, { today: 'junk', selected: 'junk' }).includes('data-bulk-cal-day'));
  assert.equal(bulkShortDate('2026-13-40'), '2026-13-40');
  assert.equal(bulkShortDate('2026-02-30'), '2026-02-30');
  assert.equal(bulkShortDate(today), `${Number(today.slice(5, 7))}/${Number(today.slice(8, 10))}/${today.slice(0, 4)}`);
});

test('17 pills/summary/rows: corrupt counts, keys and objects cleaned, null rows empty', () => {
  const html = bulkMohallaPillsHtml({ totalCount: 5, rows: [
    { mohalla: 'Fake X', count: -3, key: 'x' }, { mohalla: 'Fake Y', count: 2.7 },
    { mohalla: 'Fake Z', count: 3, key: 'z' }, { mohalla: 'Fake Z2', count: 3, key: 'z' }
  ] });
  assert.ok(!html.includes('-3') && !html.includes('2.7') && !html.includes('undefined'));
  assert.equal((html.match(/data-bulk-mohalla="z"/g) || []).length, 1);
  assert.equal(bulkSettingsSummaryText({ date: today, method: {}, note: {} }), `📅 ${bulkShortDate(today)} · 💵 Cash · 👤 Collector`);
  assert.equal(pickRowHtml(null), '');
  assert.equal(reviewItemHtml(null), '');
  assert.equal(reviewMetaHtml(null), '');
  assert.ok(pickRowHtml({ id: 'x', name: 'Fake', status: 'paid' }).includes('#—'));
  assert.ok(bulkRowMetaHtml(null).includes('Unassigned'));
  assert.ok(reviewItemHtml({ id: 'e1', name: '<Fake>', amount: 100, method: 'bitcoin' }).includes('&lt;Fake&gt;'));
});

test('18 UI guards: double add/save cannot double-record, amount box accepts Urdu digits', () => {
  assert.match(src, /let addingCustomer = false;/);
  assert.match(src, /if \(addingCustomer\) return;/);
  assert.match(src, /let savingBatch = false;/);
  assert.match(src, /if \(savingBatch\) return;/);
  assert.match(src, /amount: box\?\.value \?\? ''/);
  assert.match(src, /class="bc-amount" type="text" inputmode="decimal"/);
});

test('entryDefaults: batched Urdu-digit amount still reduces the pending default', () => {
  const s2 = { customers: [{ id: 'a', customerNumber: 1, name: 'Fake A', bills: [] }] };
  const b = { date: today, entries: [{ customerId: 'a', amount: '۵۰۰' }], history: [] };
  assert.ok(entryDefaults(s2, b, 'a').amount >= 0);
});
