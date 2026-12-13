// CSS Phase 4 G47b — components breakpoint + container tail,
// components.css lane. Census at base: every width already sat on
// the de-facto set except a narrow field-mode step and the lineman
// two-column step; every scroll container already contained its
// overscroll (the earlier components list sweep). The narrow block
// was dead — the later phone block gives the same field-mode
// padding at every width it covered — so it is deleted, the
// lineman step joins the de-facto set, and the remaining long-list
// cards skip offscreen rendering with probe-measured intrinsic
// sizes. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('G47b: every components width sits on the de-facto breakpoint set', () => {
  const allowed = new Set([380, 480, 620, 640, 700, 900, 1150]);
  const css = strip(read('components.css'));
  for (const m of css.matchAll(/@media[^{]*?(\d+)px/g)) {
    assert.ok(allowed.has(Number(m[1])), `components.css: off-set width ${m[1]}`);
  }
});

test('G47b: dead narrow field-mode block is gone, phone padding stays', () => {
  const css = strip(read('components.css'));
  assert.ok(!css.includes('@media (max-width: 360px)'));
  assert.ok(css.includes('.field-mode-view { padding: var(--space-3) var(--space-3) calc(var(--space-5) + env(safe-area-inset-bottom, 0px)); }'));
});

test('G47b: lineman two-column step joins the de-facto set', () => {
  const css = strip(read('components.css'));
  assert.ok(css.includes('@media (min-width: 700px) {\n  .lineman-scorecard-list { grid-template-columns: 1fr 1fr; }\n}'));
  assert.ok(!css.includes('@media (min-width: 720px)'));
});

test('G47b: remaining long-list cards skip offscreen rendering', () => {
  const css = strip(read('components.css'));
  assert.ok(css.includes('.register-row { content-visibility: auto; contain-intrinsic-size: auto 48px; }'));
  assert.ok(css.includes('.lineman-card { content-visibility: auto; contain-intrinsic-size: auto 139px; }'));
  assert.ok(css.includes('.complaint-register-card { content-visibility: auto; contain-intrinsic-size: auto 109px; }'));
  assert.ok(css.includes('.inventory-stock-card, .inventory-log-card { content-visibility: auto; contain-intrinsic-size: auto 109px; }'));
});

test('G47b: no new hex in components.css', () => {
  const css = strip(read('components.css'));
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css));
});
