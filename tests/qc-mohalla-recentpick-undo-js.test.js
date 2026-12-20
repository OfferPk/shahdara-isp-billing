// Slot3 QC 0753 re-audit pin test: mohalla-filter / recent-quick-pick /
// quick-undo-toast guard fixes (20 counted). Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterQuickCollectByMohalla,
  quickCollectMohallaFilterKey,
  quickCollectMohallaFilterMatches,
  quickCollectMohallaFilterOptionsHtml,
  quickCollectMohallaFilterSummaryText,
} from '../quick-collect-mohalla-filter.js';
import {
  isStrictRecentQuickPickDate,
  recentQuickPickEntries,
  recentQuickPickHtml,
  recentQuickPickLineText,
} from '../recent-quick-pick.js';
import {
  buildQuickUndoMessage,
  createQuickUndoController,
  findCollectedPayment,
  quickUndoCountdownLabel,
  quickUndoReceiptRef,
} from '../quick-undo-toast.js';

const cust = (o = {}) => ({ id: '12', name: 'Pattern A', mohalla: 'Bani', customerNumber: 12, ...o });
const tx = (o = {}) => ({
  customerId: '12', date: '2026-12-19', recordedAt: '2026-12-19T10:00:00',
  amount: 1000, paymentId: 'p1', ...o,
});

test('1 placeholder mohalla falls back to real area; dot/word placeholders are unassigned', () => {
  assert.equal(quickCollectMohallaFilterMatches({ id: '1', name: 'A', mohalla: 'unknown', area: 'Bani' }, 'Bani'), true);
  assert.equal(quickCollectMohallaFilterKey('...'), 'unassigned');
  assert.equal(quickCollectMohallaFilterKey('Mohalla'), 'unassigned');
  assert.equal(quickCollectMohallaFilterOptionsHtml(['unknown', 'Bani'], '').includes('unknown'), false);
});

test('2 duplicate row in another mohalla does not shadow the matching row', () => {
  const rows = filterQuickCollectByMohalla([
    { id: '7', name: 'A', mohalla: 'Kishti' },
    { id: '7', name: 'A', mohalla: 'Bani' },
  ], 'Bani');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].mohalla, 'Bani');
});

test('3 status-archived and deleted entries never list', () => {
  assert.equal(filterQuickCollectByMohalla([{ id: '1', name: 'A', mohalla: 'Bani', status: 'archived' }], 'Bani').length, 0);
  assert.equal(filterQuickCollectByMohalla([{ id: '1', name: 'A', mohalla: 'Bani', deleted: true }], 'Bani').length, 0);
});

test('4 sub-paisa pending figure is omitted; fullwidth decimal reads', () => {
  assert.equal(quickCollectMohallaFilterSummaryText([{}], 'Bani', 500.001).includes('PKR'), false);
  assert.equal(quickCollectMohallaFilterSummaryText([{}], 'Bani', '５００．５').includes('PKR'), true);
});

test('5 absurd pending figure is omitted', () => {
  assert.equal(quickCollectMohallaFilterSummaryText([{}], 'Bani', 1e12).includes('PKR'), false);
});

test('6 Urdu-digit mohalla key folds to the ASCII key', () => {
  assert.equal(quickCollectMohallaFilterKey('Bani ۲'), quickCollectMohallaFilterKey('Bani 2'));
});

test('7 throwing/damaged field reads are missing, never a crash or [object Object]', () => {
  const bad = { id: '1', name: 'A' };
  Object.defineProperty(bad, 'mohalla', { get() { throw new Error('x'); } });
  assert.equal(filterQuickCollectByMohalla([bad, { id: '2', name: 'B', mohalla: 'Bani' }], 'Bani').length, 1);
  assert.equal(quickCollectMohallaFilterSummaryText([{}], { x: 1 }, 0).includes('[object'), false);
});

test('8 Urdu-digit and leading-zero customerId canonicalise to the customer', () => {
  assert.equal(recentQuickPickEntries([cust()], [tx({ customerId: '۱۲' })], {}).length, 1);
  assert.equal(recentQuickPickEntries([cust()], [tx({ customerId: '0012' })], {}).length, 1);
});

test('9 placeholder id/name/split-group never place or group a row', () => {
  assert.equal(recentQuickPickEntries([cust({ id: '---' })], [tx({ customerId: '---' })], {}).length, 0);
  assert.equal(recentQuickPickEntries([cust({ name: '...' })], [tx()], {}).length, 0);
  const entries = recentQuickPickEntries([cust()], [
    tx({ amount: 600, splitGroupId: '---', paymentId: 'p1' }),
    tx({ amount: 400, splitGroupId: '---', paymentId: 'p2', recordedAt: '2026-12-19T09:00:00' }),
  ], {});
  assert.equal(entries[0].collectedCents, 60000);
});

