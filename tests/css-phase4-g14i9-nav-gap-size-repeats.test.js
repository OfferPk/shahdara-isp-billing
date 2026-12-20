// CSS Phase 4 G14i9 — nav gap and small-size repeats.
// The 108-decl census left by G14i8 still held the odd
// gaps (3/5/7px, eight declarations), the status dots
// (7px square, six) and the nav icons (22px square,
// four) as literals. Each family now has an exact-
// meaning token, defined once in :root and never
// redefined for dark or print, so every consumer rides
// at the identical rendered value. The cross-meaning
// fences stay literal: same-number padding, margin,
// blur and shadow geometry is not a gap, a dot or an
// icon, and the 22px card padding is not an icon.
// Census 108 -> 90 in this slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;
const rule = (sel) => {
  const i = css.indexOf(`${sel} {`);
  assert.notEqual(i, -1, sel);
  return css.slice(i, css.indexOf('\n}', i));
};

const RIDES = [
  ['--nav-gap-3', '3px', 3],
  ['--nav-gap-5', '5px', 2],
  ['--nav-gap-7', '7px', 3],
  ['--nav-dot-7', '7px', 6],
  ['--nav-icon-22', '22px', 4],
];

test('G14i9: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of RIDES) {
    const def = `${name}: ${value};`;
    assert.equal(tokens.split(def).length - 1, 1, def);
  }
});

test('G14i9: gap and size consumers ride their token', () => {
  for (const [name, , sites] of RIDES) {
    assert.equal(count(new RegExp(`var\\(${name}\\)`, 'g')), sites, name);
  }
  assert.match(rule('.nav-drawer-list'), /gap: var\(--nav-gap-3\);/);
  assert.match(rule('.route-metric-pill'), /gap: var\(--nav-gap-3\);/);
  assert.match(rule('.work-order-metric-pill'), /gap: var\(--nav-gap-3\);/);
  assert.match(rule('.route-card-left'), /gap: var\(--nav-gap-5\);/);
  assert.match(rule('.wo-card-top'), /gap: var\(--nav-gap-5\);/);
  assert.match(rule('.network-status-pill'), /gap: var\(--nav-gap-7\);/);
  assert.match(rule('.nav-drawer-status-pill'), /gap: var\(--nav-gap-7\);/);
  assert.match(rule('.health-stat-value-row'), /gap: var\(--nav-gap-7\);/);
  assert.match(rule('.nav-drawer-icon'),
    /width: var\(--nav-icon-22\);\s*height: var\(--nav-icon-22\);/);
  assert.match(rule('.bottom-nav-icon svg'),
    /width: var\(--nav-icon-22\);\s*height: var\(--nav-icon-22\);/);
  assert.match(rule('.health-live-dot'),
    /width: var\(--nav-dot-7\);\s*height: var\(--nav-dot-7\);/);
});

test('G14i9: cross-meaning fences stay literal', () => {
  assert.match(rule('.nav-drawer-badge'), /padding: 3px 7px;/);
  assert.match(rule('.optical-budget-card'), /padding: 22px;/);
  assert.match(rule('.nav-drawer-backdrop'), /backdrop-filter: blur\(3px\);/);
  assert.match(rule('.field-tools-subtitle'), /margin: 3px 0 0;/);
  assert.equal(count(/gap: (3|5|7)px;/g), 0);
});

test('G14i9: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */);
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
