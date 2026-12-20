// CSS Phase 4 G13y6 — components border8 (components.css
// only). Census at base: 108 literal 1px border sites, 144
// riding var(--border-width) (G13w6 + G13w9 + G13x3 +
// G13x6 + G13y1 + G13y5), 15 accent token sites (G13w1).
// This section slice rides the next 24 literal solid sites
// (file order, power-history through
// collection-forecast-card) onto var(--border-width),
// exactly 1px, defined once in tokens.css and never
// redefined for dark, at identical values. Remaining 84
// literal sites (incl. the dashed welcome-slip divider,
// which precedes this section) and the single 3px
// qr-scanner frame stay literal for their own later
// slices. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('components.css'));
const tokens = strip(read('tokens.css'));
const lit = (v) => (css.match(new RegExp(
  'border(?:-(?:top|right|bottom|left))?(?:-width)?\\s*:\\s*'
  + v.replace('.', '\\.') + '\\b', 'g')) || []).length;

test('G13y6-1: census — literal 108 to 84, token sites 144 to 168', () => {
  // G13y8 rode the next 24 literal sites onto the token, so
  // the live census is now 0 literal / 252 token sites.
  // G13z5 rode the next 24 literal sites (incl. the dashed
  // welcome-slip divider) onto the token: 0 literal / 252.
  // G13z9 rode the final 12 literal sites onto the token,
  // closing the lane: 0 literal / 252 token sites.
  assert.equal(lit('1px'), 0);
  assert.equal((css.match(/var\(--border-width\)/g) || []).length, 266) // slot2-css-0053 report/modal/small-action borders +3 // +1 slot2-css-1750 more-menu search border (2026-12-20) // +1 slot2-css-1346 billing audit select border (2026-12-20) // +2 slot2-css-next escalation/data-table borders (2026-12-20) // +1 upstream delete border (2026-12-18) // +2 bug-log badge borders (2026-12-18); // Slot5 re-pin: due-list chips add one token site (2026-12-17), item26 adds two (2026-12-18). + item29 overheads input border (2026-12-18).
  // G13z2: the qr frame rides --border-width-3, so no
  // literal 3px border remains in this sheet.
  assert.equal(lit('3px'), 0);
});

test('G13y6-2: base token defined once at exactly 1px', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13y6-3: converted section sites ride the token', () => {
  for (const sel of [
    '.power-history {', '.supplier-khata-card {',
    '.tool-custody-card {', '.qr-scan-topbar-btn {',
    '.qr-scanner-viewport {', '.receipt-verify-result {',
    '.qr-scanner-group-prompt {', '.lineman-card {',
    '.register-row {', '.ds-stat {',
    '.morning-briefing-card {', '.morning-briefing-copy-btn {',
    '.morning-pill {', '.uptime-month-label select {',
    '.uptime-stat {', '.uptime-inherited-toggle {',
    '.uptime-period {', '.fleet-uptime-item + .fleet-uptime-item {',
    '.qc-remainder-waada {', '.qc-remwaada-chip {',
    '.qc-shop-chip {', '.bci-text {',
    '.bci-row {', '.collection-forecast-card {',
  ]) {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, sel);
    const body = css.slice(i, css.indexOf('}', i));
    assert.ok(/border(?:-top|-bottom)?: var\(--border-width\) solid/.test(body), sel);
  }
  // G13z5 re-pin: the dashed welcome-slip divider now
  // rides the exact-width token too.
  assert.ok(css.includes('border-top: var(--border-width) dashed var(--line)'));
});

test('G13y6-4: accent token census unmoved', () => {
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13y6-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
