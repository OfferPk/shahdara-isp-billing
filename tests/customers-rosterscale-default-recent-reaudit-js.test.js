// Customers list re-audit (Slot7 2026-12-20): roster-scale +
// default-customers + recently-viewed-customers. Pattern-fake data
// only; placeholder / hash-zero / imported-variant guards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedRosterPage, buildRetentionView, retentionYearCsv, retentionViewHtml } from '../roster-scale.js';
import { planDefaultCustomerAdditions } from '../default-customers.js';
import { normalizeRecentlyViewed, normalizeRecentlyViewedList, recentlyViewedEntry, recentlyViewedRows } from '../recently-viewed-customers.js';

const ROSTER = [{ name: 'Pattern Name', mohalla: 'Pattern Mohalla' }];
const existing = (extra = {}) => [{ id: 1, name: 'Pattern Name', mohalla: 'Pattern Mohalla', ...extra }];

// roster-scale (6)
test('retention: hash-zero id is the same customer once', () => {
  const view = buildRetentionView([
    { id: '#007', bills: [{ month: '2026-01', payments: [] }] },
    { id: '7', bills: [{ month: '2026-02', payments: [] }] },
  ]);
  assert.equal(view.totalCustomers, 1);
});
test('retention: placeholder ids are distinct id-less customers', () => {
  const view = buildRetentionView([
    { id: 'unknown', bills: [{ month: '2026-01', payments: [] }] },
    { id: 'unknown', bills: [{ month: '2026-01', payments: [] }] },
  ]);
  assert.equal(view.totalCustomers, 2);
});
test('retention csv: leading-space formula cells are neutralised', () => {
  const csv = retentionYearCsv([{ id: 1, customerNumber: ' =2+2', name: ' @SUM(A1)', bills: [{ month: '2026-01', dueAmount: 100, payments: [] }] }], '2026');
  assert.ok(csv.includes("'=2+2") && csv.includes("'@SUM(A1)"), csv);
});
test('retention csv: placeholder name and number export blank', () => {
  const csv = retentionYearCsv([{ id: 1, customerNumber: 'unknown', name: 'N/A', bills: [{ month: '2026-01', dueAmount: 100, payments: [] }] }], '2026');
  assert.ok(csv.split('\n')[1].startsWith('"","","2026-01"'), csv);
});
test('retention html: invalid month range shows dash, not junk', () => {
  const html = retentionViewHtml({ years: [{ year: '2026', customers: 1, billMonths: 1, payments: 0, archivedCustomers: 0, oldestMonth: '2026-13', newestMonth: 'junk' }] });
  assert.ok(html.includes('— – —') && !html.includes('2026-13'), html);
});
test('archived page: duplicated row counts once', () => {
  const paged = archivedRosterPage([{ id: '#007' }, { id: '7' }, { id: 8 }], 1, 15);
  assert.equal(paged.totalItems, 2);
  assert.equal(paged.items.length, 2);
});

// default-customers (7)
test('planner: placeholder mergedInto still satisfies the roster', () => {
  assert.equal(planDefaultCustomerAdditions(existing({ mergedInto: 'unknown' }), ROSTER).length, 0);
});
test('planner: status punctuation/fullwidth/space variants are inactive', () => {
  for (const status of ['archived.', 'Ａｒｃｈｉｖｅｄ', 'opted out']) {
    assert.equal(planDefaultCustomerAdditions(existing({ status }), ROSTER).length, 1, status);
  }
});
test('planner: archived on / yes. variants are inactive', () => {
  for (const archived of ['on', 'yes.']) {
    assert.equal(planDefaultCustomerAdditions(existing({ archived }), ROSTER).length, 1, archived);
  }
});
test('planner: placeholder roster names with punctuation are skipped', () => {
  assert.equal(planDefaultCustomerAdditions([], [{ name: 'Unknown.', mohalla: 'X' }, { name: 'none', mohalla: 'X' }]).length, 0);
});
test('planner: array-forged roster name is skipped', () => {
  assert.equal(planDefaultCustomerAdditions([], [{ name: ['Pattern Name'], mohalla: 'X' }]).length, 0);
});
test('planner: hash-zero duplicate satisfies a two-entry group once', () => {
  const dup = [
    { id: '#007', name: 'Pattern Name', mohalla: 'Pattern Mohalla' },
    { id: '7', name: 'Pattern Name', mohalla: 'Pattern Mohalla' },
  ];
  assert.equal(planDefaultCustomerAdditions(dup, [...ROSTER, ...ROSTER]).length, 1);
});
test('planner: free on / yes. variants land as free', () => {
  const additions = planDefaultCustomerAdditions([], [
    { name: 'A One', mohalla: 'X', free: 'on' },
    { name: 'B Two', mohalla: 'X', free: 'yes.' },
  ]);
  assert.deepEqual(additions.map((a) => a.free), [true, true]);
});

// recently-viewed-customers (7)
test('recent: archived on / deleted yes. entries are not recorded', () => {
  assert.equal(recentlyViewedEntry({ id: 1, name: 'A', archived: 'on' }, 0, ''), null);
  assert.equal(recentlyViewedEntry({ id: 2, name: 'B', deleted: 'yes.' }, 0, ''), null);
});
test('recent: hash-zero id names nobody', () => {
  assert.equal(normalizeRecentlyViewed({ id: '#0', name: 'A' }), null);
});
test('recent: leading-zero and Urdu-digit ids dedupe with plain id', () => {
  assert.equal(normalizeRecentlyViewedList([{ id: '007', name: 'A' }, { id: '۷', name: 'B' }, { id: 7, name: 'C' }]).length, 1);
});
test('recent: placeholder punctuation name/mohalla fold away', () => {
  const entry = normalizeRecentlyViewed({ id: 1, name: 'Unknown.', mohalla: 'none' });
  assert.equal(entry.name, '');
  assert.equal(entry.mohalla, 'Unassigned');
});
test('recent: Urdu-digit viewedAt stamp folds to the same day', () => {
  assert.equal(normalizeRecentlyViewed({ id: 1, name: 'A', viewedAt: '۲۰۲۶-۰۱-۰۵' }).viewedAt, '2026-01-05');
});
test('recent rows: archived-status variant and real mergedInto drop out, placeholder mergedInto stays', () => {
  assert.equal(recentlyViewedRows([{ id: 1, name: 'A' }], [{ id: 1, name: 'A', status: 'archived.' }], {}).length, 0);
  assert.equal(recentlyViewedRows([{ id: 1, name: 'A' }], [{ id: 1, name: 'A', mergedInto: 2 }], {}).length, 0);
  assert.equal(recentlyViewedRows([{ id: 1, name: 'A' }], [{ id: 1, name: 'A', mergedInto: 'unknown' }], {}).length, 1);
});
test('recent: control characters are stripped from names', () => {
  assert.equal(normalizeRecentlyViewed({ id: 1, name: 'A\u0007B\u001fC' }).name, 'A B C');
});
