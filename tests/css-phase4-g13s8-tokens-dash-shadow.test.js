// CSS Phase 4 G13s8 — tokens dashboard shadow (tokens.css
// only). Census at base: dashboard.css carries 19 literal
// box-shadow sites over 18 distinct theme-frozen color-mix
// values (G13o4 audit). This bounded naming slice names the
// first nine distinct values in dashboard file order at
// their exact geometry, hue and alpha; the remaining nine
// distinct literals follow in a later tokens slice. No
// consumer change, no new hex, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dash = strip(read('dashboard.css'));

const NAMED = [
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

test('G13s8-1: nine exact shadow tokens defined once', () => {
  for (const [name, value] of NAMED) {
    assert.equal(tokens.split(name + ':').length - 1, 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13s8-2: named values ride as dashboard tokens', () => {
  // G13t0 consumer slice: the nine named literals ride their
  // exact-value tokens; G13t5 rode the last ten, leaving no
  // literal shadow site in dashboard.css.
  const shadows = [...dash.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  const literal = shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')); // slot4 inset focus rings are token-coloured, not elevation literals
  assert.equal(shadows.length, 33); // slot4 focus ring: two inset rings
  assert.equal(literal.length, 0); // G13t5: shadow lane closed
  assert.equal(new Set(literal).size, 0);
  for (const [name] of NAMED) {
    assert.ok(shadows.includes('var(' + name + ')'), name);
  }
});

test('G13s8-3: tokens sit in root elevation, before dark', () => {
  const rootAt = tokens.indexOf('--elevation-1:');
  const darkAt = tokens.indexOf('[data-theme="dark"]');
  for (const [name] of NAMED) {
    const at = tokens.indexOf(name + ':');
    assert.ok(at > rootAt && at < darkAt, name);
  }
});

test('G13s8-4: dashboard consumer rides each token once', () => {
  // G13t0: exactly one dashboard site per named token.
  for (const [name] of NAMED) {
    assert.equal(dash.split('var(' + name + ')').length - 1, 1, name);
  }
});

test('G13s8-5: no unnamed literal shadow remains', () => { // G13t5
  const shadows = [...dash.matchAll(/box-shadow\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim());
  const literal = [...new Set(shadows.filter((v) => !v.startsWith('var(') && !v.startsWith('inset 0 0 0 var(--border-width-3)')))]; // slot4 inset focus rings
  const named = new Set(NAMED.map(([, v]) => v));
  assert.equal(literal.filter((v) => !named.has(v)).length, 0); // G13t5
  assert.ok(tokens.includes('--elevation-1: 0 8px 24px'));
  assert.ok(tokens.includes('--elevation-2: 0 24px 80px'));
});
