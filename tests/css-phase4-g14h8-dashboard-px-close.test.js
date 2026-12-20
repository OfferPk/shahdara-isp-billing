// CSS Phase 4 G14h8 — dashboard px close. The twelve
// tracking and geometry names G14h6 defined in
// tokens.css gain their consumer: the final twelve px
// literals in dashboard.css — four letter-spacing
// fractions and eight one-off widths and heights —
// ride var(--tracking-*) and var(--geom-<px>). Each
// token is defined once in :root and never redefined
// for dark or print, so every rendered value is
// identical and the dashboard px-literal census
// closes at zero. No breakpoint or grid token is
// borrowed across meaning.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const count = (re) => (css.match(re) || []).length;
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const RIDES = [
  'letter-spacing: var(--tracking-neg-0-3);',
  'min-height: var(--geom-190);',
  'max-height: var(--geom-380);',
  'flex: 1 1 var(--geom-280);',
  'max-width: var(--geom-480);',
  'letter-spacing: var(--tracking-0-5);',
  'letter-spacing: var(--tracking-neg-0-2);',
  'letter-spacing: var(--tracking-0-6);',
  'min-width: var(--geom-180);',
  'min-width: var(--geom-220);',
  'flex: 1 1 var(--geom-200);',
  'width: var(--geom-190);', // fuel month input widened for 16px floor
];
const NAMES = [
  ['--tracking-neg-0-3', '-0.3px'],
  ['--tracking-neg-0-2', '-0.2px'],
  ['--tracking-0-5', '0.5px'],
  ['--tracking-0-6', '0.6px'],
  ...[170, 180, 190, 200, 220, 280, 380, 480]
    .map((w) => ['--geom-' + w, w + 'px']),
];

test('G14h8: the final twelve sites ride their named tokens', () => {
  for (const decl of RIDES) {
    assert.equal(css.split(decl).length - 1, 1, decl);
  }
  assert.equal(RIDES.length, 12);
});

test('G14h8: tracking and geometry tokens exact, defined once, never flipped', () => {
  for (const [name, value] of NAMES) {
    const defs = [...tokens.matchAll(new RegExp(
      name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
});

test('G14h8: px literal census closes at zero', () => {
  const px = decls.filter(([, v]) => !v.includes('var(') && /-?\d+(\.\d+)?px/.test(v));
  assert.equal(px.length, 0);
  const by = {};
  for (const [p] of px) by[p] = (by[p] || 0) + 1;
  assert.deepEqual(by, {});
});

test('G14h8: no borrowed scale — breakpoint and grid names stay out', () => {
  assert.equal(count(/var\(--bp-/g), 0);
  // The geometry rides are the only new reads: each
  // named token is read exactly once in the sheet.
  // --geom-190 is read twice (min-height + fuel month width) and
  // --geom-170 is now unread; every other named token reads once.
  const reads = { '--geom-170': 0, '--geom-190': 2 };
  for (const [name] of NAMES) {
    assert.equal(count(new RegExp(
      'var\\(' + name.replace(/-/g, '\\-') + '\\)', 'g')), reads[name] ?? 1, name);
  }
});

test('G14h8: sheet fences — var reads up twelve, rest unmoved', () => {
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes
  assert.equal(count(/#[3-9a-fA-F]{0,8}\b/g), 87);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
});
