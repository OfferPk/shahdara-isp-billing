// Batch30 Dashboard (Chief, 2026-12-30): (1) wada bucket drill —
// heading 'ginti · PKR kul' rows ke jama se, stats tiles button
// (scrollIntoView + heading focus, aria ginti+rakam), home tap
// broken>0 to Broken warna Due today, summary har bucket rakam usi
// list se, broken tartib diffDays phir rakam. (2) Dashboard modules
// mein voided ki EK canonical parhai: true/1/'true'/'yes'/'y'/'1'/
// 'void'/'voided', likha 'false' zinda; archived/free qaida achhoota.
// (3) Collector row kul se milta hai, pending clearance voided
// cheque pending mein nahi. Pattern-fake sirf — asal data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getPromiseToPayFollowupList, COLLECTION_PROMISES_STORAGE_KEY
} from '../reminder-queue.js';
import { calculatePackageRevenueMix } from '../dashboard-package-revenue.js';
import { calculateMohallaBars } from '../dashboard-mohalla-bars.js';
import { calculateStaffPerformance } from '../dashboard-staff-performance.js';
import { calculateDisconnectReconnectWorklists } from '../dashboard-worklists.js';
import { calculateNoPaymentCustomers } from '../dashboard-no-payment.js';
import { calculateCollectorCard } from '../dashboard-collector-card.js';
import { calculatePendingClearance } from '../dashboard-pending-clearance.js';
import { recordClearance } from '../payment-clearance.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const REF = new Date('2026-12-10T07:00:00Z'); // 12:00 PKT, 10 Dec
const TODAY = '2026-12-10';
const SPELLINGS = [true, 1, 'true', 'yes', 'y', '1', 'void', 'voided', ' Voided '];

// Pattern-fake customer: 2000 bill, 1000 live + 500 void-spelled.
const custWith = (voided, extra = {}) => ({
  id: 'fake-1', name: 'Pattern Fake', customerNumber: 9001,
  phone: '03000000000', mohalla: 'CHARYAA', area: 'CHARYAA',
  serviceStatus: 'active', packageSpeed: '10 Mbps',
  monthlySellingAmount: 2000, connectionDate: '2026-01-01',
  bills: [{
    month: '2026-12', dueAmount: 2000, dueDate: '2026-12-05',
    payments: [
      { id: 'pay-live', amount: 1000, date: TODAY, method: 'Cash', collectedBy: 'Pattern Collector' },
      { id: 'pay-void', amount: 500, date: TODAY, method: 'Cash', collectedBy: 'Pattern Collector', voided }
    ]
  }],
  ...extra
});
const stateWith = (voided, extra) => ({ customers: [custWith(voided, extra)] });

// ---- Fix 2: har module canonical voided ----

test('B30 fix2: package revenue har spelling par collected 1000 (1500 nahi)', () => {
  for (const spelling of SPELLINGS) {
    const r = calculatePackageRevenueMix(stateWith(spelling),
      { month: '2026-12', referenceDate: REF });
    assert.equal(r.summary.totalCollected, 1000, `voided=${JSON.stringify(spelling)}`);
    assert.equal(r.summary.totalOutstanding, 1000, 'baqaya bhi canonical');
  }
  const live = calculatePackageRevenueMix(stateWith('false'),
    { month: '2026-12', referenceDate: REF });
  assert.equal(live.summary.totalCollected, 1500, "likha 'false' zinda hai");
});

test('B30 fix2: mohalla bars har spelling par 100000c / 50% (150000c/60% nahi)', () => {
  for (const spelling of SPELLINGS) {
    const r = calculateMohallaBars(stateWith(spelling), REF);
    assert.equal(r.totalCollectedCents, 100000, `voided=${JSON.stringify(spelling)}`);
    assert.equal(r.totalDueCents, 100000, 'due allocation bhi canonical');
    const row = r.rows.find((x) => x.collectedCents > 0);
    assert.equal(row.collectedPercent, 50);
  }
  assert.equal(calculateMohallaBars(stateWith('false'), REF).totalCollectedCents, 150000);
});

