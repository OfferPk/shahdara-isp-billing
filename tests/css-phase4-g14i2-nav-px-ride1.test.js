// CSS Phase 4 G14i2 — nav px ride 1 (tail reopen). The
// 244-decl census left by G14i1 still held sites whose
// exact value already has a name: tracking steps
// (0.5 x7, -0.3, -0.2), geometry steps (220 min-width
// x2 + flex basis, 380/180 max-height) and small space
// steps in transforms and the badge baseline. Each
// token is defined once in :root and never redefined
// for dark or print, so no value can move in either
// theme. Unnamed steps (0.2/0.3/0.4/0.8 tracking,
// 34/36/38/40 control sizes, 140/180/260 grid tracks)
// stay literal for their naming slices; no token is
// borrowed across meaning.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14i2: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--tracking-0-5: 0.5px;',
    '--tracking-neg-0-3: -0.3px;', '--tracking-neg-0-2: -0.2px;',
    '--geom-180: 180px;', '--geom-220: 220px;',
    '--geom-380: 380px;', '--space-0-25: 1px;',
    '--space-0-5: 2px;', '--space-1: 4px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14i2: tracking sites ride their tracking token', () => {
  assert.equal(count(/letter-spacing: var\(--tracking-0-5\);/g), 7);
  assert.equal(count(/letter-spacing: var\(--tracking-neg-0-3\);/g), 1);
  assert.equal(count(/letter-spacing: var\(--tracking-neg-0-2\);/g), 1);
  assert.equal(count(/letter-spacing: 0\.5px;/g), 0);
  assert.equal(count(/letter-spacing: -0\.[23]px;/g), 0);
  // G14i5 re-pin: unnamed tracking steps named and ridden.
  assert.equal(count(/letter-spacing: 0\.[2348]px;/g), 0);
  assert.equal(count(/letter-spacing: var\(--tracking-0-3\);/g), 3);
  assert.equal(count(/letter-spacing: var\(--tracking-0-8\);/g), 2);
  assert.equal(count(/letter-spacing: var\(--tracking-0-2\);/g), 2);
  assert.equal(count(/letter-spacing: var\(--tracking-0-4\);/g), 1);
});

test('G14i2: geometry sites ride their geom token', () => {
  assert.equal(count(/min-width: var\(--geom-220\);/g), 2);
  assert.equal(count(/flex: 2 1 var\(--geom-220\);/g), 1);
  assert.equal(count(/max-height: var\(--geom-380\);/g), 1);
  assert.equal(count(/max-height: var\(--geom-180\);/g), 2);
  assert.equal(count(/min-width: 220px;/g), 0);
  assert.equal(count(/max-height: (180|380)px;/g), 0);
});

test('G14i2: transform and baseline steps ride space tokens', () => {
  assert.equal(count(/transform: translateY\(calc\(-1 \* var\(--space-0-5\)\)\);/g), 1);
  assert.equal(count(/transform: translateY\(var\(--space-1\)\);/g), 1);
  assert.equal(count(/transform: translateX\(calc\(-1 \* var\(--space-1\)\)\);/g), 2);
  assert.equal(count(/transform: translateY\(calc\(-1 \* var\(--space-0-25\)\)\);/g), 2);
  assert.equal(count(/vertical-align: calc\(-1 \* var\(--space-0-5\)\);/g), 1);
  assert.equal(count(/transform: translate[XY]\(-?[124]px\);/g), 0);
});

test('G14i2: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides;
  assert.equal(px.filter(([p]) => p === 'letter-spacing').length, 0); // G14i5
  assert.equal(px.filter(([p]) => p === 'transform').length, 0); // G14i4
  assert.equal(px.filter(([p]) => p === 'vertical-align').length, 0);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */;
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
