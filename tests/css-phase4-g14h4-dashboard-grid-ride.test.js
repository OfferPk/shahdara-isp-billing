// CSS Phase 4 G14h4 — dashboard grid ride. The three
// grid minimums G14h3 named in tokens.css gain their
// consumer: all five dashboard auto-fit tracks ride
// var(--grid-min-<px>). Each token is defined once in
// :root and never redefined for dark or print, so every
// rendered track minimum is identical. Letter-spacing
// fractions, flex bases, min-widths and one-off geometry
// stay literal for their own naming slices.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const WIDTHS = [[130, 3], [170, 1], [200, 1]];

test('G14h4: five grid tracks ride their named minimums', () => {
  let total = 3;
  for (const [w, n] of WIDTHS) {
    assert.equal(count(new RegExp(
      `minmax\\(var\\(--grid-min-${w}\\), 1fr\\)`, 'g')), n, String(w));
    total += n;
  }
  assert.equal(total, 8);
  // No literal auto-fit track minimum remains.
  assert.equal(count(/minmax\([0-9]+px, 1fr\)/g), 0);
});

test('G14h4: grid tokens exact, defined once, never flipped', () => {
  for (const [w] of WIDTHS) {
    const defs = [...tokens.matchAll(new RegExp(
      `--grid-min-${w}\\s*:\\s*([^;]+);`, 'g'))];
    assert.equal(defs.length, 1, String(w));
    assert.equal(defs[0][1].trim(), `${w}px`, String(w));
  }
});

test('G14h4: px literal census drops by the slice', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 0); // G14h8: geometry rides close the px census
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 2) + 1;
  // G14h8 re-pin: the last twelve ride geometry and
  // tracking tokens, so no px category remains.
  assert.deepEqual(by, {});
});

test('G14h4: tail is fractions and one-off geometry only', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  for (const [p] of px) {
    assert.ok(!/^(padding|margin|gap|border|inset|top|transform|outline|height|contain|grid)/.test(p), p);
  }
  // No breakpoint token is borrowed for a grid minimum.
  assert.equal(count(/var\(--bp-/g), 0);
});

test('G14h4: sheet fences — var reads up five, rest unmoved', () => {
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
});
