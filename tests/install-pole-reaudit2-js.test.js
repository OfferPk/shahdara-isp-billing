import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../pole-inspection.js';
import * as P from '../pole-permission.js';
import * as A from '../pole-asset-tracker.js';
const R = (o = {}) => ({ id: 'POL-1', area: 'Mohalla A', date: '2026-11-01', inspector: 'Fake', items: [{ name: 'Pole 12', kind: 'pole', condition: 'poor', note: 'lean' }], ...o });
const E = (o = {}) => ({ id: 'PP-1', pole: 'Pole 12', segment: 'Seg A', owner: 'WAPDA', permission: 'granted', date: '2026-11-01', note: 'ok', ...o });
const pole = (o = {}) => ({ poleId: 'POLE-101', label: 'Pole Fake 14', zone: '', type: 'wapda', landmark: '', notes: '', inventoryItemId: '', dropCustomerIds: [], splitterBoxIds: [], createdAt: '2026-11-01', ...o });

test('1 inspection gone status/flag variants excluded', () => {
  const out = I.normalizePoleInspectionList([R({ status: 'deleted' }), R({ id: 'POL-2', area: 'B', deleted: 'y' }),
    R({ id: 'POL-3', area: 'C', items: [{ name: 'P1', archived: 'on' }, { name: 'P2', status: 'voided' }, { name: 'P3' }] })]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].items.map(x => x.name), ['P3']);
});
test('2 inspection condition contraction negation never good/poor', () => {
  assert.equal(I.cleanPoleInspectionCondition("isn't good"), 'watch');
  assert.equal(I.cleanPoleInspectionCondition("isn't poor"), 'watch');
  assert.equal(I.cleanPoleInspectionCondition("wasn't good"), 'watch');
  assert.equal(I.cleanPoleInspectionCondition('broken'), 'watch');
});
test('3 inspection kind negation scope keeps the other kind', () => {
  assert.equal(I.cleanPoleInspectionKind('not cabinet, pole'), 'pole');
  assert.equal(I.cleanPoleInspectionKind('not pole, cabinet'), 'cabinet');
  assert.equal(I.cleanPoleInspectionKind('not a pole'), 'other');
});
test('4 inspection fullwidth letters/hyphen date and id fold', () => {
  assert.equal(I.validPoleInspectionDate('２０２６－１１－０１'), '2026-11-01');
  assert.ok(I.findPoleInspectionRound([R()], 'ＰＯＬ-1'));
  assert.equal(I.normalizePoleInspectionList([R(), R({ id: 'POL-2', area: 'Ｍohalla A' })]).length, 1);
});
test('5 inspection placeholder punctuation variants refused/cleared', () => {
  assert.equal(I.normalizePoleInspectionRound(R({ area: 'unknown..' })), null);
  assert.equal(I.normalizePoleInspectionRound(R({ area: '---' })), null);
  assert.equal(I.normalizePoleInspectionRound(R({ inspector: 'TBD!' })).inspector, '');
});
test('6 inspection getter-throw round/item never crashes list', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const badItem = { name: 'P9' }; Object.defineProperty(badItem, 'condition', { get() { throw new Error('x'); } });
  const out = I.normalizePoleInspectionList([bad, R({ items: [badItem, { name: 'Pole 3' }] })]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].items.map(x => x.name), ['Pole 3']);
});
test('7 inspection mark fixed never backdates an existing fixed date', () => {
  const list = [R({ items: [{ name: 'Pole 12', condition: 'poor', fixed: true, fixedDate: '2026-11-10' }] })];
  assert.equal(I.markPoleInspectionItemFixed(list, 'POL-1', 'Pole 12', '2026-11-05')[0].items[0].fixedDate, '2026-11-10');
});
test('8 permission negated pending/refused/granted is not recorded', () => {
  assert.equal(P.normalizePolePermissionList([E({ permission: 'not pending' })])[0].permission, 'not recorded');
  assert.equal(P.normalizePolePermissionList([E({ permission: 'not refused' })])[0].permission, 'not recorded');
  assert.equal(P.normalizePolePermissionList([E({ permission: "isn't granted" })])[0].permission, 'not recorded');
});
test('9 permission status synonyms rejected/awaiting/allowed', () => {
  assert.equal(P.normalizePolePermissionList([E({ permission: 'rejected' })])[0].permission, 'refused');
  assert.equal(P.normalizePolePermissionList([E({ permission: 'awaiting approval' })])[0].permission, 'pending');
  assert.equal(P.normalizePolePermissionList([E({ permission: 'allowed' })])[0].permission, 'granted');
});
test('10 permission current status derives from latest dated update', () => {
  const e = P.normalizePolePermissionList([E({ updates: [{ date: '2026-11-05', permission: 'refused', note: 'no' }] })])[0];
  assert.equal(e.permission, 'refused');
  assert.equal(e.date, '2026-11-05');
  assert.equal(P.polesByPermission([e], 'refused').length, 1);
});
test('11 permission gone status/flag variants excluded', () => {
  assert.equal(P.normalizePolePermissionList([E({ status: 'voided' }), E({ id: 'PP-2', pole: 'Pole 9', deleted: 'y' })]).length, 0);
});
test('12 permission fullwidth id/pole/date fold', () => {
  assert.ok(P.findPolePermission([E()], 'ＰＰ-1'));
  assert.equal(P.normalizePolePermissionList([E({ date: '２０２６－１１－０１' })])[0].date, '2026-11-01');
  assert.equal(P.normalizePolePermissionList([E(), E({ id: 'PP-2', pole: 'Ｐole 12' })]).length, 1);
});
test('13 permission getter-throw entry/update never crashes list', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  const badU = { date: '2026-11-05' }; Object.defineProperty(badU, 'permission', { get() { throw new Error('x'); } });
  const out = P.normalizePolePermissionList([bad, E({ updates: [badU] })]);
  assert.equal(out.length, 1);
  assert.equal(out[0].updates.length, 0);
});
test('14 permission pole reference variants are one note', () => {
  assert.equal(P.normalizePolePermissionList([E({ pole: 'Pole #12' }), E({ id: 'PP-2', pole: 'POLE-12' }), E({ id: 'PP-3', pole: 'pole 012' })]).length, 1);
});
test('15 asset type negation scope and steel pole', () => {
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'not iron, wapda' })])[0].type, 'wapda');
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'steel pole' })])[0].type, 'isp_iron');
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'not wapda, iron' })])[0].type, 'isp_iron');
  assert.equal(A.sanitizePolesRegistry([pole({ type: 'not bracket, iron' })])[0].type, 'isp_iron');
});
test('16 asset poleId space/underscore/fullwidth variants canonical', () => {
  assert.equal(A.sanitizePolesRegistry([pole({ poleId: 'POLE 101' })])[0].poleId, 'POLE-101');
  assert.equal(A.sanitizePolesRegistry([pole({ poleId: 'ＰＯＬＥ-102' })])[0].poleId, 'POLE-102');
  assert.equal(A.sanitizePolesRegistry([pole({ poleId: 'POLE_103' })])[0].poleId, 'POLE-103');
  assert.equal(A.removePole([pole()], 'POLE 101').length, 0);
});
test('17 asset gone status/flag variants excluded', () => {
  assert.equal(A.sanitizePolesRegistry([pole({ status: 'deleted' }), pole({ poleId: 'POLE-102', archived: 'y' })]).length, 0);
});
test('18 asset resolve status variants, placeholder name, numeric number', () => {
  const r = A.resolvePoleAttachments(pole({ dropCustomerIds: ['C1', 'C2'] }),
    [{ id: 'C1', name: 'unknown..', customerNumber: '０７', status: 'archived' },
     { id: 'C2', name: 'Fake', customerNumber: 8, status: 'deleted' }]);
  assert.equal(r.drops[0].status, 'archived');
  assert.equal(r.drops[0].name, '');
  assert.equal(r.drops[0].customerNumber, 7);
  assert.equal(r.drops[1].status, 'missing');
});
test('19 asset zone groups natural sort, placeholder zone unrecorded', () => {
  const g = A.groupPoleCardsByZone([{ zone: 'Mohalla 10', poleId: 'POLE-101' }, { zone: 'Mohalla 2', poleId: 'POLE-102' }, { zone: 'unknown..', poleId: 'POLE-103' }]);
  assert.deepEqual(g.map(x => x.zone), ['Mohalla 2', 'Mohalla 10', '']);
});
test('20 asset getter-throw pole/customer never crashes', () => {
  const bad = {}; Object.defineProperty(bad, 'poleId', { get() { throw new Error('x'); } });
  const badC = { id: 'C9' }; Object.defineProperty(badC, 'name', { get() { throw new Error('x'); } });
  assert.equal(A.sanitizePolesRegistry([bad, pole()]).length, 1);
  const r = A.resolvePoleAttachments(pole({ dropCustomerIds: ['C9', 'C1'] }), [badC, { id: 'C1', name: 'Fake', customerNumber: 1 }]);
  assert.equal(r.drops.length, 2);
  assert.equal(r.drops[1].status, 'active');
});
