// CSS Phase 4 G14e3 — nav rgba 2 (nav.css only).
// The next 24 pure black/white rgba sites in file order
// ride color-mix at the identical alpha (the G14d4 /
// G14e0 pattern): wizard step pill, progress track,
// fields, agreement and summary boxes, footer, route
// menu, work-order notes, optical map, OPM/VFL gauge
// and log hovers, fusion and wifi survey frames, and
// the FDT, ONT, fiber-probe and splitter-tree modal
// shadows. Coloured rgba and the later black/white
// sites stay for later bounded slices. CRLF endings
// preserved. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14e3-1: rgba census falls by the 24 ridden sites', () => {
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed // G14f1 re-pin: next 24 coloured ride exact hues // G14e5+G14e7 re-pin: lane closed
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
  assert.equal(count(/color-mix\(/g), 145); // G14f3 re-pin // G14f1 re-pin
});

test('G14e3-2: no black/white rgba ahead of the macro-bend modal', () => {
  // G14e5 re-pin: slice 3 rides the macro-bend modal onward;
  // the tab-count pill is the next black/white rgba in order.
  const cut = css.indexOf('.tab-count-pill {');
  assert.ok(cut > 0);
  assert.equal((css.slice(0, cut)
    .match(/rgba\((?:0, 0, 0|255, 255, 255),/g) || []).length, 0);
  // G14e7 re-pin: the pill rides color-mix too (close).
  assert.match(css.slice(cut),
    /\.tab-count-pill \{[^}]*background: color-mix\(in srgb, black 8%, transparent\);/);
});

test('G14e3-3: ridden sites keep their exact alpha', () => {
  assert.match(css, /\.wizard-step-pill \.step-num \{[^}]*background: color-mix\(in srgb, black 8%, transparent\);/);
  assert.match(css, /\.wizard-step-pill\.is-active \.step-num \{[^}]*background: color-mix\(in srgb, white 25%, transparent\);/);
  assert.match(css, /\.route-footer-menu \{[^}]*box-shadow: 0 8px 24px color-mix\(in srgb, black 18%, transparent\);/);
  assert.match(css, /\.opm-gauge-svg \{[^}]*filter: drop-shadow\(0 4px 6px color-mix\(in srgb, black 30%, transparent\)\);/);
  assert.match(css, /\.fiber-probe-modal \{[^}]*box-shadow: var\(--nav-shadow-25-50-black25\);/);
  assert.match(css, /\.splitter-tree-svg-wrap \{[^}]*box-shadow: var\(--nav-shadow-4-12-black15\);/);
});

test('G14e3-4: remaining rgba are coloured only (G14e7 close)', () => {
  const rgba = [...css.matchAll(/rgba\((\d+), (\d+), (\d+),/g)]
    .map((m) => m.slice(1, 4).join(','));
  assert.equal(rgba.length, 0); // G14f3 re-pin: lane closed // G14f1 re-pin
  assert.equal(rgba.filter((c) => c === '0,0,0').length, 0);
  assert.equal(rgba.filter((c) => c === '255,255,255').length, 0);
});

test('G14e3-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
