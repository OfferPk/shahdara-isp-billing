// CSS Phase 4 G14e6 — dashboard font ride. The three
// literal sans stacks G14e1 pinned (briefing slip, fluid
// SVG card, fluid SVG alt card) ride the exact tokens
// G14e4 named for them; each token is defined once in
// :root and never redefined for dark or print, so the
// rides render identically in either theme. No literal
// font stack remains in dashboard.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('tokens.css');
const decls = [...css.matchAll(/(?<![\w-])([a-z][a-z-]*)\s*:\s*([^;{}]+);/g)]
  .map((m) => [m[1], m[2].trim()]);
const count = (re) => (css.match(re) || []).length;
const values = (prop) => decls.filter(([p]) => p === prop).map(([, v]) => v);

test('G14e6-1: font-family census exact, every stack token-ridden', () => {
  assert.deepEqual(values('font-family'), [
    'inherit',
    'var(--font-system)',
    'inherit',
    'var(--font-system-ui)',
    'var(--font-system-compact)',
    'var(--font-sans)',
  ]);
});

test('G14e6-2: each ride sits on its own site, exactly once', () => {
  assert.match(css, /\.briefing-slip \{[^}]*font-family: var\(--font-system\);/);
  assert.match(css, /\.dash-svg-fluid \{[^}]*font-family: var\(--font-system-ui\);/);
  assert.match(css, /\.dash-svg-fluid-alt \{[^}]*font-family: var\(--font-system-compact\);/);
  for (const n of ['--font-system', '--font-system-ui', '--font-system-compact']) {
    assert.equal(css.split('var(' + n + ')').length - 1, 1, n);
  }
});

test('G14e6-3: no literal stack spelling survives in the sheet', () => {
  for (const stack of [
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    'system-ui, -apple-system, sans-serif',
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  ]) {
    assert.ok(!css.includes(stack), stack);
  }
  assert.equal(count(/BlinkMacSystemFont/g), 0);
});

test('G14e6-4: tokens exact, defined once, never redefined', () => {
  for (const def of [
    '--font-system: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;',
    '--font-system-ui: system-ui, -apple-system, sans-serif;',
    '--font-system-compact: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
  ]) {
    assert.equal(tokens.split(def).length - 1, 1, def);
  }
  // The sans token still leads with Inter, which is why
  // these sites needed their own exact names.
  assert.match(tokens, /--font-sans: "Inter", system-ui/);
});

test('G14e6-5: sheet fences — var reads up three, rest unmoved', () => {
  // G14f7 re-pin: twenty-four px rides add twenty-four var reads.
  assert.equal(count(/var\(--/g), 2586 /* slot2-css-1926: +14 var reads */) // receipt-unify pill 30 + tap inset: +4 var reads; // slot4 focus ring: two inset rings read border-width-3 + colour // slot4 intrinsic rows: two single-token reserves become calc sums // slot4 badge pairs: eight surface reads in the 60% mixes // G14h8: geometry rides add twelve var reads // G14h8: geometry rides add twelve var reads
  assert.equal(count(/#[0-9a-fA-F]{3,8}\b/g), 0);
  assert.equal(count(/!important/g), 19);
  assert.equal(count(/overflow-wrap: anywhere/g), 369);
  assert.equal(count(/rgba\(/g), 0);
});
