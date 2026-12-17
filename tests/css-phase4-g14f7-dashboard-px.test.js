// CSS Phase 4 G14f7 — dashboard px spacing slice. The first
// twenty-four remaining px literals in file order whose value
// has an exact, semantically matching token ride that token:
// touch-target min-heights, focus outline offsets, progress
// bar heights, hover nudges, underline offset and intrinsic
// row sizes. Each token is defined once in tokens.css and
// never redefined for dark or print, so nothing renders
// differently. Layout widths and icon geometry stay literal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);

test('G14f7: twenty-four exact sites ride their tokens', () => {
  assert.equal(count(/min-height: var\(--btn-min-h\)/g), 8);
  assert.equal(count(/outline-offset: var\(--space-0-5\)/g), 7);
  assert.equal(count(/height: var\(--space-1-5\)/g), 2);
  assert.equal(count(/translateX\(var\(--space-0-5\)\)/g), 2);
  assert.equal(count(/text-underline-offset: var\(--space-0-5\)/g), 1);
  assert.equal(count(/contain-intrinsic-size: auto var\(--space-6\)/g), 3);
  assert.equal(count(/outline-offset: var\(--space-0-25\)/g), 2); // G14g1: second offset rides too
  // The ridden literals are gone; G14g1 rides the last 1px offset too.
  assert.equal(count(/min-height: 44px/g), 0);
  assert.equal(count(/outline-offset: 2px/g), 0);
  assert.equal(count(/outline-offset: 1px/g), 0); // G14g1: rides --space-0-25
  assert.equal(count(/contain-intrinsic-size: auto 24px/g), 0);
});

test('G14f7: ridden tokens exact, defined once, never flipped', () => {
  for (const [name, value] of [['--btn-min-h', '44px'],
    ['--space-0-5', '2px'], ['--space-0-25', '1px'],
    ['--space-1-5', '6px'], ['--space-6', '24px']]) {
    const defs = [...tokens.matchAll(new RegExp(`${name}\\s*:\\s*([^;]+);`, 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
});

test('G14f7: px literal census drops by the slice', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 12); // G14h4: grid minimums ride tokens // G14g7: twenty-four more ride
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  assert.deepEqual(by, {
    'max-width': 1, // G14h4: grid tracks leave the px tail
    'letter-spacing': 4, flex: 2, 'min-width': 2,
    'min-height': 1, 'max-height': 1, width: 1, // G14g7: geometry rides
  });
});

test('G14f7: no spacing px literal hides in the tail', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  for (const [p] of px) {
    assert.ok(!/^(padding|margin|gap|border|inset)/.test(p), p);
  }
  // Remaining min-heights are layout sizes, not the touch step.
  const mins = decls.filter(([p, v]) => p === 'min-height' && v.endsWith('px'))
    .map(([, v]) => v);
  assert.ok(!mins.includes('44px'));
});

test('G14f7: sheet fences — var reads up twenty-four, rest unmoved', () => {
  assert.equal(count(/var\(--/g), 2470); // G14h4: grid rides add five var reads // G14h4: grid rides add five var reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 357);
});
