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
  '.srv6-stat-val',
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
