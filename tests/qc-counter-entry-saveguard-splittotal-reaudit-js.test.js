// Slot 3 Quick Collect re-audit pins: double-tap-save-guard +
// speed-counter-entry + split-total (20 fixes). Pattern-fake dummy
// data only; no stored record, receipt number, schema or counter is
// touched — matching/key/display surfaces only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  doubleTapSaveGuardKey, doubleTapSaveGuardTryStart, doubleTapSaveGuardIsSaving
} from '../double-tap-save-guard.js';
import {
  formatSplitTotalAmount, splitTotalLegAmount
} from '../split-total.js';
import {
  methodForSpeedKey, speedKeyForMethod, resolveSpeedEntryCustomer,
  validateSpeedEntryRow, isBlankSpeedRow, summarizeSpeedEntryResults
} from '../speed-counter-entry.js';

const base = { customerId: 'dummy-12', amount: 1500, method: 'Cash', month: '2026-12', date: '2026-12-21' };
const key = (o) => doubleTapSaveGuardKey({ ...base, ...o });
const cust = (id, n, name, extra = {}) => ({
  id, customerNumber: n, name, phone: '03000000000', area: 'Dummy',
  archived: false, bills: [], ...extra
});
const state = { customers: [
  cust('a', 12, 'Dummy Alpha'), cust('b', 13, 'Dummy Bravo'),
  cust('z', 0, 'Dummy Zero'),
  cust('f', 14, 'Dummy Free', { isFreeConnection: 'true' }),
  cust('g', 15, 'Dummy Active', { archived: 'false' })
] };

