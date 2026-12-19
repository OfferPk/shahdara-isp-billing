// Dues List JS batch (next31): owner month report + owner report pack guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOwnerMonthReport, buildOwnerMonthReportPrintHtml } from '../owner-month-report.js';
import {
  buildOwnerReportPack, buildOwnerReportPackPrintHtml, buildOwnerReportPackCsv, packReferenceDate,
} from '../owner-report-pack.js';

const REF = new Date('2026-11-05T12:00:00Z');
const state = () => ({
  customers: [
    { id: 7, name: '-', connectionDate: '2025-01-10', bills: [{ id: 'b1', month: '2026-10', dueAmount: 1000, payments: [] }] },
    { id: '7', name: 'Pattern Fake Seven', connectionDate: '2025-01-10', bills: [{ id: 'b2', month: '2026-10', dueAmount: 2000, payments: [] }] },
    { id: 'c9', name: 'Pattern Fake Nine', connectionDate: '2025-01-10', bills: [{ id: 'b3', month: '2026-10', dueAmount: 500, payments: [] }] },
  ],
  expenses: [],
});
const fakePack = (over = {}) => ({
  validMonth: true, month: '2026-10',
  dateRange: { start: '2026-10-01', end: '2026-10-31' }, generatedOn: '2026-11-05',
  monthFacts: { billedAmount: '0x1000', collection: true, collectionRate: [50], outstanding: '1e3', expenses: 2500, cashProfit: 2500, pricedBillCount: '4', collectionReceiptCount: 2, source: 'x' },
  areas: { currentMonth: '2026-10', areas: [{ name: '=cmd', customers: 1, billed: 100, collected: 50, outstanding: 50, collectionRate: 50, overdueBills: 1 }], totals: { billed: 100, collected: 50, outstanding: 50, overdueBills: 1 } },
  health: { score: '80', category: '=cmd', factors: [{ id: 'f1', label: 'F', value: 50, quality: 50, available: true }], coverage: null, openingBasis: '' },
  insights: { collection: { lastMonth: { collected: 100, rate: 50 }, thisMonth: null, deltaPoints: null }, overdueTrend: [{ month: '2026-10', outstanding: 50 }] },
  comparisonUnavailableReason: '', ...over,
});

test('M1 impossible/array month zeroed, Urdu-digit month accepted', () => {
  assert.equal(buildOwnerMonthReport(state(), '2026-13', { referenceDate: REF }).validMonth, false);
  assert.equal(buildOwnerMonthReport(state(), ['2026-10'], { referenceDate: REF }).validMonth, false);
  const urdu = buildOwnerMonthReport(state(), '۲۰۲۶-۱۰', { referenceDate: REF });
  assert.equal(urdu.validMonth, true);
  assert.equal(urdu.month, '2026-10');
});
test('M2 null inputs and invalid reference date do not crash', () => {
  assert.equal(buildOwnerMonthReport(state(), '2026-10', null).validMonth, true);
  assert.equal(buildOwnerMonthReport(state(), '2026-10', { referenceDate: new Date('bad') }).validMonth, true);
});
test('M3 duplicate customer: placeholder name yields to real name, one row', () => {
  const report = buildOwnerMonthReport(state(), '2026-10', { referenceDate: REF });
  const seven = report.topDefaulters.filter((row) => String(row.customerId) === '7');
  assert.equal(seven.length, 1);
  assert.equal(seven[0].name, 'Pattern Fake Seven');
});
test('M4 null state builds a zeroed valid report', () => {
  const report = buildOwnerMonthReport(null, '2026-10', { referenceDate: REF });
  assert.equal(report.validMonth, true);
  assert.equal(report.collected, 0);
  assert.deepEqual(report.topDefaulters, []);
});
test('M5 print: null rows/options safe, no undefined/NaN/Infinity', () => {
  const html = buildOwnerMonthReportPrintHtml({
    validMonth: true, month: '2026-10',
    collectionChannels: [null, { kind: 'x', channel: '-', count: undefined, amount: '0x10' }],
    expenseCategories: [null],
    topDefaulters: [null, { name: '-', amount: Infinity }],
  }, null);
  assert.ok(!html.includes('undefined'));
  assert.ok(!html.includes('NaN'));
  assert.ok(!html.includes('Infinity'));
});
test('M6 print refuses an impossible month', () => {
  assert.ok(buildOwnerMonthReportPrintHtml({ validMonth: true, month: '2026-13' }).includes('No month selected.'));
});
test('P1 impossible/array month refused, Urdu-digit month accepted', () => {
  assert.equal(buildOwnerReportPack(state(), '2026-13', { referenceDate: REF }).validMonth, false);
  assert.equal(buildOwnerReportPack(state(), ['2026-10'], { referenceDate: REF }).validMonth, false);
  const urdu = buildOwnerReportPack(state(), '۲۰۲۶-۱۰', { referenceDate: REF });
  assert.equal(urdu.validMonth, true);
  assert.equal(urdu.month, '2026-10');
});
test('P2 packReferenceDate refuses impossible/garbage/array months', () => {
  assert.equal(packReferenceDate('2026-13'), null);
  assert.equal(packReferenceDate('junk'), null);
  assert.equal(packReferenceDate(['2026-10']), null);
  assert.equal(packReferenceDate('2026-10').toISOString().slice(0, 10), '2026-11-05');
});
test('P3 null options/state and invalid reference date do not crash', () => {
  assert.equal(buildOwnerReportPack(state(), '2026-10', null).validMonth, true);
  const bad = buildOwnerReportPack(state(), '2026-10', { referenceDate: new Date('bad') });
  assert.match(bad.generatedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(buildOwnerReportPack(null, '2026-10', { referenceDate: REF }).validMonth, true);
});
test('P4 print money/num/pct are type-strict', () => {
  const html = buildOwnerReportPackPrintHtml(fakePack());
  const monthSection = html.slice(html.indexOf('Month —'), html.indexOf('Area performance'));
  assert.ok(!html.includes('PKR 4,096'));
  assert.ok(!monthSection.includes('50%'));
  assert.ok(monthSection.includes('Not available'));
});
test('P5 CSV formula guard on string cells', () => {
  assert.ok(buildOwnerReportPackCsv(fakePack()).includes("'=cmd"));
});
test('P6 CSV strict values stay blank, never NaN/object/bool/hex', () => {
  const pack = fakePack();
  pack.monthFacts = { billedAmount: NaN, collection: Infinity, collectionRate: {}, outstanding: true, expenses: '0x10', cashProfit: [5], pricedBillCount: '4', collectionReceiptCount: 2 };
  const csv = buildOwnerReportPackCsv(pack);
  assert.ok(!/NaN|Infinity|object Object|true|0x10/.test(csv));
  assert.ok(csv.includes('month,billed_amount,,'));
  assert.ok(csv.includes('month,priced_bill_count,,'));
});
test('P7 print malformed pack/options safe, no undefined/NaN', () => {
  const pack = fakePack({
    dateRange: null,
    areas: { currentMonth: '2026-10', areas: [null, 'x'], totals: null },
    health: { score: undefined, category: undefined, factors: [null], coverage: { pricedBillCount: undefined, receiptCount: undefined, totalProfiles: undefined, datedProfiles: undefined } },
    insights: { collection: null, overdueTrend: [null] },
  });
  const html = buildOwnerReportPackPrintHtml(pack, null);
  assert.ok(!html.includes('undefined'));
  assert.ok(!html.includes('NaN'));
});
