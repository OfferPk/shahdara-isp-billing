// G13q0: contrast edge rides var(--border-width) (exactly 1px); pin spelling updated, intent preserved.
// CSS Phase 4 G31f — dashboard motion + contrast tail 2. Census at
// base: two bare off-scale width-fill durations; active tab, toggle,
// range and heatmap buttons carried state by colour/shadow alone
// with no forced-colors or prefers-contrast edge. The calc
// rides the motion scale at the exact same value.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G31f: width fills ride calc on the motion scale, no bare duration', () => {
  assert.doesNotMatch(css, /transition: width 0\.3s ease;/);
  assert.equal((css.match(/transition: width calc\(var\(--motion-slow\) \* 1\.5\) ease;/g) || []).length, 2);
  assert.match(css, /\.velocity-fill \{[^}]*transition: width calc\(var\(--motion-slow\) \* 1\.5\) ease;/);
  assert.match(css, /\.home-kpi-progress-fill \{[^}]*transition: width calc\(var\(--motion-slow\) \* 1\.5\) ease;/);
  // Exact value: the slow step times one and a half is the old literal.
  assert.match(tokens, /--motion-slow: 200ms;/);
});

test('G31f: every dashboard transition rides the motion scale', () => {
  const transitions = css.match(/transition: [^;]+;/g) || [];
  assert.ok(transitions.length >= 20, 'transition census');
  for (const decl of transitions) {
    assert.match(decl, /var\(--motion-/, decl);
  }
});

test('G31f: forced-colors Highlight outline for active tab/toggle/range/heatmap', () => {
  const blocks = [...css.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  const tail = blocks.find((b) => b.includes('.dashboard-charts-tab-button.is-active'));
  assert.ok(tail, 'G31f forced-colors block');
  assert.match(tail, /\.dashboard-charts-tab-button\.is-active,\s*\.hisaab-view-toggle-btn\.is-active,\s*\.chart-range-btn\.is-active,\s*\.heatmap-filter-btn\.is-active \{\s*outline: var\(--border-width-2\) solid Highlight;/); // G13y0: exact-value token ride
});

test('G31f: prefers-contrast edge for shadow-only active buttons', () => {
  const blocks = [...css.matchAll(/@media \(prefers-contrast: more\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  const tail = blocks.find((b) => b.includes('.chart-range-btn.is-active'));
  assert.ok(tail, 'G31f prefers-contrast block');
  assert.match(tail, /\.chart-range-btn\.is-active,\s*\.heatmap-filter-btn\.is-active \{\s*border: var\(--border-width\) solid var\(--muted\);/);
});

test('G31f: decorative animations stay gated, no will-change', () => {
  assert.doesNotMatch(css, /will-change/);
  // G13o0: pulse duration rides calc on the motion scale
  // (spin step doubled = the old literal, exact value).
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?animation: ds-pulse calc\(var\(--motion-spin\) \* 2\) ease-in-out infinite;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.summary-card::before/);
  // Normal-theme hover dimming is unchanged.
  assert.match(css, /\.donut-slice:hover \{\s*opacity: 0\.88;/);
});
