// CSS Phase 4 G14i1 — nav grid ride. The six nav grid
// tracks whose minimum already has a name (130 x4,
// 200 x2) ride the --grid-min-* tokens G14h3 named for
// the dashboard. Each token is defined once in :root
// and never redefined for dark or print, so no track
// minimum can move in either theme. The 140/180/260
// tracks have no name yet and stay literal; no other
// token is borrowed across meaning.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14i1: tokens defined once, exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--grid-min-130: 130px;',
    '--grid-min-200: 200px;']) {
    assert.equal(tokens.split(t).length - 1, 1, t);
  }
});

test('G14i1: covered tracks ride their grid token', () => {
  assert.equal(count(/minmax\(var\(--grid-min-130\), 1fr\)/g), 4);
  assert.equal(count(/minmax\(var\(--grid-min-200\), 1fr\)/g), 2);
  assert.equal(count(/minmax\((130|200)px, 1fr\)/g), 0);
});

test('G14i1: the six consumer selectors keep their tracks', () => {
  for (const sel of ['.van-transfer-form-grid',
    '.optical-budget-grid']) {
    const at = css.indexOf(sel + ' {');
    assert.ok(at >= 0, sel);
    assert.ok(css.slice(at, at + 400)
      .includes('repeat(auto-fit, minmax(var(--grid-min-200), 1fr))'), sel);
  }
  for (const sel of ['.probe-zone-grid', '.olts-metrics-grid',
    '.identifier-metrics-grid', '.mpo-metrics-grid']) {
    const at = css.indexOf(sel + ' {');
    assert.ok(at >= 0, sel);
    assert.ok(css.slice(at, at + 400)
      .includes('repeat(auto-fit, minmax(var(--grid-min-130), 1fr))'), sel);
  }
});

test('G14i1: px census falls by the slice, fences hold', () => {
  const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
    .map((m) => [m[1], m[2].trim()]);
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 90 /* G14i9: 18 gap/size rides */) // G14i8: 9 modal-width rides // G14i6: 52 control-size rides // G14i4-i5: 24 census rides // G14i2: 22 tracking/geom/space rides;
  assert.equal(px.filter(([p]) => p === 'grid-template-columns').length, 0); // G14i5
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads;
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/rgba\(/g), 0);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G14i1: unnamed tracks ride their G14i5 names, no borrowed token', () => {
  assert.equal(count(/minmax\(var\(--grid-min-140\), 1fr\)/g), 1);
  assert.equal(count(/minmax\(var\(--grid-min-180\), 1fr\)/g), 4);
  assert.equal(count(/minmax\(var\(--grid-min-260\), 1fr\)/g), 1);
  assert.equal(count(/minmax\((140|180|260)px, 1fr\)/g), 0);
  assert.equal(count(/var\(--grid-min-170\)/g), 0);
  assert.equal(count(/var\(--bp-/g), 0);
});
