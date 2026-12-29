// Customers re-audit 2 (Slot7 2026-12-21): roster-scale +
// default-customers + recently-viewed-customers. Pattern-fake data
// only; compound-placeholder, canonical-id, getter guards. Stored
// ids/records are never rewritten — matching only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedRosterPage, buildRetentionView, retentionYearCsv, retentionViewHtml } from '../roster-scale.js';
import { planDefaultCustomerAdditions, applyDefaultCustomerRoster, normalizeRosterName } from '../default-customers.js';
import { normalizeRecentlyViewed, normalizeRecentlyViewedList, recentlyViewedEntry, recentlyViewedRows, recentlyViewedCsv } from '../recently-viewed-customers.js';

const bill = (month, payments = []) => ({ month, payments });
const ROSTER = [{ name: 'Pattern Name', mohalla: 'Pattern Mohalla' }];
const existing = (extra = {}) => [{ id: 1, name: 'Pattern Name', mohalla: 'Pattern Mohalla', ...extra }];

// roster-scale (7)
test('retention: slash/dot and single-digit bill months count canonically', () => {
  const view = buildRetentionView([{ id: 1, bills: [bill('2026/1'), bill('2026.02')] }]);
  assert.equal(view.totalBillMonths, 2);
  assert.equal(view.oldestMonth, '2026-01');
});
test('retention: slash archive/payment dates land in their year', () => {
  const view = buildRetentionView([{ id: 1, archivedAt: '2025/03/04', bills: [bill('2026-01', [{ date: '2024/12/31', amount: 100 }])] }]);
  assert.equal(view.years.find((y) => y.year === '2025').archivedCustomers, 1);
  assert.equal(view.years.find((y) => y.year === '2024').payments, 1);
});
test('retention: plus, trailing-dot, space-grouped and alphanumeric ids are one customer', () => {
  assert.equal(buildRetentionView([
    { id: '+007', bills: [bill('2026-01')] }, { id: '7.', bills: [bill('2026-02')] },
    { id: '0 07', bills: [bill('2026-03')] },
  ]).totalCustomers, 1);
  assert.equal(buildRetentionView([
    { id: 'A-007', bills: [bill('2026-01')] }, { id: 'a7', bills: [bill('2026-02')] },
  ]).totalCustomers, 1);
});
test('retention csv: compound placeholder name and number export blank', () => {
  const csv = retentionYearCsv([{ id: 1, customerNumber: 'Mr. Unknown', name: 'Unknown Father', bills: [bill('2026-01')] }], '2026');
  assert.ok(csv.split('\n')[1].startsWith('"","","2026-01"'), csv);
});
test('retention csv: currency-labelled and space-grouped amounts total', () => {
  const csv = retentionYearCsv([{ id: 1, name: 'Pattern', bills: [{ month: '2026-01', dueAmount: 'Rs 1 500', payments: [{ amount: 'Rs. 500/-' }, { amount: '1 000' }] }] }], '2026', { forMonth: () => ({ balanceDueCents: 0 }) });
  assert.ok(csv.includes('"1500","2","1500","No","","0"'), csv);
});
test('retention: array-forged rows and throwing getters never break the view', () => {
  const forged = []; forged.id = 9; forged.bills = [bill('2026-01')];
  const throwing = { id: 1, archivedAt: '2025-01-02' };
  Object.defineProperty(throwing, 'bills', { get() { throw new Error('x'); } });
  const view = buildRetentionView([forged, throwing]);
  assert.equal(view.totalCustomers, 1);
  assert.equal(view.years[0].archivedCustomers, 1);
  const pageRow = {};
  Object.defineProperty(pageRow, 'id', { get() { throw new Error('x'); } });
  assert.equal(archivedRosterPage([pageRow, { id: 2 }], 1, 15).totalItems, 2);
});
test('retention html: absurd year and placeholder policy never render', () => {
  const html = retentionViewHtml({ years: [{ year: '0000', customers: 1, billMonths: 1, payments: 0, archivedCustomers: 0, oldestMonth: null, newestMonth: null }], policy: 'unknown' });
  assert.ok(!html.includes('data-retention-export-year'), html);
  assert.ok(!html.includes('<p>unknown</p>'), html);
});

