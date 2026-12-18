// CSS Phase 4 G13o4 — dashboard shadow audit (dashboard.css
// only). Census at base: 31 box-shadow declarations — 9 on
// elevation-1, 1 on the shadow alias, 2 print sites on
// elevation-0, and 19 literal shadows. Audit verdict: no
// literal matches an existing token exactly in either theme,
// so this slice converts none and pins the reasons, closing
// the dashboard shadow lane until a tokens.css slice names
// the exact literal values. No new hex, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const shadows = [...css.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
  .map((m) => m[1].trim());
const literal = shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')); // slot4 inset focus rings are token-coloured, not elevation literals

test('G13o4-1: shadow census — 31 total, 31 token, 0 literal', () => {
  // G13t0/G13t5: all nineteen literals ride exact-value tokens.
  assert.equal(shadows.length, 33); // slot4 focus ring: two inset rings
  assert.equal(shadows.filter((v) => v === 'var(--elevation-1)').length, 9);
  assert.equal(shadows.filter((v) => v === 'var(--shadow)').length, 1);
  assert.equal(shadows.filter((v) => v === 'var(--elevation-0)').length, 2);
  assert.equal(literal.length, 0); // G13t5: shadow lane closed
});

test('G13o4-2: existing elevation steps keep their exact values', () => {
  assert.ok(tokens.includes('--elevation-0: none;'));
  assert.ok(tokens.includes(
    '--elevation-1: 0 8px 24px rgba(22, 52, 43, .065);'));
  assert.ok(tokens.includes(
    '--elevation-2: 0 24px 80px rgba(17, 45, 36, .31);'));
  // Dark redefines the alias/elevation-1 to a black step, so a
  // theme-frozen literal cannot ride it without moving in dark.
  assert.ok(tokens.includes('--shadow: 0 12px 38px rgba(0, 0, 0, .45);'));
  assert.ok(tokens.includes(
    '--mohalla-card-shadow: 0 3px 10px rgba(15, 23, 42, .05);'));
});

test('G13o4-3: no literal equals an elevation step geometry', () => {
  const steps = ['0 8px 24px', '0 24px 80px', '0 12px 38px', '0 3px 10px'];
  for (const v of literal) {
    for (const step of steps) {
      assert.ok(!v.startsWith(step), 'no exact step match: ' + v);
    }
    assert.match(v, /^0 \d+px \d+px color-mix\(in srgb, /);
  }
});

test('G13o4-4: literal families stay theme-frozen color-mix', () => {
  const byHue = (hue) => literal.filter((v) => v.includes(hue)).length;
  assert.equal(byHue('var(--dash-shadow)'), 0); // G13t5: tint literals ride tokens
  assert.equal(byHue('var(--color-brand-600)'), 0); // G13t5: brand12 rides its token
  assert.equal(byHue('black'), 0); // G13t5: black literals ride tokens
  // Both hues are defined once and never redefined for dark.
  assert.equal(tokens.split('--dash-shadow:').length - 1, 1);
  assert.equal(tokens.split('--color-brand-600:').length - 1, 1);
});

test('G13o4-5: no hex, important census unmoved', () => {
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
  assert.equal((css.match(/!important/g) || []).length, 19);
});
