import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  validCampaignDate, buildCampaignTargets, attributeCampaignCollections,
  buildCampaignSummary, campaignCsv,
} from '../campaign-planner.js';
import {
  normalizeSeasonalPattern, normalizeSeasonalPatternList, seasonalPatternCsv,
  seasonalPatternMonthName, seasonalPatternsForMonth,
} from '../seasonal-pattern.js';
import {
  validComparisonYear, validComparisonPeriod, normalizeYearRecord,
  buildYearComparison, yearComparisonCsv, yearComparisonText,
  yearComparisonHtml,
} from '../year-comparison.js';

const camp = { id: 'c1', name: 'Drive', startDate: '2026-03-01', endDate: '2026-03-31', mohallas: ['Bani'] };
const note = { id: 's1', mohalla: 'Banii', season: 'Winter', pattern: 'slow', reason: 'Fog', months: [1] };

test('campaign date folds Urdu digits and rejects year 0000', () => {
  assert.equal(validCampaignDate('۲۰۲۶-۰۳-۲۰'), '2026-03-20');
  assert.equal(validCampaignDate('0000-03-20'), null);
});
test('campaign money is strict: grouped/Urdu in, bool/hex/array out', () => {
  const r = buildCampaignTargets({ campaign: camp, dues: [
    { customerId: 'a', customerName: 'A', mohalla: 'Bani', balanceDue: '۱,۵۰۰' },
    { customerId: 'b', customerName: 'B', mohalla: 'Bani', balanceDue: true },
    { customerId: 'c', customerName: 'C', mohalla: 'Bani', balanceDue: '0x10' },
    { customerId: 'd', customerName: 'D', mohalla: 'Bani', balanceDue: [500] },
  ] });
  assert.equal(r.totalStartingDues, 1500);
});
test('campaign voided spellings excluded, false stays live', () => {
  const r = attributeCampaignCollections({ campaign: camp, targets: [{ customerId: 'a', startingDues: 1000 }], payments: [
    { customerId: 'a', amount: 100, date: '2026-03-05', voided: 'true' },
    { customerId: 'a', amount: 100, date: '2026-03-05', voided: 1 },
    { customerId: 'a', amount: 100, date: '2026-03-05', voided: 'false' },
  ] });
  assert.equal(r.collected, 100);
});
test('campaign duplicate payment id counted once', () => {
  const r = attributeCampaignCollections({ campaign: camp, targets: [{ customerId: 'a', startingDues: 1000 }], payments: [
    { id: 'p1', customerId: 'a', amount: 100, date: '2026-03-05' },
    { id: 'p1', customerId: 'a', amount: 100, date: '2026-03-05' },
  ] });
  assert.equal(r.collected, 100);
  assert.equal(r.counts.excludedDuplicate, 1);
});
test('campaign archived/deleted dues excluded, archived false live', () => {
  const r = buildCampaignTargets({ campaign: camp, dues: [
    { customerId: 'a', customerName: 'A', mohalla: 'Bani', balanceDue: 500, archived: 'true' },
    { customerId: 'b', customerName: 'B', mohalla: 'Bani', balanceDue: 500, deleted: true },
    { customerId: 'c', customerName: 'C', mohalla: 'Bani', balanceDue: 500, archived: 'false' },
  ] });
  assert.equal(r.totalStartingDues, 500);
});
test('campaign placeholder customer id excluded, placeholder name blanked', () => {
  const r = buildCampaignTargets({ campaign: camp, dues: [
    { customerId: '—', customerName: 'A', mohalla: 'Bani', balanceDue: 500 },
    { customerId: 'b', customerName: 'null', mohalla: 'Bani', balanceDue: 500 },
  ] });
  assert.equal(r.targetCount, 1);
  assert.equal(r.targets[0].customerName, '—');
});
test('campaign CSV guards formula and quotes CR', () => {
  const s = buildCampaignSummary({ campaign: camp, dues: [{ customerId: 'a', customerName: '=cmd\rX', mohalla: 'Bani', balanceDue: 500 }], payments: [] });
  assert.ok(campaignCsv(s).includes('"\'=cmd\rX"'));
});
test('seasonal months fold Urdu digits, hex/exponent refused', () => {
  assert.deepEqual(normalizeSeasonalPattern({ ...note, months: ['۱', '۱۲', '0x3', '1e1'] }).months, [1, 12]);
});
test('seasonal pattern variants canonicalise', () => {
  assert.equal(normalizeSeasonalPattern({ ...note, pattern: 'Slow period' }).pattern, 'slow');
  assert.equal(normalizeSeasonalPattern({ ...note, pattern: 'busy-period' }).pattern, 'busy');
});
test('seasonal placeholder fields refused', () => {
  assert.equal(normalizeSeasonalPattern({ ...note, mohalla: '—' }), null);
  assert.equal(normalizeSeasonalPattern({ ...note, reason: 'null' }), null);
  assert.equal(normalizeSeasonalPattern({ ...note, id: '-' }), null);
});
test('seasonal bidi/space pair and Urdu-digit id dedupe', () => {
  assert.equal(normalizeSeasonalPatternList([note, { ...note, id: 's2', mohalla: 'Banii\u200f', season: ' Winter ' }]).length, 1);
  assert.equal(normalizeSeasonalPatternList([{ ...note, id: '١' }, { ...note, id: '1', mohalla: 'Other' }]).length, 1);
});
test('seasonal CSV guards formula', () => {
  assert.ok(seasonalPatternCsv([{ ...note, reason: '=cmd' }]).includes("'=cmd"));
});
test('seasonal month is strict: bool/hex out, Urdu digit in', () => {
  assert.equal(seasonalPatternMonthName(true), '');
  assert.equal(seasonalPatternMonthName('0x3'), '');
  assert.equal(seasonalPatternMonthName('۳'), 'March');
  assert.equal(seasonalPatternsForMonth([note], true).length, 0);
});
test('year folds Urdu digits and rejects 0000', () => {
  assert.equal(validComparisonYear('۲۰۲۶'), '2026');
  assert.equal(validComparisonYear('0000'), '');
});
test('period variants canonicalise', () => {
  assert.equal(validComparisonPeriod('۰۱'), '01');
  assert.equal(validComparisonPeriod('1'), '01');
  assert.equal(validComparisonPeriod('full_year'), 'year');
});
test('placeholder figure name dropped, placeholder value is Missing', () => {
  const r = normalizeYearRecord({ year: '2026', period: 'year', figures: { '—': 5, Collections: 'null', Dues: '—' } });
  assert.ok(!('—' in r.figures));
  assert.equal(r.figures.Collections, null);
  assert.equal(r.figures.Dues, null);
});
test('__proto__ figure is a real figure and bidi duplicate merges', () => {
  const r = normalizeYearRecord({ year: '2026', period: 'year', figures: JSON.parse('{"__proto__":5,"Collections":10,"Collections\\u200f":99}') });
  assert.ok(Object.prototype.hasOwnProperty.call(r.figures, '__proto__'));
  assert.equal(r.figures['__proto__'], 5);
  assert.equal(Object.keys(r.figures).length, 2);
});
test('year CSV guards formula and quotes CR', () => {
  const v = buildYearComparison({ period: 'year', records: [{ year: '2026', period: 'year', figures: { Collections: '=cmd\rX' } }] });
  assert.ok(yearComparisonCsv(v).includes('"\'=cmd\rX"'));
});
test('damaged comparison view never throws', () => {
  assert.equal(yearComparisonText({}), '');
  assert.equal(yearComparisonHtml({ years: 'x' }), '');
  assert.equal(yearComparisonCsv(null), '');
});
test('bill reminder checkbox is a square 18px box, label keeps 44px tap', () => {
  const src = fs.readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  assert.match(src, /\.bill-reminder-check\{[^}]*min-height:44px/);
  assert.match(src, /\.bill-reminder-check input\[type="checkbox"\]\{[^}]*width:18px[^}]*height:18px[^}]*min-height:18px[^}]*flex:none/);
});
