// Customers list new-customer-tag / recently-viewed / id-lookup JS batch:
// 20 verified guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRecentlyViewed, normalizeRecentlyViewedList, recentlyViewedEntry,
  recentlyViewedRows, recentlyViewedSummaryText, recentlyViewedHtml, recentlyViewedCsv,
  recentlyViewedDuesText,
} from '../recently-viewed-customers.js';
import {
  normalizeCustomerIdQuery, customerIdLookupMatches, findCustomerById,
  customerIdLookupUnknownText,
} from '../customer-id-lookup.js';
import {
  firstMonthWaiverOf, taggedFirstMonths, monthLabel, taggedCustomersForMonth,
} from '../new-customer-tag.js';

test('fix1 invalid stored rows do not crash the recents list', () => {
  assert.deepEqual(normalizeRecentlyViewedList([{ id: 'a' }, null, { name: 'x' }, 42, { id: 'b' }]).map(e => e.id), ['a', 'b']);
});
test('fix2 unsafe dues figure reads as not recorded', () => {
  assert.equal(recentlyViewedDuesText({ duesCents: 1e21 }), 'Dues not recorded');
});
test('fix3 float/unsafe numeric id names nobody', () => {
  assert.equal(normalizeRecentlyViewed({ id: 1.5 }), null);
  assert.equal(normalizeRecentlyViewed({ id: 9007199254740993 }), null);
});
test('fix4 bidi/ZWSP forge stripped from recents text', () => {
  const html = recentlyViewedHtml([{ id: 'a', name: 'Ali\u202Egnp', mohalla: 'M\u200B', duesCents: 100 }]);
  assert.ok(!html.includes('\u202E') && !html.includes('\u200B'));
});
test('fix5 csv formula behind BOM/ZWSP neutralised, object cells blank', () => {
  const csv = recentlyViewedCsv([{ id: 'a', name: '\uFEFF=2+2', mohalla: { x: 1 }, duesCents: 100 }]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(!csv.includes('[object Object]'));
});
test('fix6 duplicate rows counted/shown once', () => {
  assert.equal(recentlyViewedSummaryText([{ id: 'a' }, { id: 'A' }]), '1 recently viewed customer.');
  assert.equal(recentlyViewedCsv([{ id: 'a', duesCents: 1 }, { id: 'A', duesCents: 2 }]).split('\n').length, 2);
});
test('fix7 stored mohalla survives a blank live mohalla', () => {
  const rows = recentlyViewedRows(
    [{ id: 'a', name: 'Test A', mohalla: 'Mohalla Test', duesCents: 100 }],
    [{ id: 'a', name: 'Test A', mohalla: '', area: '' }], {});
  assert.equal(rows[0].mohalla, 'Mohalla Test');
});
test('fix8 duesById as a Map is honoured', () => {
  const rows = recentlyViewedRows([{ id: 'a', name: 'Test A', duesCents: 100 }],
    [{ id: 'a', name: 'Test A', mohalla: 'Mohalla Test' }], new Map([['a', 99900]]));
  assert.equal(rows[0].duesCents, 99900);
});
test('fix9 archived/deleted customers are not recorded or listed', () => {
  assert.equal(recentlyViewedEntry({ id: 'a', name: 'Test A', archived: true }, 100, ''), null);
  assert.deepEqual(recentlyViewedRows([{ id: 'a', name: 'Test A' }],
    [{ id: 'a', name: 'Test A', deleted: true }], {}), []);
});
test('fix10 garbage viewedAt is dropped', () => {
  assert.equal(normalizeRecentlyViewed({ id: 'a', viewedAt: 'not-a-date' }).viewedAt, '');
});
test('fix11 unsafe connection ID never matches its neighbour', () => {
  assert.equal(customerIdLookupMatches({ id: 'x', customerNumber: '9007199254740992' }, '9007199254740993'), false);
  assert.equal(customerIdLookupMatches({ id: 'x', customerNumber: 102 }, '0102'), true);
});
test('fix12 invisible characters in the typed ID are ignored', () => {
  assert.equal(normalizeCustomerIdQuery('\u202E10\u200B2'), '102');
});
test('fix13 stored Urdu-digit record id matches the typed ID', () => {
  assert.equal(customerIdLookupMatches({ id: 'seed-\u06F1\u06F0\u06F2', customerNumber: 5 }, 'seed-102'), true);
});
test('fix14 unknown-ID text is plain for blank and capped for long input', () => {
  assert.ok(!customerIdLookupUnknownText('').includes('ID  found'));
  assert.ok(customerIdLookupUnknownText('a-1'.repeat(100)).length < 120);
});
test('fix15 archived duplicate does not shadow the live record', () => {
  const found = findCustomerById([
    { id: 'a', customerNumber: 102, archived: true },
    { id: 'b', customerNumber: 102 },
  ], '102');
  assert.equal(found.id, 'b');
});
test('fix16 waiver amount: Urdu/comma parsed, sub-paisa and unsafe rejected', () => {
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: '\u06F1,\u06F5\u06F0\u06F0' }).amount, 1500);
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: 0.004 }), null);
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: 1e21 }), null);
});
test('fix17 waiver reason cleaned, non-date stamp dropped', () => {
  const waiver = firstMonthWaiverOf({
    firstMonthWaivedAmount: 100, firstMonthWaivedReason: ' ok\u202E ', firstMonthWaivedAt: { x: 1 },
  });
  assert.equal(waiver.reason, 'ok');
  assert.equal(waiver.at, null);
});
test('fix18 tagged months deduped, malformed months and deleted customers out', () => {
  assert.deepEqual(taggedFirstMonths({ bills: [
    { month: '2026-11', firstMonthWaivedAmount: 100 },
    { month: '2026-11', firstMonthWaivedAmount: 200 },
    { month: '2026-13', firstMonthWaivedAmount: 50 },
  ] }).map(r => r.month), ['2026-11']);
  assert.equal(monthLabel('\u06F2\u06F0\u06F2\u06F6-\u06F1\u06F1'), 'Nov 2026');
  const rows = taggedCustomersForMonth({ customers: [
    { id: 'a', customerNumber: 1, name: 'Test A', deleted: true, bills: [{ month: '2026-11', firstMonthWaivedAmount: 100 }] },
    { id: 'b', customerNumber: '9', name: 'Test B', bills: [{ month: '2026-11', firstMonthWaivedAmount: 100 }] },
    { id: 'b', customerNumber: '9', name: 'Test B dup', bills: [{ month: '2026-11', firstMonthWaivedAmount: 100 }] },
  ] }, '2026-11');
  assert.deepEqual(rows.map(r => r.customerId), ['b']);
});
test('fix19/20 picker guards live in tagPickerRows (see probe); waiver read is shared', () => {
  // tagPickerRows needs the full pending engine; its payments/amount
  // guards are pinned by the batch probe and the polish23 suite. Here
  // the shared waiver reader it now uses is pinned directly.
  assert.equal(firstMonthWaiverOf({ firstMonthWaivedAmount: '0' }), null);
});
