// CSS Phase 4 G49e — dashboard spacing tail 2. G49b tokenized
// every exact-scale spacing literal; the remaining tail was
// stale px fallbacks inside var() in the staff-performance
// suite. tokens.css loads first and defines every one of
// these tokens, so the fallbacks never applied — and the two
// radius fallbacks disagreed with the token values anyway.
// They are removed; computed values are identical. Off-scale
// spacing (6, 9, 14px and friends) has no token and stays
// literal. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

test('G49e: no px fallback remains inside var() in dashboard.css', () => {
  assert.ok(!/var\(--[\w-]+,\s*\d+px\)/.test(css));
});

test('G49e: every de-fallbacked token is defined in tokens.css', () => {
  for (const name of ['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--radius-sm', '--radius-md', '--text-xs']) {
    assert.ok(tokens.includes(name + ':'), name + ' defined');
  }
});

test('G49e: staff-performance spacing rides bare tokens', () => {
  assert.ok(css.includes('padding: var(--space-4) var(--space-5);'));
  assert.ok(css.includes('padding: var(--space-2) var(--space-3);'));
  assert.ok(css.includes('gap: var(--space-1);'));
});

test('G49e: radius and text sites ride bare tokens', () => {
  assert.ok(css.includes('border-radius: var(--radius-md);'));
  assert.ok(css.includes('border-radius: var(--radius-sm);'));
  assert.ok(css.includes('font-size: var(--text-xs);'));
});

test('G49e: off-scale spacing stays literal', () => {
  assert.ok(css.includes('padding: calc(var(--space-2-5) + var(--space-1)) calc(var(--space-3) + var(--space-0-25));')) // G13dj sum spelling, same 13px; // G13cv: 14px rides the scale sum; 13px stays literal (no half-step token)
  assert.ok(css.includes('gap: var(--space-1-5);')); // G13dg: 6px half-step token, same value
  assert.ok(css.includes('border-radius: var(--radius-16);')); // G13l5: exact value named, site rides it
});
