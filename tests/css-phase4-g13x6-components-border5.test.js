// CSS Phase 4 G13x6 — components border5 (components.css
// only). Census at base: 180 literal 1px border shorthand
// sites, 72 riding var(--border-width) (G13w6 + G13w9 +
// G13x3), 15 accent token sites (G13w1). This section slice
// rides the next 24 literal sites (file order,
// field-mode-receipt through branch-guard-delta) onto
// var(--border-width), exactly 1px, defined once in
// tokens.css and never redefined for dark, at identical
// values. Remaining 156 literal sites and the single 3px
// qr-scanner frame stay literal for their own later slices.
// No new hex/token, no visual change.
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

test('G13x6-1: census — literal 180 to 156, token sites 72 to 96', () => {
  // G13y1, G13y5, G13y6 and G13y8 each rode the next 24
  // literal sites onto it: live census 0 literal / 252 token.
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

test('G13x6-2: base token defined once at exactly 1px', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13x6-3: converted section sites ride the token', () => {
  for (const sel of [
    '.field-mode-receipt {', '.monthly-report-stat-card {',
    '.monthly-report-table th, .monthly-report-table td {',
    '.monthly-report-summary-text {', '.post-repair-checkin-card {',
    '.monthly-report-table tr {', '.roznamcha-note-toggle {',
    '.roznamcha-note-body {', '.ticket-card {',
    '.ticket-priority-urgent {',
    '.ticket-resolve-form {', '.inventory-stock-card, .inventory-log-card {',
    '.field-bag-card {', '.fiber-drum-card {', '.outage-impact-card {',
    '.storm-inspection-card {', '.daisy-node {', '.daisy-chip {',
    '.saad-visits-summary-cards p {',
    '.saad-visits-day-card, .saad-visits-card {',
    '.backup-health-badge {', '.branch-guard-delta {',
  ]) {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, sel);
    const body = css.slice(i, css.indexOf('}', i));
    assert.ok(/border(?:-top|-bottom)?: var\(--border-width\) solid/.test(body), sel);
  }
  // sla-badge also appears in the grouped ds-status rule at
  // the top of the file; its local border rule rides it too.
  assert.ok(css.includes(
    '.sla-badge { border: var(--border-width) solid var(--ds-warning-border); }'));
  // The media-scoped table cell divider rides it too.
  assert.ok(css.includes(
    '.monthly-report-table td { border: 0; border-bottom: var(--border-width) solid var(--line);'));
});

test('G13x6-4: accent token census unmoved', () => {
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13x6-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
