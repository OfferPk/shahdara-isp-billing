// Dashboard TOTAL DUES vs Quick Collect Pending (owner report 2026-12-09):
// the dashboard card showed PKR 87,300 / "47 accounts with dues" while
// Quick Collect Pending showed 49 customers / PKR 92,100 — a gap of
// PKR 4,800 + 2 accounts. Root cause: calculateDashboard summed
// retained-month bills only and never added manual baqaya, and the count
// subtitle's bill-only check missed baqaya-only customers; the amount
// also included archived customers' bills while the count excluded them.
// The fix reads the shared outstanding figure (bill balances + unpaid
// manual baqaya, non-archived only) on both lines, so the two screens
// agree by construction. Pattern-fake data only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createInitialState,
  saveBillMonth,
  addPayment,
  archiveCustomer,
  calculateDashboard,
  calculatePaymentAllocations,
} from '../core.js';
import { totalOutstandingFigures } from '../manual-baqaya.js';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';

const REF = new Date(2026, 8, 29, 12); // 2026-09-29; current month 2026-09.
const baqayaEntry = (id, amount) => ({ id, amount, date: '2026-09-10', createdAt: '2026-09-10' });

// The 4-customer matrix behind the owner's report, scaled down:
// baqaya-only (Rs 4,800) + bill+baqaya (Rs 3,000 + Rs 1,200) +
// archived owing bill+baqaya (Rs 5,000 + Rs 700, excluded) +
// paid-up (Rs 1,000 bill fully paid, 0).
function buildMatrixState() {
  let state = createInitialState(['Test Baqaya Only', 'Test Bill Plus Baqaya', 'Test Archived Owes', 'Test Paid Up']);
  state.customers[0].manualBaqaya = [baqayaEntry('MBQ-101', 4800)];
  state = saveBillMonth(state, 'seed-002', { month: '2026-09', dueAmount: '3000', dueDate: '2026-09-05', status: 'pending' }, REF);
  state.customers[1].manualBaqaya = [baqayaEntry('MBQ-102', 1200)];
  state = saveBillMonth(state, 'seed-003', { month: '2026-09', dueAmount: '5000', dueDate: '2026-09-05', status: 'pending' }, REF);
  state.customers[2].manualBaqaya = [baqayaEntry('MBQ-103', 700)];
  state = archiveCustomer(state, 'seed-003', REF);
  state = saveBillMonth(state, 'seed-004', { month: '2026-09', dueAmount: '1000', dueDate: '2026-09-05', status: 'pending' }, REF);
  state = addPayment(state, 'seed-004', '2026-09', { date: '2026-09-15', amount: '1000', method: 'Cash' }, REF);
  return state;
}

test('dashboard total dues includes a baqaya-only customer (no unpaid bill)', () => {
  let state = createInitialState(['Test Baqaya Only']);
  state.customers[0].manualBaqaya = [baqayaEntry('MBQ-101', 4800)];
  assert.equal(calculateDashboard(state, REF).totalDue, 4800);
});

test('dashboard total dues includes both the unpaid bill and the manual baqaya', () => {
  let state = createInitialState(['Test Bill Plus Baqaya']);
  state = saveBillMonth(state, 'seed-001', { month: '2026-09', dueAmount: '3000', dueDate: '2026-09-05', status: 'pending' }, REF);
  state.customers[0].manualBaqaya = [baqayaEntry('MBQ-102', 1200)];
  assert.equal(calculateDashboard(state, REF).totalDue, 4200);
});

test('dashboard total dues excludes an archived customer (bill and baqaya both)', () => {
  let state = createInitialState(['Test Archived Owes']);
  state = saveBillMonth(state, 'seed-001', { month: '2026-09', dueAmount: '5000', dueDate: '2026-09-05', status: 'pending' }, REF);
  state.customers[0].manualBaqaya = [baqayaEntry('MBQ-103', 700)];
  state = archiveCustomer(state, 'seed-001', REF);
  assert.equal(calculateDashboard(state, REF).totalDue, 0);
});

test('dashboard total dues agrees exactly with Quick Collect pending (amount and pool)', () => {
  // Regression guard for the owner's 2026-12-09 report (87,300 / 47 vs
  // 92,100 / 49): on one fixture the dashboard total equals the sum of
  // the Quick Collect pending pool, and the dashboard count (the same
  // shared-figure expression the render loop uses — see the wiring pin
  // below) equals the pool length.
  const state = buildMatrixState();
  const dashboard = calculateDashboard(state, REF);
  const pool = getPendingCollectionCustomers(state, '', 'all-dues', REF);
  assert.equal(dashboard.totalDue, 9000);
  assert.equal(pool.reduce((sum, entry) => sum + entry.totalDues, 0), 9000);
  assert.equal(dashboard.totalDue, pool.reduce((sum, entry) => sum + entry.totalDues, 0));
  const alloc = calculatePaymentAllocations(state);
  const dashboardCount = state.customers.filter(c => !c.archived && totalOutstandingFigures(c, alloc).totalCents > 0).length;
  assert.equal(dashboardCount, 2);
  assert.equal(dashboardCount, pool.length);
});

test('currentMonthDue stays bill-only current-month (archived included, baqaya excluded)', () => {
  // Deliberately UNCHANGED by this fix: currentMonthDue is "this
  // month's due", a different figure from total dues. On the matrix it
  // is the two current-month bills (3,000 + 5,000 archived) with the
  // paid-up bill at 0 — no baqaya added.
  const dashboard = calculateDashboard(buildMatrixState(), REF);
  assert.equal(dashboard.currentMonthDue, 8000);
  assert.equal(dashboard.unpricedBillCount, 0);
});

test('render wiring: the dues count uses the shared figure and the amount renders totalDue', () => {
  // No jsdom in the repo, so the render is pinned by source scan (the
  // established pattern): the count block must read the same
  // totalOutstandingFigures expression the agreement pin counts with,
  // and the amount line must render totals.totalDue — so a baqaya-only
  // customer counts ("1 accounts with dues") and the card shows
  // bill + baqaya.
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const countStart = app.indexOf("const kpiDefaultersEl = $('#kpiCustomersWithDues');");
  assert.ok(countStart >= 0, 'dues count block exists');
  const countBlock = app.slice(countStart, app.indexOf('kpiDefaultersEl.textContent', countStart));
  assert.ok(countBlock.includes('if (totalOutstandingFigures(c, alloc).totalCents > 0) defaultersCount++;'), 'count uses the shared figure, so baqaya-only accounts count');
  assert.ok(!countBlock.includes('derivedBillStatus'), 'bill-only check is gone from the count');
  const amountAt = app.indexOf('kpiCountUp(kpiDuesEl, totals.totalDue'); // Batch7 guard, count-up lands on it (Chief 2026-12-28)
  assert.ok(amountAt >= 0, 'dues amount line exists');
  assert.ok(app.slice(amountAt, amountAt + 200).includes('(v) => formatAmount(v)'), 'amount renders the shared totalDue (count-up final)');
});
