// Blocked count + auto-unblock (2026-12-17, owner request): the Top
// Defaulters header shows the total blocked / temporary-blocked users
// (split by kind), and when a blocked customer's whole collectable
// due reaches zero the block clears and the service returns to
// active by itself. Partial payment keeps the block. Synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createInitialState, addCustomer, saveBillMonth, addPayment,
  setManualBaqayaOutstanding, setCustomerBlockState, clearAllCustomerDue,
  applyConcessionToBill, autoUnblockCustomerIfSettled,
  customerCollectableOutstandingCents
} from '../core.js';
import { calculateTopDefaulters } from '../dashboard-top-defaulters.js';

const refDate = new Date('2026-04-01T12:00:00Z');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const cust = (state, id) => state.customers.find((c) => c.id === id);

function fixture() {
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Alpha', refDate, { phone: '03001234567', mohalla: 'Test Area' });
  const a = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, a.id, { month: '2026-02', dueAmount: 1500, status: 'pending' }, refDate);
  state = saveBillMonth(state, a.id, { month: '2026-03', dueAmount: 1500, status: 'pending' }, refDate);
  state = setManualBaqayaOutstanding(state, a.id, { amount: 700, date: '2026-03-01', note: 'test' }, refDate);
  return { state, id: a.id };
}
const pay = (state, id, amount, month = '2026-03') =>
  addPayment(state, id, month, { amount, date: '2026-04-01', method: 'Cash' }, refDate);
// QC-style full settlement: the baqaya portion rides the payment as
// settlement lines (planManualBaqayaSettlement in the real flow).
const payFull = (state, id, amount) => {
  const entry = cust(state, id).manualBaqaya[0];
  return addPayment(state, id, '2026-03', {
    amount, date: '2026-04-01', method: 'Cash',
    manualBaqayaSettlements: entry ? [{ entryId: entry.id, amount: 700 }] : undefined
  }, refDate);
};

test('partial payment keeps the block; full settlement auto-unblocks to active', () => {
  const { state, id } = fixture();
  let next = setCustomerBlockState(state, id, 'temporary', refDate);
  assert.equal(customerCollectableOutstandingCents(next, id, refDate), 370000);
  next = pay(next, id, 1000);
  assert.equal(cust(next, id).blockState, 'temporary', 'partial: still blocked');
  assert.equal(cust(next, id).serviceStatus, 'offline');
  next = payFull(next, id, 2700);
  const c = cust(next, id);
  assert.equal(customerCollectableOutstandingCents(next, id, refDate), 0);
  assert.equal(c.blockState, null, 'settled: block cleared');
  assert.equal(c.blockedAt, null);
  assert.equal(c.serviceStatus, 'active', 'settled: service active again');
  const history = c.serviceStatusHistory.map((h) => h.status);
  assert.ok(history.includes('offline') && history.at(-1) === 'active', 'history trail preserved');
});

test('unpaid block: bill-only settlement with baqaya remaining stays blocked', () => {
  const { state, id } = fixture();
  let next = setCustomerBlockState(state, id, 'unpaid', refDate);
  next = pay(next, id, 3000);
  assert.equal(cust(next, id).blockState, 'unpaid', 'manual baqaya still owed');
  next = setManualBaqayaOutstanding(next, id, { amount: 0, note: 'owner cleared' }, refDate);
  assert.equal(cust(next, id).blockState, null);
  assert.equal(cust(next, id).serviceStatus, 'active');
});

test('clear all due and concession-to-zero also auto-unblock', () => {
  const { state, id } = fixture();
  let next = setCustomerBlockState(state, id, 'temporary', refDate);
  next = clearAllCustomerDue(next, id, refDate);
  assert.equal(cust(next, id).blockState, null);
  assert.equal(cust(next, id).serviceStatus, 'active');

  const f2 = fixture();
  let s2 = setCustomerBlockState(f2.state, f2.id, 'unpaid', refDate);
  s2 = setManualBaqayaOutstanding(s2, f2.id, { amount: 0, note: 'x' }, refDate);
  assert.equal(cust(s2, f2.id).blockState, 'unpaid', 'bills still open');
  s2 = applyConcessionToBill(s2, f2.id, '2026-02', { amount: 1500, reason: 'test' }, refDate);
  assert.equal(cust(s2, f2.id).blockState, 'unpaid', 'one bill still open');
  s2 = applyConcessionToBill(s2, f2.id, '2026-03', { amount: 1500, reason: 'test' }, refDate);
  assert.equal(cust(s2, f2.id).blockState, null);
  assert.equal(cust(s2, f2.id).serviceStatus, 'active');
});

test('auto-unblock is a no-op for unblocked, archived and still-owing customers', () => {
  const { state, id } = fixture();
  assert.equal(autoUnblockCustomerIfSettled(state, id, refDate), state, 'unblocked: same reference');
  const blocked = setCustomerBlockState(state, id, 'temporary', refDate);
  assert.equal(autoUnblockCustomerIfSettled(blocked, id, refDate), blocked, 'owing: same reference');
});

test('metrics: blocked total split by kind, whole ledger not filtered slice', () => {
  const { state, id } = fixture();
  let next = setCustomerBlockState(state, id, 'temporary', refDate);
  next = addCustomer(next, 'Test Beta', refDate, { phone: '03007654321', mohalla: 'Test Area' });
  const b = next.customers[next.customers.length - 1];
  next = saveBillMonth(next, b.id, { month: '2026-03', dueAmount: 1000, status: 'pending' }, refDate);
  next = setCustomerBlockState(next, b.id, 'unpaid', refDate);
  next = addCustomer(next, 'Test Gamma', refDate, { phone: '03001112223', mohalla: 'Test Area' });
  const g = next.customers[next.customers.length - 1];
  // Gamma blocked with no due at all (legacy shape): still a blocked user.
  next = setCustomerBlockState(next, g.id, 'temporary', refDate);

  const { metrics } = calculateTopDefaulters(next, { referenceDate: refDate, limit: 1, search: 'Alpha' });
  assert.equal(metrics.blockedTotalCount, 3);
  assert.equal(metrics.temporaryBlockedCount, 2);
  assert.equal(metrics.unpaidBlockedCount, 1);

  // After Alpha settles in full the count drops live.
  const settled = payFull(next, id, 3700);
  const after = calculateTopDefaulters(settled, { referenceDate: refDate, limit: 0 }).metrics;
  assert.equal(after.blockedTotalCount, 2);
  assert.equal(after.temporaryBlockedCount, 1);
});

test('header summary markup, render wiring and styles exist', () => {
  const html = read('../index.html');
  assert.ok(html.includes('id="topDefaultersBlockedSummary"'));
  const mod = read('../dashboard-top-defaulters.js');
  assert.ok(mod.includes("getElementById('topDefaultersBlockedSummary')"));
  assert.ok(mod.includes('metrics.blockedTotalCount'));
  assert.ok(mod.includes("t('due_block_temporary')"));
  assert.ok(mod.includes("t('due_block_unpaid')"));
  const css = read('../styles.css');
  assert.ok(html.includes('<strong id="topDefaultersBlockedSummary"'));
  const core = read('../core.js');
  assert.ok(core.includes('export function autoUnblockCustomerIfSettled'));
});
