// CSS Phase 4 G13j6 — small sheets font tail 3 + brand rgba.
// The last 13 convertible font-size literals (all in
// screen-router.css) now use the existing text tokens at
// identical values, and the 9 brand rgba sites across
// screen-router, payments-inbox and ui-feedback now use
// color-mix on the brand token at the same alpha. The
// brand token is never redefined in dark, so the mixed
// value equals the old rgba in both themes. The five
// 15px sites stay literal (semantic audit, G13j4).
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const TXT = new Set([10, 11, 12, 13, 14, 15, 16, 20, 24, 32]);
const lits = () => SMALL.flatMap((f) => {
  const css = strip(read(f)); const vals = [];
  for (const m of css.matchAll(/font-size\s*:\s*([^;{}]+)/g)) {
    for (const x of m[1].matchAll(/(-?[\d.]+)px/g)) vals.push(Number(x[1]));
  }
  return vals;
});
const count = (f, t) => strip(read(f)).split(t).length - 1;

test('G13j6: text tokens carry the converted values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--text-xs: 12px', '--text-tab: 13px',
    '--text-sm: 14px', '--text-md: 16px', '--text-lg: 20px']) {
    assert.ok(tokens.includes(t), t);
  }
});

test('G13j6: screen-router uses the text tokens, 13 sites', () => {
  assert.equal(count('screen-router.css', 'font-size: var(--text-lg)'), 2);
  assert.equal(count('screen-router.css', 'font-size: var(--text-md)'), 2);
  assert.equal(count('screen-router.css', 'font-size: var(--text-sm)'), 2);
  assert.equal(count('screen-router.css', 'font-size: var(--text-tab)'), 4);
  // 3 converted here plus the pre-existing text-xs sites.
  assert.ok(count('screen-router.css', 'font-size: var(--text-xs)') >= 3);
  const left = [...strip(read('screen-router.css'))
    .matchAll(/font-size\s*:\s*([\d.]+)px/g)].map((m) => Number(m[1]));
  assert.deepEqual(left.sort((a, b) => a - b), []); // G13m9: 12.5/17/18 ride --text-px-* tokens
});

test('G13j6: brand rgba gone from small lane, color-mix in', () => {
  for (const f of SMALL) {
    assert.equal(strip(read(f)).includes('rgba(14, 91, 77'), false, f);
  }
  const mix = 'color-mix(in srgb, var(--color-brand-600)';
  assert.equal(count('screen-router.css', mix), 4);
  assert.equal(count('payments-inbox.css', mix), 3);
  assert.equal(count('ui-feedback.css', mix), 2);
  // Brand token defined once, never redefined for dark.
  assert.equal(read('tokens.css').split('--color-brand-600:').length - 1, 1);
});

test('G13j6: small-lane font + rgba census after slice 3', () => {
  const all = lits();
  assert.equal(all.length, 0); // G13o6: 15px sites ride --text-px-15 and the profile clamp pair rides --text-px-22/30; no px font-size literal remains
  // Only the 5 semantic-blocked 15px sites stay convertible.
  assert.equal(all.filter((v) => TXT.has(v)).length, 0); // G13o6: semantic-blocked 15px sites ride --text-px-15
  const rgba = SMALL.reduce((n, f) =>
    n + (strip(read(f)).match(/rgba?\(/g) || []).length, 0);
  assert.equal(rgba, 1); // G13l8: remaining hues named in tokens.css; G03 fallback only
});

test('G13j6: hex stays 0 across the small lane', () => {
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});
