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
  assert.equal(count(/\brgba\(/g), 49);
  assert.equal(count(/color-mix\(/g), 125);
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 92);
});

test('G14e9-2: ridden hues ride their stable tokens exact', () => {
  assert.equal(count(/color-mix\(in srgb, var\(--color-brand-600\) [\d.]+%, transparent\)/g), 17);
  assert.equal(count(/color-mix\(in srgb, var\(--color-emerald\) [\d.]+%, transparent\)/g), 10);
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
  assert.equal(rgba.length, 49);
  assert.equal(rgba.filter((c) => c === '14,91,77').length, 4);
  assert.equal(rgba.filter((c) => c === '16,185,129').length, 1);
});

test('G14e9-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 2871);
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
