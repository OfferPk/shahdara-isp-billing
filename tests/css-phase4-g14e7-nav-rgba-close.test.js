// CSS Phase 4 G14e7 — nav rgba close (nav.css only).
// The final 20 pure black/white rgba sites ride
// color-mix at the identical alpha (the G14d4 / G14e0 /
// G14e3 / G14e5 pattern): the tab-count pill pair, the
// pending-action card shadows, the dark topbar and PWA
// hover backgrounds, the PWA banner and status-dialog
// shadows, the highlighted-card and collect-button
// shadows, the badge fallback colours, and the dark
// wizard/sheet-context backgrounds. No black/white
// rgba remains in the sheet; the 73 coloured rgba stay
// for their own naming slices. CRLF endings preserved.
// No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14e7-1: rgba census falls by the final 20 ridden sites', () => {
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed // G14f1 re-pin: next 24 coloured ride exact hues
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
  assert.equal(count(/color-mix\(/g), 145); // G14f3 re-pin // G14f1 re-pin
});

test('G14e7-2: no black/white rgba remains anywhere in the sheet', () => {
  assert.equal(count(/rgba\((?:0, 0, 0|255, 255, 255),/g), 0);
});

test('G14e7-3: ridden sites keep their exact alpha', () => {
  assert.match(css, /\.tab-count-pill \{[^}]*background: color-mix\(in srgb, black 8%, transparent\);/);
  assert.match(css, /\.pending-actions-tab\.active \.tab-count-pill \{[^}]*background: color-mix\(in srgb, white 25%, transparent\);/);
  assert.match(css, /\[data-theme="dark"\] \.pwa-install-banner \{[^}]*box-shadow: 0 4px 16px color-mix\(in srgb, black 40%, transparent\);/);
  assert.match(css, /\.pwa-status-dialog \{[^}]*box-shadow: 0 20px 45px color-mix\(in srgb, black 35%, transparent\);/);
  assert.match(css, /\[data-theme="dark"\] \.sheet-context-clear:hover \{[^}]*background: color-mix\(in srgb, white 8%, transparent\);/);
});

test('G14e7-4: remaining rgba are coloured only', () => {
  const rgba = [...css.matchAll(/rgba\((\d+), (\d+), (\d+),/g)]
    .map((m) => m.slice(1, 4).join(','));
  assert.equal(rgba.length, 0); // G14f3 re-pin: lane closed // G14f1 re-pin
  assert.equal(rgba.filter((c) => c === '0,0,0').length, 0);
  assert.equal(rgba.filter((c) => c === '255,255,255').length, 0);
});

test('G14e7-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
