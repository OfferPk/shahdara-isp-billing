// December item23 (Reports Monthly Bills, fresh re-derive): five
// components.css fixes. Pins keep each fix from silently regressing;
// the styles.css originals stay untouched (Naming-B lane), so the
// scoped components.css rules must keep winning the cascade.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(rootDir, f), 'utf8');
const components = read('components.css');
const tokens = read('tokens.css');

test('item23-1 Collected uses the flipping emerald token, not the fixed dark emerald', () => {
  assert.match(components,
    /#monthlyReportSummaryBar #reportSummaryCollected,\s*\.mohalla-metric-collected \{ color: var\(--qc-emerald-text\); \}/);
  // Light value is the same emerald as before; dark flips to dk-accent.
  assert.match(tokens, /--qc-emerald-text: var\(--color-emerald-dark\);/);
  assert.match(tokens, /--qc-emerald-text: var\(--dk-accent\);/);
});

test('item23-1 Other method chip flips surface and text together in dark', () => {
  assert.match(components,
    /\[data-theme="dark"\] \.monthly-report-method-breakdown \.method-chip\.other \{ background: var\(--ds-nested\); color: var\(--ink\); \}/);
});

test('item23-2 Archived checkbox is an 18px box inside a 44px label tap target', () => {
  assert.match(components,
    /\.report-filter-archived \{ min-height: 44px; cursor: pointer;/);
  assert.match(components,
    /\.report-filter-archived input\[type="checkbox"\] \{ width: 18px; height: 18px; min-height: 18px;/);
});

test('item23-3 sort select reaches the 16px no-zoom floor on phones', () => {
  assert.match(components,
    /@media \(max-width: 620px\) \{\s*#billingReportsView \.report-sort-label select \{ font-size: 16px; \}\s*\}/);
});

test('item23-4 report tags wrap instead of overflowing the row', () => {
  const rule = components.match(/\.report-tag \{[^}]*\}/);
  assert.ok(rule, '.report-tag rule missing');
  assert.match(rule[0], /white-space: normal;/);
  assert.match(rule[0], /max-width: 100%;/);
  // overflow-wrap:anywhere is inherited from .report-tags, so a long
  // single-word provider name still breaks inside the pill.
  assert.doesNotMatch(rule[0], /white-space: nowrap;/);
});

test('item23-5 mohalla card text follows direction (RTL start, not physical left)', () => {
  const rule = components.match(/\.mohalla-card-btn \{[^}]*\}/);
  assert.ok(rule, '.mohalla-card-btn rule missing');
  assert.match(rule[0], /text-align: start;/);
  assert.doesNotMatch(rule[0], /text-align: left;/);
});
