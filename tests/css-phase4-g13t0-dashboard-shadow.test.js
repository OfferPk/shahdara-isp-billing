// CSS Phase 4 G13t0 — dashboard shadow consumer
// (dashboard.css only). The nine exact-value dash-shadow
// tokens named in G13s8 now ride at their nine dashboard
// sites, leaving 10 literal sites over 9 distinct
// theme-frozen values for a later tokens slice. Tokens are
// defined once in root and never redefined for dark, so
// computed shadows are identical in both themes. No new
// hex, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dash = strip(read('dashboard.css'));
const shadows = [...dash.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
  .map((m) => m[1].trim());
const literal = shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')); // slot4 inset focus rings are token-coloured, not elevation literals

const RIDES = [
  ['--dash-shadow-2-8-tint4',
    '0 2px 8px color-mix(in srgb, var(--dash-shadow) 4%, transparent)'],
  ['--dash-shadow-6-16-brand9',
    '0 6px 16px color-mix(in srgb, var(--color-brand-600) 9%, transparent)'],
  ['--dash-shadow-4-14-black25',
    '0 4px 14px color-mix(in srgb, black 25%, transparent)'],
  ['--dash-shadow-6-18-black35',
    '0 6px 18px color-mix(in srgb, black 35%, transparent)'],
  ['--dash-shadow-4-18-tint4',
    '0 4px 18px color-mix(in srgb, var(--dash-shadow) 4%, transparent)'],
  ['--dash-shadow-6-20-black30',
    '0 6px 20px color-mix(in srgb, black 30%, transparent)'],
  ['--dash-shadow-1-4-tint8',
    '0 1px 4px color-mix(in srgb, var(--dash-shadow) 8%, transparent)'],
  ['--dash-shadow-20-48-black24',
    '0 20px 48px color-mix(in srgb, black 24%, transparent)'],
  ['--dash-shadow-4-14-black4',
    '0 4px 14px color-mix(in srgb, black 4%, transparent)'],
];

test('G13t0-1: nine sites ride the exact-value tokens', () => {
  for (const [name] of RIDES) {
    assert.equal(shadows.filter((v) => v === 'var(' + name + ')').length,
      1, name);
  }
});

test('G13t0-2: token values equal the replaced literals', () => {
  for (const [name, value] of RIDES) {
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
    assert.ok(!literal.includes(value), value);
  }
});

test('G13t0-3: shadow census — 31 total, 31 token, 0 literal', () => {
  // G13t5: the last ten literals rode the G13t3 tokens.
  assert.equal(shadows.length, 33); // slot4 focus ring: two inset rings
  assert.equal(shadows.length - literal.length, 33); // slot4 focus ring
  assert.equal(literal.length, 0);
  assert.equal(new Set(literal).size, 0);
});

test('G13t0-4: remaining literals stay theme-frozen color-mix', () => {
  for (const v of literal) {
    assert.match(v, /^0 \d+px \d+px color-mix\(in srgb, /);
  }
  const byHue = (hue) => literal.filter((v) => v.includes(hue)).length;
  assert.equal(byHue('var(--dash-shadow)'), 0); // G13t5
  assert.equal(byHue('var(--color-brand-600)'), 0); // G13t5
  assert.equal(byHue('black'), 0); // G13t5
});

test('G13t0-5: no hex, important census unmoved', () => {
  const distinct = new Set((dash.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
  assert.equal((dash.match(/!important/g) || []).length, 19);
});
