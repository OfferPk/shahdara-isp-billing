import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDailyClosingSummary, generateDailyClosingCsv } from '../dashboard-daily-closing.js';
import { calculatePackageRevenueMix, generatePackageRevenueCsv, resolvePackageForCustomer } from '../dashboard-package-revenue.js';
import { calculatePnlAnalytics, countBusinessDays, calculateHisaabAverages, generatePnlCsv } from '../dashboard-pnl.js';

const REF = new Date('2026-10-15T10:00:00+05:00');
const cust = (id, payments, extra = {}) => ({ id, name: 'Fake ' + id, mohalla: 'Fake Mohalla', serviceStatus: 'active', packageSpeed: '15 Mbps Unlimited', bills: [{ month: '2026-10', dueAmount: 3000, payments }], ...extra });
const pay = (id, amount, extra = {}) => ({ id, date: '2026-10-15', amount, method: 'Cash', ...extra });

test('dc voided string spelling excluded', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', 1000, { voided: 'true' }), pay('p2', 500)])] }, REF);
  assert.equal(s.todayCollected, 500);
});
test('dc Urdu-digit and grouped amount counted', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', '۲۶۰۰'), pay('p2', '1,000')])] }, REF);
  assert.equal(s.todayCollected, 3600);
});
test('dc bool/hex/array amount refused', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', true), pay('p2', '0x10'), pay('p3', [500]), pay('p4', 700)])] }, REF);
  assert.equal(s.todayCollected, 700); assert.equal(s.todayCount, 1);
});
test('dc archived spelling canonical', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', 1000)], { archived: 'false' }), cust('c2', [pay('p2', 2000)], { archived: 'true' })] }, REF);
  assert.equal(s.todayCollected, 1000);
});
test('dc duplicate payment id once', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', 1000), pay('p1', 1000)])] }, REF);
  assert.equal(s.todayCollected, 1000); assert.equal(s.todayCount, 1);
});
test('dc placeholder method/collector is cash till', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', 1000, { method: 'N/A', paidBy: 'N/A' })])] }, REF);
  assert.equal(s.cashCollected, 1000); assert.equal(s.collectors[0].name, 'Direct / Counter Till');
});
test('dc billing fallback voided/Urdu/non-string method', () => {
  const s = calculateDailyClosingSummary({ customers: [], billing: [{ id: 'b1', month: '2026-10', payments: [{ id: 'p1', date: '2026-10-15', amount: 1000, method: 42, voided: 'true' }, { id: 'p2', date: '2026-10-15', amount: '۵۰۰', method: 42 }] }] }, REF);
  assert.equal(s.todayCollected, 500);
});
test('dc impossible selectedDate falls back, expense strict/placeholder', () => {
  const s = calculateDailyClosingSummary({ customers: [cust('c1', [pay('p1', 1000)])], expenses: [{ id: 'e1', date: '2026-10-15', amount: '۳۰۰', category: 'N/A' }, { id: 'e2', date: '2026-10-15', amount: true, category: 'Fuel' }] }, REF, { selectedDate: '2026-02-31' });
  assert.equal(s.todayStr, '2026-10-15'); assert.equal(s.todayExpenses, 300); assert.equal(s.expenseCategories[0].category, 'General');
});
test('dc CSV formula cell neutralised', () => {
  const csv = generateDailyClosingCsv({ todayStr: '2026-10-15', currentMonth: '2026-10', methods: [{ method: '=2+2', isCash: true, amount: 1, count: 1, percent: 100 }], shops: [], expensesList: [], receipts: [] });
  assert.ok(!csv.includes('"=2+2"')); assert.ok(csv.includes("'=2+2"));
});
test('pkg impossible month falls back to current', () => {
  const m = calculatePackageRevenueMix({ customers: [cust('c1', [pay('p1', 1000)])] }, { month: '2026-13', referenceDate: REF });
  assert.equal(m.selectedMonth, '2026-10');
});
test('pkg Urdu collected, voided string excluded', () => {
  const m = calculatePackageRevenueMix({ customers: [cust('c1', [{ id: 'p1', date: '2026-10-06', amount: '۲۶۰۰', method: 'Cash' }, { id: 'p2', date: '2026-10-07', amount: 900, method: 'Cash', voided: 'true' }])] }, { month: '2026-10', referenceDate: REF });
  assert.equal(m.summary.totalCollected, 2600);
});
test('pkg dueAmount strict, Urdu billed', () => {
  const cBool = cust('c1', []); cBool.bills[0].dueAmount = true;
  const cUrdu = cust('c2', []); cUrdu.bills[0].dueAmount = '۳۰۰۰';
  const m = calculatePackageRevenueMix({ customers: [cBool, cUrdu] }, { month: '2026-10', referenceDate: REF });
  assert.equal(m.summary.totalBilled, 3000);
});
test('pkg placeholder speed is package-not-set', () => {
  assert.equal(resolvePackageForCustomer({ packageSpeed: 'N/A' }).label, 'Package not set');
});
test('pkg duplicate customer record once', () => {
  const dup = cust('c1', [{ id: 'p1', date: '2026-10-06', amount: 1000, method: 'Cash' }]);
  const m = calculatePackageRevenueMix({ customers: [dup, JSON.parse(JSON.stringify(dup))] }, { month: '2026-10', referenceDate: REF });
  assert.equal(m.summary.totalBilled, 3000); assert.equal(m.summary.totalCollected, 1000); assert.equal(m.summary.totalCustomers, 1);
});
test('pkg CSV formula label neutralised', () => {
  const csv = generatePackageRevenueCsv({ selectedMonth: '2026-10', rows: [{ label: '=2+2', totalCustomers: 1, activeCustomers: 1, offlineCustomers: 0, billedAmount: 1, billCount: 1, collectedAmount: 1, receiptCount: 1, outstanding: 0, collectionGap: 0, billedShare: 100, collectionRate: 100, tierLabel: 'Optimal' }] });
  assert.ok(csv.includes("'=2+2"));
});
test('pnl Urdu/strict income and expense', () => {
  const pnl = calculatePnlAnalytics({ customers: [cust('c1', [{ id: 'p1', date: '2026-10-06', amount: '۲۶۰۰' }, { id: 'p2', date: '2026-10-07', amount: true }, { id: 'p3', date: '2026-10-08', amount: '0x10' }])], expenses: [{ id: 'e1', date: '2026-10-09', amount: '۶۰۰', category: 'Fuel' }] }, { selectedMonth: '2026-10', windowMonths: 6, referenceDate: REF });
  const oct = pnl.monthlyData.find(x => x.month === '2026-10');
  assert.equal(oct.income, 2600); assert.equal(oct.expenses, 600);
});
test('pnl duplicate and negative refused', () => {
  const pnl = calculatePnlAnalytics({ customers: [cust('c1', [{ id: 'p1', date: '2026-10-06', amount: 1000 }, { id: 'p1', date: '2026-10-06', amount: 1000 }, { id: 'p2', date: '2026-10-07', amount: -500 }])], expenses: [{ id: 'e1', date: '2026-10-09', amount: -200, category: 'Fuel' }] }, { selectedMonth: '2026-10', windowMonths: 6, referenceDate: REF });
  const oct = pnl.monthlyData.find(x => x.month === '2026-10');
  assert.equal(oct.income, 1000); assert.equal(oct.expenses, 0);
});
test('pnl impossible business-day date is null', () => {
  assert.equal(countBusinessDays('2026-02-31', '2026-03-05'), null);
});
test('pnl damaged averages are null, not NaN', () => {
  const avg = calculateHisaabAverages({ income: NaN, expenses: Infinity, payerCount: 2, activeCustomerCount: 4 });
  assert.equal(avg.avgBill, null); assert.equal(avg.expensePerCustomer, null);
});
test('pnl impossible month, placeholder category, CSV formula', () => {
  const pnl = calculatePnlAnalytics({ customers: [], expenses: [{ id: 'e1', date: '2026-10-09', amount: 500, category: '=2+2' }, { id: 'e2', date: '2026-10-10', amount: 300, category: 'N/A' }] }, { selectedMonth: '2026-13', windowMonths: 6, referenceDate: REF });
  assert.equal(pnl.selectedMonth, '2026-10');
  assert.ok(pnl.selectedMonthCategoryBreakdown.categories.some(c => c.category === 'Other expenses'));
  assert.ok(!generatePnlCsv(pnl).includes('"=2+2"'));
});
