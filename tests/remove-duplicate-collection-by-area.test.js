// tests/remove-duplicate-collection-by-area.test.js — Collection by area
// lives in Monthly Report only (2026-12-06). Monthly Bills and Monthly
// Report share one view (billingReportsView); the section is hidden on
// Bills by one Issue-287 CSS selector — never deleted, never skipped in
// JS. Generic fixtures only: no real customer names, amounts or counts.
// This file asserts NO parity total and contains no bare literal of any
// parity total (the plan591 G5a sweep forbids it outside pinning files).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(rootDir, f), 'utf8');

const BILLS_RULE = '#billingReportsView[data-report-screen="bills"] #reportsTabStatus > .mohalla-analytics';

test('Bills hides the Collection by area section (one Issue-287 selector)', () => {
  const css = read('styles.css');
  assert.ok(css.includes(BILLS_RULE), 'bills rule exists');
  // The rule sits in the Issue-287 display-none block, alongside the other
  // per-screen hide selectors — not in a new block of its own.
  const block = css.slice(css.indexOf('/* Issue 287'), css.indexOf('/* Issue 287') + 3000);
  assert.ok(block.includes(BILLS_RULE), 'rule is in the Issue-287 block');
  assert.ok(block.includes('display: none !important'), 'block hides with !important');
});

test('Reports carries no hide rule for the section (it stays visible there)', () => {
  const css = read('styles.css');
  // The reports screen shows everything behind the four tabs and needs no
  // Issue-287 rule at all — so no report-screen selector may hide the section.
  assert.ok(!css.includes('data-report-screen="reports"'), 'no reports hide rule');
  // The only rule hiding the section is the Bills one (asserted in the test
  // above): count every selector that targets the section inside the status
  // panel and confirm there is exactly one.
  assert.equal(css.match(/#reportsTabStatus > \.mohalla-analytics/g).length, 1, 'one hide selector, the Bills one');
});

test('section markup, render function and single call site are untouched', () => {
  const html = read('index.html');
  assert.equal(html.match(/>Collection by area<\/h3>/g).length, 1, 'one section heading, not a copy');
  assert.equal(html.match(/id="mohallaAnalyticsList"/g).length, 1, 'one card host');
  assert.ok(html.includes('class="mohalla-analytics"'), 'section class unchanged');
  const appJs = read('app.js');
  assert.equal(appJs.match(/function renderMohallaAnalytics\(month\)/g).length, 1, 'one render function');
  // Definition + the single call inside renderMonthlyReport().
  assert.equal(appJs.match(/renderMohallaAnalytics\(month\)/g).length, 2, 'one definition, one call site');
  assert.ok(!appJs.includes("reportScreen === 'bills'"), 'no JS skip for bills');
});

test('card-tap drill-down handler is untouched', () => {
  const appJs = read('app.js');
  // The card tap is the only way to set reportAreaFilter; hiding the section
  // on Bills must not touch it — a drill-down can still be started from
  // Reports, and an active drill-down still filters the Bills list.
  assert.ok(appJs.includes("$('#mohallaAnalyticsList')?.addEventListener('click'"), 'drill-down listener exists');
  assert.ok(appJs.includes('reportAreaFilter = { key: card.dataset.mohallaDrilldown'), 'drill-down sets the filter');
  assert.ok(appJs.includes('reportAreaFilter = null'), 'chip clear still clears it');
  const html = read('index.html');
  assert.ok(html.includes('id="reportAreaFilterChip"'), 'filter chip stays in the DOM');
});
