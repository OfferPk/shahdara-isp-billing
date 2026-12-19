import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../pole-inspection.js';
import * as P from '../pole-permission.js';
import * as A from '../pole-asset-tracker.js';
const R = (o = {}) => ({ id: 'POL-1', area: 'Mohalla A', date: '2026-11-01', inspector: 'Fake', items: [{ name: 'Pole 12', kind: 'pole', condition: 'poor', note: 'lean' }], ...o });
const E = (o = {}) => ({ id: 'PP-1', pole: 'Pole 12', segment: 'Seg A', owner: 'WAPDA', permission: 'granted', date: '2026-11-01', note: 'ok', ...o });
const pole = (o = {}) => ({ poleId: 'POLE-101', label: 'Pole Fake 14', zone: '', type: 'wapda', landmark: '', notes: '', inventoryItemId: '', dropCustomerIds: [], splitterBoxIds: [], createdAt: '2026-11-01', ...o });

test('1 inspection deleted/archived/fixed string flags fold, false stays', () => {
  assert.equal(I.normalizePoleInspectionList([R({ deleted: 'true' })]).length, 0);
  const r = I.normalizePoleInspectionRound(R({ items: [{ name: 'Pole 1', archived: '1' }, { name: 'Pole 2', deleted: 'yes' }, { name: 'Pole 3', deleted: 'false' }] }));
  assert.deepEqual(r.items.map(x => x.name), ['Pole 3']);
  assert.equal(I.poleInspectionActionList([R({ items: [{ name: 'Pole 12', condition: 'poor', fixed: 'true', fixedDate: '2026-11-02' }] })]).length, 0);
});
test('2 inspection condition/kind phrases, negated never healthy', () => {
  assert.equal(I.cleanPoleInspectionCondition('very poor'), 'poor');
  assert.equal(I.cleanPoleInspectionCondition('poor condition'), 'poor');
  assert.equal(I.cleanPoleInspectionCondition('good condition'), 'good');
  assert.equal(I.cleanPoleInspectionCondition('not poor'), 'watch');
  assert.equal(I.cleanPoleInspectionCondition('not good'), 'watch');
  assert.equal(I.cleanPoleInspectionKind('pole-mounted'), 'pole');
  assert.equal(I.cleanPoleInspectionKind('cabinet box'), 'cabinet');
  assert.equal(I.cleanPoleInspectionKind('not a pole'), 'other');
});
test('3 inspection placeholder TBD/punctuated refused or cleared', () => {
  assert.equal(I.normalizePoleInspectionRound(R({ area: 'TBD' })), null);
  assert.equal(I.normalizePoleInspectionRound(R({ inspector: 'unknown.' })).inspector, '');
  const r = I.normalizePoleInspectionRound(R({ items: [{ name: 'TBD' }, { name: 'Pole 9', note: 'unknown' }] }));
  assert.deepEqual(r.items.map(x => [x.name, x.note]), [['Pole 9', '']]);
});
test('4 inspection NFC/control hygiene collapses duplicates', () => {
  assert.equal(I.normalizePoleInspectionList([R({ area: 'Café A' }), R({ id: 'POL-2', area: 'Café A' })]).length, 1);
  const r = I.normalizePoleInspectionRound(R({ area: 'Mohalla\u0007A', inspector: 'Fa\u0000ke' }));
  assert.equal(r.area, 'Mohalla A');
  assert.ok(!r.inspector.includes('\u0000'));
});
test('5 inspection leading-zero id is one round, float id refused', () => {
  assert.equal(I.normalizePoleInspectionList([R({ id: '0012' }), R({ id: '12', area: 'B' })]).length, 1);
  assert.equal(I.findPoleInspectionRound([R({ id: '0012' })], '12').id, '0012');
  assert.equal(I.removePoleInspectionRound([R({ id: '0012' })], 12).length, 0);
  assert.equal(I.normalizePoleInspectionRound(R({ id: 1.5 })), null);
});
test('6 inspection natural sort rounds and actions', () => {
  assert.deepEqual(
    I.poleInspectionRoundsSorted([R({ id: 'POL-10', area: 'Mohalla 10' }), R({ id: 'POL-2', area: 'Mohalla 2' })]).map(r => r.area),
    ['Mohalla 2', 'Mohalla 10']);
  assert.deepEqual(
    I.poleInspectionActionList([R({ items: [{ name: 'Pole 10', condition: 'poor' }, { name: 'Pole 2', condition: 'poor' }] })]).map(x => x.name),
    ['Pole 2', 'Pole 10']);
});
test('7 inspection empty round exports, parse/counts dedupe', () => {
  const csv = I.poleInspectionCsv([R({ items: [] })]);
  assert.ok(csv.includes('POL-1,Mohalla A,2026-11-01,Fake,,,,,no,'));
  assert.equal(I.parsePoleInspectionItems('Pole 12 | pole | poor | lean\nPole  12 | pole | good | ok\npole 12 | pole | watch').length, 1);
  assert.deepEqual(
    I.poleInspectionConditionCounts({ items: [{ name: 'P1', condition: 'poor', deleted: true }, { name: 'P1', condition: 'poor' }, { name: 'p1', condition: 'good' }] }),
    { good: 0, watch: 0, poor: 1 });
});
test('8 permission status phrases, negated never granted', () => {
  assert.equal(P.normalizePolePermissionList([E({ permission: 'permission granted' })])[0].permission, 'granted');
  assert.equal(P.normalizePolePermissionList([E({ permission: 'refused by owner' })])[0].permission, 'refused');
  assert.equal(P.normalizePolePermissionList([E({ permission: 'pending approval' })])[0].permission, 'pending');
  assert.equal(P.normalizePolePermissionList([E({ permission: 'not granted' })])[0].permission, 'not recorded');
  assert.equal(P.polesByPermission([E()], 'granted by WAPDA').length, 1);
});
test('9 permission deleted/archived string flags fold, false stays', () => {
  assert.deepEqual(
    P.normalizePolePermissionList([E({ deleted: 'true' }), E({ id: 'PP-2', pole: 'P2', archived: '1' }), E({ id: 'PP-3', pole: 'P3', deleted: 'false' })]).map(x => x.id),
    ['PP-3']);
  assert.equal(P.normalizePolePermissionList([E({ updates: [{ date: '2026-11-03', permission: 'pending', note: 'x', archived: 'true' }] })])[0].updates.length, 0);
});
test('10 permission placeholder TBD/punctuated refused', () => {
  assert.equal(P.normalizePolePermissionList([E({ owner: 'TBD' })]).length, 0);
  assert.equal(P.normalizePolePermissionList([E({ note: 'unknown.' })]).length, 0);
  assert.equal(P.normalizePolePermissionList([E({ segment: 'n/a.' })]).length, 0);
});
test('11 permission leading-zero id/pole is one note, float refused', () => {
  assert.equal(P.normalizePolePermissionList([E({ id: '0012', pole: '0012' }), E({ id: '12', pole: '12' })]).length, 1);
  assert.equal(P.findPolePermission([E({ id: '0012' })], '12').id, '0012');
  assert.equal(P.normalizePolePermissionList([E({ id: 1.5 })]).length, 0);
});
test('12 permission natural sort and NFC duplicate pole', () => {
  assert.deepEqual(
    P.polePermissionsSorted([E({ id: 'PP-10', pole: 'Pole 10' }), E({ id: 'PP-2', pole: 'Pole 2' })]).map(x => x.pole),
    ['Pole 2', 'Pole 10']);
  assert.equal(P.normalizePolePermissionList([E({ pole: 'Café 12' }), E({ id: 'PP-2', pole: 'Café 12' })]).length, 1);
});
test('13 permission update before latest recorded update refused untouched', () => {
  const list = [E({ updates: [{ date: '2026-11-05', permission: 'granted', note: 'later' }] })];
  assert.equal(P.updatePolePermission(list, 'PP-1', { date: '2026-11-03', permission: 'refused', note: 'back' }), list);
});
test('14 asset type phrases canonical', () => {
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'iron pole' })])[0].type, 'isp_iron');
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'our own iron' })])[0].type, 'isp_iron');
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'wall-mounted bracket' })])[0].type, 'wall_bracket');
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'WAPDA pole' })])[0].type, 'wapda');
});
test('15 asset placeholder landmark/notes/zone cleared, label refused', () => {
  const p = A.sanitizePolesRegistry([pole({ landmark: 'unknown', notes: 'TBD', zone: 'unknown' })])[0];
  assert.deepEqual([p.landmark, p.notes, p.zone], ['', '', '']);
  assert.equal(A.sanitizePolesRegistry([pole({ label: 'TBD' })]).length, 0);
});
test('16 asset attach to missing pole keeps existing attachment', () => {
  assert.deepEqual(A.attachDrop([pole({ dropCustomerIds: ['C1'] })], 'POLE-999', 'C1')[0].dropCustomerIds, ['C1']);
  assert.deepEqual(A.attachSplitterBox([pole({ splitterBoxIds: ['DB-1'] })], 'POLE-999', 'DB-1')[0].splitterBoxIds, ['DB-1']);
});
test('17 asset attach placeholder refused, id list leading-zero/float/NFC', () => {
  assert.deepEqual(A.attachDrop([pole()], 'POLE-101', 'unknown')[0].dropCustomerIds, []);
  const list = A.sanitizePolesRegistry([
    pole({ dropCustomerIds: ['001', 1.5, '2.5', 'Café1'] }),
    pole({ poleId: 'POLE-102', label: 'Other', dropCustomerIds: ['1', 'Café1'] })]);
  assert.deepEqual(list[0].dropCustomerIds, ['001', 'Café1']);
  assert.deepEqual(list[1].dropCustomerIds, []);
});
test('18 asset deleted/archived strings and resolve dedupe', () => {
  assert.deepEqual(
    A.sanitizePolesRegistry([pole({ deleted: 'true' }), pole({ poleId: 'POLE-102', label: 'Other', archived: 'yes' }), pole({ poleId: 'POLE-103', label: 'Third', deleted: 'false' })]).map(p => p.poleId),
    ['POLE-103']);
  const r = A.resolvePoleAttachments(pole({ dropCustomerIds: ['C1', 'c1', 'unknown', 'C2'] }),
    [{ id: 'C1', name: 'Fake One', archived: '1' }, { id: 'C2', name: 'Fake Two', deleted: 'true' }]);
  assert.deepEqual(r.drops.map(d => d.status), ['archived', 'missing']);
});
test('19 asset createdAt junk suffix refused, real datetime kept', () => {
  assert.equal(A.sanitizePolesRegistry([pole({ createdAt: '2026-11-01junk' })])[0].createdAt, '');
  assert.equal(A.sanitizePolesRegistry([pole({ createdAt: '2026-11-01T99:99' })])[0].createdAt, '');
  assert.equal(A.sanitizePolesRegistry([pole({ createdAt: '2026-11-01T10:30' })])[0].createdAt, '2026-11-01');
});
test('20 asset pole id cap never mints an unusable id', () => {
  assert.equal(A.nextPoleId([pole({ poleId: 'POLE-999999' })]), '');
  assert.throws(() => A.addPole([pole({ poleId: 'POLE-999999' })], { label: 'New Fake' }), /full/);
});
