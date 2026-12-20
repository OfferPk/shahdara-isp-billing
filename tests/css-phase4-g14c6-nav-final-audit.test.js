// CSS Phase 4 G14c6 — nav final audit. Sheet census at fresh
// main: hex, font, leading, border-width and clip lanes are
// closed; the offline banner adopts --z-nav (the adoption
// candidate the tokens unused audit left to this lane); the
// remaining literals are geometry-specific values pinned
// exact here so a new literal anywhere fails this fence
// first. CRLF line endings are preserved untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const count = (re) => (css.match(re) || []).length;
const values = (prop) => decls.filter(([p]) => p === prop).map(([, v]) => v);

test('G14c6: fences hold — no hex, flagged eleven, clip census', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  // G14d1+G14d2+G14d6: 66 exact radius literals ride tokens
  // (close slice adds the final 18, incl. 11px on --radius-11).
  // G14e0 re-pin: profile sheet rides --z-1055.
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal(count(/overflow-wrap: break-word/g), 177);
  assert.equal(count(/white-space: nowrap/g), 25 /* Load/Nav bottom-nav label */); // topbar-icons desktop labels
  assert.equal(count(/text-overflow: ellipsis/g), 9 /* Load/Nav bottom-nav label */); // topbar-icons desktop labels
  // The sheet's mixed line endings stay exactly as found.
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G14c6: the offline banner rides --z-nav', () => {
  // The tokens unused audit named two literal sites at the
  // token's exact value; the nav one adopts it here, the
  // styles bottom-nav literal stays with that lane.
  assert.match(css, /\.offline-sync-banner \{[^}]*z-index: var\(--z-nav\);/);
  assert.equal(count(/z-index: 1050\b/g), 0);
  assert.equal(count(/z-index: var\(--z-nav\)/g), 1);
  const tokens = read('tokens.css');
  assert.ok(tokens.includes('--z-nav: 1050;'));
  // Remaining z literals are the local stacking steps.
  assert.deepEqual(values('z-index').filter((v) => !v.includes('var(')).sort(),
    ['0', '1', '10', '10', '100', '1035', '1040', '1045', '1054',
      '1190', '1200', '2', '20', '800', '85', '90', '90',
      '95', '9999']);
});

test('G14c6: font, leading and border lanes fully token-ridden', () => {
  for (const [prop, total] of [['font-size', 231], ['line-height', 27],
    ['border-top', 15], ['border-bottom', 21]]) {
    const vs = values(prop);
    assert.equal(vs.length, total, prop);
    assert.ok(vs.every((v) => v.includes('var(')), prop);
  }
  const border = values('border');
  assert.equal(border.length, 154); // topbar-icons shared border
  assert.deepEqual([...new Set(border.filter((v) => !v.includes('var(')))],
    ['none']);
  const transition = values('transition');
  assert.equal(transition.length, 68);
  assert.deepEqual([...new Set(transition.filter((v) => !v.includes('var(')))],
    ['none']);
});

test('G14c6: remaining px literals pinned by category', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides // G14i1: 6 grid tracks ride --grid-min-* // G14h9: remaining 20 covered modal widths ride --modal-w-* // G14h7: 22 modal widths ride --modal-w-* // G14h5: final 10 exact px ride space tokens // G14g9: 24 exact px ride space tokens // G14g6: 24 exact px ride space tokens; // G14g5: 19 var-free spacing decls ride space tokens // G14g3: 17 var-free spacing decls ride space tokens // G14g0: five var-free spacing decls ride space tokens // G14f6: 24 exact px ride tokens // G14f1
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  assert.deepEqual(by, {
    width: 9, height: 2, /* G14i9 icon/dot rides */ 'border-radius': 1, // G14i8 modal min() widths ride tokens // G14i6 control sizes ride --control-* (min-height retired)
    // G14h9: 5 min() modal widths ride tokens
    'backdrop-filter': 5, 'box-shadow': 29, // G14h5 outline offsets ride --space-0-5 (incl. negative calc), category retired // G14g9 outline offsets ride --space-0-5 // G14g6 outline offsets ride --space-0-5; G14f1
    padding: 4, /* G14i9 gap category retired */ // G14i5 tracking retired // G14i2: 9 tracking rides // G14g5 space close // G14g3 space rides // G14g0
    'margin-inline-start': 2, right: 1, 'min-width': 4, // G14i6 // G14g9 // G14g6
    'max-width': 7, // G14i8 modal max-widths ride tokens // G14i4 transform retired // G14h9: 15 modal max-widths ride tokens // G14h7: 13 modal max-widths + 9 min() widths ride tokens // G14g0: inset rides --space-4-5
    margin: 2, 'max-height': 9, // G14i5 grid retired // G14i1: covered grid tracks ride --grid-min-* // G14g3 space ride // G14g0
    'margin-top': 1, bottom: 3, flex: 2, // G14i4 // G14g3: margin-bottom rides out
    filter: 2, 'padding-left': 1, // G14g5: padding-top/right/bottom ride out
    top: 1,
    'contain-intrinsic-size': 5, // G14f6: outline rides token
  });
  // Radius and shadow tails are one-off geometry, pinned by
  // value set so a new step cannot slip in unnoticed.
  assert.deepEqual(
    [...new Set(values('border-radius').filter((v) => !v.includes('var(')))].sort(),
    ['50%', '9999px']); // G14i5 // G14d6: every exact radius step token-ridden
  assert.equal(values('box-shadow').filter((v) => !v.includes('var(')).length, 29); // G14f1
});

test('G14c6: media scale, weights, rgba and physical census', () => {
  const widths = [...css.matchAll(/@media[^{]*?\((?:max|min)-width: (\d+)px\)/g)]
    .map((m) => m[1]).sort();
  assert.deepEqual(widths, ['1024', '480', '480', '480', '620', '620',
    '620', '620', '640', '640', '640', '640', '640', '640', '640', '640',
    '640', '640', '640', '640', '640', '640', '640', '800', '900',
    '900']);
  assert.equal(count(/@media/g), 105); // topbar-icons hover + phone
  assert.equal(count(/prefers-reduced-motion/g), 6);
  assert.equal(count(/forced-colors/g), 1);
  assert.deepEqual([...new Set(values('font-weight'))].sort(),
    ['300', '400', '500', '600', '700', '800']);
  // G14e0+G14e3+G14e5+G14e7 re-pin: all 92 black/white
  // rgba ride color-mix; the lane is closed.
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed // G14f1 re-pin: next 24 coloured ride exact hues
  assert.equal(count(/color-mix\(/g), 145); // G14f3 re-pin // G14f1 re-pin
  // Physical insets are symmetric pairs, centred transforms
  // and deliberate anchors; amount alignment stays right.
  assert.equal(values('left').length + values('right').length, 15); // slot2-0840: nav slider deliberate physical left anchor (RTL highlight)
  assert.equal(values('text-align').filter((v) => v === 'right').length, 6);
  assert.equal(values('text-align').filter((v) => v === 'left').length, 0);
});
