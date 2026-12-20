// CSS Phase 4 G14i5 — nav unnamed steps naming slice.
// The 222-decl census left by G14i2 still held steps
// with no name: letter-spacing fractions (0.2/0.3/0.4/
// 0.8), sheet/card radii (20/30) and grid track
// minimums (140/180/260). Each now has an exact-meaning
// token on the established pattern (--tracking-*,
// --radius-*, --grid-min-*), defined once in :root and
// never redefined for dark or print, so every consumer
// rides at the identical rendered value. No token is
// borrowed across meaning: the 38px search padding,
// 9999px pill and control sizes (34/36/38/40) stay
// literal for their own slices. Census 219 -> 198 in
// this slice (222 -> 198 with the G14i4 ride).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14i5: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--tracking-0-2: 0.2px;', '--tracking-0-3: 0.3px;',
    '--tracking-0-4: 0.4px;', '--tracking-0-8: 0.8px;',
    '--radius-20: 20px;', '--radius-30: 30px;',
    '--grid-min-140: 140px;', '--grid-min-180: 180px;',
    '--grid-min-260: 260px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14i5: tracking fractions ride their tracking token', () => {
  assert.equal(count(/letter-spacing: var\(--tracking-0-2\);/g), 2);
  assert.equal(count(/letter-spacing: var\(--tracking-0-3\);/g), 3);
  assert.equal(count(/letter-spacing: var\(--tracking-0-4\);/g), 1);
  assert.equal(count(/letter-spacing: var\(--tracking-0-8\);/g), 2);
  assert.equal(count(/letter-spacing: 0\.[2348]px;/g), 0);
});

test('G14i5: sheet/card radii ride their radius token', () => {
  assert.equal(count(/border-radius: var\(--radius-20\);/g), 4);
  assert.equal(count(/border-radius: var\(--radius-20\) var\(--radius-20\) 0 0;/g), 2);
  assert.equal(count(/border-radius: var\(--radius-30\);/g), 1);
  assert.equal(count(/border-radius: (20|30)px/g), 0);
  // The pill step is a value change, not a ride: it stays.
  assert.equal(count(/border-radius: 9999px;/g), 1);
});

test('G14i5: grid tracks ride their grid-min token', () => {
  assert.equal(count(/minmax\(var\(--grid-min-140\), 1fr\)/g), 1);
  assert.equal(count(/minmax\(var\(--grid-min-180\), 1fr\)/g), 4);
  assert.equal(count(/minmax\(var\(--grid-min-260\), 1fr\)/g), 1);
  assert.equal(count(/minmax\((140|180|260)px, 1fr\)/g), 0);
  assert.equal(count(/var\(--grid-min-170\)/g), 0);
  assert.equal(count(/var\(--bp-/g), 0);
});

test('G14i5: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides;
  assert.equal(px.filter(([p]) => p === 'letter-spacing').length, 0);
  assert.equal(px.filter(([p]) => p === 'grid-template-columns').length, 0);
  assert.equal(px.filter(([p]) => p === 'border-radius').length, 1);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */);
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
