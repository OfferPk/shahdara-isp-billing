// CSS Phase 4 G13w6 — components border2 (components.css
// only). Census at base: 252 literal 1px border shorthand
// sites, zero riding var(--border-width), 15 accent token
// sites (G13w1). This section slice rides the first 24
// literal sites (file order, ds-btn through the complaint
// chain banner) onto var(--border-width), exactly 1px,
// defined once in tokens.css and never redefined for dark,
// at identical values. Remaining 228 literal sites and the
// single 3px qr-scanner frame stay literal for their own
// later slices. No new hex/token, no visual change.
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

test('G13w6-1: census — literal 252 to 228, token sites 0 to 24', () => {
  // G13w9 and G13x3 each rode the next 24 literal sites onto
  // the token, so the live census is 0 literal / 252 token
  // (G13x6, G13y1, G13y5, G13y6, G13y8, G13z2, G13z5, G13z5 the next 24 each).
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

test('G13w6-2: base token defined once at exactly 1px', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13w6-3: converted section sites ride the token', () => {
  for (const s of [
    'border: var(--border-width) solid transparent;',
    '.ds-card {\n  background: var(--surface);\n  border: var(--border-width) solid var(--line);',
    'border: var(--border-width) solid var(--ds-line);',
    'border-bottom: var(--border-width) solid var(--ds-divider);',
    '.shop-settlement-card { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.shop-passbook-section { margin-top: var(--space-5); border-top: var(--border-width) solid var(--line);',
    '.shop-aging-badge { border: var(--border-width) solid var(--ds-warning-border);',
    '.commission-badge { border: var(--border-width) solid var(--line);',
    '.billing-cycle-forecast { border-top: var(--border-width) solid var(--line);',
    '.month-end-wizard-status { border: var(--border-width) solid var(--line);',
    '.complaint-status-badge { font-size: 12px; font-weight: 700; border-radius: var(--radius-pill); padding: 2px var(--space-2-5); border: var(--border-width) solid var(--line);',
    '.complaint-chain-banner { background: var(--amber-bg); border: var(--border-width) solid var(--line); border-inline-start: var(--border-width-4) solid var(--amber);',
  ]) assert.ok(css.includes(s), s);
});

test('G13w6-4: accent token census unmoved', () => {
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13w6-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