// default-customers (7)
test('planner: compound and unnamed placeholder roster names are skipped', () => {
  assert.equal(planDefaultCustomerAdditions([], [
    { name: 'Unknown Father', mohalla: 'M' }, { name: 'Mr. Unknown', mohalla: 'M' },
    { name: 'Unnamed', mohalla: 'M' }, { name: 'No Name', mohalla: 'M' },
  ]).length, 0);
});
test('planner: inactive/disabled/suspended and timestamped records do not satisfy', () => {
  for (const status of ['inactive', 'disabled', 'suspended']) {
    assert.equal(planDefaultCustomerAdditions(existing({ status }), ROSTER).length, 1, status);
  }
  assert.equal(planDefaultCustomerAdditions(existing({ isDeleted: true }), ROSTER).length, 1);
  assert.equal(planDefaultCustomerAdditions(existing({ optOut: true }), ROSTER).length, 1);
  assert.equal(planDefaultCustomerAdditions(existing({ archivedAt: '2025-01-01' }), ROSTER).length, 1);
});
test('planner: plus/trailing-dot duplicate ids satisfy a two-entry group once', () => {
  const two = [...ROSTER, ...ROSTER];
  assert.equal(planDefaultCustomerAdditions([
    { id: '+001', name: 'Pattern Name', mohalla: 'Pattern Mohalla' },
    { id: '1.', name: 'Pattern Name', mohalla: 'Pattern Mohalla' },
  ], two).length, 1);
});
test('planner: punctuation and Urdu spelling variants of a name satisfy', () => {
  assert.equal(planDefaultCustomerAdditions(
    [{ id: 1, name: 'Pattern-Name', mohalla: 'Pattern Mohalla' }], ROSTER).length, 0);
  assert.equal(normalizeRosterName('اَحمد'), normalizeRosterName('احمد'));
  assert.equal(normalizeRosterName('موسى'), normalizeRosterName('موسی'));
});
test('planner: placeholder mohalla groups with blank mohalla', () => {
  assert.equal(planDefaultCustomerAdditions(
    [{ id: 1, name: 'Pattern Name', mohalla: '' }],
    [{ name: 'Pattern Name', mohalla: 'unknown' }]).length, 0);
});
test('planner: array-forged and throwing-getter records never satisfy or crash', () => {
  const forged = []; forged.id = 1; forged.name = 'Pattern Name'; forged.mohalla = 'Pattern Mohalla';
  assert.equal(planDefaultCustomerAdditions([forged], ROSTER).length, 1);
  const throwing = { id: 1, mohalla: 'Pattern Mohalla' };
  Object.defineProperty(throwing, 'name', { get() { throw new Error('x'); } });
  assert.equal(planDefaultCustomerAdditions([throwing, ...existing({ id: 2 })], ROSTER).length, 0);
});
test('import: a v-prefixed marker version does not re-run the import', () => {
  const state = { customers: [], settings: { defaultCustomersImport: { rosterVersion: 'v2' } } };
  assert.equal(applyDefaultCustomerRoster(state, new Date('2026-01-01'), ROSTER), state);
});

// recently-viewed-customers (6)
test('recent: compound placeholder name and mohalla fold away', () => {
  const entry = normalizeRecentlyViewed({ id: 1, name: 'Unknown Father', mohalla: 'Mr. Unknown' });
  assert.equal(entry.name, '');
  assert.equal(entry.mohalla, 'Unassigned');
});
test('recent: soft hyphen, arabic letter mark, isolates and tatweel are stripped', () => {
  assert.equal(normalizeRecentlyViewed({ id: 1, name: 'Pat\u00ADtern\u061C Na\u2066me\u2069' }).name, 'Pattern Name');
  assert.equal(normalizeRecentlyViewed({ id: 1, name: 'Patt\u0640ern' }).name, 'Pattern');
});
test('recent: plus/trailing-dot/space ids dedupe and dues keys canonicalise', () => {
  assert.equal(normalizeRecentlyViewedList([{ id: '+007' }, { id: '7.' }, { id: '0 07' }]).length, 1);
  const rows = recentlyViewedRows([{ id: '7' }], [{ id: 7, name: 'Pattern' }],
    new Map([['+007', 150000]]));
  assert.equal(rows[0].duesCents, 150000);
});
test('recent: inactive records are neither recorded nor listed', () => {
  assert.equal(recentlyViewedEntry({ id: 1, name: 'Pattern', status: 'inactive' }, 0, '2026-01-01'), null);
  assert.equal(recentlyViewedEntry({ id: 1, name: 'Pattern', isDeleted: true }, 0, '2026-01-01'), null);
  assert.equal(recentlyViewedRows([{ id: '1' }], [{ id: 1, name: 'Pattern', status: 'suspended' }]).length, 0);
});
test('recent csv: placeholder cells export blank and formulas are neutralised', () => {
  assert.equal(recentlyViewedCsv([{ id: 1, name: 'unknown', mohalla: 'N/A', duesCents: 100 }])
    .split('\n')[1], '1,,,1');
  assert.ok(recentlyViewedCsv([{ id: 1, name: ' =2+2', mohalla: 'M' }]).includes("'=2+2"));
});
test('recent rows: array-forged and throwing-getter customers never break rows', () => {
  const forged = []; forged.id = 1; forged.name = 'Pattern';
  assert.equal(recentlyViewedRows([{ id: '1' }], [forged]).length, 0);
  const throwing = { id: 1, mohalla: 'Pattern Mohalla' };
  Object.defineProperty(throwing, 'name', { get() { throw new Error('x'); } });
  assert.equal(recentlyViewedRows([{ id: '1', name: 'Stored Name' }], [throwing])[0].name, 'Stored Name');
});
