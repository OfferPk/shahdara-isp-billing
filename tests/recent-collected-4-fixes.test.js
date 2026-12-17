// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// Recent: 10 collected — 4 fixes (user-told spec, 2026-12-06).
// 1) The row shows the ACTUAL collected amount (bold emerald, above
//    the date pill) instead of the remaining dues ("PKR 0 · Settled");
//    the subtext keeps mohalla + status only. 2) The expanded rows
//    group inside a soft-mint accordion body. 3) The #ID badge never
//    shrinks and the row pins center, so 2-line names stay aligned.
// 4) A › chevron marks the row as tappable to open the customer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  RECENT_QUICK_PICK_MAX,
  recentQuickPickEntries,
  recentQuickPickHtml,
} from '../recent-quick-pick.js';
import { listTransactions } from '../core.js';

const stylesSrc = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function cssRule(src, selector) {
  return (src.match(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*\\}', 's')) || [])[0] || '';
}

function customers() {
  const list = [];
  for (let n = 1; n <= 12; n += 1) {
    list.push({
      id: `CUST-${n}`,
      name: `Customer ${n}`,
      customerNumber: n,
      mohalla: n % 2 === 0 ? 'Mohalla Bani' : 'Mohalla Dhok',
    });
  }
  return list;
}

function payment(customerId, date, extra = {}) {
  return {
    customerId,
    date,
    recordedAt: '',
    paymentId: `PAY-${customerId}-${date}`,
    voided: false,
    ...extra,
  };
}

function duesCentsById(pairs) {
  const map = {};
  for (const [id, cents] of pairs) map[id] = cents;
  return map;
}

const REF = new Date('2026-11-06T10:00:00Z');

function bill(month, dueAmount, payments = []) {
  const paid = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  return {
    id: `B-${month}`,
    month,
    dueAmount,
    status: paid >= dueAmount ? 'paid' : paid > 0 ? 'partial' : 'pending',
    payments,
  };
}

function customerWithBills(bills, overrides = {}) {
  return {
    id: 'CUST-1',
    customerNumber: 1,
    name: 'Customer One',
    mohalla: 'Mohalla A',
    archived: false,
    monthlySellingAmount: 2500,
    bills,
    ...overrides,
  };
}

function stateWith(customer) {
  return { version: 1, nextCustomerNumber: 2, customers: [customer] };
}

// ---------- Fix 1 — the collected amount ----------

test('the entry carries the collected amount of the latest payment, with its date', () => {
  const rows = [
    payment('CUST-2', '2026-11-01', { amount: 1000 }),
    payment('CUST-2', '2026-11-03', { amount: 1500 }),
  ];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries.length, 1);
  // Amount + date come from the SAME latest payment, never mixed
  // across payments.
  assert.equal(entries[0].collectedCents, 150000);
  assert.equal(entries[0].lastCollectedDate, '2026-11-03');
});

test('a split collection sums both legs into one collected amount', () => {
  const rows = [
    payment('CUST-2', '2026-11-03', { amount: 1000, splitGroupId: 'split-g1', splitLeg: 1, paymentId: 'PAY-L1', recordedAt: '2026-11-03T09:00:00' }),
    payment('CUST-2', '2026-11-03', { amount: 500, splitGroupId: 'split-g1', splitLeg: 2, paymentId: 'PAY-L2', recordedAt: '2026-11-03T09:00:00' }),
  ];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries.length, 1);
  // One collection event, one amount: leg 1 + leg 2 — never one leg
  // only, which would understate the collection.
  assert.equal(entries[0].collectedCents, 150000);
  assert.equal(entries[0].lastCollectedDate, '2026-11-03');
});

test('two separate same-day payments never merge into one figure', () => {
  const rows = [
    payment('CUST-2', '2026-11-03', { amount: 1000, recordedAt: '2026-11-03T09:00:00', paymentId: 'PAY-A' }),
    payment('CUST-2', '2026-11-03', { amount: 500, recordedAt: '2026-11-03T10:00:00', paymentId: 'PAY-B' }),
  ];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries.length, 1);
  // No split link, so the latest payment alone is the figure — the
  // group sum runs on the split group id, never on the date.
  assert.equal(entries[0].collectedCents, 50000);
});

