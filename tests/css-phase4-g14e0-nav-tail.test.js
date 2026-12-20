// CSS Phase 4 G14e0 — nav tail (nav.css only).
// The tokens lane (G14d7) named --z-1055 at the exact
// value the profile sheet already carried, so that one
// literal rides its token here; the backdrop step one
// below it has no token and stays literal. The first
// 24 pure black/white rgba sites in file order ride
// color-mix at the identical alpha (the G14d4 pattern);
// coloured rgba stay for later slices. The sheet's
// mono stacks are audited, not ridden: none matches
// --font-mono exactly (three generic monospace, one
// extended stack with Monaco/Consolas), so riding it
// would change fallback resolution. CRLF endings
// preserved. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const raw = read('nav.css');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('G14e0-1: profile sheet rides --z-1055, backdrop stays one step below', () => {
  assert.match(css, /#profileSectionSheet \{[^}]*z-index: var\(--z-1055\);/);
  assert.match(css, /#profileSectionSheetBackdrop \{[^}]*z-index: 1054;/);
  assert.equal(count(/z-index: 1055\b/g), 0);
  assert.equal(count(/var\(--z-1055\)/g), 1);
  const tokens = read('tokens.css');
  assert.equal((tokens.match(/--z-1055: 1055;/g) || []).length, 1);
});

test('G14e0-2: first 24 black/white rgba ride color-mix at identical alpha', () => {
  // G14e3+G14e5+G14e7 re-pin: all 92 black/white rgba
  // ride color-mix; the black/white lane is closed.
  assert.equal(count(/\brgba\(/g), 0); // G14f3 re-pin: final coloured ride exact hues, lane closed // G14f1 re-pin: next 24 coloured ride exact hues
  assert.equal(count(/color-mix\(in srgb, (?:black|white) [\d.]+%, transparent\)/g), 65);
  // No pure black/white rgba remains ahead of the wizard
  // step pill border, the 24th ridden site in file order.
  const cut = css.indexOf('.wizard-step-pill {');
  assert.ok(cut > 0);
  assert.equal((css.slice(0, cut)
    .match(/rgba\((?:0, 0, 0|255, 255, 255),/g) || []).length, 0);
});

test('G14e0-3: mono stacks audited — none matches --font-mono exactly', () => {
  assert.equal(count(/font-family: monospace;/g), 0); // G14f3 re-pin: generic sites ride --font-mono-generic
  assert.equal(count(
    /font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;/g), 0); // G14f3 re-pin: extended site rides --font-mono-extended
  assert.equal(count(/var\(--font-mono\)/g), 0);
  const tokens = read('tokens.css');
  assert.ok(tokens.includes(
    '--font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;'));
  // G14f0 re-pin: the tokens lane named the extended
  // and generic stacks exact; G14f3 rides them, so
  // the literal census above falls to zero.
  assert.ok(tokens.includes(
    '--font-mono-extended: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;'));
  assert.ok(tokens.includes('--font-mono-generic: monospace;'));
});

test('G14e0-4: remaining rgba are coloured only (G14e7 close)', () => {
  const rgba = [...css.matchAll(/rgba\((\d+), (\d+), (\d+),/g)]
    .map((m) => m.slice(1, 4).join(','));
  assert.equal(rgba.length, 0); // G14f3 re-pin: lane closed // G14f1 re-pin
  assert.equal(rgba.filter((c) => c === '0,0,0').length, 0);
  assert.equal(rgba.filter((c) => c === '255,255,255').length, 0);
});

test('G14e0-5: fences hold — no hex, flagged eleven, CRLF preserved', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 11);
  assert.equal(count(/var\(--/g), 3320 /* Load/Nav 2026-12-21: bottom-nav badge max-width token read */ /* G14i9: 18 token reads */) /* G14i3-i5 re-pin: 45 token reads */ /* topbar-icons re-pin: 36 token reads */ // G14i2 re-pin: 22 token reads // G14i1 re-pin: 6 grid token reads // G14h9 re-pin: 20 modal + 3 gutter token reads // G14h7 re-pin: 22 modal + 9 gutter token reads // G14h5 re-pin: 10 px token reads // G14g9 re-pin: 24 px token reads // G14g6 re-pin: 24 px token reads; // G14g5 re-pin: 31 space token reads // G14g3 re-pin: 24 space token reads // G14g0 re-pin: 24 space token reads // G14f6 re-pin: 24 px token reads // G14f3 re-pin: five mono token reads // G14f1 re-pin: ten token reads
  assert.equal(count(/overflow-wrap: anywhere/g), 562);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
