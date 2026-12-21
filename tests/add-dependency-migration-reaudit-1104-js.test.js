// Add Customer dependency-register/migration-checklist re-audit batch:
// punctuated-placeholder, tatweel/SHY, throwing-getter, canonical-id,
// type-alias, mohalla/segment/unit/customer canonical, archived-status,
// duplicate-radii, blast-html, CSV pipe/percent, slash/dot-date,
// done/order, port/unit guards (20 fixes). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../dependency-register.js';
import * as M from '../migration-checklist.js';

const move = (over = {}) => ({ id: 'MOVE-1', customerId: 'C-01', oldUnit: 'OLT-1', oldPort: '1', newUnit: 'OLT-2', newPort: '5', date: '2026-11-01', reason: 'Pattern fake balancing', ...over });
const step = (over = {}) => ({ id: 'MIG-1', step: 'Pattern fake step', order: 1, ...over });

test('1 dependency punctuated placeholder refused/cleared', () => {
  assert.equal(D.normalizeDependency({ id: 'DEP-1', name: 'N/A.', type: 'olt' }), null);
  const dep = D.normalizeDependency({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', note: '(none)', segments: ['unknown:'] });
  assert.equal(dep.note, ''); assert.deepEqual(dep.segments, []);
});
test('2 tatweel and soft hyphen stripped in both modules', () => {
  assert.equal(D.normalizeDependency({ id: 'DEP-1', name: 'Pattern\u0640 Fake\u00AD OLT', type: 'olt' }).name, 'Pattern Fake OLT');
  assert.equal(M.normalizeMigrationStep(step({ step: 'Pattern\u0640 fake\u00AD step' })).step, 'Pattern fake step');
});
test('3 throwing getters never crash either module', () => {
  const evil = {}; Object.defineProperty(evil, 'id', { get() { throw new Error('boom'); } });
  const evilStep = {}; Object.defineProperty(evilStep, 'step', { get() { throw new Error('boom'); } });
  const radius = { dependency: { id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt' }, mapped: true, customerCount: 1 };
  Object.defineProperty(radius, 'affected', { get() { throw new Error('boom'); } });
  assert.equal(D.normalizeDependency(evil), null);
  assert.equal(M.normalizeMigrationStep(evilStep), null);
  assert.equal(typeof D.dependencyBlastRadiusHtml(radius), 'string');
  assert.equal(D.buildBlastRadius({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', mohallas: ['BANII'] },
    { customers: [evil, { id: 'C-01', name: 'Pattern Fake Ahmed', mohalla: 'BANII' }] }).customerCount, 1);
});
test('4 canonical dependency id is one row', () => {
  const list = D.normalizeDependencyList([
    { id: 'DEP-01', name: 'Alpha Pattern', type: 'olt' },
    { id: 'dep 01', name: 'Beta Pattern', type: 'olt' }]);
  assert.equal(list.length, 1);
  assert.notEqual(D.findDependency(list, 'dep.01'), null);
  assert.equal(D.removeDependency(list, 'DEP 01').length, 0);
  assert.equal(D.upsertDependency(list, { id: 'dep-01', name: 'Gamma Pattern', type: 'olt' }).length, 1);
});
test('5 dependency type typed aliases fold, spaced label stays refused', () => {
  assert.equal(D.normalizeDependencyType('upstream.'), 'upstream');
  assert.equal(D.normalizeDependencyType('power-feed'), 'power');
  assert.equal(D.normalizeDependencyType('main-splitter'), 'splitter');
  assert.equal(D.normalizeDependencyType('core_router'), 'router');
  assert.equal(D.normalizeDependencyType('power feed'), null);
});
test('6 mohalla punctuated and colon prefix canonicalise', () => {
  assert.equal(D.canonicalDependencyMohalla('BANII.').stored, 'BANII');
  assert.equal(D.canonicalDependencyMohalla('Mohalla: BANII').stored, 'BANII');
  assert.equal(D.buildBlastRadius({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', mohallas: ['BANII.'] },
    { customers: [{ id: 'C-01', name: 'Pattern Fake Ahmed', mohalla: 'BANII' }] }).customerCount, 1);
});
test('7 segment/unit canonical dedupe and blast match', () => {
  const dep = D.normalizeDependency({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', segments: ['BOX-01', 'box 01'], units: ['OLT-1', 'olt 1'] });
  assert.equal(dep.segments.length, 1); assert.equal(dep.units.length, 1);
  assert.equal(D.buildBlastRadius({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', segments: ['BOX-01'] },
    { customers: [{ id: 'C-01', name: 'Pattern Fake Ahmed' }], connectionRecords: [{ customerId: 'C-01', splitter: 'box 01' }] }).customerCount, 1);
});
test('8 canonical customer counted once, record still matches', () => {
  const r = D.buildBlastRadius({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', mohallas: ['BANII'], segments: ['BOX-01'] },
    { customers: [{ id: 'C-01', name: 'Pattern Fake Ahmed', mohalla: 'BANII' }, { id: 'c 01', name: 'Pattern Fake Ahmed 2', mohalla: 'BANII' }],
      connectionRecords: [{ customerId: 'c.01', splitter: 'BOX-01' }] });
  assert.equal(r.customerCount, 1);
  assert.ok(r.affected[0].matchedBy.includes('segment'));
});
test('9 archived punctuated flag and status are not counted live', () => {
  const r = D.buildBlastRadius({ id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', mohallas: ['BANII'] },
    { customers: [
      { id: 'C-01', name: 'Pattern Fake A', mohalla: 'BANII', archived: 'yes.' },
      { id: 'C-02', name: 'Pattern Fake B', mohalla: 'BANII', status: 'archived' },
      { id: 'C-03', name: 'Pattern Fake C', mohalla: 'BANII', status: 'active' }] });
  assert.equal(r.customerCount, 1); assert.equal(r.archivedCount, 2);
});
test('10 summary never double counts duplicate radii', () => {
  const s = D.dependencySummaryText(
    [{ id: 'DEP-01', name: 'Pattern Fake OLT', type: 'olt', mohallas: ['BANII'] }],
    [{ dependency: { id: 'DEP-01' }, mapped: true, customerCount: 3 },
     { dependency: { id: 'dep 01' }, mapped: true, customerCount: 3 }]);
  assert.ok(s.includes('(1 mapped, 0 unmapped)'));
  assert.ok(s.includes('cover 3 customers'));
});
test('11 blast HTML sanitises unvalidated rows', () => {
  const html = D.dependencyBlastRadiusHtml({
    dependency: { id: 'DEP-1', name: 'Pattern Fake OLT', type: 'olt', mohallas: ['BANII'] },
    mapped: true, customerCount: 1,
    affected: [{ customerId: 'C-01', name: 'N/A.', mohallaLabel: '(none)', splitterLabel: 'unknown:', unitLabel: 42, matchedBy: ['mohalla', 'mohalla', 42, 'evil'] }],
    archived: [] });
  assert.ok(html.includes('C-01')); assert.ok(!html.includes('N/A.'));
  assert.ok(!html.includes('evil')); assert.ok(html.includes('Unassigned'));
});
test('12 CSV pipe and percent formula guard in both modules', () => {
  const csv = D.dependencyCsv([{ id: 'DEP-1', name: '|cmd', type: 'olt', note: '%cmd' }], []);
  assert.ok(csv.includes("'|cmd")); assert.ok(csv.includes("'%cmd"));
  assert.ok(M.portMoveCsv([move({ reason: '|cmd' })]).includes('"\'|cmd"'));
  assert.ok(M.migrationStepCsv([step({ step: '%cmd' })]).includes('"\'%cmd"'));
});
test('13 dependency filename slash/dot date folds, absurd year refused', () => {
  assert.equal(D.dependencyFilename('2026/12/01'), 'dependency-register-2026-12-01.csv');
  assert.equal(D.dependencyFilename('2026.12.01'), 'dependency-register-2026-12-01.csv');
  assert.equal(D.dependencyFilename('9999-12-31'), 'dependency-register.csv');
  assert.equal(D.dependencyFilename('0001-01-01'), 'dependency-register.csv');
});
test('14 migration punctuated placeholder refused/cleared', () => {
  assert.equal(M.normalizeMigrationStep(step({ step: 'N/A.' })), null);
  assert.equal(M.normalizeMigrationStep(step({ done: true, doneDate: '2026-11-02', doneBy: '(none)' })).doneBy, '');
  assert.equal(M.normalizePortMove(move({ oldUnit: 'unknown:' })), null);
  assert.equal(M.normalizePortMove(move({ reason: 'none.' })), null);
});
test('15 migration list duplicate canonical id kept once', () => {
  assert.equal(M.normalizeMigrationStepList([step({ id: 'MIG-01' }), step({ id: 'mig 01', step: 'Other pattern step', order: 2 })]).length, 1);
  assert.equal(M.normalizePortMoveList([move({ id: 'MOVE-01' }), move({ id: 'move.01', date: '2026-11-02' })]).length, 1);
});
test('16 migration canonical id and customer matching', () => {
  assert.notEqual(M.findMigrationStep([step({ id: 'MIG-01' })], 'mig 01'), null);
  assert.equal(M.removeMigrationStep([step({ id: 'MIG-01' })], 'MIG.01').length, 0);
  assert.equal(M.markMigrationStepDone([step({ id: 'MIG-01' })], 'mig-01', '2026-11-02', 'Pattern Fake')[0].done, true);
  assert.equal(M.portMovesForCustomer([move()], 'c 01').length, 1);
  assert.equal(M.portMoveCustomers([move(), move({ id: 'MOVE-2', customerId: 'c 01', date: '2026-11-02' })]).length, 1);
  assert.equal(M.upsertPortMove([move()], move({ id: 'MOVE-2', customerId: 'c.01' })).length, 1);
});
test('17 migration slash/dot date folds, absurd year refused, strict stays ISO', () => {
  assert.equal(M.normalizePortMove(move({ date: '2026/11/01' })).date, '2026-11-01');
  assert.equal(M.normalizeMigrationStep(step({ done: true, doneDate: '2026.11.02' })).doneDate, '2026-11-02');
  assert.equal(M.normalizePortMove(move({ date: '9999-12-31' })), null);
  assert.equal(M.isStrictDate('2026/11/01'), false);
  assert.equal(M.isStrictDate('9999-12-31'), false);
  assert.equal(M.portMovesOnDate([move()], '2026/11/01').length, 1);
});
test('18 done aliases and order typed forms fold', () => {
  assert.equal(M.normalizeMigrationStep(step({ done: 'done.' })).done, true);
  assert.equal(M.normalizeMigrationStep(step({ done: 'completed' })).done, true);
  assert.equal(M.normalizeMigrationStep(step({ done: 'yes.' })).done, true);
  assert.equal(M.normalizeMigrationStep(step({ order: '+1' })).order, 1);
  assert.equal(M.normalizeMigrationStep(step({ order: '1.0' })).order, 1);
  assert.equal(M.normalizeMigrationStep(step({ order: '01' })).order, 1);
});
test('19 port/unit canonical self-move and absurd port refused', () => {
  assert.equal(M.normalizePortMove(move({ oldPort: '-1' })), null);
  assert.equal(M.normalizePortMove(move({ oldPort: '99999' })), null);
  assert.equal(M.normalizePortMove(move({ oldUnit: 'OLT-1', oldPort: 'P1', newUnit: 'olt 1', newPort: 'port 1' })), null);
  assert.equal(M.upsertPortMove([move()], move({ id: 'MOVE-2', oldUnit: 'olt 1', oldPort: 'port 1', newUnit: 'OLT.2', newPort: 'P5' })).length, 1);
});
test('20 duplicate move in a list is logged once', () => {
  assert.equal(M.normalizePortMoveList([move(), move({ id: 'MOVE-2' })]).length, 1);
  assert.equal(M.portMoveSummaryText([move(), move({ id: 'MOVE-2' })]), '1 port move logged');
});
