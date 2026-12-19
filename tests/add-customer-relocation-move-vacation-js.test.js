/**
 * tests/add-customer-relocation-move-vacation-js.test.js — Add
 * Customer JS batch (2026-12-19): relocation-log (SISP-28),
 * move-transfers (plan85), vacation-holds (plan82).
 * 17 verified fixes: Urdu/Arabic digit fold, garbage-suffix and
 * impossible dates, placeholder-as-empty, shaped-value refusal,
 * enum spelling fold, bool/array money + blank fake zero,
 * prototype-safe mohalla aliases, CSV formula guard, duplicate-id
 * first-wins, unchanged-op identity return, zero-width/bidi
 * canonical ids, move unassigned filter, move HTML/CSV
 * normalisation, move summary retention total, relocation
 * fee-applied-without-month, forged package-history timeline rows,
 * and capped REL ids. Pattern-fake data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validHoldDate, holdMohallaKey, normalizeHold, normalizeHoldList,
  findHold, removeHold, endHold, reopenHold, holdMonthTreatment, holdCsv,
} from '../vacation-holds.js';
import {
  validMoveDate, moveMohallaKey, moveMohallaLabel, normalizeMove,
  normalizeMoveList, removeMove, reconnectMove, reopenMove,
  movesFiltered, buildMoveSummary, moveGapTreatment, moveHtml, moveCsv,
} from '../move-transfers.js';
import {
  sanitizeRelocationEntry, sanitizeRelocationLog, nextRelocationId,
  buildRelocationTimeline,
} from '../relocation-log.js';

const hold = (o = {}) => ({
  id: 'H-1', customerId: 'c1', customerName: 'Fake One',
  startDate: '2026-01-01', expectedReturnDate: '2026-03-31',
  reason: 'away', treatment: 'no_bill', status: 'active', mohalla: 'Bani', ...o,
});
const move = (o = {}) => ({
  id: 'm1', customerId: 'c1', customerName: 'Fake One',
  oldMohalla: 'Bani', oldAddress: 'Gali 1', newMohalla: 'Kishti', newAddress: 'Gali 9',
  pauseStartDate: '2026-03-01', expectedReconnectDate: '2026-03-15',
  treatment: 'no_bill', status: 'pending', ...o,
});
const rel = (o = {}) => ({
  id: 'REL-1', fromAddress: 'Gali 1', toAddress: 'Gali 9',
  fromZone: 'Bani', toZone: 'Kishti', shiftedAt: '2026-10-28', ...o,
});

test('1. Urdu/Arabic digits fold in dates, months, money and meters', () => {
  assert.equal(validHoldDate('۲۰۲۶-۰۱-۱۵'), '2026-01-15');
  assert.equal(validMoveDate('۲۰۲۶-۰۳-۱۵'), '2026-03-15');
  assert.equal(holdMonthTreatment(hold(), '۲۰۲۶-۰۲').treatment, 'no_bill');
  assert.notEqual(moveGapTreatment(move(), '۲۰۲۶-۰۳'), null);
  assert.equal(normalizeHold(hold({ treatment: 'retention', retentionAmount: '۵۰۰' })).retentionCents, 50000);
  assert.equal(normalizeHold(hold({ treatment: 'retention', retentionAmount: '1,000' })).retentionCents, 100000);
  assert.equal(normalizeMove(move({ treatment: 'retention', retentionAmount: '۵۰۰' })).retentionCents, 50000);
  const entry = sanitizeRelocationEntry(rel({ shiftedAt: '۲۰۲۶-۱۰-۲۸', shiftingFee: '۱۰۰۰', extraFiberMeters: '۴۰' }));
  assert.equal(entry.shiftedAt, '2026-10-28');
  assert.equal(entry.shiftingFee, 1000);
  assert.equal(entry.extraFiberMeters, 40);
});

test('2. garbage-suffix and impossible dates are refused', () => {
  assert.equal(validHoldDate('2026-01-15XYZ'), null);
  assert.equal(validMoveDate('2026-03-15junk'), null);
  assert.equal(validHoldDate('2026-01-15T10:30:00Z'), '2026-01-15');
  assert.equal(sanitizeRelocationEntry(rel({ shiftedAt: '2026-02-30' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ feeBillMonth: '2026-13' })).feeBillMonth, null);
});

test('3. placeholder words count as empty everywhere', () => {
  assert.equal(normalizeHold(hold({ id: 'not set' })), null);
  assert.equal(normalizeHold(hold({ customerId: 'N/A' })), null);
  assert.match(holdCsv([hold({ customerName: 'not set' })]), /,c1,/);
  assert.equal(normalizeMove(move({ newAddress: 'not set' })), null);
  assert.equal(normalizeMove(move({ id: '-' })), null);
  assert.equal(moveMohallaLabel('not set'), 'No mohalla set');
  assert.equal(normalizeMove(move({ newMohalla: 'not set' })).newMohallaKey, '__unassigned__');
  assert.equal(sanitizeRelocationEntry(rel({ toAddress: 'not set' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ toZone: 'N/A' })), null);
  assert.equal(sanitizeRelocationEntry(rel({ fromAddress: 'not set', fromZone: '-' })).fromAddress, '');
});

test('4. shaped values never stringify into a record', () => {
  assert.equal(normalizeHold(hold({ id: {} })), null);
  assert.equal(normalizeHold(hold({ customerName: {} })).customerName, '');
  assert.equal(normalizeMove(move({ id: {} })), null);
  assert.equal(normalizeMove(move({ note: {} })).note, '');
});

test('5. enum case/spelling folds, dead statuses still drop', () => {
  const h = normalizeHold(hold({ status: 'Active', reason: 'Seasonal Residence', treatment: 'No Bill' }));
  assert.equal(h.status, 'active');
  assert.equal(h.reason, 'seasonal_residence');
  assert.equal(h.treatment, 'no_bill');
  assert.equal(normalizeMove(move({ status: 'Pending', treatment: 'No Bill' })).status, 'pending');
  assert.equal(normalizeHold(hold({ status: 'cancelled' })), null);
});

test('6. bool/array money refused; blank text is missing, not fake zero', () => {
  assert.equal(normalizeHold(hold({ treatment: 'retention', retentionCents: true })), null);
  assert.equal(normalizeHold(hold({ treatment: 'retention', retentionAmount: [500] })), null);
  assert.equal(normalizeMove(move({ treatment: 'retention', retentionAmount: [500] })), null);
  assert.equal(sanitizeRelocationEntry(rel({ extraFiberMeters: ' ' })).extraFiberMeters, null);
  assert.equal(sanitizeRelocationEntry(rel({ shiftingFee: true })).shiftingFee, 0);
  assert.equal(sanitizeRelocationEntry(rel({ extraFiberMeters: [40] })).extraFiberMeters, null);
  assert.equal(sanitizeRelocationEntry(rel({ extraFiberMeters: 0 })).extraFiberMeters, 0);
});

test('7. mohalla alias lookup is prototype-safe', () => {
  assert.equal(holdMohallaKey('constructor'), 'CONSTRUCTOR');
  assert.equal(holdMohallaKey('toString'), 'TOSTRING');
  assert.equal(moveMohallaKey('constructor'), 'CONSTRUCTOR');
  assert.equal(holdMohallaKey('Mohalla Bani'), 'BANII');
});

test('8. CSV cells carry a spreadsheet formula guard', () => {
  assert.match(holdCsv([hold({ customerName: '=cmd' })]), /'=cmd/);
  assert.match(moveCsv([move({ customerName: '=cmd' })]), /'=cmd/);
  assert.doesNotMatch(holdCsv([hold()]), /'Fake/);
});

test('9. duplicate id: first stored record wins', () => {
  assert.equal(normalizeHoldList([hold(), hold({ reason: 'other' })])[0].reason, 'away');
  assert.equal(normalizeMoveList([move(), move({ note: 'second' })])[0].note, '');
  const log = sanitizeRelocationLog([rel(), rel({ toZone: 'Other' })]);
  assert.equal(log.length, 1);
  assert.equal(log[0].toZone, 'Kishti');
});

test('10. unchanged ops return the caller list itself (not-found toast can fire)', () => {
  const holds = normalizeHoldList([hold()]);
  assert.equal(endHold(holds, 'H-9', '2026-02-01'), holds);
  assert.equal(removeHold(holds, 'H-9'), holds);
  assert.equal(reopenHold(holds, 'H-1'), holds);
  const moves = normalizeMoveList([move()]);
  assert.equal(reconnectMove(moves, 'zz', '2026-03-12'), moves);
  assert.equal(removeMove(moves, 'zz'), moves);
  assert.equal(reopenMove(moves, 'm1'), moves);
});

test('11. zero-width/bidi marks cannot forge a second id', () => {
  assert.notEqual(findHold([hold({ id: 'H-1\u200b' })], 'H-1'), null);
  assert.equal(normalizeHoldList([hold(), hold({ id: 'H-1\u202e' })]).length, 1);
});

test('12. move mohalla filter accepts the Unassigned sentinel word', () => {
  assert.equal(movesFiltered([move({ oldMohalla: '', newMohalla: '' })], { mohalla: 'Unassigned' }).length, 1);
  assert.equal(movesFiltered([move()], { mohalla: 'Unassigned' }).length, 0);
});

test('13. move HTML/CSV normalise rows and survive null rows', () => {
  assert.equal(moveCsv([null]).split('\n').length, 1);
  assert.doesNotMatch(moveHtml([null]), /undefined/);
  assert.match(moveHtml([move()]), /Gali 9/);
});

test('14. move summary retention total is the real sum', () => {
  assert.equal(buildMoveSummary([move({ treatment: 'retention', retentionAmount: 250 })]).retentionCents, 25000);
});

test('15. relocation fee-applied without its month stays logged-only', () => {
  const entry = sanitizeRelocationEntry(rel({ shiftingFee: 500, feeAppliedToBill: true, feeBillMonth: null }));
  assert.equal(entry.feeAppliedToBill, false);
  const rows = buildRelocationTimeline({ relocationLog: [entry], packageHistory: [] });
  assert.doesNotMatch(rows[0].detail, /null/);
});

test('16. forged package-history rows are cleaned from the timeline', () => {
  const rows = buildRelocationTimeline({
    relocationLog: [],
    packageHistory: [
      { date: '2026-02-30', oldPackage: 'A', newPackage: 'B' },
      { date: '2026-10-01', oldPackage: {}, newPackage: 'not set', oldMonthlyRate: 'abc', newMonthlyRate: true },
    ],
  });
  assert.equal(rows.length, 1);
  assert.doesNotMatch(JSON.stringify(rows), /\[object|abc/);
});

test('17. REL ids are capped so the next id stays a sane number', () => {
  assert.match(nextRelocationId([rel({ id: 'REL-99999999999999999999' })]), /^REL-\d{1,10}$/);
  assert.equal(nextRelocationId([rel(), rel({ id: 'REL-2' })]), 'REL-3');
});
