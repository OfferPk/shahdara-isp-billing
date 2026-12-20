// CSS Phase 4 G14h1 — dashboard modal ride. The thirteen
// modal widths G14h0 named in tokens.css gain their
// consumer: all sixty-three dashboard sites (sixty-two
// modal cards plus the mef svg at the 840 step) ride
// var(--modal-w-<px>). Each token is defined once in
// :root and never redefined for dark or print, so every
// rendered width is identical. The briefing slip keeps
// its own unnamed literal width; grid tracks,
// letter-spacing fractions and one-off geometry stay
// literal for their own naming slices.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const WIDTHS = [[540, 1], [680, 3], [720, 2], [760, 2],
  [800, 1], [820, 6], [840, 5], [860, 5], [900, 11],
  [920, 2], [940, 4], [960, 18], [980, 3]];

test('G14h1: sixty-three modal sites ride their named widths', () => {
  let total = 0;
  for (const [w, n] of WIDTHS) {
    assert.equal(count(new RegExp(
      `max-width: var\\(--modal-w-${w}\\);`, 'g')), n, String(w));
    total += n;
  }
  assert.equal(total, 63);
  // The ridden literals are gone; the briefing slip stays.
  const literal = [...css.matchAll(/max-width:\s*([0-9]+)px;/g)]
    .map((m) => Number(m[1]));
  // G14h8 re-pin: the briefing slip rides --geom-480,
  // so no literal max-width remains in the sheet.
  assert.deepEqual(literal, []);
});

test('G14h1: modal tokens exact, defined once, never flipped', () => {
  for (const [w] of WIDTHS) {
    const defs = [...tokens.matchAll(new RegExp(
      `--modal-w-${w}\\s*:\\s*([^;]+);`, 'g'))];
    assert.equal(defs.length, 1, String(w));
    assert.equal(defs[0][1].trim(), `${w}px`, String(w));
  }
});

test('G14h1: px literal census drops by the slice', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 0); // G14h8: geometry rides close the px census // G14h8: geometry rides close the px census
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  // G14h8 re-pin: the last twelve ride geometry and
  // tracking tokens, so no px category remains.
  assert.deepEqual(by, {});
});

test('G14h1: tail is tracks, fractions and one-off geometry only', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  for (const [p] of px) {
    assert.ok(!/^(padding|margin|gap|border|inset|top|transform|outline|height|contain)/.test(p), p);
  }
  // No breakpoint token is borrowed for a modal width.
  assert.equal(count(/var\(--bp-/g), 0);
});

test('G14h1: sheet fences — var reads up sixty-three, rest unmoved', () => {
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
});
