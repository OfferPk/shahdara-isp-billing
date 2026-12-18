/**
 * qc-voucher-js.test.js — Quick Collect voucher JS batch (20 fixes).
 * Lane: a4-voucher-grid-print.js + expense-voucher-print.js only.
 * Pattern-fake data only (fake customers/expenses/drawings).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, addCustomer, saveBillMonth } from '../core.js';
import {
  buildBillVouchers,
  generateVoucherGridPrintHtml,
  qrSvgForDeepLink,
  setupBillVoucherDialog
} from '../a4-voucher-grid-print.js';
import {
  buildExpenseVoucherBook,
  generateExpenseVoucherPrintHtml,
  voucherCodeFor,
  setupExpenseVoucherDialog
} from '../expense-voucher-print.js';

const REF = new Date('2026-10-20T12:00:00Z');
const ADD_REF = new Date('2026-10-01T12:00:00Z');

function billState(mut) {
  let state = createInitialState([]);
  state = addCustomer(state, 'Fake Tester', ADD_REF, { mohalla: 'BARRIAN' });
  const cust = state.customers.at(-1);
  state = saveBillMonth(state, cust.id, { month: '2026-09', dueAmount: 3000, status: 'pending' }, REF);
  state = saveBillMonth(state, cust.id, { month: '2026-10', dueAmount: 3000, status: 'pending' }, REF);
  if (mut) mut(state);
  return state;
}
const build = (state, opts = {}) => buildBillVouchers(state, { month: '2026-10', referenceDate: REF, ...opts });
const book = (rows, drawings = [], month = '2026-10') =>
  buildExpenseVoucherBook({ expenses: rows }, drawings, { month, referenceDate: REF });
const drawing = (id, amount, extra = {}) =>
  ({ id, partner: 'Nasir', type: 'drawing', amount, date: '2026-10-07', note: 'Fake', ...extra });

test('1. bill month: impossible months fall back, Urdu-digit month reads as typed', () => {
  const state = billState();
  for (const bad of ['2026-13', '2026-00', '0000-10', 'garbage', true, {}]) {
    assert.equal(build(state, { month: bad }).month, '2026-10', JSON.stringify(bad));
  }
  assert.equal(build(state, { month: '۲۰۲۶-۰۹' }).month, '2026-09');
  assert.equal(build(state, { month: ' 2026-09 ' }).month, '2026-09');
});

test('2. duplicate customer record prints one voucher, totals counted once', () => {
  const state = billState((s) => { s.customers.push(structuredClone(s.customers[0])); });
  const model = build(state);
  assert.equal(model.totals.count, 1);
  assert.equal(model.totals.totalDue, 6000);
});

test('3. duplicate earlier bill month is one month of arrears', () => {
  const state = billState((s) => {
    const cust = s.customers[0];
    cust.bills.push(structuredClone(cust.bills.find((b) => b.month === '2026-09')));
  });
  const model = build(state);
  assert.equal(model.vouchers[0].arrears, 3000);
  assert.equal(model.vouchers[0].totalDue, 6000);
});

test('4. duplicate current bill: a priced bill wins over an unpriced duplicate', () => {
  const state = billState((s) => {
    const cust = s.customers[0];
    const unpriced = structuredClone(cust.bills.find((b) => b.month === '2026-10'));
    unpriced.dueAmount = null;
    cust.bills.unshift(unpriced);
  });
  assert.equal(build(state).totals.count, 1);
});

test("5. archived/free flags: damaged 'false' never excludes, real true excludes", () => {
  for (const key of ['archived', 'isFreeConnection']) {
    assert.equal(build(billState((s) => { s.customers[0][key] = 'false'; })).totals.count, 1, key);
    assert.equal(build(billState((s) => { s.customers[0][key] = 'true'; })).totals.count, 0, key);
    assert.equal(build(billState((s) => { s.customers[0][key] = 1; })).totals.count, 0, key);
  }
});

test('6. cancellation date: impossible date never excludes, Urdu-digit date does', () => {
  for (const bad of ['2026-02-30', '2026-10-99', 'garbage', true]) {
    assert.equal(build(billState((s) => { s.customers[0].cancellationDate = bad; })).totals.count, 1, String(bad));
  }
  assert.equal(build(billState((s) => { s.customers[0].cancellationDate = '۲۰۲۶-۱۰-۱۵'; })).totals.count, 0);
  assert.equal(build(billState((s) => { s.customers[0].cancellationDate = '2026-10-15'; })).totals.count, 0);
});

test('7. non-array bills never throw and print no voucher', () => {
  for (const bad of [{}, 'x', 42]) {
    const model = build(billState((s) => { s.customers[0].bills = bad; }));
    assert.equal(model.totals.count, 0, JSON.stringify(bad));
  }
});

test('8. customer number: Urdu digits sort as typed, hex sorts last, print escapes', () => {
  let state = createInitialState([]);
  for (const name of ['Fake A', 'Fake B', 'Fake C']) {
    state = addCustomer(state, name, ADD_REF, { mohalla: 'BARRIAN' });
    const cust = state.customers.at(-1);
    state = saveBillMonth(state, cust.id, { month: '2026-10', dueAmount: 1000, status: 'pending' }, REF);
  }
  state.customers[0].customerNumber = '۱۰';
  state.customers[1].customerNumber = 2;
  state.customers[2].customerNumber = '0x3';
  const model = build(state);
  assert.deepEqual(model.vouchers.map((v) => [v.name, v.customerNumber]),
    [['Fake B', 2], ['Fake A', 10], ['Fake C', null]]);
  const evil = structuredClone(build(billState()));
  evil.vouchers[0].customerNumber = '<img src=x onerror=alert(1)>';
  evil.pages = [evil.vouchers];
  assert.ok(!generateVoucherGridPrintHtml({ model: evil, lang: 'en' }).includes('<img src=x'));
});

test('9. bill print guards: damaged amounts/shops/pages/totals never throw or inject', () => {
  const base = build(billState());
  const mutations = [
    (m) => { m.vouchers[0].totalDue = null; },
    (m) => { m.vouchers[0].arrears = NaN; },
    (m) => { m.vouchers[0].packageAmount = '3000'; },
    (m) => { m.vouchers[0].kistAmount = '۵۰۰'; },
    (m) => { m.vouchers[0].shops = 'Fake Shop'; },
    (m) => { m.pages = [[null]]; },
    (m) => { m.pages = ['x']; },
    (m) => { m.totals = { count: '<b>1</b>', arrears: '3000', totalDue: null }; },
    (m) => { m.totals = {}; },
    (m) => { m.zoneFilter = 'x'; m.zoneLabel = { toString: () => 'Z' }; }
  ];
  for (const mut of mutations) {
    const model = structuredClone(base);
    model.pages = [model.vouchers];
    mut(model);
    const html = generateVoucherGridPrintHtml({ model, lang: 'en' });
    assert.ok(html.length > 0);
    assert.ok(!html.includes('<b>1</b>'));
    assert.ok(!html.includes('NaN'));
  }
});

test('10. QR guards: damaged size/margin/link never produce a broken SVG', () => {
  const link = 'https://example.test/?customer=fake1';
  for (const opts of [{ modulePx: -3 }, { modulePx: NaN }, { modulePx: 1e9 }, { modulePx: 2.5 }, { margin: -10 }]) {
    const svg = qrSvgForDeepLink(link, opts);
    assert.ok(svg.startsWith('<svg'), JSON.stringify(opts));
    assert.ok(!/width="(-|NaN)/.test(svg), svg.slice(0, 80));
    assert.ok(Number(/width="(\d+)"/.exec(svg)[1]) <= 1000, svg.slice(0, 80));
  }
  assert.equal(qrSvgForDeepLink({ toString: () => link }), '');
  assert.equal(qrSvgForDeepLink(123), '');
});

test('11. zone argument: object/array zone is all-zones, never [object Object]', () => {
  const state = billState();
  for (const zone of [{}, ['BARRIAN'], true, null]) {
    const model = build(state, { zone });
    assert.equal(model.zoneFilter, 'all', JSON.stringify(zone));
    assert.equal(model.totals.count, 1);
  }
});

test('12. bill dialog: wiring twice returns null, already-open dialog never re-shows', () => {
  const dialog = { dataset: {}, open: true, hidden: true, showModal() { throw new Error('already open'); } };
  globalThis.document = { getElementById: (id) => (id === 'billVoucherDialog' ? dialog : null) };
  try {
    const ctl = setupBillVoucherDialog(() => billState());
    assert.ok(ctl);
    ctl.open(); // must not throw on an already-open dialog
    assert.equal(setupBillVoucherDialog(() => billState()), null);
  } finally {
    delete globalThis.document;
  }
});

test('13. expense amount: Urdu/Arabic/grouped reads; hex/exponent/bool/array/object rejected', () => {
  const amountOf = (amount) => book([{ id: 'E1', date: '2026-10-05', amount }]).rows.map((r) => r.amount);
  assert.deepEqual(amountOf('۵۰۰'), [500]);
  assert.deepEqual(amountOf('٥٠٠'), [500]);
  assert.deepEqual(amountOf('1,000'), [1000]);
  assert.deepEqual(amountOf(' 500 '), [500]);
  for (const bad of ['0x10', '1e3', true, [500], { valueOf: () => 500 }, '1,2,3']) {
    assert.deepEqual(amountOf(bad), [], JSON.stringify(bad));
  }
});

test('14. expense amount: paisa converts exactly, overflow is refused', () => {
  assert.deepEqual(book([{ id: 'E1', date: '2026-10-05', amount: '1.005' }]).rows.map((r) => r.amount), [1.01]);
  assert.deepEqual(book([{ id: 'E1', date: '2026-10-05', amount: 1.005 }]).rows.map((r) => r.amount), [1.01]);
  assert.deepEqual(book([{ id: 'E1', date: '2026-10-05', amount: '99999999999999999999' }]).rows, []);
});

test('15. expense date: impossible date dropped, Urdu-digit date reads as typed', () => {
  for (const bad of ['2026-10-99', '2026-10-00', '2026-02-30']) {
    const month = bad.startsWith('2026-02') ? '2026-02' : '2026-10';
    assert.equal(book([{ id: 'E1', date: bad, amount: 500 }], [], month).rows.length, 0, bad);
  }
  const urdu = book([{ id: 'E1', date: '۲۰۲۶-۱۰-۰۵', amount: 500 }]);
  assert.deepEqual(urdu.rows.map((r) => r.date), ['2026-10-05']);
});

test('16. duplicate expense id counted once; id-less rows still count each time', () => {
  assert.equal(book([
    { id: ' E1 ', date: '2026-10-05', amount: 500 },
    { id: 'e1', date: '2026-10-05', amount: 500 }
  ]).grandTotal, 500);
  assert.equal(book([
    { id: 7, date: '2026-10-05', amount: 500 },
    { id: 7, date: '2026-10-05', amount: 500 }
  ]).grandTotal, 500);
  assert.equal(book([
    { date: '2026-10-05', amount: 500 },
    { date: '2026-10-05', amount: 500 }
  ]).grandTotal, 1000);
});

test('17. partner drawing: duplicate id once; bool/hex amount rejected, Urdu reads', () => {
  assert.equal(book([], [drawing('D1', 1000), drawing('D1', 1000)]).grandTotal, 1000);
  assert.deepEqual(book([], [drawing('D1', true)]).rows, []);
  assert.deepEqual(book([], [drawing('D1', '0x10')]).rows, []);
  assert.deepEqual(book([], [drawing('D1', '۱۰۰۰')]).rows.map((r) => r.amount), [1000]);
  assert.deepEqual(book([], [drawing('D1', 1000, { date: '۲۰۲۶-۱۰-۰۷' })]).rows.map((r) => r.date), ['2026-10-07']);
});

test('18. voucher code: invalid month/index guarded, Urdu month normalizes', () => {
  assert.equal(voucherCodeFor('2026-10', 0), 'EXP-202610-01');
  assert.equal(voucherCodeFor('۲۰۲۶-۱۰', 0), 'EXP-202610-01');
  assert.equal(voucherCodeFor('2026-13', 0), 'EXP-000000-01');
  assert.equal(voucherCodeFor('x', 0), 'EXP-000000-01');
  assert.equal(voucherCodeFor('2026-10', -1), 'EXP-202610-01');
  assert.equal(voucherCodeFor('2026-10', NaN), 'EXP-202610-01');
  assert.equal(voucherCodeFor('2026-10', 1.5), 'EXP-202610-01');
  assert.equal(voucherCodeFor('2026-10', true), 'EXP-202610-01');
});

test('19. expense print guards: damaged rows/totals/month never throw', () => {
  const base = book([{ id: 'E1', date: '2026-10-05', amount: 500, category: '<script>x</script>' }]);
  assert.ok(!generateExpenseVoucherPrintHtml({ book: base, lang: 'en' }).includes('<script>x'));
  const mutations = [
    (b) => { b.rows = [null]; },
    (b) => { b.rows[0].amount = '500'; },
    (b) => { b.grandTotal = NaN; b.expensesSubtotal = 'x'; b.drawingsSubtotal = true; },
    (b) => { b.month = {}; b.monthLabel = []; }
  ];
  for (const mut of mutations) {
    const damaged = structuredClone(base);
    mut(damaged);
    const html = generateExpenseVoucherPrintHtml({ book: damaged, lang: 'en' });
    assert.ok(html.length > 0);
    assert.ok(!html.includes('NaN'));
  }
});

test('20. expense dialog: wiring twice returns null, open() validates the month', () => {
  const dialog = { dataset: {}, open: true, hidden: true, showModal() { throw new Error('already open'); } };
  const monthSelect = { options: [{}], value: '2026-10', addEventListener() {} };
  globalThis.document = {
    getElementById: (id) => {
      if (id === 'expenseVoucherDialog') return dialog;
      if (id === 'expenseVoucherMonthSelect') return monthSelect;
      return null;
    }
  };
  try {
    const ctl = setupExpenseVoucherDialog(() => ({ expenses: [] }), { getPartnerEntries: () => [] });
    assert.ok(ctl);
    ctl.open('garbage'); // invalid month never reaches the select, no throw
    assert.equal(monthSelect.value, '2026-10');
    ctl.open('۲۰۲۶-۰۹');
    assert.equal(monthSelect.value, '2026-09');
    assert.equal(setupExpenseVoucherDialog(() => ({ expenses: [] })), null);
  } finally {
    delete globalThis.document;
  }
});
