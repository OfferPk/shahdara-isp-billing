// CSS Phase 4 G14h7 — nav modal ride 1. The nav sheet's
// 680/760 modal widths (22 sites) ride the --modal-w-*
// names G14h0 named for the dashboard, and the min()
// gutters ride --space-6. Each token is defined once in
// :root and never redefined for dark or print, so no
// rendered width can move in either theme. The remaining
// covered modal widths wait for the next slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14h7: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--modal-w-680: 680px;',
    '--modal-w-760: 760px;', '--space-6: 24px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14h7: 680 family rides the modal token', () => {
  assert.equal(count(/var\(--modal-w-680\)/g), 14);
  assert.equal(count(/max-width: var\(--modal-w-680\);/g), 8);
  assert.equal(count(/680px/g), 0);
});

test('G14h7: 760 family rides the modal token', () => {
  assert.equal(count(/var\(--modal-w-760\)/g), 8);
  assert.equal(count(/max-width: var\(--modal-w-760\);/g), 5);
  assert.equal(count(/760px/g), 0);
});

test('G14h7: min() widths ride token and gutter', () => {
  assert.equal(count(/width: min\(var\(--modal-w-680\), calc\(100vw - var\(--space-6\)\)\);/g), 5);
  assert.equal(count(/width: min\(var\(--modal-w-680\), calc\(100% - var\(--space-6\)\)\);/g), 1);
  assert.equal(count(/width: min\(var\(--modal-w-760\), calc\(100vw - var\(--space-6\)\)\);/g), 3);
  assert.equal(count(/var\(--space-6\)/g), 22); // G14h9 re-pin: 2 more modal gutters
});

test('G14h7: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides; // G14i1 re-pin: 6 grid tracks ride --grid-min-* // G14h9 re-pin: remaining covered modal widths ride
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads; // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/rgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  // G14h9 re-pin: the remaining covered modal widths now
  // ride too; no breakpoint token is borrowed.
  assert.equal(count(/max-width: 860px;/g), 0);
  assert.equal(count(/var\(--bp-/g), 0);
});