test('guard: placeholder customer spellings share one empty key part', () => {
  assert.equal(key({ customerId: 'null' }), key({ customerId: 'N/A' }));
  assert.equal(key({ customerId: '-' }), key({ customerId: '' }));
  assert.notEqual(key({ customerId: 'null' }), key({}));
});
test('guard: tatweel/fullwidth method is the same save', () => {
  assert.equal(key({ method: 'Cashـ' }), key({}));
  assert.equal(key({ method: 'Ｃａｓｈ' }), key({}));
});
test('guard: impossible month/date read as no part, leap day stands', () => {
  assert.equal(key({ month: '2026-13' }), key({ month: '' }));
  assert.equal(key({ date: '2026-02-31' }), key({ date: '' }));
  assert.equal(key({ date: '2026-02-29' }), key({ date: '' }));
  assert.notEqual(key({ date: '2024-02-29' }), key({ date: '' }));
});
test('guard: Rs./Arabic-separator amount is the same figure', () => {
  assert.equal(key({ amount: 'Rs. 1,500' }), key({}));
  assert.equal(key({ amount: '١٬٥٠٠٫٥٠' }), key({ amount: 1500.50 }));
});
test('guard: throwing getters never crash the key', () => {
  const o = { ...base };
  Object.defineProperty(o, 'amount', { get() { throw new Error('x'); } });
  Object.defineProperty(o, 'customerId', { get() { throw new Error('y'); } });
  assert.ok(doubleTapSaveGuardKey(o).includes('none'));
});
test('guard: damaged saving flag still refuses the second tap', () => {
  const a = { saving: 1, key: 'k' };
  assert.equal(doubleTapSaveGuardTryStart(a, 'x'), false);
  assert.equal(doubleTapSaveGuardIsSaving(a), true);
  assert.equal(doubleTapSaveGuardIsSaving({ saving: 'yes' }), false);
});
test('split: fullwidth leg digits read as the figure', () => {
  assert.equal(splitTotalLegAmount('１５００'), 1500);
});
test('split: Rs./Arabic-separator leg reads as the figure', () => {
  assert.equal(splitTotalLegAmount('Rs. 1,500.50'), 1500.5);
  assert.equal(splitTotalLegAmount('١٬٥٠٠٫٥٠'), 1500.5);
});
test('split: absurd leg contributes nothing', () => {
  assert.equal(splitTotalLegAmount(1e15), 0);
  assert.equal(splitTotalLegAmount('9999999999999'), 0);
  assert.equal(splitTotalLegAmount(1500), 1500);
});
test('split: sub-paisa leg is damaged as number and as text', () => {
  assert.equal(splitTotalLegAmount(10.005), 0);
  assert.equal(splitTotalLegAmount('10.005'), 0);
  assert.equal(splitTotalLegAmount(10.05), 10.05);
});
test('split: zero formats as nothing, like the hidden line', () => {
  assert.equal(formatSplitTotalAmount(0), '');
  assert.equal(formatSplitTotalAmount(-0), '');
  assert.equal(formatSplitTotalAmount(1500), 'PKR 1,500');
});
test('split: plus-signed and BigInt legs read as the figure', () => {
  assert.equal(splitTotalLegAmount('+1,500'), 1500);
  assert.equal(splitTotalLegAmount(1500n), 1500);
});
test('speed: fullwidth/Arabic amount reads, absurd amount refuses', () => {
  assert.equal(validateSpeedEntryRow(state, { customerQuery: '12', amount: '１５００', methodKey: 'C' }).amount, 1500);
  assert.equal(validateSpeedEntryRow(state, { customerQuery: '12', amount: '١٬٥٠٠٫٥٠', methodKey: 'C' }).amount, 1500.5);
  assert.equal(validateSpeedEntryRow(state, { customerQuery: '12', amount: 1e13, methodKey: 'C' }).ok, false);
});
test('speed: fullwidth/tatweel letter maps, whole word never does', () => {
  assert.equal(methodForSpeedKey('Ｃ'), 'Cash');
  assert.equal(methodForSpeedKey('Cـ'), 'Cash');
  assert.equal(methodForSpeedKey('Cash'), null);
});
test('speed: decorated method finds its letter, placeholder none', () => {
  assert.equal(speedKeyForMethod('Cashـ'), 'C');
  assert.equal(speedKeyForMethod('Ｃａｓｈ'), 'C');
  assert.equal(speedKeyForMethod('null'), null);
});
test('speed: zero/absurd connection id names nobody', () => {
  assert.equal(resolveSpeedEntryCustomer(state, '0').status, 'not-found');
  assert.equal(resolveSpeedEntryCustomer(state, '#0').status, 'not-found');
  assert.equal(resolveSpeedEntryCustomer(state, '1234567890123456').status, 'not-found');
  assert.equal(resolveSpeedEntryCustomer(state, '12').status, 'resolved');
});
test('speed: decorated exact name resolves, never guesses', () => {
  const dup = { customers: [cust('a', 12, 'Dummy Same'), cust('b', 13, 'Dummy Same Extra')] };
  const r = resolveSpeedEntryCustomer(dup, 'Dummyـ\u202e Same');
  assert.equal(r.status, 'resolved');
  assert.equal(r.customer.id, 'a');
});
test('speed: placeholder-only row is blank, throwing row is safe', () => {
  assert.equal(isBlankSpeedRow({ customerQuery: 'null', amount: '-', methodKey: 'N/A' }), true);
  const row = {};
  Object.defineProperty(row, 'amount', { get() { throw new Error('x'); } });
  assert.equal(isBlankSpeedRow(row), true);
  assert.equal(isBlankSpeedRow({ customerQuery: '12', amount: '', methodKey: '' }), false);
});
test('speed: totals drop sub-paisa/absurd/placeholder rows', () => {
  const t = summarizeSpeedEntryResults([
    { status: 'recorded', amount: 1500, method: 'Cash' },
    { status: 'recorded', amount: 10.005, method: 'Cash' },
    { status: 'recorded', amount: 1e13, method: 'Cash' },
    { status: 'recorded', amount: 500, method: 'null' }
  ]);
  assert.equal(t.count, 1);
  assert.equal(t.amount, 1500);
  assert.deepEqual(Object.keys(t.byMethod), ['Cash']);
});
test('speed: free/archived string spellings read as written', () => {
  const free = validateSpeedEntryRow(state, { customerQuery: '14', amount: 100, methodKey: 'C' });
  assert.ok(free.errors.some((e) => e.code === 'free-connection'));
  assert.equal(resolveSpeedEntryCustomer(state, '15').status, 'resolved');
});
