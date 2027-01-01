// Haaliya Adaigiyan shop insights (Chief 2027-01-01 12:49 PKT).
// Pattern-fake fixtures only — no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildRecentPayments, buildRecentPaymentsInsights } from '../recent-payments.js';
import { resolveShopCollector, canonicalShopName, shopCollectorMethods } from '../shop-settlement.js';

const cust = (n, payments) => ({
  id: `c${n}`, customerNumber: n, name: `Test ${n}`,
  bills: [{ month: '2026-12', payments }]
});
const state = () => ({ customers: [
  cust(1, [
    { id: 'p1', date: '2026-12-03', amount: 1000, method: 'Cash at Hassan shop' },
    { id: 'p2', date: '2026-11-03', amount: 500, method: 'Cash at Balla shop' }
  ]),
  cust(2, [
    { id: 'p3', date: '2026-12-04', amount: 3000, method: 'Cash at Hassan Balla shop' },
    { id: 'p4', date: '2026-12-05', amount: 1000, method: 'JazzCash' }
  ]),
  cust(3, [
    { id: 'p5', date: '2026-12-06', amount: 1000, method: 'Easypaisa' },
    { id: 'p6', date: '2026-12-07', amount: 9000, method: 'Cash at Balla shop', voided: true }
  ])
] });

test('1 Hassan aur Balla ek hi shop, sirf Hassan Shop show', () => {
  for (const method of ['Cash at Hassan shop', 'Cash at Balla shop', 'Cash at Hassan Balla shop']) {
    assert.equal(resolveShopCollector(method), 'Hassan Shop', method);
  }
  for (const name of ['Hassan Shop', 'Balla Shop', 'Hassan Balla Shop', 'hassan shop']) {
    assert.equal(canonicalShopName(name), 'Hassan Shop', name);
  }
  const shops = shopCollectorMethods(['Cash at Waseem Abbasi shop', 'Cash at Hassan shop', 'Cash at Balla shop', 'Cash at Hassan Balla shop']);
  assert.deepEqual(shops, [
    { shop: 'Waseem Abbasi Shop', method: 'Cash at Waseem Abbasi shop' },
    { shop: 'Hassan Shop', method: 'Cash at Hassan shop' }
  ]);
  const rows = buildRecentPayments(state(), 25);
  assert.ok(rows.every((r) => r.shop !== 'Hassan Balla Shop'));
  assert.equal(rows.filter((r) => r.shop === 'Hassan Shop').length, 3);
});

test('2 mahina kul, banday aur percentage (raqam + customer)', () => {
  const ins = buildRecentPaymentsInsights(state(), {
    month: '2026-12', filterKey: 'shop:Hassan Shop', currentMonth: '2026-12'
  });
  assert.equal(ins.label, 'Hassan Shop');
  assert.deepEqual(ins.selected, { amount: 4000, count: 2, customers: 2, amountPct: 66.7, customerPct: 66.7 });
  assert.deepEqual(ins.monthTotal, { amount: 6000, count: 4, customers: 3 });
  assert.equal(ins.selectedRows.length, 2);
});

test('3 channel share: shop, JazzCash, Easypaisa percentage', () => {
  const ins = buildRecentPaymentsInsights(state(), { month: '2026-12', currentMonth: '2026-12' });
  const byLabel = Object.fromEntries(ins.channels.map((c) => [c.label, c]));
  assert.equal(byLabel['Hassan Shop'].amountPct, 66.7);
  assert.equal(byLabel.JazzCash.amount, 1000);
  assert.equal(byLabel.JazzCash.amountPct, 16.7);
  assert.equal(byLabel.Easypaisa.amountPct, 16.7);
  assert.ok(Math.abs(ins.channels.reduce((s, c) => s + c.amountPct, 0) - 100) <= 0.2);
});

test('4 pichla mahina muqabla aur candles 6 mahinay', () => {
  const ins = buildRecentPaymentsInsights(state(), {
    month: '2026-12', filterKey: 'shop:Hassan Shop', currentMonth: '2026-12'
  });
  assert.equal(ins.prevMonth, '2026-11');
  assert.equal(ins.prev.amount, 500);
  assert.equal(ins.prev.customers, 1);
  assert.equal(ins.candles.length, 6);
  assert.equal(ins.candles[5].month, '2026-12');
  assert.equal(ins.candles[5].amount, 4000);
  assert.equal(ins.candles[5].heightPct, 100);
  assert.equal(ins.candles[4].amount, 500);
  assert.ok(ins.candles[4].heightPct < ins.candles[5].heightPct);
});

test('5 month filter pichlay 3 saal, purana mahina record nikalta hai', () => {
  const ins = buildRecentPaymentsInsights(state(), {
    month: '2026-11', filterKey: 'shop:Hassan Shop', currentMonth: '2026-12'
  });
  assert.equal(ins.monthOptions.length, 36);
  assert.equal(ins.monthOptions[0], '2026-12');
  assert.equal(ins.monthOptions[35], '2024-01');
  assert.equal(ins.selected.amount, 500);
  assert.equal(ins.selected.count, 1);
});

test('6 khaali mahina imaandari se zero, percentage ghara nahi', () => {
  const ins = buildRecentPaymentsInsights(state(), {
    month: '2025-06', filterKey: 'shop:Hassan Shop', currentMonth: '2026-12'
  });
  assert.deepEqual(ins.selected, { amount: 0, count: 0, customers: 0, amountPct: 0, customerPct: 0 });
  assert.equal(ins.channels.length, 0);
  assert.ok(ins.candles.every((c) => c.heightPct === 0));
  assert.equal(ins.prev.deltaPct, null);
});

test('7 ek hi banda do dafa: customer ginti ek, payment ginti do', () => {
  const s = { customers: [cust(1, [
    { id: 'a', date: '2026-12-03', amount: 1000, method: 'Cash at Hassan shop' },
    { id: 'b', date: '2026-12-20', amount: 1000, method: 'Cash at Balla shop' }
  ])] };
  const ins = buildRecentPaymentsInsights(s, { month: '2026-12', filterKey: 'shop:Hassan Shop', currentMonth: '2026-12' });
  assert.equal(ins.selected.count, 2);
  assert.equal(ins.selected.customers, 1);
  assert.equal(ins.selected.customerPct, 100);
});

test('8 card wiring: month select oopar, insights neechay, i18n dono', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const lang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');
  assert.ok(html.indexOf('recentPaymentsMonth') < html.indexOf('recentPaymentsFilters'));
  assert.ok(html.indexOf('recentPaymentsInsights') > html.indexOf('recentPaymentsList'));
  assert.match(app, /buildRecentPaymentsInsights/);
  assert.match(app, /recentPaymentsMonth/);
  assert.equal((lang.match(/dash_recent_insight_channels:/g) || []).length, 2);
  assert.equal((lang.match(/dash_recent_month_label:/g) || []).length, 2);
});
