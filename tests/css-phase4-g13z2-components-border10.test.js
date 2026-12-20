// CSS Phase 4 G13z2 — components border10 (components.css
// only). Census at base: 60 literal 1px border sites, 192
// riding var(--border-width), 15 accent token sites, and
// the single 3px qr-scanner frame. This slice rides the
// next 24 literal solid sites (file order, vel-row through
// field-dispatch-send) onto var(--border-width), exactly
// 1px, and the qr frame onto var(--border-width-3),
// exactly 3px (named by G13z0); both tokens are defined
// once in tokens.css and never redefined for dark, so
// every computed width is identical. Remaining 36 literal
// sites (incl. the dashed welcome-slip divider) stay for
// their own later slices. No new hex/token, no visual
// change.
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

test('G13z2-1: census — literal 60 to 36, token sites 192 to 216', () => {
  // G13z5 rode the next 24 literal sites (incl. the dashed
  // welcome-slip divider) onto the token: 0 literal / 252.
  // G13z9 rode the final 12 literal sites onto the token,
  // closing the lane: 0 literal / 252 token sites.
  assert.equal(lit('1px'), 0);
  assert.equal((css.match(/var\(--border-width\)/g) || []).length, 266) // slot2-css-0053 report/modal/small-action borders +3 // +1 slot2-css-1750 more-menu search border (2026-12-20) // +1 slot2-css-1346 billing audit select border (2026-12-20) // +2 slot2-css-next escalation/data-table borders (2026-12-20) // +1 upstream delete border (2026-12-18) // +2 bug-log badge borders (2026-12-18); // Slot5 re-pin: due-list chips add one token site (2026-12-17), item26 adds two (2026-12-18). + item29 overheads input border (2026-12-18).
  assert.equal(lit('3px'), 0);
  assert.equal((css.match(/var\(--border-width-3\)/g) || []).length, 11); // G14c4 re-pin: ten focus outlines rode it too
});

test('G13z2-2: width tokens defined once at exact values', () => {
  for (const [name, value] of [['--border-width', '1px'],
    ['--border-width-3', '3px']]) {
    const defs = [...tokens.matchAll(new RegExp(
      name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
});

test('G13z2-3: converted section sites ride the token', () => {
  for (const sel of [
    '.vel-row + .vel-row {', '.field-mode-contact-chip {',
    '.install-gate-row {', '.roster-pill-bar {',
    '.roster-pill {', '.global-search-chip {',
    '.global-search-chip-remove {', '.expense-budget-row {',
    '.expense-budget-editor-input {', '.expense-budget-alerts {',
    '.letterhead-input {', '.pole-registry-card {',
    '.pole-registry-assets li {', '.credit-transfer-row {',
    '.system-health-card {', '\n.speed-entry-row {',
    '.speed-entry-pick {', '.receipt-footer-form textarea {',
    '.bulk-tariff-select, .bulk-tariff-input {',
    '.bulk-tariff-row {', '.field-dispatch-card {',
    '.field-dispatch-total {', '.field-dispatch-zone {',
    '.field-dispatch-send {',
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

test('G13z2-4: qr frame rides the 3px token, accents unmoved', () => {
  const i = css.indexOf('.qr-scanner-frame {');
  assert.ok(i >= 0);
  const body = css.slice(i, css.indexOf('}', i));
  assert.ok(body.includes('border: var(--border-width-3) solid'));
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal(lit('1.5px'), 0);
  assert.equal(lit('2px'), 0);
  assert.equal(lit('4px'), 0);
});

test('G13z2-5: hex zero, important and clip census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
