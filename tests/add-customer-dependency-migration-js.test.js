/**
 * add-customer-dependency-migration-js.test.js — Add Customer JS batch:
 * dependency-register (Plan 52) + migration-checklist (Plan 181) guard
 * fixes. Pattern-fake data only; no real customer record anywhere.
 * 20 numbered fixes, one pin each (probe orig 0/20 -> fixed 20/20).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDependency, normalizeDependencyList, buildBlastRadius,
  dependencySummaryText, dependencyRegisterHtml, dependencyCsv,
  dependencyFilename,
} from '../dependency-register.js';
import {
  isStrictDate, normalizeMigrationStep, upsertMigrationStep,
  normalizePortMove, upsertPortMove,
  migrationStepCsv, portMoveCsv,
} from '../migration-checklist.js';

const move = (over = {}) => ({
  id: 'MOVE-1', customerId: 'Cust A', oldUnit: 'Unit 1', oldPort: '1',
  newUnit: 'Unit 2', newPort: '5', date: '2026-11-01',
  reason: 'Balancing load', ...over,
});

// D1: placeholder id/name never becomes a dependency record.
test('D1 placeholder dependency id or name is refused', () => {
  assert.equal(normalizeDependency({ id: '—', name: 'Up', type: 'upstream' }), null);
  assert.equal(normalizeDependency({ id: 'd1', name: 'null', type: 'upstream' }), null);
  assert.equal(normalizeDependency({ id: 'd1', name: 'N/A', type: 'upstream' }), null);
});

// D2: placeholder mohalla/segment/unit links drop, so it stays unmapped.
test('D2 placeholder links are dropped and stay unmapped', () => {
  const dep = normalizeDependency({
    id: 'd1', name: 'Up', type: 'upstream',
    mohallas: ['—', 'unknown'], segments: ['-'], units: ['n/a'],
  });
  assert.deepEqual(dep.mohallas, []);
  assert.deepEqual(dep.segments, []);
  assert.deepEqual(dep.units, []);
});

// D3: forged object/bool/array links never become "[object Object]".
test('D3 forged link values are dropped', () => {
  const dep = normalizeDependency({
    id: 'd1', name: 'Up', type: 'upstream',
    segments: [{}, true, ['Splitter A']],
    units: [{ key: '  ', label: 'X' }],
    mohallas: [{ key: '  ' }],
  });
  assert.deepEqual(dep.segments, []);
  assert.deepEqual(dep.units, []);
  assert.deepEqual(dep.mohallas, []);
});

// D4: the same dependency id in another case is one row, not two.
test('D4 duplicate dependency id case variant is one row', () => {
  const list = normalizeDependencyList([
    { id: 'D1', name: 'Alpha', type: 'olt' },
    { id: 'd1', name: 'Beta', type: 'olt' },
  ]);
  assert.equal(list.length, 1);
});

// D5: a duplicated customer row is counted once in the blast radius.
test('D5 duplicate customer row counted once', () => {
  const radius = buildBlastRadius(
    { id: 'd1', name: 'Up', type: 'upstream', mohallas: ['Bani'] },
    { customers: [
      { id: 'c1', name: 'A', mohalla: 'Bani' },
      { id: 'C1', name: 'A2', mohalla: 'Bani' },
    ] },
  );
  assert.equal(radius.customerCount, 1);
});

// D6: archived/deleted spellings are never counted as live customers.
test('D6 archived and deleted spellings are not counted', () => {
  const radius = buildBlastRadius(
    { id: 'd1', name: 'Up', type: 'upstream', mohallas: ['Bani'] },
    { customers: [
      { id: 'c1', name: 'A', mohalla: 'Bani', archived: 'true' },
      { id: 'c2', name: 'B', mohalla: 'Bani', deleted: true },
      { id: 'c3', name: 'C', mohalla: 'Bani', archived: 'false' },
    ] },
  );
  assert.equal(radius.customerCount, 1);
  assert.equal(radius.archivedCount, 2);
});

// D7: a numeric customer id matches its string connection record.
test('D7 numeric customer and connection ids match', () => {
  const radius = buildBlastRadius(
    { id: 'd1', name: 'Up', type: 'upstream', segments: ['Splitter A'] },
    {
      customers: [{ id: 101, name: 'A' }],
      connectionRecords: [{ customerId: '101', splitter: 'Splitter A' }],
    },
  );
  assert.equal(radius.customerCount, 1);
});

// D8: damaged radii/context never crash or print NaN/Infinity counts.
test('D8 damaged radii and context are safe', () => {
  const summary = dependencySummaryText(
    [{ id: 'd1', name: 'Up', type: 'upstream' }],
    [null, { mapped: 'yes', customerCount: 'x' },
     { dependency: { id: 'd1' }, mapped: true, customerCount: Infinity }],
  );
  assert.ok(!/NaN|Infinity/.test(summary));
  assert.ok(dependencyRegisterHtml(
    [{ id: 'd1', name: 'Up', type: 'upstream' }], [null, {}],
  ).includes('Up'));
  assert.equal(buildBlastRadius(
    { id: 'd1', name: 'Up', type: 'upstream', mohallas: ['Bani'] }, null,
  ).customerCount, 0);
});

// D9: CSV formula-leading name/note are neutralised with an apostrophe.
test('D9 dependency CSV formula guard', () => {
  const csv = dependencyCsv(
    [{ id: 'd1', name: '=cmd', type: 'upstream', note: '+cmd' }], [],
  );
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("'+cmd"));
});

// D10: filename takes only a real calendar date, Urdu digits folded.
test('D10 dependency filename strict date', () => {
  assert.equal(dependencyFilename('2026-13-99'), 'dependency-register.csv');
  assert.equal(dependencyFilename('2026-11-04'), 'dependency-register-2026-11-04.csv');
  assert.equal(dependencyFilename('۲۰۲۶-۱۱-۰۴'), 'dependency-register-2026-11-04.csv');
});

// M1: year 0000 is refused; Urdu-digit dates fold to canonical form.
test('M1 migration date guard folds Urdu digits, refuses year 0000', () => {
  assert.equal(isStrictDate('0000-01-01'), false);
  assert.equal(isStrictDate('۲۰۲۶-۱۱-۰۱'), true);
  assert.equal(normalizePortMove(move({ date: '۲۰۲۶-۱۱-۰۱' })).date, '2026-11-01');
});

// M2: step order is a plain whole number only, Urdu digits folded.
test('M2 migration step order is strict', () => {
  assert.equal(normalizeMigrationStep({ id: 's1', step: 'Do', order: '1e2' }), null);
  assert.equal(normalizeMigrationStep({ id: 's1', step: 'Do', order: '0x10' }), null);
  assert.equal(normalizeMigrationStep({ id: 's1', step: 'Do', order: 1e21 }), null);
  assert.equal(normalizeMigrationStep({ id: 's1', step: 'Do', order: true }), null);
  assert.equal(normalizeMigrationStep({ id: 's1', step: 'Do', order: '۳' }).order, 3);
});

// M3: done spellings fold; a not-done step carries no done-by name.
test('M3 migration done state sanitised', () => {
  const done = normalizeMigrationStep({
    id: 's1', step: 'Do', order: 1, done: 'yes',
    doneDate: '2026-11-02', doneBy: 'Saad',
  });
  assert.equal(done.done, true);
  const open = normalizeMigrationStep({
    id: 's1', step: 'Do', order: 1, done: 'false', doneBy: 'Saad',
  });
  assert.equal(open.done, false);
  assert.equal(open.doneBy, '');
});

// M4: a step/move id in another case is the same id, never rewritten.
test('M4 case-variant migration id upsert refused', () => {
  assert.equal(upsertMigrationStep(
    [{ id: 'MIG-1', step: 'A', order: 1 }],
    { id: 'mig-1', step: 'B', order: 2 },
  ).length, 1);
  assert.equal(upsertPortMove(
    [move()], move({ id: 'move-1', customerId: 'Cust B', oldPort: '2' }),
  ).length, 1);
});

// M5: a double-spaced duplicate move is still the same move, logged once.
test('M5 whitespace-variant duplicate move refused', () => {
  const list = upsertPortMove([move()], move({
    id: 'MOVE-2', customerId: 'Cust  A', oldUnit: 'Unit  1',
  }));
  assert.equal(list.length, 1);
});

// M6: placeholder step/move identity fields are refused outright.
test('M6 placeholder migration records refused', () => {
  assert.equal(normalizeMigrationStep({ id: '—', step: 'Do', order: 1 }), null);
  assert.equal(normalizeMigrationStep({ id: 's1', step: 'null', order: 1 }), null);
  assert.equal(normalizePortMove(move({ customerId: 'unknown' })), null);
});

// M7: numeric move id, customer id, and ports fold to plain strings.
test('M7 numeric migration ids and ports fold', () => {
  const clean = normalizePortMove(move({
    id: 7, customerId: 101, oldPort: 1, newPort: 5,
  }));
  assert.equal(clean.id, '7');
  assert.equal(clean.customerId, '101');
  assert.equal(clean.oldPort, '1');
  assert.equal(clean.newPort, '5');
});

// M8: port 05 is port 5, so a move to itself is refused.
test('M8 port leading zeros canonical in self-move check', () => {
  assert.equal(normalizePortMove(move({
    oldUnit: 'Unit 1', oldPort: '05', newUnit: 'unit 1', newPort: '5',
  })), null);
});

// M9: bidi/zero-width/newline forge characters are stripped from text.
test('M9 forge characters stripped from step and reason', () => {
  const step = normalizeMigrationStep({
    id: 's1', step: 'Do\u202Eevil\nFake line', order: 1,
  });
  assert.ok(!/[\u202E\n]/.test(step.step));
  const clean = normalizePortMove(move({ reason: 'load\u200B\nForged' }));
  assert.ok(!/[\u200B\n]/.test(clean.reason));
});

// M10: CSV formula-leading step/customer/reason are neutralised.
test('M10 migration CSV formula guard', () => {
  const csv = portMoveCsv([move({ customerId: '=cmd', reason: '@cmd' })]);
  assert.ok(csv.includes('"\'=cmd"'));
  assert.ok(csv.includes('"\'@cmd"'));
  const stepCsv = migrationStepCsv([{ id: 's1', step: '+cmd', order: 1 }]);
  assert.ok(stepCsv.includes('"\' +cmd"'.replace(' ', '')));
});
