/**
 * Customers list known-as / mohalla-name / roster-pills re-audit pins.
 * Pattern-fake data only. Each test pins one counted fix.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { knownAsNameFor, knownAsLabelKeyFor, hasKnownAsName } from '../known-as-name.js';
import {
  mohallaNameFilterKey, resolveMohallaFilter, mohallaNameMatches,
  mohallaNameQueryMatches, findCustomersByMohallaAndName, mohallaFilterOptionsHtml
} from '../mohalla-name-filter.js';
import { buildRosterPillSummary, rosterPillMemberIds, applyRosterPillFilter } from '../roster-quick-filters.js';

// --- known-as-name.js (6) ---
test('known-as 1: placeholder father falls through to nickname, placeholder nickname skipped', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'N/A', searchAliases: ['unknown', 'Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '-', searchAliases: ['-'] }), '');
  assert.equal(knownAsLabelKeyFor({ name: 'Fake One', fatherOrReferenceName: 'نامعلوم', searchAliases: ['Chotu'] }), 'fas_field_aliases');
});

test('known-as 2: a father or nickname identical to the formal name is not repeated beside it', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: ' fake  ONE ', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: ['Fake One', 'Chotu'] }), 'Chotu');
  assert.equal(hasKnownAsName({ name: 'Fake One', fatherOrReferenceName: 'Fake One' }), false);
});

test('known-as 3: fullwidth and Urdu-digit phone-like father values are never shown as a name', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '０３００１２３４５６７', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '۰۳۰۰۱۲۳۴۵۶۷', searchAliases: ['Chotu'] }), 'Chotu');
});

test('known-as 4: C0/C1 control characters and soft hyphens are stripped from the display name', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Fake\u0001Father\u00ADName' }), 'Fake FatherName');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: ['Cho\u0085tu'] }), 'Cho tu');
});

test('known-as 5: punctuation-only and combining-marks-only values are not names', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '...', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: '\u064B\u064C', searchAliases: ['Chotu'] }), 'Chotu');
});

test('known-as 6: array-forged customers and throwing getters never break the list row', () => {
  const forged = [];
  forged.fatherOrReferenceName = 'Fake Father';
  assert.equal(knownAsNameFor(forged), '');
  const throwing = { name: 'Fake One', searchAliases: ['Chotu'] };
  Object.defineProperty(throwing, 'fatherOrReferenceName', { get() { throw new Error('boom'); } });
  assert.equal(knownAsNameFor(throwing), 'Chotu');
});

// --- mohalla-name-filter.js (7) ---
test('mohalla 1: a placeholder mohalla falls back to the legacy area field', () => {
  assert.equal(mohallaNameMatches({ id: '1', name: 'Fake One', mohalla: 'N/A', area: 'BANII' }, 'Bani'), true);
  assert.equal(mohallaNameMatches({ id: '1', name: 'Fake One', mohalla: '-', area: 'BANII' }, 'Bani'), true);
  assert.equal(mohallaNameMatches({ id: '1', name: 'Fake One', mohalla: 'unknown', area: 'PALALIYAA' }, 'Bani'), false);
});

test('mohalla 2: Urdu generic word and trailing Mohalla are not part of mohalla identity', () => {
  assert.equal(mohallaNameFilterKey('محلہ بانی'), mohallaNameFilterKey('بانی'));
  assert.equal(mohallaNameFilterKey('Bani Mohalla'), mohallaNameFilterKey('BANII'));
  assert.equal(mohallaNameFilterKey('Mohalla'), 'mohalla');
});

test('mohalla 3: apostrophes and brackets fold in the mohalla key', () => {
  assert.equal(mohallaNameFilterKey("Pull's (Side)"), mohallaNameFilterKey('Pulls Side'));
  assert.equal(mohallaNameFilterKey('Pull’s [Side]'), mohallaNameFilterKey('Pulls Side'));
});

test('mohalla 4: name query punctuation and Urdu digits fold', () => {
  assert.equal(mohallaNameQueryMatches({ id: '1', name: 'Fake Ali 2' }, 'Ali,'), true);
  assert.equal(mohallaNameQueryMatches({ id: '1', name: 'Fake Ali 2' }, 'Ali ۲'), true);
  assert.equal(mohallaNameQueryMatches({ id: '1', name: 'Fake Abdul-Raza' }, 'Abdul Raza'), true);
});

test('mohalla 5: gone variants leave the finder (status punctuation/fullwidth, merged, archived on)', () => {
  const rows = [
    { id: '1', name: 'Fake A', mohalla: 'BANII', status: 'archived.' },
    { id: '2', name: 'Fake B', mohalla: 'BANII', status: 'ＡＲＣＨＩＶＥＤ' },
    { id: '3', name: 'Fake C', mohalla: 'BANII', status: 'merged' },
    { id: '4', name: 'Fake D', mohalla: 'BANII', mergedInto: '9' },
    { id: '5', name: 'Fake E', mohalla: 'BANII', archived: 'on.' },
    { id: '6', name: 'Fake F', mohalla: 'BANII', archived: 'false.' }
  ];
  assert.deepEqual(findCustomersByMohallaAndName(rows, 'Bani', '').map((c) => c.id), ['6']);
});

test('mohalla 6: hash and leading-zero id spellings are one customer in the finder', () => {
  const rows = [
    { id: '#005', name: 'Fake One', mohalla: 'BANII' },
    { id: 5, name: 'Fake One', mohalla: 'BANII' },
    { id: 'N/A', name: 'Fake Two', mohalla: 'BANII' },
    { id: '-', name: 'Fake Three', mohalla: 'BANII' }
  ];
  assert.equal(findCustomersByMohallaAndName(rows, 'Bani', '').length, 3);
});

test('mohalla 7: placeholder list entries earn no option and never resolve', () => {
  const html = mohallaFilterOptionsHtml(['N/A', '-', 'BANII', 'unknown'], 'N/A');
  assert.equal((html.match(/<option/g) || []).length, 2);
  assert.ok(!html.includes('selected'));
  assert.equal(resolveMohallaFilter('N/A', ['N/A', 'BANII']), null);
  assert.equal(resolveMohallaFilter('Bani', ['N/A', 'BANII']), 'BANII');
});

// --- roster-quick-filters.js (7) ---
const alloc = (byIdMonth) => ({
  forMonth: (id, month) => byIdMonth[`${id}|${month}`] ?? null,
  byPaymentId: new Map()
});
const cust = (id, extra = {}) => ({ id, name: `Fake ${id}`, bills: [], installmentPlans: [], ...extra });

test('roster 1: archived on/fullwidth/yes-dot variants leave every pill, false-dot stays', () => {
  const rows = [
    cust('a', { archived: 'on' }), cust('b', { archived: 'ｔｒｕｅ' }),
    cust('c', { archived: 'yes.' }), cust('d', { archived: 'false.' })
  ];
  const s = buildRosterPillSummary(rows, alloc({}), { month: '2026-10', todayStr: '2026-10-29' });
  assert.deepEqual([...rosterPillMemberIds(s, 'all')], ['d']);
});

test('roster 2: status opted-out space, punctuation and fullwidth variants are inactive', () => {
  const rows = [
    cust('a', { status: 'opted out' }), cust('b', { status: 'archived.' }),
    cust('c', { status: 'ＡＲＣＨＩＶＥＤ' }), cust('d', { status: 'active' })
  ];
  const s = buildRosterPillSummary(rows, alloc({}), { month: '2026-10', todayStr: '2026-10-29' });
  assert.deepEqual([...rosterPillMemberIds(s, 'all')], ['d']);
});

test('roster 3: a placeholder mergedInto does not hide a live customer', () => {
  const rows = [cust('a', { mergedInto: 'N/A' }), cust('b', { mergedInto: 'false' }), cust('c', { mergedInto: 'a' })];
  const s = buildRosterPillSummary(rows, alloc({}), { month: '2026-10', todayStr: '2026-10-29' });
  assert.deepEqual([...rosterPillMemberIds(s, 'all')].sort(), ['a', 'b']);
});

test('roster 4: placeholder ids are not counted and hash/leading-zero ids are one customer', () => {
  const rows = [cust('N/A'), cust('-'), cust('#005'), cust(5)];
  const s = buildRosterPillSummary(rows, alloc({}), { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(s.pills.all.count, 1);
});

test('roster 5: an overpaid month (negative balance due) counts as Paid', () => {
  const rows = [cust('a', { bills: [{ month: '2026-10' }] })];
  const s = buildRosterPillSummary(rows, alloc({
    'a|2026-10': { billAmountCents: 300000, balanceDueCents: -50000, sameMonthAppliedCents: 350000 }
  }), { month: '2026-10', todayStr: '2026-10-29' });
  assert.ok(rosterPillMemberIds(s, 'paid').has('a'));
  assert.equal(s.pills.paid.totalCents, 300000);
});

test('roster 6: waada promise amount with leading plus and Arabic decimal separator parses', () => {
  const rows = [
    cust('a', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: '+1,500' }),
    cust('b', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: '1500٫50' })
  ];
  const s = buildRosterPillSummary(rows, alloc({
    'a|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 },
    'b|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 }
  }), { month: '2026-10', todayStr: '2026-10-29' });
  assert.equal(s.pills.waada.count, 2);
  assert.equal(s.pills.waada.totalCents, 150000 + 150050);
});

test('roster 7: applying a pill lists a duplicated customer row once', () => {
  const a = cust('a', { bills: [{ month: '2026-10' }] });
  const rows = [a, { ...a }, cust('b', { bills: [{ month: '2026-10' }] })];
  const s = buildRosterPillSummary(rows, alloc({
    'a|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 },
    'b|2026-10': { billAmountCents: 300000, balanceDueCents: 0 }
  }), { month: '2026-10', todayStr: '2026-10-29' });
  assert.deepEqual(applyRosterPillFilter(rows, s, 'unpaid').map((c) => c.id), ['a']);
});
