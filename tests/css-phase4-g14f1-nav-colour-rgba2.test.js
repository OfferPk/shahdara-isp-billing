// CSS Phase 4 G14f1 — nav coloured rgba 2 (nav.css only).
// The next 24 coloured rgba sites ride color-mix at the
// identical alpha: ten whose hue has an exact theme-stable
// semantic token (brand-600 merge/more-menu sites, the
// emerald-light conflict pill, the emerald gps badge, the
// installation-teal search highlight, the overdue alert
// badges), and fourteen unnamed hues (the dark-green
// shadow/backdrop family and the first dark teal accents)
// riding their exact rgb hue until a tokens naming slice
// names them. No semantic token is borrowed across meaning
// (the risk-band amber/red tokens stay out of nav), and
// flipping-token hues stay literal. CRLF endings preserved.
// No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;

test('G14f1-1: rgba census falls by the 24 ridden sites', () => {
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed
  assert.equal(count(/color-mix\(/g), 145); // G14f3 re-pin
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
});

test('G14f1-2: stable hues ride their semantic tokens exact', () => {
  assert.equal(count(/color-mix\(in srgb, var\(--color-brand-600\) [\d.]+%, transparent\)/g), 21);
  assert.equal(count(/color-mix\(in srgb, var\(--color-emerald\) [\d.]+%, transparent\)/g), 11);
  assert.equal(count(/color-mix\(in srgb, var\(--dash-accent-installation\) [\d.]+%, transparent\)/g), 2);
  assert.equal(count(/color-mix\(in srgb, var\(--color-overdue\) [\d.]+%, transparent\)/g), 2);
  assert.match(css, /\.gps-badge-in \{[^}]*background: color-mix\(in srgb, var\(--color-emerald\) 20%, transparent\);/);
});

test('G14f1-3: unnamed hues ride their exact rgb, no borrowed token', () => {
  assert.equal(count(/color-mix\(in srgb, rgb\(14 30 24\) [\d.]+%, transparent\)/g), 7);
  assert.equal(count(/color-mix\(in srgb, rgb\(94 234 212\) [\d.]+%, transparent\)/g), 9); // G14f3 re-pin: final teal sites ride exact hue
  assert.equal(count(/var\(--td-risk/g), 1); // pre-existing queue border only
  for (const name of ['--color-brand-600', '--color-emerald',
    '--color-emerald-light', '--dash-accent-installation',
    '--color-overdue']) {
    assert.equal((tokens.match(new RegExp(name + ':', 'g')) || []).length, 1, name);
  }
});

test('G14f1-4: remaining rgba are the flipping/unnamed tail', () => {
  const rgba = [...css.matchAll(/rgba\((\d+), (\d+), (\d+),/g)]
    .map((m) => m.slice(1, 4).join(','));
  assert.equal(rgba.length, 0); // G14f3 re-pin: lane closed
  assert.equal(rgba.filter((c) => c === '14,30,24').length, 0);
  assert.equal(rgba.filter((c) => c === '94,234,212').length, 0); // G14f3 re-pin: teal tail rides exact hue
});

test('G14f1-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
