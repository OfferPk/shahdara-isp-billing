// G13dc re-pin: census 21 -> 19, print border flags dropped.
// G49b re-pin: dashboard spacing in space-token form (value-identical).
// CSS Phase 4 G44c — dashboard important-flag tail. Census at base:
// 43 flagged declarations in dashboard.css. 22 were redundant (author
// CSS beats SVG presentation attributes; scoped [hidden] specificity
// plus the nav.css bare guard; dashboard.css loads after styles.css
// for the phone search compaction; print rules that win on the ID
// selector or later position). 21 stay load-bearing, documented below.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const nav = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G44c: census pinned at the load-bearing remainder', () => {
  assert.equal((css.match(/!important/g) || []).length, 19);
});

test('G44c: chart strokes and hidden guards stand without flags', () => {
  assert.match(css, /\[data-theme="dark"\] \.chart-svg line \{\s*stroke: var\(--line\);\s*\}/);
  assert.match(css, /\[data-theme="dark"\] \.chart-svg circle\[stroke="var\(--line\)"\] \{\s*stroke: var\(--line\);\s*\}/);
  assert.match(css, /\.dashboard-chart-card\[hidden\] \{\s*display: none;\s*\}/);
  assert.match(css, /\.chart-summary-row\[hidden\] \{\s*display: none;\s*\}/);
  assert.match(css, /#dataSafetyBanner\[hidden\] \{\s*display: none;\s*\}/);
  // The bare guard behind them still stands in nav.css.
  assert.match(nav, /\[hidden\],[\s\S]*?display: none !important;/);
});

test('G44c: load-bearing flags kept (chart text, text utilities, worklist)', () => {
  // Chart text flag also overrides the fill-inherit exceptions.
  assert.match(css, /\[data-theme="dark"\] \.chart-svg text \{\s*fill: var\(--dk-muted\) !important;/);
  for (const cls of ['text-success', 'text-warning', 'text-danger', 'text-muted']) {
    assert.match(css, new RegExp('\\.' + cls + ' \\{ color: var\\(--[a-z-]+\\) !important; \\}'), cls);
  }
  // Eyebrow font beats its inline style; h2 beats the phone shell rule.
  assert.match(css, /#workListModal \.worklist-modal-header \.eyebrow \{\s*font-size: var\(--text-2xs\) !important;/);
  assert.match(css, /#workListModal \.worklist-modal-header h2 \{\s*font-size: var\(--text-px-15-5\) !important;/); // G13s2 exact token, flag kept
  assert.match(css, /#workListModal \.worklist-modal-header \.eyebrow \{[^}]*margin-bottom: var\(--space-0-5\);/); // G13dg: 2px half-step token
});

test('G44c: phone search compaction wins on load order, no flags', () => {
  assert.match(css, /\.global-search-region \{\s*margin-bottom: var\(--space-0-5\);\s*\}/); // G13dg
  assert.match(css, /\.global-search-main \{\s*padding: var\(--space-2-5\) var\(--space-3\);\s*\}/);
  assert.match(css, /\.global-search-help \{\s*display: none;\s*\}/);
  assert.match(css, /\.dashboard-heading \{\s*margin-bottom: var\(--space-0-5\);\s*\}/); // G13dg
});

test('G44c: print flags only where flagged or dark-twin rules compete', () => {
  const print = css.slice(css.indexOf('@media print'));
  // Blanket, isolation and hide list stay flagged (later-sheet
  // display rules, incl. the flagged desktop drawer, compete).
  assert.equal((print.match(/display: none !important;/g) || []).length, 3);
  // Phone dialog shell competition keeps these four flagged.
  for (const decl of ['padding: 0 !important;', 'margin: 0 !important;',
    'max-width: 100% !important;', 'width: 100% !important;']) {
    assert.ok(print.includes(decl), decl);
  }
  assert.match(print, /dialog#dashboardBriefingModal \{[^}]*display: block;[^}]*position: static;[^}]*background: transparent;/);
  // Dark twins keep card/wrapper/slip backgrounds and slip border/text.
  assert.match(print, /\.briefing-modal-card \{[^}]*background: transparent !important;/);
  assert.match(print, /\.briefing-slip-wrapper \{[^}]*background: transparent !important;[^}]*border: none;[^}]*padding: 0;/);
  // G13k6: print slip shadow rides elevation-0 (exactly none).
  // G14h8: slip width rides --geom-480 (exact 480px).
  assert.match(print, /\.briefing-slip \{[^}]*box-shadow: var\(--elevation-0\);[^}]*max-width: var\(--geom-480\);[^}]*background: var\(--surface\) !important;/);
});
