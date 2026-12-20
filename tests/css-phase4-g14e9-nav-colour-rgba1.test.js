// CSS Phase 4 G14e9 — nav coloured rgba 1 (nav.css only).
// The first 24 coloured rgba sites whose hue has an exact
// theme-stable token ride color-mix at the identical alpha:
// brand-600 drawer/tag/wizard/conflict/merge sites, the
// strip-blue and emerald dark tag backgrounds, the emerald-
// light swipe border, the info-soft and success-bg offline
// banners, the emerald-dark button shadow, and the emerald
// route/work-order surfaces. Each token is defined once
// (strip-blue repeats the same value), never redefined for
// dark, so the rendered colour cannot move. Flipping-token
// and unnamed hues stay literal for later slices. CRLF
// endings preserved. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;

test('G14e9-1: rgba census falls by the 24 ridden sites', () => {
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed // G14f1 re-pin: next 24 coloured ride exact hues
  assert.equal(count(/color-mix\(/g), 145); // G14f3 re-pin // G14f1 re-pin
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
});

test('G14e9-2: ridden hues ride their stable tokens exact', () => {
  assert.equal(count(/color-mix\(in srgb, var\(--color-brand-600\) [\d.]+%, transparent\)/g), 21) // G14f1 re-pin: four more brand sites;
  assert.equal(count(/color-mix\(in srgb, var\(--color-emerald\) [\d.]+%, transparent\)/g), 11) // G14f1 re-pin: gps badge rides;
  assert.match(css, /\.offline-sync-banner\.is-syncing \{[^}]*background: color-mix\(in srgb, var\(--color-info-soft\) 94%, transparent\);/);
  assert.match(css, /\.offline-sync-banner\.is-online,\s*\.offline-sync-banner\.is-synced \{[^}]*background: color-mix\(in srgb, var\(--color-success-bg\) 94%, transparent\);/);
  assert.match(css, /\[data-theme="dark"\] \.tag-page \{[^}]*background: color-mix\(in srgb, var\(--ds-strip-blue\) 20%, transparent\);/);
});

test('G14e9-3: tokens are theme-stable exact values', () => {
  for (const name of ['--color-brand-600', '--color-emerald',
    '--color-emerald-light', '--color-info-soft',
    '--color-success-bg', '--color-emerald-dark']) {
    assert.equal((tokens.match(new RegExp(name + ':', 'g')) || []).length, 1, name);
  }
  const strip = [...tokens.matchAll(/--ds-strip-blue:\s*([^;]+);/g)].map((m) => m[1]);
  assert.ok(strip.length > 0 && strip.every((v) => v === strip[0]));
});

test('G14e9-4: remaining rgba are the unnamed/flipping tail', () => {
  const rgba = [...css.matchAll(/rgba\((\d+), (\d+), (\d+),/g)]
    .map((m) => m.slice(1, 4).join(','));
  assert.equal(rgba.length, 0); // G14f3 re-pin: lane closed // G14f1 re-pin
  assert.equal(rgba.filter((c) => c === '14,91,77').length, 0) // G14f1 re-pin: brand hue exhausted;
  assert.equal(rgba.filter((c) => c === '16,185,129').length, 0) // G14f1 re-pin: emerald hue exhausted;
});

test('G14e9-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
