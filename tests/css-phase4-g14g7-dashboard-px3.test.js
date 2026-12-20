// CSS Phase 4 G14g7 — dashboard px slice 3. The next
// twenty-four px literals whose value is an exact token
// scale sum (the sheet's established idiom, extended to
// three steps for the larger geometry) ride it: quick-action
// tile and icon sizes, home KPI/button geometry, worklist
// intrinsic rows and column floors, the mobile modal chrome
// inset and the hundred-pixel column. Every token is defined
// once in tokens.css and never redefined for dark or print,
// so nothing renders differently. Modal max-widths, grid
// tracks and letter-spacing fractions stay literal — naming
// those belongs to the tokens lane, and no breakpoint token
// is borrowed across meaning.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);

test('G14g7: twenty-four exact sites ride their scale sums', () => {
  assert.equal(count(/min-height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-2-5\)\)/g), 1);
  assert.equal(count(/min-height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-1-5\)\)/g), 2);
  assert.equal(count(/min-height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-0-5\)\)/g), 1);
  assert.equal(count(/(?<![-\w])width: calc\(var\(--space-6\) \+ var\(--space-1-5\)\)/g), 1);
  assert.equal(count(/(?<![-\w])height: calc\(var\(--space-6\) \+ var\(--space-1-5\)\)/g), 2); // receipt-unify pill 30
  assert.equal(count(/(?<![-\w])width: calc\(var\(--space-4\) \+ var\(--space-0-25\)\)/g), 1);
  assert.equal(count(/(?<![-\w])height: calc\(var\(--space-4\) \+ var\(--space-0-25\)\)/g), 1);
  assert.equal(count(/min-height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-3-5\)\)/g), 1);
  assert.equal(count(/(?<![-\w])width: calc\(var\(--space-8\) \+ var\(--space-2\)\)/g), 1);
  assert.equal(count(/(?<![-\w])height: calc\(var\(--space-8\) \+ var\(--space-2\)\)/g), 1);
  assert.equal(count(/min-height: calc\(var\(--space-8\) \+ var\(--space-2\)\)/g), 2);
  assert.equal(count(/(?<![-\w])height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-2\)\)/g), 1);
  assert.equal(count(/min-height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-2\)\)/g), 1);
  assert.equal(count(/contain-intrinsic-size: auto calc\(var\(--btn-min-h\) - var\(--space-0-25\)\)/g), 1);
  assert.equal(count(/contain-intrinsic-size: auto calc\(var\(--space-8\) - var\(--space-0-25\)\)/g), 0); // slot4 intrinsic rows: upsell 31px reserve now 38px
  assert.equal(count(/(?<![-\w])height: calc\(var\(--btn-min-h-lg\) \+ var\(--space-1\)\)/g), 1);
  assert.equal(count(/(?<![-\w])width: calc\(var\(--btn-min-h-lg\) \+ var\(--space-8\) \+ var\(--space-2-5\)\)/g), 1);
  assert.equal(count(/min-width: calc\(var\(--btn-min-h-lg\) \+ var\(--space-8\) \+ var\(--space-2-5\)\)/g), 1);
  assert.equal(count(/(?<![-\w])height: calc\(var\(--btn-min-h-lg\) \+ var\(--btn-min-h-lg\) \+ var\(--space-5\)\)/g), 1);
  assert.equal(count(/max-height: calc\(100dvh - var\(--space-8\) - var\(--space-8\) - var\(--space-1\)\)/g), 1);
  assert.equal(count(/flex: 0 1 calc\(var\(--bottom-nav-height\) \+ var\(--btn-min-h-lg\) \+ var\(--space-1-5\)\)/g), 1);
  assert.equal(count(/(?<![-\w])width: calc\(var\(--btn-min-h-lg\) \+ var\(--btn-min-h-lg\) \+ var\(--space-1\)\)/g), 1);
  // The ridden literals are gone.
  for (const lit of [/min-height: 58px/, /min-height: 54px/,
    /min-height: 50px/, /(?<![-\w])width: 30px/,
    /(?<![-\w])height: 30px/, /(?<![-\w])width: 17px/,
    /(?<![-\w])height: 17px/, /min-height: 62px/,
    /(?<![-\w])width: 40px/, /(?<![-\w])height: 40px/,
    /min-height: 40px/, /(?<![-\w])height: 56px/,
    /min-height: 56px/, /contain-intrinsic-size: auto 43px/,
    /contain-intrinsic-size: auto 31px/, /(?<![-\w])height: 52px/,
    /(?<![-\w])width: 90px/, /min-width: 90px/,
    /(?<![-\w])height: 116px/, /calc\(100dvh - 68px\)/,
    /flex: 0 1 118px/, /(?<![-\w])width: 100px/]) {
    assert.equal(count(new RegExp(lit.source, 'g')), 0, lit.source);
  }
});

test('G14g7: ridden tokens exact, defined once, never flipped', () => {
  for (const [name, value] of [['--btn-min-h-lg', '48px'],
    ['--btn-min-h', '44px'], ['--bottom-nav-height', '64px'],
    ['--space-0-25', '1px'], ['--space-0-5', '2px'],
    ['--space-1', '4px'], ['--space-1-5', '6px'],
    ['--space-2', '8px'], ['--space-2-5', '10px'],
    ['--space-3-5', '14px'], ['--space-4', '16px'],
    ['--space-5', '20px'], ['--space-6', '24px'],
    ['--space-8', '32px']]) {
    const defs = [...tokens.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
});

test('G14g7: px literal census drops by the slice', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 0); // G14h8: geometry rides close the px census // G14h8: geometry rides close the px census
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  // G14h8 re-pin: the last twelve ride geometry and
  // tracking tokens, so no px category remains.
  assert.deepEqual(by, {});
});

test('G14g7: tail is modal widths, tracks and fractions only', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  for (const [p] of px) {
    assert.ok(!/^(padding|margin|gap|border|inset|top|transform|outline|height|contain)/.test(p), p);
  }
  // No breakpoint token is borrowed for a modal width.
  // G14h0 re-pin: --modal-w-<px> now names the widths in
  // tokens.css; dashboard sites stay literal until the
  // dashboard consumer slice rides them.
  assert.equal(count(/var\(--bp-/g), 0);
});

test('G14g7: sheet fences — var reads up fifty-four, rest unmoved', () => {
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
});
