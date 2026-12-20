// CSS Phase 4 G14f3 — nav colour close + mono ride
// (nav.css only). The final 25 coloured rgba sites ride
// color-mix at the identical alpha with their exact rgb
// hue: their hues belong to flipping tokens (amber/red/
// info families redefine for dark) or unnamed dark
// surfaces, so no semantic token is borrowed across
// meaning and the rendered colour cannot move in either
// theme. The rgba lane in this sheet is closed. The mono
// stacks the G14e0 audit accounted for now ride the exact
// tokens G14f0 named: three generic sites ride
// --font-mono-generic, the extended font-family site and
// the shortcuts kbd font shorthand ride
// --font-mono-extended. CRLF endings preserved. No new
// hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;

test('G14f3-1: rgba lane closed, colour-mix census complete', () => {
  assert.equal(count(/\brgba\(/g), 0);
  assert.equal(count(/color-mix\(/g), 145);
  assert.equal(count(
    /color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
});

test('G14f3-2: final hues ride exact rgb at identical alpha', () => {
  assert.equal(count(/color-mix\(in srgb, rgb\(245 158 11\) [\d.]+%, transparent\)/g), 3);
  assert.equal(count(/color-mix\(in srgb, rgb\(239 68 68\) [\d.]+%, transparent\)/g), 4);
  assert.equal(count(/color-mix\(in srgb, rgb\(94 234 212\) [\d.]+%, transparent\)/g), 9);
  assert.match(css, /\.offline-sync-banner\.is-offline \{[^}]*background: color-mix\(in srgb, rgb\(254 243 199\) 94%, transparent\);/);
  assert.match(css, /\.vfl-log-item \{[^}]*background: color-mix\(in srgb, rgb\(15 23 42\) 40%, transparent\);/);
});

test('G14f3-3: no flipping or risk token borrowed into nav', () => {
  assert.equal(count(/var\(--td-risk/g), 1); // pre-existing queue border only
  assert.equal(count(/color-mix\(in srgb, var\(--qc-/g), 0);
  assert.equal(count(/color-mix\(in srgb, var\(--color-warning/g), 0);
});

test('G14f3-4: mono sites ride the exact G14f0 tokens', () => {
  assert.equal(count(/font-family: var\(--font-mono-generic\);/g), 3);
  assert.equal(count(/font-family: var\(--font-mono-extended\);/g), 1);
  assert.match(css, /font: 600 var\(--text-table-head\)\/var\(--leading-1\) var\(--font-mono-extended\);/);
  assert.equal(count(/font-family: monospace;/g), 0);
  assert.equal(count(/ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace/g), 0);
  for (const name of ['--font-mono-extended', '--font-mono-generic']) {
    assert.equal((tokens.match(new RegExp(name + ':', 'g')) || []).length, 1, name);
  }
});

test('G14f3-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
