/**
 * tests/add-relocation-move-vacation-reaudit-0533-js.test.js — Slot4
 * Add Customer re-audit (2026-12-21): relocation-log + move-transfers
 * + vacation-holds. 20 counted fixes: punctuated/fullwidth
 * placeholder, slash/dot date canonicalisation (strict validators
 * unchanged), throwing-getter rows, control characters,
 * deleted/archived records, canonical duplicate REL id, zero/
 * negative/non-integer ids, punctuated/fullwidth enum folds, and
 * CSV pipe/percent formula guard. Old ids are never rewritten.
 * Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeRelocationEntry, sanitizeRelocationLog,
} from '../relocation-log.js';
import {
  validMoveDate, normalizeMove, normalizeMoveList, moveCsv,
} from '../move-transfers.js';
import {
  validHoldDate, normalizeHold, normalizeHoldList, holdCsv,
} from '../vacation-holds.js';

const rel = (o = {}) => ({
  id: 'REL-1', fromAddress: 'Gali 1 Dummy', toAddress: 'Gali 9 Dummy',
  fromZone: 'Bani', toZone: 'Kishti', shiftedAt: '2026-10-28',
  shiftingFee: 500, feeAppliedToBill: true, feeBillMonth: '2026-10', ...o,
});
const mv = (o = {}) => ({
  id: 'm1', customerId: 'c1', customerName: 'Ali Raza',
  oldMohalla: 'Bani', oldAddress: 'Gali 1 Dummy',
  newMohalla: 'Kishti', newAddress: 'Gali 9 Dummy',
  pauseStartDate: '2026-03-01', expectedReconnectDate: '2026-03-15',
  treatment: 'no_bill', status: 'pending', ...o,
});
const hd = (o = {}) => ({
  id: 'H-1', customerId: 'c1', customerName: 'Ali Raza',
  startDate: '2026-01-01', expectedReturnDate: '2026-03-31',
  reason: 'away', treatment: 'no_bill', status: 'active',
  mohalla: 'Bani', ...o,
});
const getterRow = (key) => {
  const bad = {};
  Object.defineProperty(bad, key, { get() { throw new Error('x'); } });
  return bad;
};

test('R1 punctuated/fullwidth placeholder refused or emptied', () => {
  assert.equal(sanitizeRelocationEntry(rel({ toAddress: '(none)' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ toZone: 'N/A.' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ toAddress: 'ｎｏｎｅ' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ fromAddress: '(unknown)' })).fromAddress, '');
});

test('R2 slash/dot shift date and fee month canonicalise', () => {
  const a = sanitizeRelocationEntry(rel({ shiftedAt: '2026/10/28', feeBillMonth: '2026/10' }));
  assert.equal(a.shiftedAt, '2026-10-28');
  assert.equal(a.feeBillMonth, '2026-10');
  assert.equal(a.feeAppliedToBill, true);
  const b = sanitizeRelocationEntry(rel({ shiftedAt: '2026.10.28', feeBillMonth: '2026.10' }));
  assert.equal(b.shiftedAt, '2026-10-28');
  assert.equal(b.feeBillMonth, '2026-10');
});

test('R3 throwing-getter row dropped, rest kept', () => {
  const rows = sanitizeRelocationLog([getterRow('toAddress'), rel()]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'REL-1');
});

test('R4 control characters stripped', () => {
  const row = sanitizeRelocationEntry(rel({ toAddress: 'Gali\u0007 9 Dummy', toZone: 'Kish\u0000ti' }));
  assert.equal(row.toAddress, 'Gali 9 Dummy');
  assert.equal(row.toZone, 'Kishti');
});

test('R5 deleted/archived relocation dropped', () => {
  assert.equal(sanitizeRelocationEntry(rel({ deleted: true })), null);
  assert.equal(sanitizeRelocationEntry(rel({ archived: 'true' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ status: 'archived' })), null);
});

test('R6 canonical duplicate REL id dropped, first id unchanged', () => {
  const rows = sanitizeRelocationLog([rel(), rel({ id: 'rel-01', toZone: 'Other' })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'REL-1');
  assert.equal(rows[0].toZone, 'Kishti');
});

test('M7 zero/negative/non-integer move ids refused', () => {
  for (const id of [0, -2, 1.5, '0']) assert.equal(normalizeMove(mv({ id })), null);
  for (const customerId of [0, -2, 1.5, '0']) assert.equal(normalizeMove(mv({ customerId })), null);
});

test('M8 slash/dot move dates canonicalise, strict validator unchanged', () => {
  const row = normalizeMove(mv({ pauseStartDate: '2026/03/01', expectedReconnectDate: '2026.03.15' }));
  assert.equal(row.pauseStartDate, '2026-03-01');
  assert.equal(row.expectedReconnectDate, '2026-03-15');
  assert.equal(validMoveDate('2026/03/01'), null);
});

test('M9 throwing-getter move dropped, rest kept', () => {
  assert.equal(normalizeMoveList([getterRow('id'), mv()]).length, 1);
});

test('M10 deleted/archived move dropped', () => {
  assert.equal(normalizeMove(mv({ deleted: true })), null);
  assert.equal(normalizeMove(mv({ archived: 'true' })), null);
});

test('M11 punctuated/fullwidth placeholder move refused or emptied', () => {
  assert.equal(normalizeMove(mv({ oldAddress: '(none)' })), null);
  assert.equal(normalizeMove(mv({ newAddress: 'ｕｎｋｎｏｗｎ' })), null);
  assert.equal(normalizeMove(mv({ customerName: 'N/A.' })).customerName, '');
});

test('M12 punctuated/fullwidth move enum folds', () => {
  const row = normalizeMove(mv({ status: 'pending.', treatment: 'ｎｏ＿ｂｉｌｌ' }));
  assert.equal(row.status, 'pending');
  assert.equal(row.treatment, 'no_bill');
});

test('M13 move CSV pipe/percent formula guard', () => {
  const csv = moveCsv([mv({ customerName: '|dummy', oldAddress: '%dummy' })]);
  assert.ok(csv.includes("'|dummy"));
  assert.ok(csv.includes("'%dummy"));
});

test('V14 zero/negative/non-integer hold ids refused', () => {
  for (const id of [0, -2, 1.5, '0']) assert.equal(normalizeHold(hd({ id })), null);
  for (const customerId of [0, -2, 1.5, '0']) assert.equal(normalizeHold(hd({ customerId })), null);
});

test('V15 slash/dot hold dates canonicalise, strict validator unchanged', () => {
  const row = normalizeHold(hd({ startDate: '2026/01/01', expectedReturnDate: '2026.03.31' }));
  assert.equal(row.startDate, '2026-01-01');
  assert.equal(row.expectedReturnDate, '2026-03-31');
  assert.equal(validHoldDate('2026/01/01'), null);
});

test('V16 throwing-getter hold dropped, rest kept', () => {
  assert.equal(normalizeHoldList([getterRow('id'), hd()]).length, 1);
});

test('V17 deleted/archived hold dropped', () => {
  assert.equal(normalizeHold(hd({ deleted: true })), null);
  assert.equal(normalizeHold(hd({ archived: 'true' })), null);
});

test('V18 punctuated/fullwidth placeholder hold name/mohalla emptied', () => {
  const row = normalizeHold(hd({ customerName: '(unknown)', mohalla: 'N/A.' }));
  assert.equal(row.customerName, '');
  assert.equal(row.mohalla, '');
  assert.equal(row.mohallaKey, null);
  assert.equal(normalizeHold(hd({ customerName: 'ｎｏｎｅ' })).customerName, '');
});

test('V19 punctuated/fullwidth hold enum folds', () => {
  const row = normalizeHold(hd({ reason: 'away.', treatment: 'ｎｏ＿ｂｉｌｌ', status: 'active.' }));
  assert.equal(row.reason, 'away');
  assert.equal(row.treatment, 'no_bill');
  assert.equal(row.status, 'active');
});

test('V20 hold CSV pipe/percent formula guard', () => {
  const csv = holdCsv([hd({ customerName: '|dummy', mohalla: '%dummy' })]);
  assert.ok(csv.includes("'|dummy"));
  assert.ok(csv.includes("'%dummy"));
});
