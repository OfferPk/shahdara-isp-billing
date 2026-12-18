// CSS Phase 4 G13t3 — tokens dashboard shadow 2 (tokens.css
// only). Census at base: dashboard.css carries 10 literal
// box-shadow sites over 9 distinct theme-frozen color-mix
// values (the G13s8 first nine now ride their tokens via
// G13t0). This naming slice names the remaining nine
// distinct values in dashboard file order at their exact
// geometry, hue and alpha. No consumer change, no new hex,
// no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dash = strip(read('dashboard.css'));

const NAMED = [
  ['--dash-shadow-1-3-black8',
    '0 1px 3px color-mix(in srgb, black 8%, transparent)'],
  ['--dash-shadow-1-4-tint4',
    '0 1px 4px color-mix(in srgb, var(--dash-shadow) 4%, transparent)'],
  ['--dash-shadow-2-10-tint5',
    '0 2px 10px color-mix(in srgb, var(--dash-shadow) 5%, transparent)'],
  ['--dash-shadow-6-18-brand12',
    '0 6px 18px color-mix(in srgb, var(--color-brand-600) 12%, transparent)'],
  ['--dash-shadow-1-3-black4',
    '0 1px 3px color-mix(in srgb, black 4%, transparent)'],
  ['--dash-shadow-20-45-black20',
    '0 20px 45px color-mix(in srgb, black 20%, transparent)'],
  ['--dash-shadow-1-3-black6',
    '0 1px 3px color-mix(in srgb, black 6%, transparent)'],
  ['--dash-shadow-4-16-tint6',
    '0 4px 16px color-mix(in srgb, var(--dash-shadow) 6%, transparent)'],
  ['--dash-shadow-4-16-black25',
    '0 4px 16px color-mix(in srgb, black 25%, transparent)'],
];

test('G13t3-1: nine exact shadow tokens defined once', () => {
  for (const [name, value] of NAMED) {
    assert.equal(tokens.split(name + ':').length - 1, 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13t3-2: named values ride as dashboard tokens', () => {
  // G13t5 consumer slice: the ten literal sites ride these
  // nine exact-value tokens, closing the shadow lane.
  const shadows = [...dash.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  const literal = shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')); // slot4 inset focus rings are token-coloured, not elevation literals
  assert.equal(shadows.length, 33); // slot4 focus ring: two inset rings
  assert.equal(literal.length, 0);
  assert.equal(new Set(literal).size, 0);
  for (const [name] of NAMED) {
    assert.ok(shadows.includes('var(' + name + ')'), name);
  }
});

test('G13t3-3: tokens sit in root elevation, before dark', () => {
  const rootAt = tokens.indexOf('--elevation-1:');
  const darkAt = tokens.indexOf('[data-theme="dark"]');
  for (const [name] of NAMED) {
    const at = tokens.indexOf(name + ':');
    assert.ok(at > rootAt && at < darkAt, name);
  }
});

test('G13t3-4: dashboard consumer rides each token', () => {
  // G13t5: tint4 rides two sites, the other eight one each.
  for (const [name] of NAMED) {
    const want = name === '--dash-shadow-1-4-tint4' ? 2 : 1;
    assert.equal(dash.split('var(' + name + ')').length - 1, want, name);
  }
});

test('G13t3-5: every distinct literal is now named', () => {
  const shadows = [...dash.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  const literal = [...new Set(shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')))]; // slot4 inset focus rings
  const named = new Set(NAMED.map(([, v]) => v));
  assert.equal(literal.filter((v) => !named.has(v)).length, 0);
  assert.ok(tokens.includes('--elevation-1: 0 8px 24px'));
  assert.ok(tokens.includes('--elevation-2: 0 24px 80px'));
});
