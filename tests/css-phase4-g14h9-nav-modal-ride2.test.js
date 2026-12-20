// CSS Phase 4 G14h9 — nav modal ride 2. The remaining
// covered modal widths (540/720/820/840/860/900/960,
// 20 sites) ride the --modal-w-* names G14h0 named, and
// the min() gutters ride --space-6/--space-8. Each token
// is defined once in :root and never redefined for dark
// or print, so no rendered width can move in either
// theme. Widths with no name yet stay literal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14h9: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--modal-w-540: 540px;', '--modal-w-720: 720px;',
    '--modal-w-820: 820px;', '--modal-w-840: 840px;',
    '--modal-w-860: 860px;', '--modal-w-900: 900px;',
    '--modal-w-960: 960px;', '--space-6: 24px;',
    '--space-8: 32px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14h9: every covered family rides its modal token', () => {
  const families = [[540, 1, 1], [720, 3, 2], [820, 4, 3],
    [840, 2, 1], [860, 5, 4], [900, 2, 1], [960, 3, 3]];
  for (const [w, rides, maxes] of families) {
    assert.equal(count(new RegExp(`var\\(--modal-w-${w}\\)`, 'g')), rides, String(w));
    assert.equal(count(new RegExp(`max-width: var\\(--modal-w-${w}\\);`, 'g')), maxes, String(w));
    // The 900 step survives only as a media breakpoint.
    if (w !== 900) assert.equal(count(new RegExp(`${w}px`, 'g')), 0, String(w));
  }
  assert.equal(count(/@media \(min-width: 900px\)/g), 2);
});

test('G14h9: min() widths ride token and gutter', () => {
  assert.equal(count(/width: min\(var\(--modal-w-720\), calc\(100vw - var\(--space-6\)\)\);/g), 1);
  assert.equal(count(/width: min\(var\(--modal-w-820\), calc\(100vw - var\(--space-6\)\)\);/g), 1);
  assert.equal(count(/width: min\(94vw, var\(--modal-w-840\)\);/g), 1);
  assert.equal(count(/width: min\(94vw, var\(--modal-w-860\)\);/g), 1);
  assert.equal(count(/width: min\(var\(--modal-w-900\), calc\(100vw - var\(--space-8\)\)\);/g), 1);
  assert.equal(count(/var\(--space-6\)/g), 22);
  assert.equal(count(/var\(--space-8\)/g), 13); // G14i8: network-health gutter
});

test('G14h9: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides; // G14i1 re-pin: 6 grid tracks ride --grid-min-*
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads; // G14i1 re-pin: 6 grid token reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/rgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G14h9: unnamed widths stay literal, no borrowed token', () => {
  // G14i8 named 520/560/580/600/620; 780/880 still have
  // no --modal-w-* name and stay literal.
  assert.ok(count(/max-width: 780px;/g) > 0);
  assert.ok(count(/max-width: 880px;/g) > 0);
  assert.equal(count(/var\(--bp-/g), 0);
  assert.equal(count(/var\(--modal-w-(800|920|940|980)\)/g), 0);
});
