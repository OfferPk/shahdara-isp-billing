// Installation stock-register / inventory-book / onu-replacement re-audit.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../stock-register.js';
import * as I from '../inventory-book.js';
import * as O from '../onu-replacement.js';
const rows = [{ item: 'onu', location: 'shop', onHand: 5, issued: 1, inRepair: 0, minimum: 1 }];
const base = { id: 'ONU-1', customer: 'Pattern Customer', oldUnit: 'ONU-A101', newUnit: 'ONU-B205', reason: 'Power damage', date: '2026-12-20', replacedBy: 'Pattern Worker' };

test('1 stock placeholder target refused', () => {
  assert.equal(S.issueStock(rows, [], { item: 'onu', location: 'shop', qty: 1, target: 'Ｎ／Ａ' }).applied, false);
  assert.equal(S.normalizeStockMovement({ item: 'onu', location: 'shop', kind: 'issue', qty: 1, target: 'nـ/a' }), null);
});
test('2 stock fullwidth item/location folded', () => {
  assert.equal(S.normalizeStockItemType('ＯＮＵ'), 'onu');
  assert.equal(S.normalizeStockLocation('ｓｈｏｐ'), 'shop');
});
test('3 stock Urdu-digit date read as written', () => assert.equal(S.validStockDate('۲۰۲۶-۱۲-۲۰'), '2026-12-20'));
test('4 stock absurd year refused', () => {
  assert.equal(S.validStockDate('0000-01-01'), null);
  assert.equal(S.validStockDate('9999-01-01'), null);
});
test('5 stock throwing getter does not crash', () => {
  const evil = {}; Object.defineProperty(evil, 'item', { get() { throw new Error('x'); } });
  assert.equal(S.normalizeStockRow(evil), null);
  assert.equal(S.normalizeStockRowList([evil, rows[0]]).length, 1);
});
test('6 stock overflow movement refused', () => {
  assert.equal(S.receiveStock([{ item: 'onu', location: 'shop', onHand: Number.MAX_SAFE_INTEGER, issued: 0, inRepair: 0 }], [], { item: 'onu', location: 'shop', qty: 1 }).applied, false);
});
test('7 stock duplicate movement id canonical', () => {
  assert.equal(S.normalizeStockMovementList([
    { id: 'STK-001', item: 'onu', location: 'shop', kind: 'receive', qty: 1 },
    { id: 'stk-1', item: 'onu', location: 'shop', kind: 'receive', qty: 1 },
  ]).length, 1);
});
test('8 inventory placeholder customer blanked', () => {
  assert.equal(I.sanitizeInventory([{ id: 'STK-1', itemId: 'router', kind: 'in', qty: 1, date: '2026-12-20', customerName: 'Ｎ／Ａ' }])[0].customerName, '');
});
test('9 inventory Urdu qty and Arabic decimal', () => {
  assert.equal(I.isValidMovementQty('router', '۵'), true);
  assert.equal(I.sanitizeInventory([{ id: 'STK-1', itemId: 'fiber-2core', kind: 'in', qty: '١٫٥', date: '2026-12-20' }])[0].qty, 1.5);
});
test('10 inventory canonical item and kind', () => {
  assert.equal(I.sanitizeInventory([{ id: 'STK-1', itemId: 'ＲＯＵＴＥＲ', kind: 'IN', qty: 1, date: '2026-12-20' }]).length, 1);
});
test('11 inventory Urdu date, absurd year refused', () => {
  assert.equal(I.sanitizeInventory([{ id: 'STK-1', itemId: 'router', kind: 'in', qty: 1, date: '۲۰۲۶-۱۲-۲۰' }])[0].date, '2026-12-20');
  assert.equal(I.sanitizeInventory([{ id: 'STK-1', itemId: 'router', kind: 'in', qty: 1, date: '0000-01-01' }]).length, 0);
});
test('12 inventory duplicate id canonical', () => {
  assert.equal(I.sanitizeInventory([
    { id: 'STK-001', itemId: 'router', kind: 'in', qty: 1, date: '2026-12-20' },
    { id: 'stk-1', itemId: 'router', kind: 'in', qty: 1, date: '2026-12-20' },
  ]).length, 1);
});
test('13 inventory aggregate stays safe', () => {
  const big = I.computeStock([
    { id: 'STK-1', itemId: 'router', kind: 'in', qty: Number.MAX_SAFE_INTEGER, date: '2026-12-20' },
    { id: 'STK-2', itemId: 'router', kind: 'in', qty: Number.MAX_SAFE_INTEGER, date: '2026-12-20' },
  ]).find((r) => r.id === 'router');
  assert.ok(big.totalIn <= Number.MAX_SAFE_INTEGER && big.available <= Number.MAX_SAFE_INTEGER);
});
test('14 inventory throwing getter does not crash', () => {
  const evil = {}; Object.defineProperty(evil, 'itemId', { get() { throw new Error('x'); } });
  assert.equal(I.sanitizeInventory([evil, { id: 'STK-1', itemId: 'router', kind: 'in', qty: 1, date: '2026-12-20' }]).length, 1);
});
test('15 onu placeholder fields refused', () => {
  assert.equal(O.recordOnuReplacement([], { ...base, customer: 'Ｎ／Ａ' }), null);
  assert.equal(O.recordOnuReplacement([], { ...base, reason: '-' }), null);
});
test('16 onu serial canonical self and installed', () => {
  assert.equal(O.recordOnuReplacement([], { ...base, oldUnit: 'ONU-001', newUnit: 'onu 1' }), null);
  assert.equal(O.normalizeOnuReplacementList([base, { ...base, id: 'ONU-2', customer: 'Other Pattern', oldUnit: 'ONU-X1', newUnit: 'ONU B205' }]).length, 1);
});
test('17 onu id canonical duplicate and find', () => {
  assert.equal(O.normalizeOnuReplacementList([base, { ...base, id: 'onu-01', oldUnit: 'ONU-C1', newUnit: 'ONU-D2' }]).length, 1);
  assert.notEqual(O.findOnuReplacement([base], 'ＯＮＵ-０１'), null);
});
test('18 onu Urdu date, absurd year refused', () => {
  assert.equal(O.validOnuReplacementDate('۲۰۲۶-۱۲-۲۰'), true);
  assert.equal(O.validOnuReplacementDate('0000-01-01'), false);
  assert.equal(O.recordOnuReplacement([], { ...base, date: '۲۰۲۶-۱۲-۲۰' })[0].date, '2026-12-20');
});
test('19 onu reason canonical count', () => {
  const counts = O.onuReplacementReasonCounts([base, { ...base, id: 'ONU-2', oldUnit: 'ONU-B205', newUnit: 'ONU-C310', reason: 'power-damage' }]);
  assert.equal(counts.length, 1);
  assert.equal(counts[0].count, 2);
});
test('20 onu csv formula invisible prefix neutralized', () => {
  const csv = O.onuReplacementCsv([{ ...base, customer: '​=2+2' }]);
  assert.ok(!csv.includes('"​='));
  assert.ok(csv.includes("'"));
});
