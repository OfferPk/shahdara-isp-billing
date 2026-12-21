/**
 * Customers known-as / mohalla-name / roster-pills re-audit 2 pins.
 * Pattern-fake data only. Each test pins one counted fix.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { knownAsNameFor, knownAsLabelKeyFor } from '../known-as-name.js';
import {
  mohallaNameFilterKey, resolveMohallaFilter, mohallaNameMatches,
  mohallaNameQueryMatches, findCustomersByMohallaAndName, mohallaFilterOptionsHtml
} from '../mohalla-name-filter.js';
import {
  buildRosterPillSummary, rosterPillMemberIds, applyRosterPillFilter, normalizeRosterPill
} from '../roster-quick-filters.js';

// --- known-as-name.js (6) ---
test('known-as 1: compound placeholder father falls through to nickname', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Unknown Father', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Mr. Unknown', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'نامعلوم والد', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsLabelKeyFor({ name: 'Fake One', fatherOrReferenceName: 'Unknown Father', searchAliases: ['Chotu'] }), 'fas_field_aliases');
});

test('known-as 2: nickname equal to formal name by punctuation or Urdu variant is not repeated', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: ['Fake One.', 'Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'علی رضا', searchAliases: ['علي رضا', 'Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'کاشف', fatherOrReferenceName: 'كاشف', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'علی', searchAliases: ['علــی', 'Chotu'] }), 'Chotu');
});

test('known-as 3: wrapping quotes and stray edge punctuation are not part of the display name', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '"Fake Father"' }), 'Fake Father');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Fake Father,' }), 'Fake Father');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: ['(Chotu)'] }), 'Chotu');
});

test('known-as 4: email or id-like father values are never shown as a name', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'fake@example.com', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '35202-1234567-1 Fake', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Fake Father 2026' }), 'Fake Father 2026');
});

test('known-as 5: bidi isolates and arabic letter mark are stripped from the display name', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Fake\u2066Father\u2069' }), 'FakeFather');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Fake\u061CFather' }), 'FakeFather');
});

test('known-as 6: nickname string splits on newline/slash and a throwing alias entry is skipped', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: 'Baba\nChotu' }), 'Baba');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: 'Baba / Chotu' }), 'Baba');
  const aliases = ['x', 'Chotu'];
  Object.defineProperty(aliases, '0', { get() { throw new Error('boom'); } });
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: aliases }), 'Chotu');
});

// --- mohalla-name-filter.js (7) ---
test('mohalla 1: repeated generic word and the -e- linker are not mohalla identity', () => {
  assert.equal(mohallaNameFilterKey('Mohalla Mohalla Bani'), mohallaNameFilterKey('BANII'));
  assert.equal(mohallaNameFilterKey('Mohalla-e-Bani'), mohallaNameFilterKey('BANII'));
  assert.equal(mohallaNameFilterKey('Mohalla'), 'mohalla');
});

test('mohalla 2: soft hyphen and bidi marks do not split a mohalla key', () => {
  assert.equal(mohallaNameFilterKey('Ba\u00ADni'), mohallaNameFilterKey('BANII'));
  assert.equal(mohallaNameFilterKey('Ba\u2066ni'), mohallaNameFilterKey('BANII'));
});

test('mohalla 3: Urdu keyboard variants and tatweel fold in the mohalla key', () => {
  assert.equal(mohallaNameFilterKey('محلہ علی'), mohallaNameFilterKey('علي'));
  assert.equal(mohallaNameFilterKey('بــانی'), mohallaNameFilterKey('بانی'));
});

test('mohalla 4: throwing getters, array-forged rows and damaged query shapes never break the finder', () => {
  const throwing = { id: '1', name: 'Fake A', mohalla: 'BANII' };
  Object.defineProperty(throwing, 'archived', { get() { throw new Error('boom'); } });
  const rows = [throwing, [], { id: '2', name: 'Fake B', mohalla: 'BANII' }];
  assert.deepEqual(findCustomersByMohallaAndName(rows, 'Bani', '').map((c) => c.id), ['1', '2']);
  const getterMohalla = { id: '3', name: 'Fake C', area: 'BANII' };
  Object.defineProperty(getterMohalla, 'mohalla', { get() { throw new Error('boom'); } });
  assert.equal(mohallaNameMatches(getterMohalla, 'Bani'), true);
  assert.equal(mohallaNameQueryMatches({ id: '4', name: 'Fake D' }, Object.create(null)), true);
  const list = ['BANII'];
  Object.defineProperty(list, '0', { get() { throw new Error('boom'); } });
  assert.equal(mohallaFilterOptionsHtml(list, ''), '<option value="">All mohallas</option>');
  assert.equal(resolveMohallaFilter('Bani', list), null);
});

test('mohalla 5: a zero merged-into target and NaN mohalla are imported blanks, not gone or a place', () => {
  const rows = [{ id: '1', name: 'Fake A', mohalla: 'BANII', mergedInto: '0' }];
  assert.equal(findCustomersByMohallaAndName(rows, 'Bani', '').length, 1);
  assert.equal(mohallaNameFilterKey(NaN), '');
  assert.equal(mohallaNameFilterKey(Infinity), '');
});

test('mohalla 6: hash-space, plus and alphanumeric leading-zero ids are one customer', () => {
  const rows = [
    { id: '# 5', name: 'Fake One', mohalla: 'BANII' },
    { id: '+5', name: 'Fake One', mohalla: 'BANII' },
    { id: '005A', name: 'Fake Two', mohalla: 'BANII' },
    { id: '5A', name: 'Fake Two', mohalla: 'BANII' }
  ];
  assert.equal(findCustomersByMohallaAndName(rows, 'Bani', '').length, 2);
});

test('mohalla 7: imported inactive status variants leave the finder', () => {
  const rows = [
    { id: '1', name: 'Fake A', mohalla: 'BANII', status: 'inactive' },
    { id: '2', name: 'Fake B', mohalla: 'BANII', status: 'Disabled.' },
    { id: '3', name: 'Fake C', mohalla: 'BANII', status: 'suspended' },
    { id: '4', name: 'Fake D', mohalla: 'BANII', status: 'active' }
  ];
  assert.deepEqual(findCustomersByMohallaAndName(rows, 'Bani', '').map((c) => c.id), ['4']);
});

// --- roster-quick-filters.js (7) ---
const alloc = (byIdMonth = {}) => ({
  forMonth: (id, month) => byIdMonth[`${id}|${month}`] ?? null,
  byPaymentId: new Map()
});
const cust = (id, extra = {}) => ({ id, name: `Fake ${id}`, bills: [], installmentPlans: [], ...extra });
const opts = { month: '2026-10', todayStr: '2026-10-29' };

test('roster 1: a null or damaged options bag gives the unfiltered summary, not a crash', () => {
  assert.equal(buildRosterPillSummary([cust('a')], alloc(), null).pills.all.count, 1);
  assert.equal(buildRosterPillSummary([cust('a')], alloc(), 'junk').pills.all.count, 1);
  const damaged = {};
  Object.defineProperty(damaged, 'month', { get() { throw new Error('boom'); } });
  assert.equal(buildRosterPillSummary([cust('a')], alloc(), damaged).pills.all.count, 1);
});

test('roster 2: bidi-isolate pill ids and damaged pill shapes normalize safely', () => {
  assert.equal(normalizeRosterPill('un\u2066paid'), 'unpaid');
  assert.equal(normalizeRosterPill(Symbol('x')), 'all');
  assert.equal(normalizeRosterPill(Object.create(null)), 'all');
});

test('roster 3: isDeleted, optOut and archive timestamps leave every pill', () => {
  const rows = [
    cust('a', { isDeleted: true }), cust('b', { optOut: true }),
    cust('c', { archivedAt: '2026-01-01' }), cust('d', { archivedAt: 'N/A' }), cust('e')
  ];
  const s = buildRosterPillSummary(rows, alloc(), opts);
  assert.deepEqual([...rosterPillMemberIds(s, 'all')].sort(), ['d', 'e']);
});

test('roster 4: imported inactive status variants are not on the active roster', () => {
  const rows = [
    cust('a', { status: 'inactive' }), cust('b', { status: 'Closed.' }),
    cust('c', { status: 'deactivated' }), cust('d', { status: 'active' })
  ];
  const s = buildRosterPillSummary(rows, alloc(), opts);
  assert.deepEqual([...rosterPillMemberIds(s, 'all')], ['d']);
});

test('roster 5: throwing getters on customer, bill and ledger never break the pill pass', () => {
  const throwing = cust('a');
  Object.defineProperty(throwing, 'archived', { get() { throw new Error('boom'); } });
  const badBill = {};
  Object.defineProperty(badBill, 'month', { get() { throw new Error('boom'); } });
  const a = alloc();
  const ledger = { customerId: 'b' };
  Object.defineProperty(ledger, 'unappliedCreditCents', { get() { throw new Error('boom'); } });
  a.byPaymentId.set('p1', ledger);
  const s = buildRosterPillSummary([throwing, cust('b', { bills: [badBill] })], a, opts);
  assert.equal(s.pills.all.count, 2);
  assert.equal(s.pills.credit.count, 0);
  const damagedSummary = {};
  Object.defineProperty(damagedSummary, 'pills', { get() { throw new Error('boom'); } });
  assert.deepEqual([...rosterPillMemberIds(damagedSummary, 'all')], []);
});

test('roster 6: hash-space, plus and alphanumeric leading-zero ids are one customer', () => {
  const rows = [cust('# 5'), cust('+5'), cust('005A'), cust('5A')];
  const s = buildRosterPillSummary(rows, alloc(), opts);
  assert.equal(s.pills.all.count, 2);
  assert.deepEqual(applyRosterPillFilter(rows, s, 'all').length, 4);
});

test('roster 7: hand-typed waada amounts with currency label, space grouping and /- tail parse', () => {
  const rows = [
    cust('a', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: 'Rs 1,500' }),
    cust('b', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: '1 500' }),
    cust('c', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: '1500/-' })
  ];
  const s = buildRosterPillSummary(rows, alloc({
    'a|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 },
    'b|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 },
    'c|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 }
  }), opts);
  assert.equal(s.pills.waada.count, 3);
  assert.equal(s.pills.waada.totalCents, 450000);
});
