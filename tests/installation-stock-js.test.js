// Installation stock/material JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer, serial, or stock data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findStockRow, removeStockRow, receiveStock, issueStock,
  normalizeStockMovementList, stockRowTotal,
} from '../stock-register.js';
import {
  isValidMovementQty, sanitizeInventory, computeStock, addMovement,
} from '../inventory-book.js';
import {
  normalizeMaterialReturnList, addMaterialReturnFollowup,
  materialReturnCsv, materialReturnSummaryText,
} from '../material-return.js';
import {
  normalizeOnuReplacementList, recordOnuReplacement,
  addOnuReplacementFollowUp, onuReplacementCsv,
} from '../onu-replacement.js';
import {
  normalizeAuditCycle, completeAuditCycle, normalizeAuditLine,
  addAuditLine, auditCycleTotals, auditCycleCsv,
} from '../inventory-audit.js';

const stockRows = [{ item: 'onu', location: 'shop', onHand: 5, issued: 0, inRepair: 0, minimum: null }];
const mr = { id: 'MR-1', jobRef: 'JOB-1', item: 'ONU', quantityReturned: 2, condition: 'good', dateReturned: '2026-12-01', receivedBy: 'Fake Receiver' };
const onu = { id: 'ONU-1', customer: 'Fake Customer', oldUnit: 'SN-OLD-1', newUnit: 'SN-NEW-1', reason: 'power damage', date: '2026-12-01', replacedBy: 'Fake Tech' };
const audit = { id: 'AUD-1', auditDate: '2026-12-01', auditor: 'Fake Auditor', status: 'open', completedDate: '' };

test('1 stock replay: same movement id never moves counts twice', () => {
  const first = issueStock(stockRows, [], { item: 'onu', location: 'shop', qty: 2, target: 'Job A', id: 'M1', date: '2026-12-01' });
  const replay = issueStock(first.rows, first.movements, { item: 'onu', location: 'shop', qty: 2, target: 'Job A', id: 'M1', date: '2026-12-01' });
  assert.equal(first.applied, true);
  assert.equal(replay.applied, false);
  assert.equal(replay.rows[0].onHand, 3);
  assert.equal(replay.movements.length, 1);
});

test('2 stock counts: unsafe magnitudes refused, no applied-overflow lie', () => {
  assert.equal(stockRowTotal({ item: 'onu', location: 'shop', onHand: 1e308, issued: 1e308, inRepair: 0 }), null);
  const out = receiveStock(stockRows, [], { item: 'onu', location: 'shop', qty: 1e308 });
  assert.equal(out.applied, false);
  assert.equal(out.rows[0].onHand, 5);
  assert.equal(out.movements.length, 0);
});

test('3 stock find/remove accept operator spellings', () => {
  assert.equal(findStockRow(stockRows, 'ONU', 'Shop').onHand, 5);
  assert.equal(removeStockRow(stockRows, 'ONU', 'Shop').length, 0);
  assert.equal(findStockRow(stockRows, 'nope', 'shop'), null);
});

test('4 stock null input refused; unnamed issue history dropped', () => {
  assert.equal(issueStock(stockRows, [], null).applied, false);
  assert.equal(receiveStock(stockRows, [], null).applied, false);
  assert.equal(normalizeStockMovementList([{ id: 'x', kind: 'issue', item: 'onu', location: 'shop', qty: 1 }]).length, 0);
  assert.equal(normalizeStockMovementList([{ id: 'x', kind: 'issue', item: 'onu', location: 'shop', qty: 1, target: 'Job A' }]).length, 1);
});

test('5 inventory qty: bool/array/hex/exponent invent nothing', () => {
  for (const bad of [true, [5], '0x10', '1e2', ' ', '', null]) {
    assert.equal(isValidMovementQty('router', bad), false, String(bad));
  }
  assert.equal(isValidMovementQty('router', '5'), true);
  assert.equal(isValidMovementQty('fiber-2core', '2.5'), true);
});

