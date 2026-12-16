// CSS Phase 4 G13m8 — dashboard leading.
// G13m2 named the exact unitless values as --leading-* tokens
// for the small lane and named dashboard as a later lane. This
// slice rides the 17 exact-value dashboard.css longhand
// line-heights on those tokens at identical values — visual
// no-op in both themes, no new token, no new hex, parity
// untouched. Disclosed unmatched, staying literal: 1.35 x2,
// 1.55 and 18px (no exact token). The 23 font-shorthand
// leadings (1.2 x12, 1.3 x8, 1 x2, 1.25 x1, all exact-token
// values) stay for the next bounded slice.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const dash = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const SCALE = { '--leading-0': '0', '--leading-1': '1',
  '--leading-1-2': '1.2', '--leading-1-25': '1.25',
  '--leading-1-3': '1.3', '--leading-1-4': '1.4' };

test('G13m8-1: ridden leading tokens defined once at exact values', () => {
  for (const [name, value] of Object.entries(SCALE)) {
    const defs = [...tokens.matchAll(new RegExp(name.replace(/-/g, '\\-') + ':\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name + ' defined once');
    assert.equal(defs[0][1].trim(), value, name + ' value');
  }
});

test('G13m8-2: 17 longhands ride tokens, per-value census', () => {
  const want = { '--leading-0': 1, '--leading-1': 3, '--leading-1-2': 2,
    '--leading-1-25': 2, '--leading-1-3': 4, '--leading-1-4': 5 };
  let total = 0;
  for (const [name, n] of Object.entries(want)) {
    const got = (dash.match(new RegExp('line-height:\\s*var\\(' +
      name.replace(/-/g, '\\-') + '\\)', 'g')) || []).length;
    assert.equal(got, n, name);
    total += got;
  }
  assert.equal(total, 17);
});

test('G13m8-3: only the 3 unmatched longhands stay literal', () => {
  // G13r6: the 18px longhand now rides --leading-px-18
  // (exact value, tokens.css), leaving the unitless three.
  const lits = [...dash.matchAll(/line-height:\s*([0-9.]+(?:px)?)\s*;/g)]
    .map((m) => m[1]).sort();
  assert.deepEqual(lits, ['1.35', '1.35', '1.55']);
  assert.equal((dash.match(/line-height:/g) || []).length, 21);
});

test('G13m8-4: shorthand leadings untouched, named for next slice', () => {
  // G13n1 took that next slice: all 23 shorthand leadings now
  // ride the exact-value tokens (census pinned in G13n1-2), so
  // no literal shorthand leading remains here.
  const sh = [...dash.matchAll(/font:[^;]*?\/([0-9.]+)\s/g)].map((m) => m[1]);
  assert.deepEqual(sh, []);
  assert.equal((dash.match(/font:[^;]*\/var\(--leading-/g) || []).length, 23);
});

test('G13m8-5: sample sites keep selector, only leading spelling moves', () => {
  assert.ok(dash.includes('.dashboard-charts-sub {'));
  assert.ok(dash.includes('line-height: var(--leading-1-4);'));
  assert.ok(dash.includes('.home-kpi-val {'));
  assert.ok(dash.includes('line-height: var(--leading-1-25);'));
  assert.ok(dash.includes('.home-primary-title {'));
  assert.ok(dash.includes('line-height: var(--leading-1-2);'));
  assert.ok(dash.includes(
    '#totalInstallationSection .total-install-tile-icon {'));
  assert.ok(dash.includes('line-height: var(--leading-0);'));
});
