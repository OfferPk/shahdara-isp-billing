// CSS Phase 4 G13aa2 — dashboard final audit. Sheet census at
// fresh main: every scale lane closed (hex, font, leading,
// radius, shadow, motion, z, border, outline, clip,
// important); the remaining literals are deliberate layout
// values with no token scale behind them, pinned exact here
// so a new literal anywhere fails this fence first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const count = (re) => (css.match(re) || []).length;
const values = (prop) => decls.filter(([p]) => p === prop).map(([, v]) => v);

test('G13aa2: fences hold — no hex, flagged nineteen, clip census', () => {
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  // G14e6 re-pin: three font rides add three var reads.
  // G14f7 re-pin: twenty-four px rides add twenty-four var reads.
  // G14g1 re-pin: twenty-four px rides add thirty-two var reads (calc sums).
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
  assert.equal(count(/overflow-wrap: break-word/g), 106);
  assert.equal(count(/overflow-wrap: normal/g), 3);
  assert.equal(count(/white-space: nowrap/g), 38);
});

test('G13aa2: scale lanes fully token-ridden', () => {
  for (const [prop, total] of [['font-size', 159], // fuel month input 16px floor adds one ['line-height', 21],
    ['box-shadow', 33], ['transition', 22], ['z-index', 2]]) { // slot4 focus ring: box-shadow 31 -> 33
    const vs = values(prop);
    assert.equal(vs.length, total, prop);
    assert.ok(vs.every((v) => v.includes('var(')), prop);
  }
  const radius = values('border-radius');
  assert.equal(radius.length, 145);
  assert.equal(radius.filter((v) => v.includes('var(')).length, 142);
  // The three literal radii are fifty-percent circles.
  assert.deepEqual(radius.filter((v) => !v.includes('var(')), ['50%', '50%', '50%']);
});

test('G13aa2: remaining px literals are layout, fully categorised', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  // G14f7 re-pin: twenty-four exact px sites ride tokens.
  // G14g1 re-pin: twenty-four more exact px sites ride tokens.
  // G14g7 re-pin: twenty-four geometry sites ride scale sums.
  assert.equal(px.length, 0); // G14h8: geometry rides close the px census // G14h8: geometry rides close the px census
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  // G14h8 re-pin: the last twelve ride geometry and
  // tracking tokens, so no px category remains.
  assert.deepEqual(by, {});
  // No spacing, border or radius px literal hides in the tail.
  for (const p of Object.keys(by)) {
    assert.ok(!/^(padding|margin|gap|border|inset)/.test(p), p);
  }
});

test('G13aa2: viewport, tracking, weight and rgb tails pinned', () => {
  // Modal viewport-width twins of the max-width caps.
  assert.equal(count(/-?\d+vw\b/g), 24);
  const tracking = values('letter-spacing');
  assert.equal(tracking.length, 18); // slot4 Urdu RTL reset adds letter-spacing: normal
  assert.equal(tracking.filter((v) => v.endsWith('em')).length, 13);
  // Numeric weights: no weight token scale exists to ride.
  const weights = values('font-weight');
  assert.equal(weights.length, 80); // slot4 selected-state bold step
  assert.deepEqual([...new Set(weights)].sort(), ['400', '600', '700', '800']);
  // Three rgb sites: two dark summary tints, one print ink.
  assert.equal(count(/\brgb\(/g), 3);
  assert.match(css, /\[data-theme="dark"\] \.summary-daily-closing \{[^}]*rgb\(37 99 235 \/ 5%\)[^}]*rgb\(37 99 235 \/ 22%\)/);
  assert.match(css, /\.briefing-slip \{[^}]*rgb\(24 46 42\) !important;/);
  assert.equal(count(/color-mix\(/g), 103); // slot4 badge pairs: eight badge backgrounds ride color-mix
});

test('G13aa2: media scale, dark, print and motion census', () => {
  const widths = [...css.matchAll(/@media \((?:max|min)-width: (\d+)px\)/g)]
    .map((m) => m[1]).sort();
  assert.deepEqual(widths, ['1150', '380', '380', '620', '620', '620', '620', '620',
    '640', '640', '640', '700', '800', '800']);
  assert.equal(count(/@media \(hover: hover\)/g), 32);
  assert.equal(count(/forced-colors/g), 4); // slot4 selected-state Highlight outline
  assert.equal(count(/prefers-contrast/g), 3);
  assert.equal(count(/@media print/g), 1);
  assert.equal(count(/\[data-theme="dark"\]/g), 198); // slot4 selected-state dark twin
  assert.equal(count(/@keyframes/g), 5);
});
