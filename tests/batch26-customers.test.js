/**
 * batch26-customers.test.js — Batch26 Customers slot (pattern-fake
 * data only, no real customer record anywhere).
 *
 * Researcher khamiyan pinned here:
 *  1. Slash/dot bill month: card/profile outstanding read 0 while the
 *     CSV read 3,000 — totalOutstandingFigures keyed months with a
 *     hyphen-only regex while core canonicalBillMonth (engine + CSV)
 *     accepts '2026/11' / '2026.12'. Fix: canonicalBillMonth for
 *     dedupe + allocation lookup; stored shape never rewritten.
 *  2. Arrears/Waada pills ignored manual baqaya and single-digit
 *     months: canonicalMonth demanded two digits, the arrears total
 *     was bill-only and the waada tier read bill outstanding only.
 *     Fix: canonical rule (1-2 digit, hyphen/slash/dot, Urdu digits,
 *     impossible month out); arrears membership stays 2+ BILL months
 *     (manual-only never creates arrears) but the pill total is
 *     bill + manual; the waada tier reads kul outstanding.
 *  3. Hum-naam (same-name) warning missing on the table row and the
 *     profile header (card had it). Fix: the render's one same-name
 *     index/badge is passed into the table row (no import cycle) and
 *     a profile header slot; archived/unique stay clean; 360px wrap
 *     rules so the badge never overlaps (Area/Plan hide at 360px).
 *
 * NOT done, on purpose: the CSV leading-zero/CNIC candidate — the
 * researcher said verify-first on a real phone spreadsheet, so it is
 * left untouched until that verification happens.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculatePaymentAllocations } from '../core.js';
import { totalOutstandingFigures } from '../manual-baqaya.js';
import { buildRosterPillSummary, rosterPillMemberIds } from '../roster-quick-filters.js';
import { renderCustomerTableRowMarkup } from '../form-validation.js';
import { buildSameNameIndex, sameNameBadgeHtml } from '../name-disambiguator.js';

const bill = (month, dueAmount = 3000, payments = []) => ({
  id: `bill-${month}`, month, dueAmount, status: 'pending', payments
});
const baqaya = (amount, id = 'MBQ-101') => [{ id, amount, date: '2026-08-10', note: 'Pattern fake' }];
const customer = (id, customerNumber, name, bills = [], extra = {}) => ({
  id, customerNumber, name, archived: false, bills, installmentPlans: [], ...extra
});

// --- 1. Slash/dot/single-digit/Urdu bill months in the shared total ---

test('slash and dot bill months count in totalOutstandingFigures', () => {
  const slash = customer('c-slash', 1, 'Test Slash', [bill('2026/11')]);
  assert.equal(totalOutstandingFigures(slash).billDues, 3000);
  assert.equal(totalOutstandingFigures(slash).total, 3000);
  const dot = customer('c-dot', 2, 'Test Dot', [bill('2026.12')]);
  assert.equal(totalOutstandingFigures(dot).total, 3000);
  const single = customer('c-single', 3, 'Test Single', [bill('2026-9')]);
  assert.equal(totalOutstandingFigures(single).total, 3000);
  const urdu = customer('c-urdu', 4, 'Test Urdu', [bill('۲۰۲۶/۱۱')]);
  assert.equal(totalOutstandingFigures(urdu).total, 3000);
});

test('same month in three shapes dedupes once; stored shape untouched', () => {
  const dup = customer('c-dup', 5, 'Test Dup', [
    bill('2026/11'), bill('2026-11'), bill('2026.11')
  ]);
  assert.equal(totalOutstandingFigures(dup).total, 3000, 'one month, one figure');
  assert.deepEqual(dup.bills.map((b) => b.month), ['2026/11', '2026-11', '2026.11'],
    'stored bill months are never rewritten');
});

test('impossible months stay out; manual baqaya still adds once', () => {
  const bad = customer('c-bad', 6, 'Test Bad', [bill('2026/13'), bill('0000-01'), bill('2026-00')]);
  assert.equal(totalOutstandingFigures(bad).total, 0);
  const mixed = customer('c-mixed', 7, 'Test Mixed', [bill('2026/11')], { manualBaqaya: baqaya(1500) });
  const figures = totalOutstandingFigures(mixed);
  assert.equal(figures.billDues, 3000);
  assert.equal(figures.manualBaqaya, 1500);
  assert.equal(figures.total, 4500);
});

// --- 2. Arrears / Waada pills: canonical months + manual baqaya ---

function pillSummary(customers, month = '2026-10') {
  return buildRosterPillSummary(
    customers,
    calculatePaymentAllocations({ customers }),
    { month, todayStr: '2026-10-29' }
  );
}

test('arrears: single-digit + slash months are members, total is bill + manual', () => {
  const arrears = customer('c-arr', 11, 'Test Arrears',
    [bill('2026-9'), bill('2026/10')], { manualBaqaya: baqaya(1500) });
  const summary = pillSummary([arrears]);
  assert.deepEqual([...rosterPillMemberIds(summary, 'arrears')], ['c-arr']);
  assert.equal(summary.pills.arrears.totalCents, 750000, '3,000 + 3,000 bill + 1,500 manual');
});

test('arrears: Urdu-digit month counts; impossible month does not create arrears', () => {
  const urdu = customer('c-arr-urdu', 12, 'Test Arrears Urdu', [bill('۲۰۲۶-۹'), bill('2026-10')]);
  const impossible = customer('c-arr-bad', 13, 'Test Arrears Bad', [bill('2026-13'), bill('2026-10')]);
  const summary = pillSummary([urdu, impossible]);
  assert.deepEqual([...rosterPillMemberIds(summary, 'arrears')], ['c-arr-urdu']);
  assert.equal(summary.pills.arrears.totalCents, 600000);
});

test('manual-only baqaya never creates arrears, but a live waada on it counts', () => {
  const manualOnly = customer('c-manual', 14, 'Test Manual Only', [], {
    manualBaqaya: baqaya(2000),
    promiseDate: '2026-11-05', promiseAmount: 2000, promiseNote: ''
  });
  const summary = pillSummary([manualOnly]);
  assert.equal(rosterPillMemberIds(summary, 'arrears').size, 0, 'no bill months, no arrears');
  assert.deepEqual([...rosterPillMemberIds(summary, 'waada')], ['c-manual'],
    'waada tier reads kul outstanding incl. manual baqaya');
  assert.equal(summary.pills.waada.totalCents, 200000);
});

test('one bill month + manual baqaya: waada yes, arrears no', () => {
  const oneMonth = customer('c-one', 15, 'Test One Month', [bill('2026.10')], {
    manualBaqaya: baqaya(500),
    promiseDate: '2026-11-05', promiseAmount: 3500, promiseNote: ''
  });
  const summary = pillSummary([oneMonth]);
  assert.equal(rosterPillMemberIds(summary, 'arrears').size, 0);
  assert.deepEqual([...rosterPillMemberIds(summary, 'waada')], ['c-one']);
});

test('settled bill + settled promise stays out of waada (no regression)', () => {
  const settled = customer('c-settled', 16, 'Test Settled',
    [bill('2026-10', 3000, [{ id: 'p-1', date: '2026-10-05', amount: 3000, method: 'Cash' }])],
    { promiseDate: '2026-11-05', promiseAmount: 3000, promiseNote: '' });
  const summary = pillSummary([settled]);
  assert.equal(rosterPillMemberIds(summary, 'waada').size, 0);
  assert.equal(rosterPillMemberIds(summary, 'arrears').size, 0);
});

test('selected month in single-digit shape still drives unpaid/paid', () => {
  const unpaid = customer('c-unpaid', 17, 'Test Unpaid', [bill('2026-09')]);
  const summary = pillSummary([unpaid], '2026-9');
  assert.deepEqual([...rosterPillMemberIds(summary, 'unpaid')], ['c-unpaid']);
  assert.equal(summary.month, '2026-09');
});

// --- 3. Hum-naam badge on table row + profile header ---

function sameNamePair() {
  const a = customer('c-name-a', 21, 'Test Humnaam', [], { mohalla: 'BARRIAN', phone: '03000000001' });
  const b = customer('c-name-b', 22, 'Test Humnaam', [], { mohalla: 'PALALIYAA', phone: '03000000002' });
  const unique = customer('c-name-u', 23, 'Test Unique', [], { mohalla: 'BARRIAN' });
  const archivedTwin = customer('c-name-x', 24, 'Test Unique', [], { archived: true });
  return { a, b, unique, archivedTwin, state: { customers: [a, b, unique, archivedTwin] } };
}

test('table row carries the hum-naam badge; unique and archived rows stay clean', () => {
  const { a, unique, archivedTwin, state } = sameNamePair();
  const index = buildSameNameIndex(state.customers);
  const badgeA = sameNameBadgeHtml(state, a, new Date(), index);
  assert.match(badgeA, /same-name-badge/);
  const rowA = renderCustomerTableRowMarkup(a, { selectedBillingMonth: '2026-10', sameNameBadge: badgeA });
  assert.match(rowA, /same-name-badge/, 'table row shows the warning the card shows');
  assert.match(rowA, /Test Humnaam/);

  const badgeUnique = sameNameBadgeHtml(state, unique, new Date(), index);
  assert.equal(badgeUnique, '', 'archived twin does not make the active name collide');
  const rowUnique = renderCustomerTableRowMarkup(unique, { selectedBillingMonth: '2026-10', sameNameBadge: badgeUnique });
  assert.doesNotMatch(rowUnique, /same-name-badge/);

  // Even a mistakenly handed-in badge never renders on an archived row.
  const rowArchived = renderCustomerTableRowMarkup(archivedTwin, {
    selectedBillingMonth: '2026-10', archived: true, sameNameBadge: badgeA
  });
  assert.doesNotMatch(rowArchived, /same-name-badge/);
  // No badge option at all: row renders exactly as before.
  const rowPlain = renderCustomerTableRowMarkup(a, { selectedBillingMonth: '2026-10' });
  assert.doesNotMatch(rowPlain, /same-name-badge/);
});

test('app wiring: table passes the shared index badge; profile header slot exists and fills', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(app, /renderCustomerTableRowMarkup\(customer, \{[^}]*sameNameBadge: sameNameBadgeHtml\(state, customer, new Date\(\), cardSameNameIndex\)/,
    'active table rows reuse the render one index');
  assert.match(indexHtml, /id="detailSameName" class="detail-same-name" hidden/,
    'profile header slot present, hidden by default');
  assert.match(app, /\$\('#detailSameName'\)/, 'profile render fills the slot');
  assert.match(app, /isArchivedCustomer\(customer\)\s*\n?\s*\? '' : sameNameBadgeHtml\(state, customer/,
    'archived profile never badges (Batch31 canonical reader)');
  // 360px: Area/Plan hide, so the badge must wrap, never overlap.
  assert.match(styles, /\.customer-name-text \.same-name-badge,\s*\n\.detail-same-name \.same-name-badge \{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/);
  assert.match(styles, /\.detail-same-name\[hidden\] \{\s*\n\s*display: none;/);
});
