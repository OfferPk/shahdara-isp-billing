// CSS Phase 4 G14h5 — nav px close. G14g9 left the final
// 10 exact-scale sizes; this slice rides them all: 14/12px
// pending icons, the 18px easypaisa mark and the forced-
// colours outline offsets (negative via calc). Each token
// is defined once in :root and never redefined for dark,
// so no rendered size can move in either theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14h5: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--space-0-5: 2px;', '--space-3: 12px;',
    '--space-3-5: 14px;', '--space-4-5: 18px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14h5: icon sizes ride the space scale', () => {
  assert.equal(count(/var\(--space-3-5\)/g), 73);
  assert.equal(count(/var\(--space-3\)/g), 122); // topbar-icons label padding
  assert.equal(count(/width: 14px;/g), 0);
  assert.equal(count(/width: 12px;/g), 0);
});

test('G14h5: easypaisa mark rides the half step', () => {
  assert.equal(count(/var\(--space-4-5\)/g), 22);
  assert.equal(count(/width: 18px;/g), 0);
});

test('G14h5: outline offsets ride, negative via calc', () => {
  assert.equal(count(/outline-offset: var\(--space-0-5\);/g), 11);
  assert.equal(count(/outline-offset: calc\(-1 \* var\(--space-0-5\)\);/g), 2);
  assert.equal(count(/var\(--space-0-5\)/g), 58) // G14i2: transform+baseline rides;
  assert.equal(count(/outline-offset: -?2px;/g), 0);
});

test('G14h5: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides // G14i1: 6 grid tracks ride --grid-min-* // G14h9: remaining 20 covered modal widths ride --modal-w-* // G14h7: 22 modal widths ride --modal-w-*;
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads;
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/rgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  // Exact-scale tail closed: no width/height/min-*/outline
  // literal sits on the space scale; one-off geometry
  // (36/38/40px controls, modal max-widths, shadows,
  // letter-spacing) remains with no exact token.
  const space = new Set([2, 4, 8, 12, 14, 16, 18, 20, 24, 28, 32]);
  const left = px.filter(([p, v]) => ['width', 'height', 'min-width', 'min-height', 'outline-offset'].includes(p)
    && /^-?\d+px( !important)?$/.test(v) && space.has(Math.abs(parseInt(v))));
  assert.deepEqual(left, []);
  assert.equal(count(/width: 36px;/g), 0); // G14i6: controls ride --control-36
  assert.ok(count(/width: var\(--control-36\);/g) > 0);
});
