// CSS Phase 4 G42d8 — styles important tail 36. Census at base:
// 191 flagged declarations (comments excluded). Twelve flags
// demote, no visual change:
// - WhatsApp button (5): class tripled (0,3,0), beating the
//   primary/secondary base rules (0,1,0) and their hovers
//   (0,2,0) in light mode. Dark mode is untouched: the flagged
//   dark-contrast WhatsApp rule still governs dark exactly as
//   before (it beat the flagged light rule on sheet order).
// - Health category pills (6): class tripled (0,3,0), beating
//   the score-band rules (0,2,0) and the later generic
//   .health-risk/.health-critical rules (0,1,0), so the colour
//   still follows the word. No inline pill style anywhere.
// - Tube-shaving dark table border (1): the dark ID selector
//   (1,1,1) already beats generic table borders. The colour in
//   the same rule stays flagged: the giant dark label rule
//   colours th with a flag, so a demoted colour would lose.
// Kept load-bearing, disclosed: inline-style beaters (P&L/MoM
// toggle actives, daily-closing boxes/count/clear/toolbar,
// tube-shaving inline blocks + alert box, analytics collapsed
// guard), button floor + defeaters, focus baseline + expense/QC
// focus, print display guards + modal sizing, cert/ID-arm print
// width pairs, QC heading guards, dark sort-header colour, dark
// form-control block, reduced motion, body font, invalid
// borders, thermal/lang fonts, QC txnid borders. 179 stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('G42d8: census drops from 191 to 179', () => {
  assert.equal((css.match(/!important/g) || []).length, 185) // top-defaulters mobile fix: +6 scoped modal overrides;
});

test('G42d8: whatsapp button tripled class demotes', () => {
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button \{\s*background: var\(--color-whatsapp\);\s*color: var\(--color-neutral-0\);\s*border-color: var\(--color-whatsapp\);/);
  assert.match(css, /\.whatsapp-button\.whatsapp-button\.whatsapp-button:hover \{\s*background: #0b6e39;\s*border-color: #0b6e39;\s*\}/);
});

test('G42d8: health category pills tripled class demote', () => {
  assert.match(css, /\.customer-card-health-pill\.customer-card-health-pill\.health-risk \{ background: var\(--qc-amber-soft-bg\); color: var\(--ds-warning\); border: 1px solid var\(--ds-warning-border\); \}/); // G14f8 pair ride
  assert.match(css, /\.customer-card-health-pill\.customer-card-health-pill\.health-critical \{ background: var\(--color-health-critical-bg\); color: var\(--color-health-critical-ink\); border: 1px solid var\(--color-danger-border-soft\); \}/); // G14k4 health-critical ride, same colours
});

test('G42d8: tube dark table border demotes, colour stays', () => {
  assert.match(css, /\[data-theme="dark"\] #mobileTubeShavingModal td,\s*\[data-theme="dark"\] #mobileTubeShavingModal th \{\s*border-color: var\(--border\);\s*color: var\(--color-slate-600\) !important;\s*\}/);
});

test('G42d8: load-bearing families stay flagged', () => {
  assert.match(css, /button:not\(\[hidden\]\) \{ min-height: 44px !important; \}/);
  assert.match(css, /\.pnl-window-toggle button\.active \{[^}]*!important/);
  assert.match(css, /#shaveOutAlertBox \{[^}]*!important/);
});
