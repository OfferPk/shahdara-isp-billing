// CSS Phase 4 G49b — dashboard spacing. Every exact-scale
// padding, margin, gap and border-radius literal in
// dashboard.css rides the spacing and radius tokens,
// value-identical. Off-scale values (6, 9, 14px padding,
// 4 and 16px radius and friends) have no token and stay
// literal; literals inside var() fallbacks are not spacing
// values and stay too. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SPACE = new Set(['4', '8', '10', '12', '16', '20', '24', '28', '32']);
const RADIUS = new Set(['3', '4', '5', '6', '8', '9', '10', '12', '14', '16', '18', '24', '999']); // G13l5: 3/4 named, 5/6/9/16 from G13l0
const css = strip(read('dashboard.css'));

test('G49b: no exact-scale spacing or radius literal remains in dashboard.css', () => {
  const decl = /(padding|margin|gap|row-gap|column-gap|border-radius|border-(?:top|bottom)-(?:left|right)-radius)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?\s*:\s*([^;{}]+)/g;
  for (const m of css.matchAll(decl)) {
    const scale = m[1].includes('radius') ? RADIUS : SPACE;
    const outside = m[2].replace(/(?:var|env)\([^)]*\)/g, '');
    for (const px of outside.matchAll(/(?<![\w.-])(\d+)px\b/g)) {
      assert.ok(!scale.has(px[1]), `dashboard.css: ${m[1]} exact literal ${px[0]} in "${m[2].trim()}"`);
    }
  }
});

test('G49b: padding sites ride tokens', () => {
  assert.ok(css.includes('table th.dash-cell-pad-lg { padding: var(--space-2-5) var(--space-3); overflow-wrap: anywhere; }')); // G13y9: padded cells wrap long words
  assert.ok(css.includes('padding: var(--space-1) var(--space-2-5);'));
  assert.ok(css.includes('padding: 0 var(--space-3);'));
});

test('G49b: margin sites ride tokens', () => {
  assert.ok(css.includes('margin-top: var(--space-2-5);'));
  assert.ok(css.includes('margin-bottom: var(--space-2);'));
  assert.ok(css.includes('margin: var(--space-2-5) 0 var(--space-3);'));
});

test('G49b: radius sites ride the ds radius token', () => {
  assert.ok(css.includes('border-radius: var(--ds-radius);'));
  assert.ok(!css.includes('border-radius: 12px;'));
});

test('G49b: off-scale values and var fallbacks stay literal', () => {
  assert.ok(css.includes('padding: calc(var(--space-2) + var(--space-0-25)) var(--space-2-5);')) // G13dj sum spelling, same 9px;
  assert.ok(css.includes('padding: var(--space-2-5) calc(var(--space-2-5) + var(--space-1));')); // G13cv: 14px rides the scale sum, value-identical
  assert.ok(css.includes('border-radius: var(--radius-16);')); // G13l5: exact value named, site rides it
  assert.ok(css.includes('border-radius: var(--radius-4);')); // G13l5: exact value named, site rides it
  // G49e removed the stale px fallbacks; tokens.css defines
  // every token, so the bare form computes identically.
  assert.ok(css.includes('padding: var(--space-4) var(--space-5);'));
});
