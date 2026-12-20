// CSS Phase 4 G14i4 — nav px ride 3 (space/btn geometry).
// Three census declarations still held a literal whose
// exact name already exists in the same rule's meaning:
// the swipe indicator rises one --space-5 step, the
// pull-to-refresh bar hides by exactly its own
// --btn-min-h-lg height, and the route footer menu
// button's flex basis is its own --btn-min-h width.
// Each token is defined once in :root and never
// redefined for dark or print. Census 222 -> 219 at this slice; the same PR then
// names the tracking/radius/grid steps (G14i5) to 198.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14i4: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--space-5: 20px;', '--btn-min-h: 44px;',
    '--btn-min-h-lg: 48px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14i4: the three sites ride their exact token', () => {
  assert.equal(count(/transform: translateX\(-50%\) translateY\(var\(--space-5\)\) scale\(0\.9\);/g), 1);
  assert.equal(count(/margin-top: calc\(-1 \* var\(--btn-min-h-lg\)\);/g), 1);
  assert.equal(count(/flex: 0 0 var\(--btn-min-h\);/g), 1);
  assert.equal(count(/translateY\(20px\)/g), 0);
  assert.equal(count(/margin-top: -48px;/g), 0);
  assert.equal(count(/flex: 0 0 44px;/g), 0);
});

test('G14i4: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides; // G14i5 naming in same PR
  assert.equal(px.filter(([p]) => p === 'transform').length, 0);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */); // G14i5 naming in same PR
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
