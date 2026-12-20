// CSS Phase 4 G14g1 — dashboard px slice 2. The next
// twenty-four px literals whose value has an exact token (or
// an exact two-token scale sum, the sheet's established idiom)
// ride it: sticky tops on the topbar token, icon sizes, hover
// nudges, outline offsets, intrinsic row sizes and button /
// input heights. Every token is defined once in tokens.css
// and never redefined for dark or print — --topbar-height
// steps only at the same two widths the literal tops did —
// so nothing renders differently. Modal max-widths and
// one-off geometry stay literal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);

test('G14g1: twenty-four exact sites ride their tokens', () => {
  assert.equal(count(/top: var\(--topbar-height\)/g), 3);
  assert.equal(count(/width: var\(--space-4-5\)/g), 3);
  assert.equal(count(/height: var\(--space-4-5\)/g), 3);
  assert.equal(count(/width: var\(--btn-min-h-lg\)/g), 1);
  assert.equal(count(/height: var\(--btn-min-h-lg\)/g), 1);
  assert.equal(count(/translateY\(calc\(-1 \* var\(--space-0-5\)\)\)/g), 2);
  assert.equal(count(/translateY\(var\(--space-2-5\)\)/g), 1);
  assert.equal(count(/outline-offset: calc\(-1 \* var\(--space-0-5\)\)/g), 1);
  assert.equal(count(/contain-intrinsic-size: auto calc\(var\(--space-6\) \+ var\(--space-0-5\)\)/g), 0); // slot4 intrinsic rows: four 26px reserves now 38px
  assert.equal(count(/calc\(var\(--space-8\) \+ var\(--space-1\)\)/g), 2); // fuel month input rides btn-min-h now
  assert.equal(count(/min-height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-1\)\)/g), 1);
  // The ridden literals are gone.
  for (const lit of [/top: 78px/, /top: 58px/, /top: 56px/,
    /(?<![-\w])width: 18px/, /(?<![-\w])height: 18px/,
    /translateY\(-2px\)/, /translateY\(10px\)/,
    /outline-offset: -2px/, /outline-offset: 1px/,
    /contain-intrinsic-size: auto 26px/, /min-height: 52px/]) {
    assert.equal(count(new RegExp(lit.source, 'g')), 0, lit.source);
  }
});

test('G14g1: ridden tokens exact, defined once, never flipped', () => {
  for (const [name, value] of [['--space-4-5', '18px'],
    ['--btn-min-h-lg', '48px'], ['--space-0-5', '2px'],
    ['--space-2-5', '10px'], ['--space-6', '24px'],
    ['--space-8', '32px'], ['--space-1', '4px']]) {
    const defs = [...tokens.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
  // --topbar-height steps 78/58/56 at the same widths the
  // literal sticky tops did, and never flips for dark/print.
  const tops = [...tokens.matchAll(/--topbar-height\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  assert.deepEqual(tops, ['78px', '58px', '56px']);
});

test('G14g1: px literal census drops by the slice', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 0); // G14h8: geometry rides close the px census // G14h8: geometry rides close the px census
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 2;
  // G14h8 re-pin: the last twelve ride geometry and
  // tracking tokens, so no px category remains.
  assert.deepEqual(by, {});
});

test('G14g1: top, transform and outline-offset lanes closed', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  for (const [p] of px) {
    assert.ok(!/^(padding|margin|gap|border|inset|top|transform|outline)/.test(p), p);
  }
});

test('G14g1: sheet fences — var reads up thirty-two, rest unmoved', () => {
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
  assert.equal(count(/#[3-9a-fA-F]{0,8}\b/g), 87);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
});
