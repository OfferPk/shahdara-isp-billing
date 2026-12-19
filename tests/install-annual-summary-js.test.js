/**
 * install-annual-summary-js.test.js — Installation annual-summary JS
 * batch guards. Pattern-fake figures only; no real customer data.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validAnnualYear, monthsOfYear, buildAnnualSummary,
  annualSummaryText, annualSummaryHtml, annualSummaryCsv,
  annualSummaryFilename,
} from '../annual-summary.js';

const row = (month, over = {}) => ({
  month, collections: 1000, expenses: 400, newCustomers: 2, departed: 1,
  customersStart: 100, customersEnd: 101, churnRate: 0.01,
  snapshotClosed: true, ...over,
});
const fullYear = () => Array.from({ length: 12 }, (_, i) => row(
  `2026-${String(i + 1).padStart(2, '0')}`,
  { customersStart: 100 + i, customersEnd: 101 + i },
));

test('Urdu-digit year, month, filename; nonsense years rejected', () => {
  assert.equal(validAnnualYear('۲۰۲۶'), '2026');
  assert.equal(monthsOfYear('۲۰۲۶').length, 12);
  assert.equal(annualSummaryFilename('۲۰۲۶'), 'annual-owner-summary-2026.csv');
  assert.equal(validAnnualYear('0000'), '');
  assert.equal(validAnnualYear('9999'), '');
  assert.equal(validAnnualYear([2026]), '');
  const view = buildAnnualSummary({ year: '۲۰۲۶', months: [row('۲۰۲۶-۱')] });
  assert.equal(view.months[0].present, true);
  assert.equal(view.months[0].month, '2026-01');
});

test('invalid months 00/13 are named ignored and incomplete, never lost', () => {
  const view = buildAnnualSummary({ year: '2026', months: [row('2026-13'), row('2026-00')] });
  assert.deepEqual(view.invalidMonths, ['2026-13', '2026-00']);
  assert.ok(view.ignored.includes('2026-13'));
  assert.equal(view.complete, false);
  assert.match(annualSummaryText(view), /invalid months ignored: 2026-13/);
});

test('Urdu/comma amounts, counts, rate read; blank space is not zero', () => {
  const view = buildAnnualSummary({ year: '2026', months: [row('2026-01', {
    collections: '۱٬۲۳۴٫۵۰', expenses: '1,000', newCustomers: '۲', churnRate: '۰٫۰۵',
  })] });
  assert.equal(view.months[0].collections, 1234.5);
  assert.equal(view.months[0].expenses, 1000);
  assert.equal(view.months[0].newCustomers, 2);
  assert.equal(view.months[0].churnRate, 0.05);
  const blank = buildAnnualSummary({ year: '2026', months: [row('2026-01', {
    collections: ' ', newCustomers: ' ', churnRate: ' ',
  })] });
  assert.equal(blank.months[0].collections, null);
  assert.equal(blank.months[0].newCustomers, null);
  assert.equal(blank.months[0].churnRate, null);
});

test('hex/exponent/array figures and sub-cent/unsafe amounts are unusable', () => {
  const view = buildAnnualSummary({ year: '2026', months: [row('2026-01', {
    collections: '0x10', expenses: '1e3', newCustomers: [5], departed: '0b11',
  })] });
  assert.equal(view.months[0].collections, null);
  assert.equal(view.months[0].expenses, null);
  assert.equal(view.months[0].newCustomers, null);
  assert.equal(view.months[0].departed, null);
  assert.equal(buildAnnualSummary({ year: '2026', months: [row('2026-01', { collections: 10.005 })] }).months[0].collections, null);
  assert.equal(buildAnnualSummary({ year: '2026', months: [row('2026-01', { collections: 1e21 })] }).months[0].collections, null);
});

test('archived row never counts and never blocks the active duplicate', () => {
  const view = buildAnnualSummary({ year: '2026', months: [
    row('2026-01', { archived: true, collections: 9999 }),
    row('2026-01', { collections: 1111 }),
    row('2026-02', { status: 'archived', collections: 8888 }),
  ] });
  assert.equal(view.months[0].collections, 1111);
  assert.equal(view.months[1].present, false);
  assert.ok(view.ignored.includes('2026-01 (archived)'));
});

test('duplicate month: first kept, named, year not complete', () => {
  const rows = [...fullYear(), row('2026-01', { collections: 99999 })];
  const view = buildAnnualSummary({ year: '2026', months: rows });
  assert.equal(view.collectionsTotal, 12000);
  assert.deepEqual(view.duplicateMonths, ['2026-01']);
  assert.equal(view.complete, false);
  assert.match(annualSummaryText(view), /duplicate months ignored/);
});

test('snapshot close date: real calendar only, Urdu folded, exposed, invalid named', () => {
  const ok = buildAnnualSummary({ year: '2026', months: [row('2026-01', { snapshotCloseDate: '۲۰۲۶-۰۲-۰۵' })] });
  assert.equal(ok.months[0].snapshotCloseDate, '2026-02-05');
  const bad = buildAnnualSummary({ year: '2026', months: [row('2026-01', { snapshotCloseDate: '2026-02-30' })] });
  assert.equal(bad.months[0].snapshotCloseDate, null);
  assert.ok(bad.unusable.includes('2026-01: snapshot close date'));
});

test('supplied-but-invalid start/end/churn named unusable', () => {
  const view = buildAnnualSummary({ year: '2026', months: [row('2026-01', {
    customersStart: -1, customersEnd: 'x', churnRate: 2,
  })] });
  assert.ok(view.unusable.includes('2026-01: customers at start'));
  assert.ok(view.unusable.includes('2026-01: customers at end'));
  assert.ok(view.unusable.includes('2026-01: churn rate'));
});

test('net total is cents arithmetic, no float drift; money keeps paisa', () => {
  const view = buildAnnualSummary({ year: '2026', months: [row('2026-01', { collections: 0.3, expenses: 0.1 })] });
  assert.equal(view.netTotal, 0.2);
  const paisa = buildAnnualSummary({ year: '2026', months: [row('2026-01', { collections: 1234.5, expenses: 0 })] });
  assert.match(annualSummaryText(paisa), /Rs\. 1,234\.50/);
  assert.equal(paisa.newMonths, 1);
  assert.equal(paisa.departedMonths, 1);
});

test('frozen month is never live in row or CSV; string flags read', () => {
  const view = buildAnnualSummary({ year: '2026', months: [row('2026-01', {
    snapshotClosed: 'true', live: 'true',
  })] });
  assert.equal(view.months[0].snapshotClosed, true);
  assert.equal(view.months[0].live, false);
  assert.ok(annualSummaryCsv(view).split('\n')[1].endsWith(',yes,no,yes'));
});

test('customer chain break named and incomplete', () => {
  const rows = fullYear();
  rows[1] = { ...rows[1], customersStart: 200, customersEnd: 201 };
  const view = buildAnnualSummary({ year: '2026', months: rows });
  assert.ok(view.chainBreaks.includes('2026-02'));
  assert.equal(view.complete, false);
  assert.match(annualSummaryText(view), /chain breaks at: 2026-02/);
});

test('CSV formula/CR defused; hostile or malformed view never injects or crashes', () => {
  const csv = annualSummaryCsv({
    year: '2026', collectionsTotal: 0, expensesTotal: 0, netTotal: 0,
    newTotal: 0, departedTotal: 0, liveMonths: [],
    months: [{ month: '=2+5', collections: '\rX', snapshotClosed: false, live: false, reconciles: null }],
  });
  assert.ok(csv.includes("'=2+5"));
  assert.ok(csv.includes('"\'\rX"'));
  const html = annualSummaryHtml({
    year: '2026', months: [], collectionsTotal: '<script>1</script>',
    expensesTotal: Infinity, netTotal: undefined, growth: '<b>x</b>',
    annualChurnRatePercent: '<i>y</i>', newTotal: '<u>z</u>', departedTotal: 0,
    yearStart: 0, yearEnd: 0, reconciles: null, liveMonths: [],
  });
  assert.doesNotMatch(html, /<script>|<b>x<\/b>|NaN|undefined/);
  assert.equal(annualSummaryHtml({ year: '2026' }), '');
  assert.equal(annualSummaryText({ year: '2026' }), '');
  assert.equal(annualSummaryCsv(null), '');
});
