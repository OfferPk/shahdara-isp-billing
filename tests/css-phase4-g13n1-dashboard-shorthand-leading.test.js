// CSS Phase 4 G13n1 — dashboard shorthand leading.
// G13m8 rode the 17 exact-value dashboard.css longhand
// line-heights on the --leading-* tokens and named the 23
// font-shorthand leadings (1.2 x12, 1.3 x8, 1 x2, 1.25 x1, all
// exact-token values) for the next bounded slice. This slice
// rides all 23 on those tokens at identical values — visual
// no-op in both themes, no new token, no new hex, parity
// untouched. The 4 unmatched longhands (1.35 x2, 1.55, 18px)
// stay literal until a tokens.css slice names them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const dash = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const SCALE = { '--leading-1': '1', '--leading-1-2': '1.2',
  '--leading-1-25': '1.25', '--leading-1-3': '1.3' };

test('G13n1-1: ridden leading tokens defined once at exact values', () => {
  for (const [name, value] of Object.entries(SCALE)) {
    const defs = [...tokens.matchAll(new RegExp(name.replace(/-/g, '\\-') + ':\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name + ' defined once');
    assert.equal(defs[0][1].trim(), value, name + ' value');
  }
});

test('G13n1-2: 23 shorthand leadings ride tokens, per-value census', () => {
  const want = { '--leading-1': 2, '--leading-1-2': 12,
    '--leading-1-25': 1, '--leading-1-3': 8 };
  let total = 0;
  for (const [name, n] of Object.entries(want)) {
    const got = (dash.match(new RegExp('font:[^;]*?/var\\(' +
      name.replace(/-/g, '\\-') + '\\)', 'g')) || []).length;
    assert.equal(got, n, name);
    total += got;
  }
  assert.equal(total, 23);
});

test('G13n1-3: no literal shorthand leading remains', () => {
  const lits = [...dash.matchAll(/font:[^;]*?\/([0-9.]+)\s/g)].map((m) => m[1]);
  assert.deepEqual(lits, []);
});

test('G13n1-4: longhand census, unmatched stay literal', () => {
  // G13r6: the 18px longhand now rides --leading-px-18
  // (exact value, tokens.css), leaving the unitless three.
  const lits = [...dash.matchAll(/line-height:\s*([0-9.]+(?:px)?)\s*;/g)]
    .map((m) => m[1]).sort();
  assert.deepEqual(lits, ['1.35', '1.35', '1.55']);
  assert.equal((dash.match(/line-height:/g) || []).length, 21);
});

test('G13n1-5: sample sites keep selector, only leading spelling moves', () => {
  // G13n8: size rides its exact-value token; weight/leading unchanged.
  assert.ok(dash.includes('.quick-action-label {\n  font: 700 var(--text-px-12-5)/var(--leading-1-3) var(--font-sans);'));
  assert.ok(dash.includes('.closing-badge {\n  font: 700 var(--text-xs)/var(--leading-1) var(--font-sans);'));
  assert.ok(dash.includes('.dashboard-modal-header h3 {\n  font: 800 var(--text-px-18)/var(--leading-1-25) var(--font-sans);'));
  assert.ok(dash.includes('.briefing-brand-name {\n  font: 800 var(--text-tab)/var(--leading-1-2) var(--font-sans);'));
});