test('B30 fix2: staff performance har spelling par 1000 / 1 receipt', () => {
  for (const spelling of SPELLINGS) {
    const r = calculateStaffPerformance(stateWith(spelling),
      { selectedMonth: '2026-12', referenceDate: REF });
    assert.equal(r.totalCollected, 1000, `voided=${JSON.stringify(spelling)}`);
    assert.equal(r.totalReceipts, 1);
  }
  assert.equal(calculateStaffPerformance(stateWith('false'),
    { selectedMonth: '2026-12', referenceDate: REF }).totalCollected, 1500);
});

test('B30 fix2: worklists — void-spelled payment dues nahi ghataata, latest nahi banta', () => {
  for (const spelling of SPELLINGS) {
    const state = stateWith(spelling, { serviceStatus: 'offline' });
    // Bill poora void-spelled se "paid" dikhta tha; asal dues 1000
    // (live 1000 ke baad) — reconnect list mein nahi aana chahiye.
    const r = calculateDisconnectReconnectWorklists(state,
      { referenceDate: REF, rules: { disconnectOverdueDays: 10, disconnectMinBalance: 0, reconnectMaxBalance: 0 } });
    assert.equal(r.toReconnect.length, 0, `voided=${JSON.stringify(spelling)}`);
  }
  // 'false' zinda: 1000+500 ke baad bhi 500 baqaya, reconnect nahi.
  const live = calculateDisconnectReconnectWorklists(
    stateWith('false', { serviceStatus: 'offline' }),
    { referenceDate: REF, rules: { disconnectOverdueDays: 10, disconnectMinBalance: 0, reconnectMaxBalance: 0 } });
  assert.equal(live.toReconnect.length, 0);
  // Sirf void-spelled payment ho to dues poora 2000 aur disconnect
  // list (purana bill) mein totalOutstanding 2000.
  const only = custWith('void');
  only.bills[0].month = '2026-11';
  only.bills[0].dueDate = '2026-11-05';
  only.bills[0].payments = [only.bills[0].payments[1]];
  only.bills[0].payments[0].date = '2026-11-06';
  const r2 = calculateDisconnectReconnectWorklists({ customers: [only] },
    { referenceDate: REF, rules: { disconnectOverdueDays: 10, disconnectMinBalance: 0, reconnectMaxBalance: 0 } });
  assert.equal(r2.toDisconnect.length, 1);
  assert.equal(r2.toDisconnect[0].totalOutstanding, 2000);
  assert.equal(r2.toDisconnect[0].latestPaymentDate, null, 'void receipt latest payment nahi');
});

test('B30 fix2: no-payment — sirf void-spelled payment wala customer quiet list mein', () => {
  for (const spelling of SPELLINGS) {
    const c = custWith(spelling);
    c.bills[0].payments = [c.bills[0].payments[1]]; // sirf void-spelled
    const r = calculateNoPaymentCustomers({ customers: [c] }, REF);
    assert.equal(r.customerCount, 1, `voided=${JSON.stringify(spelling)}`);
    assert.equal(r.totalDueCents, 200000, 'dues allocation bhi canonical');
  }
  const live = custWith('false');
  live.bills[0].payments = [live.bills[0].payments[1]];
  assert.equal(calculateNoPaymentCustomers({ customers: [live] }, REF).customerCount, 0,
    "likha 'false' asal payment hai");
});

test('B30 fix2: archived/free qaida achhoota — sirf voided parhna barha', () => {
  // archived='void' puranay qaiday se archived NAHI (mohalla mein rehta hai).
  const c = custWith(true, { archived: 'void' });
  assert.equal(calculateMohallaBars({ customers: [c] }, REF).totalCollectedCents, 100000);
  // isFreeConnection='void' free NAHI — due phir bhi gina jata hai.
  const f = custWith(true, { isFreeConnection: 'void' });
  assert.equal(calculateMohallaBars({ customers: [f] }, REF).totalDueCents, 100000);
  // archived='archived' staff/worklists mein pehle jaisa archived.
  const a = custWith(false, { archived: 'archived' });
  a.bills[0].payments[1].voided = false;
  assert.equal(calculateStaffPerformance({ customers: [a] },
    { selectedMonth: '2026-12', referenceDate: REF }).totalCollected, 0);
});

// ---- Fix 3: collector row + pending clearance ----