test('10 cancelled/reversed payments are never collected-from', () => {
  assert.equal(recentQuickPickEntries([cust()], [tx({ status: 'cancelled' })], {}).length, 0);
  assert.equal(recentQuickPickEntries([cust()], [tx({ status: 'reversed' })], {}).length, 0);
});

test('11 absurd-year dates are not collected dates', () => {
  assert.equal(isStrictRecentQuickPickDate('9999-12-31'), false);
  assert.equal(isStrictRecentQuickPickDate('2026-12-19'), true);
});

test('12 sub-paisa/absurd collected amounts are no figure', () => {
  assert.equal(recentQuickPickEntries([cust()], [tx({ amount: 100.001 })], {})[0].collectedCents, null);
  assert.equal(recentQuickPickEntries([cust()], [tx({ amount: 1e12 })], {})[0].collectedCents, null);
});

test('13 a duplicated split leg is never double-counted', () => {
  const entries = recentQuickPickEntries([cust()], [
    tx({ amount: 600, splitGroupId: 'g1', paymentId: 'p1' }),
    tx({ amount: 600, splitGroupId: 'g1', paymentId: 'p1' }),
    tx({ amount: 400, splitGroupId: 'g1', paymentId: 'p2' }),
  ], {});
  assert.equal(entries[0].collectedCents, 100000);
});

test('14 recent HTML caps at ten, dedupes, and never prints a garbage date', () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({
    id: String(i), name: `N${i}`, mohalla: 'Bani', duesCents: 0,
    collectedCents: 100, lastCollectedDate: '2026-12-19', customerNumber: i,
  }));
  entries.push({ ...entries[0] });
  assert.equal((recentQuickPickHtml(entries).match(/rqp-row"/g) || []).length, 10);
  const bad = recentQuickPickHtml([{
    id: '1', name: 'A', mohalla: 'Bani', duesCents: 0, collectedCents: 100,
    lastCollectedDate: 'garbage-date', customerNumber: 1,
  }]);
  assert.equal(bad.includes('garbage-date'), false);
  assert.equal(recentQuickPickLineText({ name: { x: 1 }, mohalla: 'Bani', duesCents: 0 }).includes('[object'), false);
});

test('15 leading-zero customer/payment ids find the payment', () => {
  const state = { customers: [{ id: '12', bills: [{ month: '2026-12', payments: [{ id: '7' }] }] }] };
  assert.ok(findCollectedPayment(state, '0012', '07'));
});

test('16 archived/deleted payments are not undo-found; voided stays findable', () => {
  const mk = (pay) => ({ customers: [{ id: '12', bills: [{ month: '2026-12', payments: [pay] }] }] });
  assert.equal(findCollectedPayment(mk({ id: 'p1', archived: 'yes' }), '12', 'p1'), null);
  assert.equal(findCollectedPayment(mk({ id: 'p1', status: 'archived' }), '12', 'p1'), null);
  assert.ok(findCollectedPayment(mk({ id: 'p1', voided: true }), '12', 'p1'));
});

test('17 placeholder receipt ref falls through; placeholder-id offers are refused', () => {
  assert.equal(quickUndoReceiptRef({ receiptNumber: '...', permanentReceiptNumber: 'R-9' }), 'R-9');
  const controller = createQuickUndoController({
    present: () => ({ dismiss() {}, setUndoLabel() {} }),
    reverse() {}, setIntervalFn: () => 1, clearIntervalFn() {},
  });
  assert.equal(controller.offer({ customerId: '---', paymentId: '...', amount: 100, customerName: 'A' }), false);
});

test('18 a duplicate customer row with no bills does not shadow the real row', () => {
  const state = {
    customers: [
      { id: '12', bills: [] },
      { id: '12', bills: [{ month: '2026-12', payments: [{ id: 'p1' }] }] },
    ],
  };
  assert.ok(findCollectedPayment(state, '12', 'p1'));
});

test('19 negative/sub-paisa/absurd undo amounts never print as collected', () => {
  assert.equal(buildQuickUndoMessage({ amount: -500, customerName: 'A' }).includes('500'), false);
  assert.equal(buildQuickUndoMessage({ amount: 100.001, customerName: 'A' }).includes('100'), false);
  assert.equal(buildQuickUndoMessage({ amount: 1e12, customerName: 'A' }).includes('1,000,000,000,000'), false);
});

test('20 countdown and window are capped at the ten-second undo window', () => {
  assert.equal(quickUndoCountdownLabel('9999').includes('9999'), false);
  assert.equal(quickUndoCountdownLabel('9999').includes('10'), true);
  let presented;
  const controller = createQuickUndoController({
    present: (o) => { presented = o; return { dismiss() {}, setUndoLabel() {} }; },
    reverse() {}, now: () => 0, setIntervalFn: () => 1, clearIntervalFn() {}, windowMs: 1e12,
  });
  controller.offer({ customerId: '1', paymentId: 'p', amount: 1, customerName: 'A' });
  assert.equal(presented.undoLabel.includes('10'), true);
});
