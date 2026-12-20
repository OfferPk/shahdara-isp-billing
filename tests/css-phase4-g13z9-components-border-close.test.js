// CSS Phase 4 G13z9 — components border close
// (components.css only). Census at base: 12 literal 1px
// border sites, 240 riding var(--border-width), 15 accent
// token sites plus the qr frame on var(--border-width-3).
// This final slice rides the last 12 literal sites —
// shift-weekday pill, area-analytics jump select and
// toggle, the two glass buttons, photo-hisaab thumb, the
// shared fieldset base, both forced-colors CanvasText
// edges, both prefers-contrast muted edges, the
// ds-status/backup-health badge edge and the ds-list-row
// divider — onto var(--border-width), exactly 1px, defined
// once in tokens.css and never redefined for dark, so
// every computed width is identical. The lane closes at
// zero literal border widths in this sheet. No new
// hex/token, no visual change.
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

test('G13z9-1: census — literal 12 to 0, token sites 240 to 252, lane closed', () => {
  assert.equal(lit('1px'), 0);
  assert.equal((css.match(/var\(--border-width\)/g) || []).length, 266) // slot2-css-0053 report/modal/small-action borders +3 // +1 slot2-css-1750 more-menu search border (2026-12-20) // +1 slot2-css-1346 billing audit select border (2026-12-20) // +2 slot2-css-next escalation/data-table borders (2026-12-20) // +1 upstream delete border (2026-12-18) // +2 bug-log badge borders (2026-12-18); // Slot5 re-pin: due-list chips add one token site (2026-12-17), item26 payroll Remove / partner text-button add two (2026-12-18). + item29 overheads input border (2026-12-18).
  assert.equal(lit('3px'), 0);
  assert.equal((css.match(/var\(--border-width-3\)/g) || []).length, 11); // G14c4 re-pin: ten focus outlines rode it too
});

test('G13z9-2: width token defined once at exactly 1px', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13z9-3: final sites ride the token', () => {
  for (const sel of [
    '.shift-weekday-pill {', '.area-analytics-jump-select {',
    '.area-analytics-toggle {', '.btn-neon-glass {',
    '.btn-glass-secondary {', '.photo-hisaab-thumb {',
    '\nfieldset {', '.ds-status, .backup-health-badge {',
    '.ds-list-row {',
  ]) {
    const i = css.indexOf(sel);
    assert.ok(i >= 0, sel);
    const body = css.slice(i, css.indexOf('}', i));
    assert.ok(/border(?:-top|-bottom)?: var\(--border-width\) solid/.test(body), sel);
  }
  assert.equal((css.match(
    /border: var\(--border-width\) solid CanvasText;/g) || []).length, 2);
  assert.equal((css.match(
    /border: var\(--border-width\) solid var\(--muted\);/g) || []).length, 2);
});

test('G13z9-4: accent token census unmoved', () => {
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13z9-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