test('B30 fix3: collector row kul se milta hai har spelling par (150000c/2 nahi)', () => {
  for (const spelling of SPELLINGS) {
    const r = calculateCollectorCard(stateWith(spelling), REF, []);
    assert.equal(r.totalCents, 100000, `kul voided=${JSON.stringify(spelling)}`);
    assert.equal(r.totalCount, 1);
    const row = r.collectors.find((x) => x.name === 'Pattern Collector');
    assert.ok(row, 'collector row hai');
    assert.equal(row.collectedCents, 100000, 'row = kul');
    assert.equal(row.paymentCount, 1);
    assert.equal(r.unassignedCents ?? 0, 0, 'remainder zero — milan poora');
  }
  const live = calculateCollectorCard(stateWith('false'), REF, []);
  assert.equal(live.totalCents, 150000);
  assert.equal(live.collectors[0].collectedCents, 150000);
});

test('B30 fix3: pending clearance — voided cheque 500 pending mein nahi, har spelling', () => {
  for (const spelling of SPELLINGS) {
    const c = custWith(spelling);
    c.bills[0].payments = [
      { id: 'pay-cheque', amount: 500, date: TODAY, method: 'Cheque', voided: spelling },
      { id: 'pay-live', amount: 1000, date: TODAY, method: 'Bank Transfer' }
    ];
    let clearances = [];
    clearances = recordClearance(clearances, { id: 'clr-1', paymentId: 'pay-cheque', customer: 'Pattern Fake', method: 'cheque', status: 'pending', dateRecorded: TODAY });
    clearances = recordClearance(clearances, { id: 'clr-2', paymentId: 'pay-live', customer: 'Pattern Fake', method: 'bank_transfer', status: 'pending', dateRecorded: TODAY });
    const r = calculatePendingClearance({ customers: [c] }, clearances);
    assert.equal(r.amountCents, 100000, `voided=${JSON.stringify(spelling)}`);
    assert.equal(r.count, 1);
  }
  const live = custWith('false');
  live.bills[0].payments = [{ id: 'pay-cheque', amount: 500, date: TODAY, method: 'Cheque', voided: 'false' }];
  const clearances = recordClearance([], { id: 'clr-1', paymentId: 'pay-cheque', customer: 'Pattern Fake', method: 'cheque', status: 'pending', dateRecorded: TODAY });
  assert.equal(calculatePendingClearance({ customers: [live] }, clearances).amountCents, 50000);
});

// ---- Fix 1+4: wada summary partition, tartib, drill pins ----

const store = (rows) => ({
  getItem: (k) => (k === COLLECTION_PROMISES_STORAGE_KEY ? JSON.stringify(rows) : null),
  setItem: () => {}, removeItem: () => {}
});
const promise = (extra) => ({
  id: 'prom-x', customerId: 'fake-1', customerName: 'Pattern Fake',
  promisedDate: TODAY, promisedAmount: 1000, status: 'pending',
  createdAt: '2026-12-01T04:00:00.000Z', fulfilledAt: null, ...extra
});

test('B30 fix1/4: summary har bucket rakam usi list se — partition milan pin', () => {
  const rows = [
    promise({ id: 'p-today-1', promisedDate: TODAY, promisedAmount: 700 }),
    promise({ id: 'p-today-2', promisedDate: TODAY, promisedAmount: 300 }),
    promise({ id: 'p-broken-1', promisedDate: '2026-12-05', promisedAmount: 1500 }),
    promise({ id: 'p-up-1', promisedDate: '2026-12-20', promisedAmount: 900 }),
    promise({ id: 'p-up-2', promisedDate: '2026-12-25', promisedAmount: 100 }),
    promise({ id: 'p-ontime', status: 'fulfilled', promisedDate: '2026-12-03', fulfilledAt: '2026-12-03', promisedAmount: 800 }),
    promise({ id: 'p-late', status: 'fulfilled', promisedDate: '2026-12-03', fulfilledAt: '2026-12-06', promisedAmount: 600 }),
    promise({ id: 'p-cancel', status: 'cancelled', promisedDate: '2026-12-04', promisedAmount: 450 })
  ];
  const state = { customers: [custWith(true)] };
  state.customers[0].bills = [{ month: '2026-12', dueAmount: 5000, payments: [] }];
  const f = getPromiseToPayFollowupList(state, { todayString: TODAY, storage: store(rows) });
  const sum = (list) => Math.round(list.reduce((s, r) => s + r.promisedAmount, 0) * 100) / 100;
  // Heading kul = rows jama = summary rakam, har bucket.
  assert.equal(f.summary.todayAmount, sum(f.today));
  assert.equal(f.summary.brokenAmount, sum(f.broken));
  assert.equal(f.summary.upcomingAmount, sum(f.upcoming));
  assert.equal(f.summary.onTimeAmount, sum(f.onTime));
  assert.equal(f.summary.lateAmount, sum(f.late));
  assert.equal(f.summary.cancelledAmount, sum(f.cancelled));
  assert.equal(f.summary.fulfilledAmount, sum(f.fulfilled));
  // Partition: fulfilled = onTime + late; pending = today+broken+upcoming.
  assert.equal(f.summary.fulfilledAmount, f.summary.onTimeAmount + f.summary.lateAmount);
  assert.equal(f.summary.totalPromisedAmount,
    f.summary.todayAmount + f.summary.brokenAmount + f.summary.upcomingAmount);
  assert.equal(f.summary.upcomingAmount, 1000);
  assert.equal(f.summary.onTimeAmount, 800);
  assert.equal(f.summary.lateAmount, 600);
  assert.equal(f.summary.cancelledAmount, 450);
  // Home card rakam wahi summary hai jo heading dikhati hai.
  assert.equal(f.summary.brokenAmount, 1500);
  assert.equal(f.summary.todayAmount, 1000);
});

