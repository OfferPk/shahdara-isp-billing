// CSS Phase 4 G14i6 — nav control sizes naming slice.
// The 198-decl census left by G14i5 still held the
// control sizes below the 44px tap floor (34/36/38/40)
// with no name: fifty-two width/height/min-width/
// min-height declarations. Each step now has an
// exact-meaning token (--control-*), defined once in
// :root and never redefined for dark or print, so every
// consumer rides at the identical rendered value. No
// token is borrowed across meaning: the 38px search
// padding and the 40px shadow blur share a value only
// and stay literal for their own slices. Census
// 198 -> 146 in this slice, toward the ~119 pinned
// tail (the shadow repeats are the next family).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14i6: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--control-34: 34px;', '--control-36: 36px;',
    '--control-38: 38px;', '--control-40: 40px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14i6: control sizes ride their control token', () => {
  assert.equal(count(/var\(--control-34\)/g), 12);
  assert.equal(count(/var\(--control-36\)/g), 22);
  assert.equal(count(/var\(--control-38\)/g), 11);
  assert.equal(count(/var\(--control-40\)/g), 7);
  assert.equal(count(/(?<![\w-])(width|height|min-width|min-height): (34|36|38|40)px/g), 0);
  // Cross-meaning fences: padding and shadow blur stay literal.
  assert.equal(count(/padding-left: 38px;/g), 1);
  assert.equal(count(/box-shadow: var\(--nav-shadow-20-40-black15\)/g), 2); // G14i7 shadow ride
});

test('G14i6: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */); // G14i8: 9 modal-width rides
  assert.equal(px.filter(([p]) => p === 'min-height').length, 0);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */);
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
