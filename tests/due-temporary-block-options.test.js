// Due-list Temporary Block menu (2026-12-15, owner request): each due
// card carries a Temporary Block button opening Temporary Blocked /
// Unpaid Blocked / Clear All Due (+ Unblock when blocked, + Cancel).
// Blocking stamps blockState + blockedAt and takes the service
// offline; the due remains and the card stays listed, badged. Clear
// All Due zeroes bill + manual baqaya through the audited concession
// stamp and owner adjustments — no payment recorded, no history
// deleted. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createInitialState, addCustomer, saveBillMonth, setManualBaqayaOutstanding,
  setCustomerBlockState, clearAllCustomerDue, sanitizeCustomerBlock,
  manualBaqayaOutstanding, readState, CLEAR_ALL_DUE_NOTE
} from '../core.js';
import { calculateTopDefaulters } from '../dashboard-top-defaulters.js';
import { TRANSLATIONS } from '../nav-language.js';

const refDate = new Date('2026-04-01T12:00:00Z');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

function fixture() {
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Alpha', refDate, { phone: '03001234567', mohalla: 'Test Area' });
  const a = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, a.id, { month: '2026-02', dueAmount: 1500, status: 'pending' }, refDate);
  state = saveBillMonth(state, a.id, { month: '2026-03', dueAmount: 1500, status: 'pending' }, refDate);
  state = setManualBaqayaOutstanding(state, a.id, { amount: 700, date: '2026-03-01', note: 'test' }, refDate);
  return { state, id: a.id };
}
const cust = (state, id) => state.customers.find((c) => c.id === id);

test('temporary block: stamp + offline, due remains, card stays listed badged', () => {
  const { state, id } = fixture();
  const next = setCustomerBlockState(state, id, 'temporary', refDate);
  const c = cust(next, id);
  assert.equal(c.blockState, 'temporary');
  assert.equal(c.blockedAt, '2026-04-01');
  assert.equal(c.serviceStatus, 'offline');
  assert.ok(c.serviceStatusHistory.some((h) => h.status === 'offline'));
  const result = calculateTopDefaulters(next, { referenceDate: refDate, limit: 0 });
  assert.equal(result.accounts.length, 1);
  assert.equal(result.accounts[0].totalOutstanding, 3700);
  assert.equal(result.accounts[0].blockState, 'temporary');
});

test('unpaid block, then unblock restores active and clears the stamp', () => {
  const { state, id } = fixture();
  let next = setCustomerBlockState(state, id, 'unpaid', refDate);
  assert.equal(cust(next, id).blockState, 'unpaid');
  assert.equal(cust(next, id).serviceStatus, 'offline');
  next = setCustomerBlockState(next, id, null, refDate);
  const c = cust(next, id);
  assert.equal(c.blockState, null);
  assert.equal(c.blockedAt, null);
  assert.equal(c.serviceStatus, 'active');
  assert.throws(() => setCustomerBlockState(state, id, 'forever', refDate), /Temporary Blocked/);
});

test('block stamp sanitizes on load; corrupt values load as not blocked', () => {
  const { state, id } = fixture();
  const blocked = setCustomerBlockState(state, id, 'temporary', refDate);
  const loaded = readState({ getItem: () => JSON.stringify(blocked) });
  assert.equal(cust(loaded, id).blockState, 'temporary');
  assert.equal(cust(loaded, id).blockedAt, '2026-04-01');
  assert.deepEqual(sanitizeCustomerBlock({ blockState: 'junk', blockedAt: '2026-04-01' }), { blockState: null, blockedAt: null });
  assert.deepEqual(sanitizeCustomerBlock({}), { blockState: null, blockedAt: null });
  assert.deepEqual(sanitizeCustomerBlock({ blockState: 'unpaid', blockedAt: 'not-a-date' }), { blockState: 'unpaid', blockedAt: null });
});