test('B30 fix1: broken tartib diffDays, barabar dinon par bari rakam pehle', () => {
  const rows = [
    promise({ id: 'p-small-old', promisedDate: '2026-12-05', promisedAmount: 200 }),
    promise({ id: 'p-big-old', promisedDate: '2026-12-05', promisedAmount: 2000 }),
    promise({ id: 'p-older', promisedDate: '2026-12-01', promisedAmount: 100 }),
    promise({ id: 'p-newer', promisedDate: '2026-12-09', promisedAmount: 5000 })
  ];
  const state = { customers: [custWith(true)] };
  state.customers[0].bills = [{ month: '2026-12', dueAmount: 9000, payments: [] }];
  const f = getPromiseToPayFollowupList(state, { todayString: TODAY, storage: store(rows) });
  assert.deepEqual(f.broken.map((r) => r.id),
    ['p-older', 'p-big-old', 'p-small-old', 'p-newer']);
});

test('B30 fix1: tiles button, heading ginti+PKR kul, drill wiring pins', () => {
  const html = read('index.html');
  const app = read('app.js');
  // Tiles asal button hain, nested button nahi.
  const tiles = html.match(/<button type="button" class="phase3-metric wada-stat-tile" data-wada-drill="(ontime|late|broken)">/g) || [];
  assert.equal(tiles.length, 4, 'chaar tiles button');
  assert.ok(!/<button[^>]*data-wada-drill[^>]*>(?:(?!<\/button>).)*<button/s.test(html),
    'tile ke andar nested button nahi');
  // Heading: ginti · PKR kul, tabindex=-1 focus ke liye.
  assert.ok(app.includes('tabindex="-1"'), 'heading focusable');
  assert.ok(app.includes('${count} · ${escapeHtml(formatPKR(total))}'),
    "heading 'ginti · PKR kul'");
  assert.ok(app.includes('wadaBucketTotal(list)'), 'kul usi list ke rows se');
  // Drill: scrollIntoView + heading focus.
  assert.ok(app.includes("heading.scrollIntoView({ behavior: 'smooth', block: 'start' })"));
  assert.ok(app.includes('heading.focus({ preventScroll: true })'));
  assert.ok(app.includes("wadaDrillToBucket(tileEl.dataset.wadaDrill)"), 'tile tap drill');
  // Home tap: broken>0 Broken, warna Due today.
  assert.ok(app.includes("wadaDrillToBucket(followup.broken.length > 0 ? 'broken' : 'today')"),
    'home tap broken warna today');
  // Aria ginti+rakam, nayi key fallback ibarat ke saath.
  assert.ok(app.includes("t('wada_drill_aria', null, { label, count, amount: amountText })"));
  assert.ok(app.includes('show list'), 'fallback ibarat');
  assert.ok(app.includes("tile('#wadaStatBrokenAmount', 'wada_broken', followup.broken, followup.summary.brokenAmount)"));
  // Style module-inject, dashboard.css achhooti.
  assert.ok(app.includes("style.id = 'batch30-wada-drill'"));
  assert.ok(!read('dashboard.css').includes('wada-stat-tile'),
    'dashboard.css census achhoota');
});
