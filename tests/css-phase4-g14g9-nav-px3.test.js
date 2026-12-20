// CSS Phase 4 G14g9 — nav px 3. G14g6 rode the first 24
// exact-scale sizes; this slice rides the next 24 in file
// order: 32px control sizes, 18/16px icons, outline
// offsets and progress-track heights. Each token is
// defined once in :root and never redefined for dark, so
// no rendered size can move in either theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14g9: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--space-0-5: 2px;', '--space-1: 4px;',
    '--space-2: 8px;', '--space-4: 16px;', '--space-4-5: 18px;',
    '--space-8: 32px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14g9: control sizes ride the space scale', () => {
  assert.equal(count(/var\(--space-8\)/g), 13) // G14i8 network-health gutter; // G14h9 re-pin: 900 modal gutter rides --space-8
  assert.equal(count(/height: 32px;/g), 0);
  assert.ok(css.includes('min-height: var(--space-8);'));
});

test('G14g9: icon and track sizes ride the space scale', () => {
  assert.equal(count(/var\(--space-4-5\)/g), 22) // G14h5 size ride;
  assert.equal(count(/var\(--space-4\)/g), 69);
  assert.equal(count(/var\(--space-1\)/g), 74) /* Load/Nav badge max-width */ /* topbar-icons badge/gaps */ // G14i2: transform rides;
  assert.equal(count(/var\(--space-2\)/g), 128) /* topbar-icons */;
});

test('G14g9: outline offsets ride the half step', () => {
  assert.equal(count(/outline-offset: var\(--space-0-5\);/g), 11) // G14h5;
  assert.equal(count(/var\(--space-0-5\)/g), 58) // G14i2: transform+baseline rides // G14h5;
});

test('G14g9: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides // G14i1: 6 grid tracks ride --grid-min-* // G14h9: remaining 20 covered modal widths ride --modal-w-* // G14h7: 22 modal widths ride --modal-w-* // G14h5: final 10 exact px ride space tokens;
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads;
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/rgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  // Tail: 10 exact-scale sizes remained (G14h5 rides them: 14/12px icons,
  // 18px easypaisa mark, forced-colours offsets), plus
  // one-off geometry with no exact token.
  assert.equal(count(/width: 14px;/g), 0); // G14h5: 14px widths ride --space-3-5
  assert.equal(count(/width: 36px;/g), 0); // G14i6: controls ride --control-36
  assert.ok(count(/width: var\(--control-36\);/g) > 0);
});