test('a voided leg never counts toward the split sum', () => {
  const rows = [
    payment('CUST-2', '2026-11-03', { amount: 1000, splitGroupId: 'split-g1', splitLeg: 1, paymentId: 'PAY-L1' }),
    payment('CUST-2', '2026-11-03', { amount: 500, splitGroupId: 'split-g1', splitLeg: 2, paymentId: 'PAY-L2', voided: true }),
  ];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries[0].collectedCents, 100000);
});

test('an older split never overrides a newer single payment', () => {
  const rows = [
    payment('CUST-2', '2026-11-01', { amount: 1000, splitGroupId: 'split-g1', splitLeg: 1, paymentId: 'PAY-L1' }),
    payment('CUST-2', '2026-11-01', { amount: 500, splitGroupId: 'split-g1', splitLeg: 2, paymentId: 'PAY-L2' }),
    payment('CUST-2', '2026-11-03', { amount: 2000 }),
  ];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries[0].collectedCents, 200000);
  assert.equal(entries[0].lastCollectedDate, '2026-11-03');
});

test('a missing amount shows no amount line, never PKR 0', () => {
  const rows = [payment('CUST-2', '2026-11-03')];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries[0].collectedCents, null);
  assert.doesNotMatch(recentQuickPickHtml(entries), /rqp-collected-amount/);
});

test('a genuine zero payment may show PKR 0 — it is a real figure', () => {
  const rows = [payment('CUST-2', '2026-11-03', { amount: 0 })];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries[0].collectedCents, 0);
  assert.match(recentQuickPickHtml(entries), /rqp-collected-amount">PKR 0</);
});

test('a split leg with a broken amount reads as no figure', () => {
  const rows = [
    payment('CUST-2', '2026-11-03', { amount: 1000, splitGroupId: 'split-g1', splitLeg: 1, paymentId: 'PAY-L1' }),
    payment('CUST-2', '2026-11-03', { amount: Number.NaN, splitGroupId: 'split-g1', splitLeg: 2, paymentId: 'PAY-L2' }),
  ];
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  // A partial sum would understate the collection, so the group
  // total is not trustworthy and reads as no amount line.
  assert.equal(entries[0].collectedCents, null);
  assert.doesNotMatch(recentQuickPickHtml(entries), /rqp-collected-amount/);
});

