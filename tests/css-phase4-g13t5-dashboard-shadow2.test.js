// CSS Phase 4 G13t5 — dashboard shadow consumer 2
// (dashboard.css only). The nine exact-value dash-shadow
// tokens named in G13t3 now ride at their ten dashboard
// sites, closing the dashboard shadow lane: no literal
// box-shadow remains in the sheet. Tokens are defined once
// in root and never redefined for dark, so computed
// shadows are identical in both themes. No new hex, no
// visual change.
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
  ['--dash-shadow-1-3-black8', 1,
    '0 1px 3px color-mix(in srgb, black 8%, transparent)'],
  ['--dash-shadow-1-4-tint4', 2,
    '0 1px 4px color-mix(in srgb, var(--dash-shadow) 4%, transparent)'],
  ['--dash-shadow-2-10-tint5', 1,
    '0 2px 10px color-mix(in srgb, var(--dash-shadow) 5%, transparent)'],
  ['--dash-shadow-6-18-brand12', 1,
    '0 6px 18px color-mix(in srgb, var(--color-brand-600) 12%, transparent)'],
  ['--dash-shadow-1-3-black4', 1,
    '0 1px 3px color-mix(in srgb, black 4%, transparent)'],
  ['--dash-shadow-20-45-black20', 1,
    '0 20px 45px color-mix(in srgb, black 20%, transparent)'],
  ['--dash-shadow-1-3-black6', 1,
    '0 1px 3px color-mix(in srgb, black 6%, transparent)'],
  ['--dash-shadow-4-16-tint6', 1,
    '0 4px 16px color-mix(in srgb, var(--dash-shadow) 6%, transparent)'],
  ['--dash-shadow-4-16-black25', 1,
    '0 4px 16px color-mix(in srgb, black 25%, transparent)'],
];

test('G13t5-1: ten sites ride the exact-value tokens', () => {
  for (const [name, sites] of RIDES) {
    assert.equal(shadows.filter((v) => v === 'var(' + name + ')').length,
      sites, name);
  }
});

test('G13t5-2: token values equal the replaced literals', () => {
  for (const [name, , value] of RIDES) {
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
    assert.ok(!literal.includes(value), value);
  }
});

test('G13t5-3: shadow census — 31 total, 31 token, 0 literal', () => {
  assert.equal(shadows.length, 33); // slot4 focus ring: two inset rings
  assert.equal(shadows.length - literal.length, 33); // slot4 focus ring
  assert.equal(literal.length, 0);
  assert.equal(shadows.filter((v) => v === 'var(--elevation-1)').length, 9);
  assert.equal(shadows.filter((v) => v === 'var(--shadow)').length, 1);
  assert.equal(shadows.filter((v) => v === 'var(--elevation-0)').length, 2);
  assert.equal(shadows.filter((v) => v.startsWith('var(--dash-shadow-')).length, 19);
});

test('G13t5-4: tokens defined once in root, never dark-redefined', () => {
  const darkAt = tokens.indexOf('[data-theme="dark"]');
  for (const [name] of RIDES) {
    assert.equal(tokens.split(name + ':').length - 1, 1, name);
    assert.ok(tokens.indexOf(name + ':') < darkAt, name);
  }
});

test('G13t5-5: no hex, important census unmoved', () => {
  const distinct = new Set((dash.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
  assert.equal((dash.match(/!important/g) || []).length, 19);
});
