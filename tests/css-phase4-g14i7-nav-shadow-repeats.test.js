// CSS Phase 4 G14i7 — nav shadow repeats naming slice.
// The 146-decl census left by G14i6 still held fifty-eight
// literal shadow declarations; twenty-nine of them repeat
// five exact values. Each repeated value now has an
// exact-meaning token (--nav-shadow-*), defined once in
// :root and never redefined for dark or print, so every
// consumer rides at the identical rendered value. The
// twenty-nine one-off shadows stay literal for their own
// slices. Census 146 -> 117 in this slice, past the ~119
// pinned tail (the modal and max-width tail is next).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

const RIDES = [
  ['--nav-shadow-4-12-black15',
    '0 4px 12px color-mix(in srgb, black 15%, transparent)', 14],
  ['--nav-shadow-25-50-black25',
    '0 25px 50px -12px color-mix(in srgb, black 25%, transparent)', 9],
  ['--nav-shadow-24-60-ink28',
    '0 24px 60px color-mix(in srgb, rgb(14 30 24) 28%, transparent)', 2],
  ['--nav-shadow-4-12-black40',
    '0 4px 12px color-mix(in srgb, black 40%, transparent)', 2],
  ['--nav-shadow-20-40-black15',
    '0 20px 40px color-mix(in srgb, black 15%, transparent)', 2],
];

test('G14i7: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of RIDES) {
    const def = `${name}: ${value};`;
    assert.equal(tokens.split(def).length - 1, 1, def);
  }
});

test('G14i7: shadow repeats ride their shadow token', () => {
  for (const [name, value, sites] of RIDES) {
    assert.equal(count(new RegExp(
      `box-shadow: var\\(${name}\\)`, 'g')), sites, name);
    assert.equal(css.split(`box-shadow: ${value};`).length - 1, 0, name);
  }
});

test('G14i7: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */); // G14i8: 9 modal-width rides
  assert.equal(px.filter(([p]) => p === 'box-shadow').length, 29);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */);
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
