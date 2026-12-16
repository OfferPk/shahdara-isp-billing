// G13p0: border width rides var(--border-width) (exactly 1px);
// exact-rule spelling updated, intent preserved.
// CSS Phase 4 G13dc — dashboard important tail 1. Census at base: 21
// flagged declarations (G44c load-bearing remainder). Two print border
// flags were redundant: the equal-specificity base borders lose to the
// later print rules, and the dark twins only set border-color, so the
// none style stands in both themes. 19 stay, all load-bearing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const print = css.slice(css.indexOf('@media print'));

test('G13dc: census pinned at 19 after the two border flags drop', () => {
  assert.equal((css.match(/!important/g) || []).length, 19);
});

test('G13dc: briefing card print border stands without a flag', () => {
  assert.match(print, /\.briefing-modal-card \{\s*border: none;/);
  // Background flag stays: the dark card twin would win it.
  assert.match(print, /\.briefing-modal-card \{[^}]*background: transparent !important;/);
});

test('G13dc: slip wrapper print border stands without a flag', () => {
  assert.match(print, /\.briefing-slip-wrapper \{[^}]*border: none;[^}]*padding: 0;/);
  assert.match(print, /\.briefing-slip-wrapper \{[^}]*background: transparent !important;/);
});

test('G13dc: dark twins only recolour borders, never restyle them', () => {
  assert.match(css, /\[data-theme="dark"\] \.dashboard-modal-card \{[^}]*border-color: var\(--dk-line\);/);
  assert.match(css, /\[data-theme="dark"\] \.briefing-slip-wrapper \{[^}]*border-color: var\(--dk-line\);/);
  assert.doesNotMatch(css, /\[data-theme="dark"\] \.(dashboard-modal-card|briefing-slip-wrapper) \{[^}]*border(-style|-width)?:/);
});

test('G13dc: remaining print flags stay load-bearing', () => {
  assert.equal((print.match(/display: none !important;/g) || []).length, 3);
  assert.match(print, /\.briefing-slip \{[^}]*border: var\(--border-width\) solid rgb\(24 46 42\) !important;[^}]*background: var\(--surface\) !important;[^}]*color: black !important;/);
});
