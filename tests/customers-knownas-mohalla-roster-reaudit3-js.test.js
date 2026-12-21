/**
 * Customers known-as / mohalla-name / roster-pills re-audit 3 pins.
 * Pattern-fake data only. Each test pins one counted fix.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { knownAsNameFor, knownAsLabelKeyFor } from '../known-as-name.js';
import {
  mohallaNameFilterKey, resolveMohallaFilter, mohallaNameMatches,
  mohallaNameQueryMatches, findCustomersByMohallaAndName,
  mohallaNameFilterSummaryText, mohallaFilterOptionsHtml
} from '../mohalla-name-filter.js';
import {
  buildRosterPillSummary, rosterPillMemberIds, applyRosterPillFilter, normalizeRosterPill
} from '../roster-quick-filters.js';

// --- known-as-name.js (4) ---
test('known-as 1: variation selector never splits a father or nickname display name', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'As\uFE0Flam Raza' }), 'Aslam Raza');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: ['Cho\uFE0Ftu'] }), 'Chotu');
});

test('known-as 2: compound placeholder father falls through, real compound stays', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'unknown / n/a', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'نامعلوم / unknown', searchAliases: ['Chotu'] }), 'Chotu');
  assert.equal(knownAsNameFor({ name: 'Fake One', fatherOrReferenceName: 'Aslam / Raza' }), 'Aslam / Raza');
  assert.equal(knownAsLabelKeyFor({ name: 'Fake One', fatherOrReferenceName: 'unknown / n/a', searchAliases: ['Chotu'] }), 'fas_field_aliases');
});

test('known-as 3: compound placeholder nickname is skipped', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: ['unknown / n/a', 'Chotu'] }), 'Chotu');
});

test('known-as 4: fullwidth pipe, semicolon and comma separate nicknames', () => {
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: 'Baba｜Chotu' }), 'Baba');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: 'Baba；Chotu' }), 'Baba');
  assert.equal(knownAsNameFor({ name: 'Fake One', searchAliases: 'Baba，Chotu' }), 'Baba');
});

// --- mohalla-name-filter.js (9) ---
test('mohalla 1: variation selector does not split a mohalla key', () => {
  assert.equal(mohallaNameFilterKey('Ba\uFE0Fni'), mohallaNameFilterKey('BANII'));
});

test('mohalla 2: compound placeholder mohalla falls back to the area', () => {
  assert.equal(mohallaNameMatches({ id: '1', name: 'Fake A', mohalla: 'unknown / n/a', area: 'BANII' }, 'Bani'), true);
  assert.equal(mohallaNameMatches({ id: '1', name: 'Fake A', mohalla: 'نامعلوم / unknown', area: 'BANII' }, 'Bani'), true);
});

test('mohalla 3: compound placeholder chosen mohalla is blank', () => {
  assert.equal(mohallaNameFilterKey('unknown / n/a'), '');
  assert.equal(resolveMohallaFilter('unknown / n/a', ['BANII']), null);
});

test('mohalla 4: zero-id row is never listed, no-id row still is', () => {
  const rows = [
    { id: '000', name: 'Fake A', mohalla: 'BANII' },
    { id: 'N/A', name: 'Fake B', mohalla: 'BANII' },
    { id: '1', name: 'Fake C', mohalla: 'BANII' }
  ];
  assert.deepEqual(findCustomersByMohallaAndName(rows, 'Bani', '').map((c) => c.id), ['N/A', '1']);
});

test('mohalla 5: label and fullwidth ids are one customer', () => {
  const rows = [
    { id: 'ID: 5', name: 'Fake A', mohalla: 'BANII' },
    { id: '5', name: 'Fake A', mohalla: 'BANII' },
    { id: '＃６', name: 'Fake B', mohalla: 'BANII' },
    { id: '6', name: 'Fake B', mohalla: 'BANII' }
  ];
  assert.equal(findCustomersByMohallaAndName(rows, 'Bani', '').length, 2);
});

test('mohalla 6: summary hides a compound placeholder place', () => {
  assert.equal(mohallaNameFilterSummaryText([], 'unknown / n/a', ''), 'No customers found.');
});

test('mohalla 7: variation selector in a name query still matches', () => {
  assert.equal(mohallaNameQueryMatches({ id: '1', name: 'Fake Ali' }, 'Fa\uFE0Fke'), true);
  assert.equal(mohallaNameQueryMatches({ id: '1', name: 'Fake', nameUrdu: 'احمد' }, 'احم\uFE0Fد'), true);
});

test('mohalla 8: a label zero merged-into target is a live record', () => {
  const rows = [{ id: '1', name: 'Fake A', mohalla: 'BANII', mergedInto: 'ID: 0' }];
  assert.equal(findCustomersByMohallaAndName(rows, 'Bani', '').length, 1);
});

test('mohalla 9: compound placeholder earns no filter option', () => {
  assert.equal(
    mohallaFilterOptionsHtml(['unknown / n/a', 'BANII'], ''),
    '<option value="">All mohallas</option><option value="BANII">BANII</option>'
  );
});

// --- roster-quick-filters.js (7) ---
const alloc = (byIdMonth = {}) => ({
  forMonth: (id, month) => byIdMonth[`${id}|${month}`] ?? null,
  byPaymentId: new Map()
});
const cust = (id, extra = {}) => ({ id, name: `Fake ${id}`, bills: [], installmentPlans: [], ...extra });
const opts = { month: '2026-10', todayStr: '2026-10-29' };

test('roster 1: variation-selector and bracket pill ids normalize', () => {
  assert.equal(normalizeRosterPill('un\uFE0Fpaid'), 'unpaid');
  assert.equal(normalizeRosterPill('(unpaid)'), 'unpaid');
});

test('roster 2: zero-id rows are never counted', () => {
  const s = buildRosterPillSummary([cust('000'), cust('0'), cust('1')], alloc(), opts);
  assert.equal(s.pills.all.count, 1);
  assert.deepEqual([...rosterPillMemberIds(s, 'all')], ['1']);
});

test('roster 3: label and fullwidth ids are one customer, credit owner too', () => {
  const s = buildRosterPillSummary([cust('ID: 5'), cust('5'), cust('＃６'), cust('6')], alloc(), opts);
  assert.equal(s.pills.all.count, 2);
  const a = alloc();
  a.byPaymentId.set('p1', { customerId: 'ID: 5', unappliedCreditCents: 5000 });
  assert.equal(buildRosterPillSummary([cust('5')], a, opts).pills.credit.count, 1);
});

test('roster 4: compound placeholder archive stamp is a live record', () => {
  const s = buildRosterPillSummary([cust('a', { archivedAt: 'unknown / n/a' }), cust('b')], alloc(), opts);
  assert.equal(s.pills.all.count, 2);
});

test('roster 5: a label zero merged-into target is a live record', () => {
  const s = buildRosterPillSummary([cust('a', { mergedInto: 'ID: 0' }), cust('b')], alloc(), opts);
  assert.equal(s.pills.all.count, 2);
});

test('roster 6: waada amount with a label colon parses', () => {
  const rows = [
    cust('a', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: 'Rs: 1,500' }),
    cust('b', { bills: [{ month: '2026-10' }], promiseDate: '2026-11-05', promiseAmount: 'PKR: 1500' })
  ];
  const s = buildRosterPillSummary(rows, alloc({
    'a|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 },
    'b|2026-10': { billAmountCents: 300000, balanceDueCents: 300000 }
  }), opts);
  assert.equal(s.pills.waada.count, 2);
  assert.equal(s.pills.waada.totalCents, 300000);
});

test('roster 7: slash and dot billing months are the same month', () => {
  const rows = [cust('a', { bills: [{ month: '2026/09' }, { month: '2026.10' }] })];
  const s = buildRosterPillSummary(rows, alloc({
    'a|2026-09': { billAmountCents: 100000, balanceDueCents: 100000 },
    'a|2026-10': { billAmountCents: 100000, balanceDueCents: 100000 }
  }), { month: '2026/10', todayStr: '2026-10-29' });
  assert.equal(s.month, '2026-10');
  assert.equal(s.pills.unpaid.count, 1);
  assert.equal(s.pills.arrears.count, 1);
  assert.equal(applyRosterPillFilter(rows, s, 'arrears').length, 1);
});
