// CSS Phase 4 G13w9 — components border3 (components.css
// only). Census at base: 228 literal 1px border shorthand
// sites, 24 riding var(--border-width) (G13w6), 15 accent
// token sites (G13w1). This section slice rides the next 24
// literal sites (file order, occupancy-risk-warning through
// signal-history-row) onto var(--border-width), exactly 1px,
// defined once in tokens.css and never redefined for dark,
// at identical values. Remaining 204 literal sites and the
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

test('G13w9-1: census — literal 228 to 204, token sites 24 to 48', () => {
  // G13x3 rode the next 24 literal sites onto the token, so
  // the live census is now 0 literal / 252 token sites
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

test('G13w9-2: base token defined once at exactly 1px', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13w9-3: converted section sites ride the token', () => {
  for (const s of [
    '.occupancy-risk-warning { background: var(--amber-bg); border: var(--border-width) solid var(--line);',
    '.complaint-upchain-banner { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.complaint-bulk-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); background: var(--surface); border: var(--border-width) solid var(--line);',
    '.root-cause-banner { background: var(--amber-bg); border: var(--border-width) solid var(--line);',
    '.downtime-cause-card, .downtime-customer-card { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.contrib-warn { margin: var(--space-2) 0; font-size: 13px; color: var(--amber); background: var(--amber-bg); border: var(--border-width) solid var(--line);',
    '.contrib-field input { width: 100%; min-width: 0; padding: var(--space-2); border: var(--border-width) solid var(--line);',
    '.upstream-sla-total-card { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.pon-cap-row { border: var(--border-width) solid var(--line);',
    '.jc-swatch { width: 20px; height: 20px; border-radius: var(--radius-6); border: var(--border-width) solid var(--line);', // G14c9: exact 6px token ride
    '.splitter-port { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.polish-mismatch-badge { align-self: flex-start; background: var(--amber-bg); color: var(--amber); border: var(--border-width) solid var(--amber);',
    '.splitter-weak-card { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.optical-budget-result { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.dfib-core { background: var(--surface); border: var(--border-width) solid var(--line);',
    '.signal-history-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-2-5); background: var(--surface); border: var(--border-width) solid var(--line);',
  ]) assert.ok(css.includes(s), s);
});

test('G13w9-4: accent token census unmoved', () => {
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13w9-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
