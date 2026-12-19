/**
 * dues-forecast-js-batch.test.js — Dues collection-forecast JS batch
 * (collection-forecaster.js, collection-velocity.js,
 * collector-assignments.js). 20 verified fixes, pattern-fake data:
 *  1 duplicate customer row counted once in the forecast pool
 *  2 duplicate bill month counted once (latest revision stamps)
 *  3 deposit-offset/bad-debt plain-decimal guard (Urdu/grouped in,
 *    bool/hex/exponent/negative/Infinity never move arrears)
 *  4 forecast month + bill month normalise (trim/Urdu digits);
 *    an unreadable bill month (2026-00) joins no pool
 *  5 non-text mohalla names no area; blank falls back to area;
 *    bidi marks cannot spoof the area label
 *  6 velocity amount plain-decimal guard (same shape as 3)
 *  7 velocity real-calendar dates + Urdu-digit date/month
 *  8 duplicate payment id on one customer is one receipt
 *  9 velocity renderer corrupt bucket figures render dashes
 * 10 velocity comparison normalises an Urdu-digit January
 * 11 assignment list keeps one row per mohalla (last wins)
 * 12 assignment id unique across mohallas (list + upsert)
 * 13 assignment type guards; non-text collector sees nothing
 * 14 bidi/zero-width stripped; collector whitespace collapses
 * 15 canonical mohalla: bare/repeated "Mohalla" prefix, zero-width
 * 16 assignment CSV formula defuse
 * 17 itemMohalla blank/non-text falls back to area fields
 * 18 removeAssignment id-vs-mohalla ambiguity removes one row
 * 19 throwing/NaN area comparator falls back to A-Z
 * 20 assignment HTML escapes single quotes too
 * Archived customers still count (forecast definition 12, velocity
 * cash basis) — pinned here so the guards never hide real dues.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCollectionForecast } from '../collection-forecaster.js';
import {
  buildCollectionVelocity,
  buildCollectionVelocityComparison,
  renderCollectionVelocityRowsHtml
} from '../collection-velocity.js';
import {
  canonicalCollectorMohalla,
  normalizeAssignment,
  normalizeAssignmentList,
  upsertAssignment,
  removeAssignment,
  collectorsList,
  assignedMohallasForCollector,
  assignmentsForOwner,
  itemMohalla,
  filterForCollector,
  assignmentCsv,
  assignmentHtml,
  assignmentSummaryText
} from '../collector-assignments.js';

const OCT_21 = new Date(Date.UTC(2026, 9, 21, 12));
let seq = 0;
const nid = prefix => `${prefix}${++seq}`;
const pay = (date, amount, extra = {}) => ({ id: nid('p'), date, amount, method: 'Cash', ...extra });
const bill = (month, dueAmount, payments = [], extra = {}) => ({ month, dueAmount, payments, ...extra });
const cust = (id, mohalla, bills, extra = {}) => ({
  id, customerNumber: seq + 100, name: `Fake ${id}`, mohalla, bills, ...extra
});

test('1 duplicate customer row (same id, string/number) counted once', () => {
  const row = cust('dup1', 'BARRIAN', [bill('2026-10', 10000)]);
  const f = buildCollectionForecast({ customers: [row, structuredClone(row)] }, '2026-10', OCT_21);
  assert.equal(f.billedCents, 1000000);
  assert.equal(f.areas.length, 1);
  assert.equal(f.areas[0].targetCents, 1000000);
  const numeric = buildCollectionForecast({ customers: [
    cust(7, 'BARRIAN', [bill('2026-10', 10000)]),
    cust('7', 'GANGALL', [bill('2026-10', 10000)])
  ] }, '2026-10', OCT_21);
  assert.equal(numeric.billedCents, 1000000);
  const noId = buildCollectionForecast({ customers: [
    { customerNumber: 42, mohalla: 'BARRIAN', bills: [bill('2026-10', 10000)] },
    { customerNumber: '42', mohalla: 'BARRIAN', bills: [bill('2026-10', 10000)] }
  ] }, '2026-10', OCT_21);
  assert.equal(noId.billedCents, 1000000);
});

test('2 duplicate bill month counted once; latest revision offset stamp wins', () => {
  const f = buildCollectionForecast({ customers: [cust('dup2', 'BARRIAN', [
    bill('2026-09', 10000, [], { depositOffsetAmount: 9000, updatedAt: '2026-09-01' }),
    bill('2026-09', 10000, [], { depositOffsetAmount: 4000, updatedAt: '2026-09-02' }),
    bill('2026-10', 10000),
    bill('2026-10', 10000)
  ])] }, '2026-10', OCT_21);
  assert.equal(f.billedCents, 1000000, 'October billed once');
  assert.equal(f.arrearsCents, 600000, 'September arrears once, latest offset 4,000');
});

test('3 offset/write-off guard: Urdu/grouped read, bool/hex/exp/negative/Infinity refused', () => {
  const arrearsFor = extra => buildCollectionForecast({ customers: [
    cust(nid('off'), 'BARRIAN', [bill('2026-09', 10000, [], extra), bill('2026-10', 1000)])
  ] }, '2026-10', OCT_21).arrearsCents;
  assert.equal(arrearsFor({ depositOffsetAmount: '۵۰۰۰' }), 500000, 'Urdu digits settle arrears');
  assert.equal(arrearsFor({ depositOffsetAmount: '5,000' }), 500000, 'grouped digits settle arrears');
  assert.equal(arrearsFor({ badDebtWriteOffAmount: '۴۰۰۰' }), 600000, 'Urdu write-off');
  for (const bad of [true, '0x1000', '1e3', -5000, Infinity, 'five', {}]) {
    assert.equal(arrearsFor({ depositOffsetAmount: bad }), 1000000, `refused: ${String(bad)}`);
  }
});

test('4 month normalisation; unreadable bill month joins no pool', () => {
  const state = { customers: [cust('m1', 'BARRIAN', [bill(' 2026-10 ', 10000)])] };
  assert.equal(buildCollectionForecast(state, '۲۰۲۶-۱۰', OCT_21).billedCents, 1000000);
  assert.equal(buildCollectionForecast(state, ' 2026-10 ', OCT_21).month, '2026-10');
  const urduBill = { customers: [cust('m2', 'BARRIAN', [bill('۲۰۲۶-۱۰', 10000)])] };
  assert.equal(buildCollectionForecast(urduBill, '2026-10', OCT_21).billedCents, 1000000);
  for (const badMonth of ['2026-00', '2026-13', '2026-9']) {
    const f = buildCollectionForecast(
      { customers: [cust('m3', 'BARRIAN', [bill(badMonth, 10000)])] }, '2026-10', OCT_21);
    assert.equal(f.targetCents, 0, badMonth);
    assert.equal(f.outstandingCents, 0, badMonth);
  }
});

test('5 mohalla type guard, area fallback, bidi label; archived still counts', () => {
  for (const mohalla of [{}, true, ['BANII'], 123]) {
    const f = buildCollectionForecast(
      { customers: [cust('a1', mohalla, [bill('2026-10', 10000)])] }, '2026-10', OCT_21);
    assert.equal(f.billedCents, 1000000, 'totals still count');
    assert.deepEqual(f.areas, [], `no invented area for ${JSON.stringify(mohalla)}`);
  }
  const fallback = buildCollectionForecast({ customers: [
    cust('a2', {}, [bill('2026-10', 10000)], { area: 'BANII' })
  ] }, '2026-10', OCT_21);
  assert.equal(fallback.areas[0].label, 'Banii');
  const bidi = buildCollectionForecast({ customers: [
    cust('a3', '\u202eBANII', [bill('2026-10', 10000)])
  ] }, '2026-10', OCT_21);
  assert.equal(bidi.areas[0].label, 'Banii');
  const archived = buildCollectionForecast({ customers: [
    cust('a4', 'BARRIAN', [bill('2026-10', 10000)], { archived: true })
  ] }, '2026-10', OCT_21);
  assert.equal(archived.billedCents, 1000000, 'archived dues are still owed');
});

const vstate = (payments, extra = {}) => ({ customers: [{
  id: 'vc1', customerNumber: 1, name: 'Fake Velocity',
  bills: [{ id: 'vb1', month: '2026-10', dueAmount: 1500, payments }], ...extra
}] });

test('6 velocity amount guard: Urdu/grouped in, bool/hex/exp/negative/huge out', () => {
  const totalFor = amount => buildCollectionVelocity(
    vstate([pay('2026-10-03', amount)]), '2026-10').totalCents;
  assert.equal(totalFor('۱۵۰۰'), 150000);
  assert.equal(totalFor('1,500'), 150000);
  assert.equal(totalFor('1500.50'), 150050);
  for (const bad of [true, '0x100', '1e3', -500, Infinity, 1e20, 'five', {}]) {
    assert.equal(totalFor(bad), 0, `refused: ${String(bad)}`);
  }
  const mixed = buildCollectionVelocity(vstate([
    pay('2026-10-03', -500), pay('2026-10-12', 1500)
  ]), '2026-10');
  assert.deepEqual(mixed.buckets.map(b => b.pct), [0, 0, 100, 0], 'no negative share');
});

test('7 velocity real-calendar dates and Urdu-digit date/month', () => {
  for (const badDate of ['2026-02-30', '2026-04-31', '2026-10-32', '2026-10-00']) {
    const month = badDate.slice(0, 7);
    assert.equal(
      buildCollectionVelocity(vstate([pay(badDate, 1000)]), month).totalCents, 0, badDate);
  }
  assert.equal(buildCollectionVelocity(
    vstate([pay('۲۰۲۶-۱۰-۰۳', 1000)]), '۲۰۲۶-۱۰').totalCents, 100000);
  assert.equal(buildCollectionVelocity(
    vstate([pay(' 2026-10-03 ', 1000)]), ' 2026-10 ').totalCents, 100000);
  assert.equal(buildCollectionVelocity(
    vstate([pay('2024-02-29', 1000)]), '2024-02').totalCents, 100000, 'leap day is real');
  assert.equal(buildCollectionVelocity(
    vstate([pay('2026-10-03', 1000)], { archived: true }), '2026-10').totalCents,
  100000, 'archived cash still collected');
});

test('8 duplicate payment id on one customer is one receipt', () => {
  const dup = { id: 'same-receipt', date: '2026-10-03', amount: 1000, method: 'Cash' };
  assert.equal(buildCollectionVelocity(vstate([dup, { ...dup }]), '2026-10').totalCents, 100000);
  const twoCustomers = { customers: [
    { id: 'vc1', customerNumber: 1, bills: [{ month: '2026-10', dueAmount: 1, payments: [dup] }] },
    { id: 'vc2', customerNumber: 2, bills: [{ month: '2026-10', dueAmount: 1, payments: [{ ...dup }] }] }
  ] };
  assert.equal(buildCollectionVelocity(twoCustomers, '2026-10').totalCents, 200000,
    'same id on different customers is two receipts');
});

test('9 velocity renderer corrupt figures render dashes, never NaN or a crash', () => {
  const html = renderCollectionVelocityRowsHtml({ buckets: [
    null,
    { labelKey: 'vel_bucket_1_5', pct: NaN, amountCents: NaN, deltaCents: NaN, shareDeltaPp: NaN },
    { labelKey: {}, pct: Infinity, amountCents: true, deltaCents: Infinity, shareDeltaPp: Infinity }
  ] }, 'en');
  assert.ok(!html.includes('NaN'));
  assert.ok(!html.includes('Infinity'));
  assert.ok(!html.includes('[object Object]'));
  assert.ok(html.includes('—'));
  assert.ok(html.includes('width:0.0%'));
});

test('10 velocity comparison normalises Urdu-digit January to December before', () => {
  const cmp = buildCollectionVelocityComparison({ customers: [{
    id: 'vc9', customerNumber: 9,
    bills: [{ month: '2026-01', dueAmount: 1, payments: [
      pay('2026-01-03', 1000), pay('2025-12-03', 500)
    ] }]
  }] }, '۲۰۲۶-۰۱');
  assert.equal(cmp.month, '2026-01');
  assert.equal(cmp.previousMonth, '2025-12');
  assert.equal(cmp.totalCents, 100000);
  assert.equal(cmp.previousTotalCents, 50000);
});

test('11 assignment list keeps one row per mohalla, last wins', () => {
  const rows = normalizeAssignmentList([
    { id: '1', mohalla: 'BANII', collector: 'Saad' },
    { id: '2', mohalla: 'bani', collector: 'Bilal' }
  ]);
  assert.deepEqual(rows, [{ id: '2', mohalla: 'BANII', collector: 'Bilal' }]);
  assert.equal(assignmentSummaryText(rows, ['BANII']),
    '1 mohalla assigned to 1 collector; 0 mohallas unassigned and still visible to the owner.');
});

test('12 assignment id unique across mohallas in list and upsert', () => {
  assert.deepEqual(normalizeAssignmentList([
    { id: 1, mohalla: 'BANII', collector: 'Saad' },
    { id: '1', mohalla: 'GANGALL', collector: 'Bilal' }
  ]), [{ id: '1', mohalla: 'GANGALL', collector: 'Bilal' }]);
  assert.deepEqual(upsertAssignment(
    [{ id: '1', mohalla: 'BANII', collector: 'Saad' }],
    { id: '1', mohalla: 'GANGALL', collector: 'Bilal' }),
  [{ id: '1', mohalla: 'GANGALL', collector: 'Bilal' }]);
});

test('13 assignment type guards; non-text collector filter sees nothing', () => {
  assert.equal(normalizeAssignment({ id: true, mohalla: 'BANII', collector: 'Saad' }), null);
  assert.equal(normalizeAssignment({ id: '1', mohalla: {}, collector: 'Saad' }), null);
  assert.equal(normalizeAssignment({ id: '1', mohalla: 'BANII', collector: ['Saad'] }), null);
  assert.deepEqual(normalizeAssignment({ id: 5, mohalla: 'BANII', collector: 'Saad' }),
    { id: '5', mohalla: 'BANII', collector: 'Saad' }, 'numeric id still reads');
  const items = [{ mohalla: 'BANII' }];
  const assignments = [{ id: '1', mohalla: 'BANII', collector: 'Saad' }];
  assert.deepEqual(filterForCollector(items, true, assignments), []);
  assert.deepEqual(filterForCollector(items, '', assignments), items, 'blank stays owner view');
});

test('14 bidi stripped and collector whitespace collapses to one name', () => {
  assert.deepEqual(normalizeAssignment(
    { id: '1', mohalla: 'BANII', collector: '\u202eSaad  Ali\u202c' }),
  { id: '1', mohalla: 'BANII', collector: 'Saad Ali' });
  const list = [
    { id: '1', mohalla: 'BANII', collector: 'Saad  Ali' },
    { id: '2', mohalla: 'GANGALL', collector: 'Saad Ali' }
  ];
  assert.deepEqual(collectorsList(list), ['Saad Ali']);
  assert.deepEqual(assignedMohallasForCollector(list, 'Saad Ali'), ['BANII', 'GANGALL']);
});

test('15 canonical mohalla prefix and zero-width handling', () => {
  assert.equal(canonicalCollectorMohalla('Mohalla'), null);
  assert.equal(canonicalCollectorMohalla('Mohalla Mohalla Bani'), 'BANII');
  assert.equal(canonicalCollectorMohalla('BA\u200bNII'), 'BANII');
  assert.equal(canonicalCollectorMohalla(123), null);
});

test('16 assignment CSV defuses spreadsheet formulas', () => {
  const csv = assignmentCsv([
    { id: '=1+1', mohalla: 'BANII', collector: '@SUM(A1:A9)' },
    { id: '2', mohalla: 'GANGALL', collector: '+cmd' },
    { id: '3', mohalla: 'MALLA', collector: '-cmd' },
    { id: '4', mohalla: 'THALI', collector: 'Saad, Jr' }
  ]);
  assert.ok(csv.includes("'=1+1,BANII,'@SUM(A1:A9)"));
  assert.ok(csv.includes("2,GANGALL,'+cmd"));
  assert.ok(csv.includes("3,MALLA,'-cmd"));
  assert.ok(csv.includes('4,THALI,"Saad, Jr"'), 'ordinary quoting unchanged');
});

test('17 itemMohalla falls back past blank/non-text fields', () => {
  assert.equal(itemMohalla({ mohalla: '', area: 'BANII' }), 'BANII');
  assert.equal(itemMohalla({ mohalla: false, area: '', customerMohalla: 'KISHTII' }), 'KISHTII');
  const filtered = filterForCollector(
    [{ mohalla: '', area: 'BANII' }], 'Saad',
    [{ id: '1', mohalla: 'BANII', collector: 'Saad' }]);
  assert.equal(filtered.length, 1);
});

test('18 removeAssignment ambiguity removes exactly one row', () => {
  const rows = removeAssignment([
    { id: 'BANII', mohalla: 'GANGALL', collector: 'Saad' },
    { id: '2', mohalla: 'BANII', collector: 'Bilal' }
  ], 'BANII');
  assert.deepEqual(rows, [{ id: '2', mohalla: 'BANII', collector: 'Bilal' }]);
});

test('19 throwing or NaN area comparator falls back to A-Z', () => {
  const list = [
    { id: '1', mohalla: 'GANGALL', collector: 'Saad' },
    { id: '2', mohalla: 'BANII', collector: 'Bilal' }
  ];
  assert.deepEqual(
    assignmentsForOwner(list, () => { throw new Error('boom'); }).map(r => r.mohalla),
    ['BANII', 'GANGALL']);
  assert.deepEqual(
    assignmentsForOwner(list, () => NaN).map(r => r.mohalla),
    ['BANII', 'GANGALL']);
});

test('20 assignment HTML escapes single quotes too', () => {
  const html = assignmentHtml([{ id: '1', mohalla: 'BANII', collector: "<b>'Saad'</b>" }]);
  assert.ok(html.includes('&lt;b&gt;&#39;Saad&#39;&lt;/b&gt;'));
  assert.ok(!html.includes('<b>'));
});