test('6 inventory dates must be real calendar days', () => {
  assert.equal(sanitizeInventory([{ id: 'STK-1', itemId: 'router', kind: 'in', qty: 5, date: '2026-02-99' }]).length, 0);
  assert.equal(sanitizeInventory([{ id: 'STK-1', itemId: 'router', kind: 'in', qty: 5, date: '2024-02-29' }]).length, 1);
  assert.throws(() => addMovement([], { itemId: 'router', kind: 'in', qty: 1, date: '2026-13-01' }), /valid date/);
});

test('7 inventory duplicate movement id counts once', () => {
  const dup = { id: 'STK-1', itemId: 'router', kind: 'in', qty: 5, date: '2026-12-01' };
  const row = computeStock([dup, { ...dup }]).find((r) => r.id === 'router');
  assert.equal(row.totalIn, 5);
  assert.equal(row.available, 5);
});

test('8 inventory qty magnitude cap keeps totals finite', () => {
  const row = computeStock([
    { id: 'a', itemId: 'router', kind: 'in', qty: 1e308, date: '2026-12-01' },
    { id: 'b', itemId: 'router', kind: 'in', qty: 1e308, date: '2026-12-01' },
  ]).find((r) => r.id === 'router');
  assert.equal(Number.isFinite(row.totalIn), true);
  assert.equal(isValidMovementQty('router', 1e308), false);
});

test('9 stock-out compares unrounded balance', () => {
  const inStock = [{ id: 'STK-1', itemId: 'fiber-2core', kind: 'in', qty: 10.006, date: '2026-12-01' }];
  assert.throws(
    () => addMovement(inStock, { itemId: 'fiber-2core', kind: 'out', qty: 10.01, date: '2026-12-02' }),
    /exceeds available/,
  );
  assert.equal(addMovement(inStock, { itemId: 'fiber-2core', kind: 'out', qty: 10.006, date: '2026-12-02' }).length, 2);
});

test('10 material qty: hex/exponent/overflow refused', () => {
  assert.equal(normalizeMaterialReturnList([{ ...mr, quantityReturned: '0x10' }]).length, 0);
  assert.equal(normalizeMaterialReturnList([{ ...mr, quantityReturned: '1e3' }]).length, 0);
  assert.equal(normalizeMaterialReturnList([{ ...mr, quantityReturned: '2.5' }])[0].quantityReturned, 2.5);
  assert.doesNotMatch(materialReturnSummaryText([
    { ...mr, quantityReturned: 1e308 }, { ...mr, id: 'MR-2', quantityReturned: 1e308 },
  ]), /Infinity/);
});

