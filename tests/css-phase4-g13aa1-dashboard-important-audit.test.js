// CSS Phase 4 G13aa1 — dashboard important close audit. Census at
// fresh main: nineteen flagged declarations, re-audited one by one;
// every competing rule that makes a flag load-bearing still exists,
// so this slice demotes none, records the verdict in dashboard.css,
// and pins both sides — the flags here and the competitors in
// styles.css / index.html whose removal would reopen the lane.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const styles = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const html = read('index.html');
const printStart = css.indexOf('@media print');
let depth = 0; let printEnd = printStart;
for (let i = css.indexOf('{', printStart); i < css.length; i += 1) {
  if (css[i] === '{') depth += 1;
  if (css[i] === '}') { depth -= 1; if (depth === 0) { printEnd = i; break; } }
}
const print = css.slice(printStart, printEnd);

test('G13aa1: census stays at the load-bearing nineteen, fully categorised', () => {
  assert.equal((css.match(/!important/g) || []).length, 19);
  // 1 chart fill + 4 text utilities + 3 print display guards +
  // 4 briefing sizing + 5 briefing ink + 2 worklist sizes = 19.
  assert.equal((print.match(/!important/g) || []).length, 12);
});

test('G13aa1: chart fill and text utilities keep flags, exceptions stay', () => {
  assert.match(css, /\[data-theme="dark"\] \.chart-svg text \{\s*fill: var\(--dk-muted\) !important;/);
  // The higher-specificity fill-inherit accent exceptions the flag beats.
  assert.match(css, /\.chart-svg text\[fill="var\(--color-emerald\)"\][^{]*\{\s*fill: inherit;/);
  for (const name of ['success', 'warning', 'danger', 'muted']) {
    assert.match(css, new RegExp(`\\.text-${name} \\{ color: var\\(--[\\w-]+\\) !important; \\}`));
  }
});

test('G13aa1: print guards and briefing ink keep flags, dark twins stay', () => {
  assert.equal((print.match(/display: none !important;/g) || []).length, 3);
  assert.match(print, /dialog#dashboardBriefingModal \{[^}]*padding: 0 !important;[^}]*margin: 0 !important;[^}]*max-width: 100% !important;[^}]*width: 100% !important;/);
  assert.match(print, /\.briefing-modal-card \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip-wrapper \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip \{[^}]*border: var\(--border-width\) solid rgb\(24 46 42\) !important;[^}]*background: var\(--surface\) !important;[^}]*color: black !important;/);
  // Dark twins the ink flags beat in dark print.
  assert.match(css, /\[data-theme="dark"\] \.briefing-slip-wrapper \{[^}]*background: var\(--dk-bg\);/);
  assert.match(css, /\[data-theme="dark"\] \.briefing-slip \{[^}]*background: var\(--dk-surface\);[^}]*color: var\(--surface-soft\);/);
  assert.match(html, /class="dashboard-modal-card briefing-modal-card"/);
});

test('G13aa1: styles.css competitors still force the sizing and title flags', () => {
  // Flagged phone dialog shell the briefing print sizing beats.
  assert.match(styles, /dialog\.dashboard-modal,[^{]*\{\s*width: calc\(100vw - 16px\) !important;\s*max-width: min\(560px, calc\(100vw - 16px\)\) !important;/);
  // Flagged billing-modal-header title size the worklist title beats.
  assert.match(styles, /\.billing-modal-header h2 \{[^}]*font-size: clamp\(16px, 4\.5vw, 19px\) !important;/);
  assert.match(html, /class="billing-modal-header worklist-modal-header"/);
});

test('G13aa1: worklist sizes keep flags, eyebrow inline size stays', () => {
  assert.match(css, /#workListModal \.worklist-modal-header \.eyebrow \{\s*font-size: var\(--text-2xs\) !important;/);
  assert.match(css, /#workListModal \.worklist-modal-header h2 \{\s*font-size: var\(--text-px-15-5\) !important;/);
  // Inline font-size on the eyebrow element: only a flagged rule beats it.
  assert.match(html, /class="eyebrow" style="[^"]*font-size: 11px;/);
});