test('the row stacks the amount above the date pill, with status subtext and a chevron', () => {
  const entries = recentQuickPickEntries(
    customers(),
    [payment('CUST-2', '2026-11-03', { amount: 1500 })],
    duesCentsById([['CUST-2', 0]]),
  );
  const html = recentQuickPickHtml(entries);
  assert.match(html, /rqp-collected-amount">PKR 1,500</);
  assert.ok(
    html.indexOf('rqp-collected-amount') < html.indexOf('rqp-date-badge'),
    'the amount must sit above the date pill on the right side',
  );
  // WHY the settled line is matched with its inner spans (2026-12-08,
  // QC search + colours fix E): the meta line is split into a mohalla
  // span + a Settled span so each can carry its own colour; the visible
  // text is unchanged.
  assert.match(html, /<span class="qc-mohalla">Mohalla Bani<\/span> · <span class="rqp-settled">✓ Settled<\/span>/);
  assert.doesNotMatch(html, /PKR 0 · Settled/);
  assert.match(html, /<span class="rqp-chevron" aria-hidden="true">›<\/span>/);
});

// ---------- Fix 1 (projection) — the split link rides the row ----------

test('the split link rides the projected transaction row', () => {
  const state = stateWith(customerWithBills([bill('2026-11', 3000, [
    { id: 'PAY-1', date: '2026-11-03', amount: 1000, method: 'Cash', splitGroupId: 'split-g1', splitLeg: 1 },
    { id: 'PAY-2', date: '2026-11-03', amount: 500, method: 'Easypaisa', splitGroupId: 'split-g1', splitLeg: 2 },
    { id: 'PAY-3', date: '2026-11-01', amount: 2000, method: 'Cash' },
  ])]));
  const rows = listTransactions(state, {}, REF);
  const leg1 = rows.find((r) => r.paymentId === 'PAY-1');
  const leg2 = rows.find((r) => r.paymentId === 'PAY-2');
  const single = rows.find((r) => r.paymentId === 'PAY-3');
  assert.equal(leg1.splitGroupId, 'split-g1');
  assert.equal(leg1.splitLeg, 1);
  assert.equal(leg2.splitGroupId, 'split-g1');
  assert.equal(leg2.splitLeg, 2);
  assert.equal(single.splitGroupId, null);
  assert.equal(single.splitLeg, null);
});

// ---------- Fixes 2–4 — the mint wrapper, alignment, chevron ----------

test('the expanded rows group inside a soft-mint accordion body', () => {
  const wrapper = cssRule(stylesSrc, '.rqp-rows');
  assert.match(wrapper, /background: var\(--ds-footer-good\)/);
  assert.match(wrapper, /border: 1px solid var\(--color-success-border-soft\)/); // G14j4 success-border-soft ride
  assert.match(wrapper, /border-radius: var\(--ds-radius\)/);
  assert.match(wrapper, /padding: 6px/);
  const dark = cssRule(stylesSrc, '[data-theme="dark"] .rqp-rows');
  assert.match(dark, /border-color: var\(--ds-success-border\)/);
});

test('the collected amount is bold emerald with tabular numbers', () => {
  const amount = cssRule(stylesSrc, '.rqp-collected-amount');
  assert.match(amount, /color: var\(--color-success\)/);
  assert.match(amount, /font-weight: 700/);
  assert.match(amount, /font-variant-numeric: tabular-nums/);
});

test('the badge and the right block never shrink, and the row pins center', () => {
  const row = cssRule(stylesSrc, '#quickCollectModal .rqp-row');
  assert.match(row, /align-items: center/);
  const badge = cssRule(stylesSrc, '.rqp-row .qc-cust-num');
  assert.match(badge, /flex-shrink: 0/);
  const right = cssRule(stylesSrc, '#quickCollectModal .rqp-row .qc-card-right');
  // The modal's .qc-card-right is a horizontal row for the picker
  // card header badges — the Recent rows need a vertical stack
  // (amount above the date pill), flush right once the chevron
  // joins the row as a third button child.
  assert.match(right, /flex-direction: column/);
  assert.match(right, /align-items: flex-end/);
  // G13w8: flush to the logical inline end so Urdu/RTL mirrors it.
  assert.match(right, /margin-inline-start: auto/);
  assert.match(right, /flex-shrink: 0/);
});

test('the chevron renders and the row presses gentler than the global rule', () => {
  const chevron = cssRule(stylesSrc, '.rqp-chevron');
  assert.match(chevron, /flex-shrink: 0/);
  const press = cssRule(stylesSrc, '#quickCollectModal .rqp-row:active');
  // (1,2,0) beats the global button:not(:disabled):active (0,2,1) —
  // a plain (0,2,0) rule would lose and never render.
  assert.match(press, /transform: scale\(0\.98\)/);
});

// ---------- Behaviour unchanged ----------

test('entries still list at most ten, latest first', () => {
  const rows = customers().map((c, i) => payment(c.id, `2026-11-${String(i + 1).padStart(2, '0')}`, { amount: 1000 }));
  const entries = recentQuickPickEntries(customers(), rows, duesCentsById([]));
  assert.equal(entries.length, RECENT_QUICK_PICK_MAX);
  assert.equal(entries[0].id, 'CUST-12');
  assert.equal(entries[0].collectedCents, 100000);
});