test('11 CSV formula cells neutralised in material/ONU/audit exports', () => {
  assert.match(materialReturnCsv([{ ...mr, jobRef: '=2+5', item: '@SUM(A1)' }]), /"'=2\+5"/);
  assert.match(materialReturnCsv([{ ...mr, jobRef: '=2+5', item: '@SUM(A1)' }]), /"'@SUM/);
  assert.match(onuReplacementCsv([{ ...onu, customer: '=2+5' }]), /"'=2\+5"/);
  const csv = auditCycleCsv([{ ...audit, auditor: '=2+5' }],
    [{ id: 'L1', auditId: 'AUD-1', item: '@x', recordedQty: 1, countedQty: 1, varianceNote: '+cmd' }]);
  assert.match(csv, /"'=2\+5"/);
  assert.match(csv, /"'@x"/);
  assert.match(csv, /"'\+cmd"/);
});

test('12 material duplicate follow-up recorded once', () => {
  const once = addMaterialReturnFollowup([mr], 'MR-1', '2026-12-02', 'checked');
  const twice = addMaterialReturnFollowup(once, 'MR-1', '2026-12-02', 'checked');
  assert.equal(twice[0].followups.length, 1);
});

test('13 ONU same serial out and in is not a swap', () => {
  assert.equal(normalizeOnuReplacementList([{ ...onu, newUnit: 'sn-old-1' }]).length, 0);
  assert.equal(recordOnuReplacement([], { ...onu, newUnit: 'SN-OLD-1' }), null);
});

test('14 ONU new serial cannot be installed at two customers', () => {
  const second = { ...onu, id: 'ONU-2', customer: 'Other Fake', oldUnit: 'SN-OLD-2' };
  assert.equal(recordOnuReplacement([onu], second).length, 1);
  assert.equal(normalizeOnuReplacementList([onu, second]).length, 1);
  // After SN-NEW-1 is taken out again, reuse is legitimate.
  const chain = [
    onu,
    { ...onu, id: 'ONU-3', oldUnit: 'SN-NEW-1', newUnit: 'SN-NEW-2', date: '2026-12-03' },
    { ...onu, id: 'ONU-4', customer: 'Other Fake', oldUnit: 'SN-OLD-9', date: '2026-12-04' },
  ];
  assert.equal(normalizeOnuReplacementList(chain).length, 3);
});

test('15 ONU follow-up failure returns normalized list, duplicates once', () => {
  assert.deepEqual(addOnuReplacementFollowUp('junk', 'x', null), []);
  const once = addOnuReplacementFollowUp([onu], 'ONU-1', { date: '2026-12-02', note: 'ok' });
  const twice = addOnuReplacementFollowUp(once, 'ONU-1', { date: '2026-12-02', note: 'ok' });
  assert.equal(twice[0].followUps.length, 1);
});

test('16 audit Completed capital stays completed (not editable)', () => {
  const done = normalizeAuditCycle({ ...audit, status: 'Completed', completedDate: '2026-12-02' });
  assert.equal(done.status, 'completed');
  assert.equal(addAuditLine([done], [], { id: 'L1', auditId: 'AUD-1', item: 'ONU', recordedQty: 1, countedQty: 1 }).length, 0);
});

test('17 audit cannot complete before it was taken', () => {
  assert.equal(normalizeAuditCycle({ ...audit, status: 'completed', completedDate: '2026-11-01' }), null);
  assert.equal(completeAuditCycle([audit], 'AUD-1', '2026-11-01')[0].status, 'open');
  assert.equal(completeAuditCycle([audit], 'AUD-1', '2026-12-01')[0].status, 'completed');
});

test('18 audit qty: hex/exponent/overflow refused, plain strings kept', () => {
  assert.equal(normalizeAuditLine({ id: 'L1', auditId: 'AUD-1', item: 'ONU', recordedQty: '0x10', countedQty: 1 }), null);
  assert.equal(normalizeAuditLine({ id: 'L1', auditId: 'AUD-1', item: 'ONU', recordedQty: 1, countedQty: '1e2' }), null);
  assert.equal(normalizeAuditLine({ id: 'L1', auditId: 'AUD-1', item: 'ONU', recordedQty: 1e308, countedQty: 1 }), null);
  assert.equal(normalizeAuditLine({ id: 'L1', auditId: 'AUD-1', item: 'ONU', recordedQty: '12', countedQty: '12' }).recordedQty, 12);
});

test('19 audit duplicate item line in one audit never double-counts', () => {
  let lines = addAuditLine([audit], [], { id: 'L1', auditId: 'AUD-1', item: 'ONU', recordedQty: 10, countedQty: 9 });
  lines = addAuditLine([audit], lines, { id: 'L2', auditId: 'AUD-1', item: 'onu', recordedQty: 10, countedQty: 9 });
  assert.equal(lines.length, 1);
  assert.deepEqual(auditCycleTotals(lines, 'AUD-1'),
    { items: 1, recorded: 10, counted: 9, difference: -1, label: 'Shortage' });
});

test('20 numeric ids/serials/names preserved across stock modules', () => {
  assert.equal(sanitizeInventory([{ id: 7, itemId: 'router', kind: 'in', qty: 5, date: '2026-12-01', customerName: 123 }])[0].id, '7');
  assert.equal(normalizeMaterialReturnList([{ ...mr, id: 101, jobRef: 202 }])[0].jobRef, '202');
  assert.equal(normalizeOnuReplacementList([{ ...onu, id: 5, newUnit: 12345 }])[0].newUnit, '12345');
  assert.equal(normalizeAuditLine({ id: 1, auditId: 2, item: 3, recordedQty: 1, countedQty: 1 }).item, '3');
});