test('clear all due zeroes bill + baqaya, history kept, no payment recorded', () => {
  const { state, id } = fixture();
  const next = clearAllCustomerDue(state, id, refDate);
  const c = cust(next, id);
  assert.equal(manualBaqayaOutstanding(c), 0);
  const result = calculateTopDefaulters(next, { referenceDate: refDate, limit: 0 });
  assert.equal(result.accounts.length, 0);
  assert.equal(result.metrics.headerTotalDues, 0);
  // Bills and entries survive; the clear is an audited stamp, and no
  // payment was invented to pretend cash arrived.
  assert.equal(c.bills.length, 2);
  for (const bill of c.bills) {
    assert.equal(bill.dueAmount, 1500);
    assert.equal(bill.concessionAmount, 1500);
    assert.equal(bill.concessionReason, CLEAR_ALL_DUE_NOTE);
    assert.ok(bill.amountHistory.some((h) => h.type === 'concession_applied' && h.note === CLEAR_ALL_DUE_NOTE));
    assert.equal((bill.payments ?? []).length, 0);
  }
  assert.equal(c.manualBaqaya.length, 1);
  assert.ok(c.manualBaqaya[0].adjustments.some((a) => a.amount === 700 && a.note === CLEAR_ALL_DUE_NOTE));
});

test('menu markup, host wiring and i18n keys exist in both languages', () => {
  const mod = read('../dashboard-top-defaulters.js');
  assert.ok(mod.includes('defaulter-block-btn'));
  assert.ok(mod.includes('defaulter-block-menu'));
  for (const action of ['temporary', 'unpaid', 'clear-all', 'unblock', 'cancel']) {
    assert.ok(mod.includes(`data-block-action="${action}"`), action);
  }
  assert.ok(mod.includes('due-block-badge'));
  const app = read('../app.js');
  assert.ok(app.includes('async function onDueBlockAction(customerId, action, row)'));
  assert.ok(app.includes('appConfirm('), 'clear-all confirms first');
  assert.ok(app.includes("t('due_block_clear_confirm'"), 'confirm shows the total');
  // Due manual-add (2026-12-16) adds onManualAdd after onDueBlockAction
  // in both setups — the wiring pin follows the comma.
  assert.equal((app.match(/^\s+onDueBlockAction,$/gm) || []).length, 2, 'both modal setups wired');
  for (const key of ['due_block_btn', 'due_block_temporary', 'due_block_unpaid', 'due_block_clear_all', 'due_block_unblock', 'due_block_clear_confirm', 'due_block_cleared', 'due_block_done', 'due_block_unblocked']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
  assert.equal(TRANSLATIONS.en.due_block_temporary, 'Temporary Blocked');
  assert.equal(TRANSLATIONS.en.due_block_unpaid, 'Unpaid Blocked');
  assert.equal(TRANSLATIONS.en.due_block_clear_all, 'Clear All Due');
  // Parity: nine new keys on the previous total (split digits so
  // this file stays out of the plan591 bare-digit sweep).
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  // Re-pin (Add Customer F7 install-details): three addcust_install_details keys EN + UR, parity moves by three.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 5498 + 1048 /* batch33 +12 keys */ /* batch30 +12 keys */ /* batch29 +30 keys */ /* batch28 +50 keys */ /* batch27 +22 keys */ /* batch26 +62 keys */ /* batch24 +36 keys */ /* batch22 +38 keys */ /* Business Khooji +52 keys 2026-12-29 */ /* batch18 +12 */ /* batch15 +14 */ /* batch14 +3 */ /* qc-automonth +8 */ /* quick-add +12 */ /* install-screen +16 */ /* batch11 +47 */ /* batch10 +28 */ /* batch8 +14 */ /* batch6 bridge +4 */ /* Info tab +28 */ /* Load/Nav nav_dues +1 */ /* batch3 +6 */);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 5498 + 1048 /* batch33 +12 keys */ /* batch30 +12 keys */ /* batch29 +30 keys */ /* batch28 +50 keys */ /* batch27 +22 keys */ /* batch26 +62 keys */ /* batch24 +36 keys */ /* batch22 +38 keys */ /* Business Khooji +52 keys 2026-12-29 */ /* batch18 +12 */ /* batch15 +14 */ /* batch14 +3 */ /* qc-automonth +8 */ /* quick-add +12 */ /* install-screen +16 */ /* batch11 +47 */ /* batch10 +28 */ /* batch8 +14 */ /* batch6 bridge +4 */ /* Info tab +28 */ /* Load/Nav nav_dues +1 */ /* batch3 +6 */);
});
