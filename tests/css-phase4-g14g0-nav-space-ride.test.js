// CSS Phase 4 G14g0 — nav space ride. G14f9 named the
// 14/18px spacing tail G14f6 accounted for: --space-3-5
// and --space-4-5, each defined once in :root and never
// redefined for dark. This slice rides the first 24
// spacing components in file order (17 at 14px, 7 at
// 18px) so no rendered size can move in either theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14g0: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--space-3-5: 14px;', '--space-4-5: 18px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14g0: first spacing components ride the half steps', () => {
  assert.equal(count(/var\(--space-3-5\)/g), 73) // G14h5 icon rides; // G14g5 close // G14g3 ride
  assert.equal(count(/var\(--space-4-5\)/g), 22) // G14h5 size ride // G14g9 size rides // G14g6 size rides; // G14g5 close // G14g3 ride
  assert.ok(css.includes('padding: var(--space-4-5) var(--space-5);'));
  assert.ok(css.includes('padding: var(--space-3-5) var(--space-4-5);'));
  assert.ok(css.includes('inset-inline-end: var(--space-4-5);'));
  assert.ok(css.includes('gap: var(--space-3-5);'));
});

test('G14g0: census moves by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides // G14i1: 6 grid tracks ride --grid-min-* // G14h9: remaining 20 covered modal widths ride --modal-w-* // G14h7: 22 modal widths ride --modal-w-* // G14h5: final 10 exact px ride space tokens // G14g9: 24 exact px ride space tokens // G14g6: 24 exact px ride space tokens; // G14g5 close // G14g3 ride
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 ride // G14g3 ride
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/rgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G14g0: spacing tail beyond the slice stays literal', () => {
  const props = /^(padding|margin|gap|row-gap|column-gap|inset)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/;
  let tail = 0;
  for (const m of css.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g)) {
    if (props.test(m[1])) tail += (m[2].match(/\b(14|18)px\b/g) || []).length;
  }
  assert.equal(tail, 0); // G14g5 close: spacing tail exhausted // G14g3 ride
  assert.doesNotMatch(css, /padding: 14px/); // G14g5 close
  assert.doesNotMatch(css, /gap: 18px/); // G14g5 close
});

test('G14g0: non-spacing 14/18px geometry untouched', () => {
  assert.equal(count(/\b14px\b/g), 0); // G14h5: last 14px geometry rides --space-3-5
  assert.ok(count(/\b18px\b/g) > 0);
  assert.ok(css.includes('padding-bottom: calc(var(--space-3-5) + env(safe-area-inset-bottom, 0px));')); // G14g5: safe-area calc component rides too
});
