// Dashboard dark: border token var(--line) (#253d35 in dark) was used as
// text colour in six dark rules, so labels/values sat at ~1.1:1 on the
// dark surface and effectively vanished (heatmap "All" selected button,
// Scenario Modeler presets + number inputs, LTV KPI values + section
// titles, SRv6 stat values). Text now rides var(--dk-ink) (#e8f3ee,
// ~11.55:1 on the heatmap surface). Token-only, no new hex; border-color
// uses of var(--line) are untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const DARK_TEXT_RULES = [
  '.heatmap-filter-btn.is-active',
  '.sim-preset-btn',
  '.sim-number-input',
  '.ltv-kpi-val',
  '.modal-section-title',
  '.srv6-stat-val:not(.optimal):not(.degraded):not(.critical)',
];

test('dashboard dark text rules use var(--dk-ink), never the border token', () => {
  for (const sel of DARK_TEXT_RULES) {
    const escaped = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      css,
      new RegExp('\\[data-theme="dark"\\] ' + escaped + ' \\{[^}]*color: var\\(--dk-ink\\);'),
      sel,
    );
  }
});

test('dashboard.css has no bare color: var(--line) declaration left', () => {
  assert.doesNotMatch(css, /(^|[;{]\s*)color:\s*var\(--line\)/m);
  // border uses of the token stay exactly as they were
  assert.match(css, /border-color: var\(--line\);/);
});

test('SRv6 status tints survive dark mode (scope follow-up)', () => {
  // The unscoped dark rule sat after the status rules at equal
  // specificity, so Optimal/Degraded/Critical all rendered dk-ink in
  // dark and the health tint was lost. The dark rule now excludes the
  // three status classes; degraded/critical ride tokens that flip in
  // dark, optimal keeps the Plan 590 D4(a) 4.28:1 success near-miss.
  assert.match(css, /\.srv6-stat-val\.optimal \{[^}]*color: var\(--color-success\);/);
  assert.match(css, /\.srv6-stat-val\.degraded \{[^}]*color: var\(--color-warning\);/);
  assert.match(css, /\.srv6-stat-val\.critical \{[^}]*color: var\(--color-danger\);/);
  assert.doesNotMatch(css, /\[data-theme="dark"\] \.srv6-stat-val \{/);
});
