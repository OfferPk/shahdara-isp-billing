// G13q0: contrast edge rides var(--border-width) (exactly 1px); pin spelling updated, intent preserved.
// CSS Phase 4 G43d — dashboard dark + motion tail. Census at base:
// 200 dark selectors; eight muted-label twins repeated the base
// var(--muted) (the token already flips in dark via tokens.css) and
// the whole staff-performance dark block repeated flipping tokens
// already in its base rules; nineteen transition durations sat
// exactly on the motion scale as literals; no forced-colors or
// prefers-contrast block; no will-change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G43d: redundant muted dark twins deleted, base token carries dark', () => {
  for (const sel of ['.quick-action-sub', '.dashboard-charts-sub', '.chart-subtitle',
    '.dashboard-modal-sub', '.home-kpi-label', '.home-kpi-sub',
    '.home-primary-subtitle', '.dashboard-secondary-title']) {
    assert.doesNotMatch(css, new RegExp('\\[data-theme="dark"\\] ' + sel.replace('.', '\\.') + '[,\\s{]'), sel);
    assert.match(css, new RegExp(sel.replace('.', '\\.') + ' \\{[^}]*color: var\\(--muted\\);'), sel + ' base');
  }
});

test('G43d: staff-performance dark block deleted (flipping tokens in base)', () => {
  assert.doesNotMatch(css, /\[data-theme="dark"\] #staffPerformanceModal/);
  // G43g: the one staff-perf dark twin allowed is the highlight value,
  // whose base brand-600 foreground does not flip (see G43g test).
  assert.doesNotMatch(css, /\[data-theme="dark"\] \.staff-perf-(?!kpi-val\.highlight)/);
  assert.match(css, /\.staff-perf-toolbar \{[^}]*background: var\(--surface-soft\);/);
  assert.match(css, /\.staff-perf-table tr:hover \{\s*background: var\(--surface-soft\);/);
});

test('G43d: load-bearing dark twins kept', () => {
  assert.match(css, /\[data-theme="dark"\] \.dashboard-modal-table th \{\s*background: var\(--dk-bg\);/);
  assert.match(css, /\[data-theme="dark"\] \.home-kpi-card \{/);
  assert.match(css, /\[data-theme="dark"\] \.chart-svg text \{/);
  // G43g added nine load-bearing dark twins for non-flipping
  // foregrounds dark-contrast section 8 does not cover.
  assert.equal((css.match(/\[data-theme="dark"\]/g) || []).length, 198); // slot4 selected-state dark twin // G13k2: +1 flip-safe daily-closing dark twin (literal pair).
});

test('G43d: exact-scale transition durations on motion tokens, no will-change', () => {
  assert.doesNotMatch(css, /transition:[^;]*\b0\.15s\b/);
  assert.doesNotMatch(css, /transition:[^;]*\.12s\b/);
  assert.doesNotMatch(css, /will-change/);
  assert.match(css, /transition: transform var\(--motion-fast\) ease;/);
  // G31f: off-scale width fills ride calc on the motion scale at
  // the exact same value (components.css precedent).
  assert.match(css, /transition: width calc\(var\(--motion-slow\) \* 1\.5\) ease;/);
});

test('G43d: forced-colors and prefers-contrast tail present', () => {
  const fc = css.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/)[1];
  assert.match(fc, /\.status-pill[^{]*\{[^}]*border: var\(--border-width\) solid CanvasText;/);
  assert.match(fc, /\.recent-payment-pill\.is-active \{[^}]*outline: var\(--border-width-2\) solid Highlight;/); // G13y0: exact-value token ride
  const pc = css.match(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/)[1];
  assert.match(pc, /\.recent-payment-pill-count \{ opacity: 1; \}/);
});
