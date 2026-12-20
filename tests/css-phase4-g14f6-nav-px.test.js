// CSS Phase 4 G14f6 — nav px exact-token slice. The spacing
// scale itself is already fully token-ridden in nav.css
// (G39a/G49d: no exact-scale padding/margin/gap literal
// remains; the 14/18px spacing tail has no token and naming
// belongs to the tokens lane). This slice rides the next 24
// px literals whose exact semantic token already exists:
// touch-target sizes on --btn-min-h / --btn-min-h-lg (named
// for exactly these height rules) and the two forced-colours
// outline widths on --border-width-2. Each token is defined
// once in tokens.css and never redefined for dark, so no
// rendered size can move in either theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14f6: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--btn-min-h: 44px;', '--btn-min-h-lg: 48px;',
    '--border-width-2: 2px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14f6: touch-target sizes ride the button tokens', () => {
  assert.equal(count(/var\(--btn-min-h\)/g), 25); // G14i4 footer menu flex // topbar-icons 44px box
  assert.equal(count(/var\(--btn-min-h-lg\)/g), 4); // G14i4 ptr bar
  assert.equal(count(/: 44px;/g), 0);
  assert.equal(count(/: 48px;/g), 0);
});

test('G14f6: forced-colours outlines ride the border token', () => {
  assert.equal(count(/outline: var\(--border-width-2\) solid Highlight;/g), 2);
  assert.equal(count(/outline: 2px/g), 0);
});

test('G14f6: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides // G14i1: 6 grid tracks ride --grid-min-* // G14h9: remaining 20 covered modal widths ride --modal-w-* // G14h7: 22 modal widths ride --modal-w-* // G14h5: final 10 exact px ride space tokens // G14g9: 24 exact px ride space tokens // G14g6: 24 exact px ride space tokens; // G14g5 re-pin: spacing close // G14g3 re-pin: spacing rides // G14g0 re-pin: spacing rides
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G14f6: spacing tail stays literal until named', () => {
  // G14g0 re-pin: first 24 spacing components now ride
  // --space-3-5 / --space-4-5; the tail beyond them
  // stays literal for the next consumer slice.
  assert.doesNotMatch(css, /padding: 14px/); // G14g5 close: tail exhausted
  assert.doesNotMatch(css, /gap: 18px/); // G14g5 close: tail exhausted
});
