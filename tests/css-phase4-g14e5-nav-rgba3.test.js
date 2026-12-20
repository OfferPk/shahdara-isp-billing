// CSS Phase 4 G14e5 — nav rgba 3 (nav.css only).
// The next 24 pure black/white rgba sites in file order
// ride color-mix at the identical alpha (the G14d4 /
// G14e0 / G14e3 pattern): the macro-bend, attenuator,
// ORL, cleaver, OLTS, identifier and MPO modal shadows
// with their svg-wrap shadows, the fast-connector,
// OTDR-launch, BFA, SLS and talkset svg-wrap shadows,
// the topbar pending hover and badge, and the pending-
// actions modal double shadow. Coloured rgba and the
// later black/white sites stay for later bounded
// slices. CRLF endings preserved. No new hex/token,
// no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14e5-1: rgba census falls by the 24 ridden sites', () => {
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed // G14f1 re-pin: next 24 coloured ride exact hues // G14e7 re-pin: final 20 ride, lane closed
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
  assert.equal(count(/color-mix\(/g), 145); // G14f3 re-pin // G14f1 re-pin
});

test('G14e5-2: no black/white rgba ahead of the tab-count pill', () => {
  // The pending-actions modal double shadow holds the
  // 23rd and 24th ridden sites in this slice; the
  // tab-count pill background is the next black/white
  // rgba in file order and stays for slice 4.
  const cut = css.indexOf('.tab-count-pill {');
  assert.ok(cut > 0);
  assert.equal((css.slice(0, cut)
    .match(/rgba\((?:0, 0, 0|255, 255, 255),/g) || []).length, 0);
  // G14e7 re-pin: the pill rides color-mix too (close).
  assert.match(css.slice(cut),
    /\.tab-count-pill \{[^}]*background: color-mix\(in srgb, black 8%, transparent\);/);
});

test('G14e5-3: ridden sites keep their exact alpha', () => {
  assert.match(css, /\.macro-bend-modal \{[^}]*box-shadow: var\(--nav-shadow-25-50-black25\);/);
  assert.match(css, /\.macro-bend-svg-wrap \{[^}]*box-shadow: var\(--nav-shadow-4-12-black15\);/);
  assert.match(css, /\.olts-ref-wrap \{[^}]*box-shadow: 0 2px 8px color-mix\(in srgb, black 10%, transparent\);/);
  assert.match(css, /\.talkset-svg-wrap \{[^}]*box-shadow: var\(--nav-shadow-4-12-black15\);/);
  assert.match(css, /\.pending-actions-modal \{[^}]*box-shadow: 0 20px 25px -5px color-mix\(in srgb, black 20%, transparent\), 0 10px 10px -5px color-mix\(in srgb, black 10%, transparent\);/);
});

test('G14e5-4: remaining rgba are coloured only (G14e7 close)', () => {
  const rgba = [...css.matchAll(/rgba\((\d+), (\d+), (\d+),/g)]
    .map((m) => m.slice(1, 4).join(','));
  assert.equal(rgba.length, 0); // G14f3 re-pin: lane closed // G14f1 re-pin
  assert.equal(rgba.filter((c) => c === '0,0,0').length, 0);
  assert.equal(rgba.filter((c) => c === '255,255,255').length, 0);
});

test('G14e5-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
