// G13p0: border width rides var(--border-width) (exactly 1px);
// exact-rule spelling updated, intent preserved.
// CSS Phase 4 G13l9 — dashboard important audit 1. Census at base: 19
// flagged declarations, and the audit verdict is that every one is
// load-bearing, so this slice demotes none and pins the reasons:
// - dark chart text fill: the higher-specificity fill-inherit
//   exceptions for accent fills must keep losing to it;
// - four text-colour utilities: later equal-specificity component
//   rules set their own colour (G44c);
// - three print display guards: inline section display set by the
//   router must keep losing in print;
// - briefing dialog padding/margin/max-width/width: the flagged
//   phone dialog shell in styles.css sets all four;
// - briefing card/wrapper/slip print background, slip border and
//   colour: the dark twins (0,2,0) would win them in dark print;
// - worklist eyebrow size: beats the element's inline font-size;
// - worklist title size: beats the flagged phone modal-header rule
//   in styles.css.
// The dashboard important lane is closed until a competing rule goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const print = css.slice(css.indexOf('@media print'));

test('G13l9: census stays pinned at the load-bearing 19', () => {
  assert.equal((css.match(/!important/g) || []).length, 19);
});

test('G13l9: chart fill and text utilities keep their flags', () => {
  assert.match(css, /\[data-theme="dark"\] \.chart-svg text \{\s*fill: var\(--dk-muted\) !important;/);
  for (const name of ['success', 'warning', 'danger', 'muted']) {
    assert.match(css, new RegExp(`\\.text-${name} \\{ color: var\\(--[\\w-]+\\) !important; \\}`));
  }
});

test('G13l9: print display guards keep their flags', () => {
  assert.equal((print.match(/display: none !important;/g) || []).length, 3);
});

test('G13l9: briefing print sizing and ink keep their flags', () => {
  assert.match(print, /dialog#dashboardBriefingModal \{[^}]*padding: 0 !important;[^}]*margin: 0 !important;[^}]*max-width: 100% !important;[^}]*width: 100% !important;/);
  assert.match(print, /\.briefing-modal-card \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip-wrapper \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip \{[^}]*border: var\(--border-width\) solid rgb\(24 46 42\) !important;[^}]*background: var\(--surface\) !important;[^}]*color: black !important;/);
});

test('G13l9: worklist header sizes keep their flags', () => {
  assert.match(css, /#workListModal \.worklist-modal-header \.eyebrow \{\s*font-size: var\(--text-2xs\) !important;/);
  assert.match(css, /#workListModal \.worklist-modal-header h2 \{\s*font-size: var\(--text-px-15-5\) !important;/); // G13s2 exact token, flag kept
});
