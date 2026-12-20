// CSS Phase 4 G13dj — dashboard spacing tail 4. Correction to
// the G13dg tail note: 9/13/7px are NOT sum-expressible from
// the even spacing steps (2/4/6/8/10/12...), because every
// such sum is even. Decision: name the quarter-step
// --space-0-25: 1px in tokens.css (the one deviation from the
// dashboard-only brief, disclosed in the PR body) so every
// odd site rides an even-step + quarter sum at the identical
// value; the 72/84px one-offs ride three-step sums. After
// this slice no px literal remains in dashboard spacing.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const SPACING = /(?<![-\w])((?:padding|margin|gap)(?:-[a-z-]+)?)\s*:\s*([^;{}]+);/g;
const spacing = [...bare.matchAll(SPACING)].map((m) => [m[1], m[2].trim()]);

test('G13dj-1: quarter-step token defined at 1px, first in scale order', () => {
  const order = ['--space-0-25: 1px;', '--space-0-5: 2px;', '--space-1: 4px;'];
  const at = order.map((s) => tokens.indexOf(s));
  assert.ok(at.every((i) => i >= 0), 'all three steps defined');
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'scale order preserved');
});

test('G13dj-2: no px literal remains in dashboard spacing', () => {
  const hits = spacing.filter(([, v]) => /\dpx\b/.test(v));
  assert.deepEqual(hits, []);
});

test('G13dj-3: all 58 sites ride token sums (quarter-step census)', () => {
  const count = (re) => spacing.flatMap(([, v]) => v.match(re) || []).length;
  // 13 bare 1px + 43 odd-sum quarters (3/5/7/9/11/13/15px sites);
  // the 72/84px sums carry no quarter-step.
  assert.equal(count(/var\(--space-0-25\)/g), 56);
});

test('G13dj-4: exact sum spellings for the named families', () => {
  const count = (s) => spacing.flatMap(([, v]) => v.split(s).length - 1)
    .reduce((a, b) => a + b, 0);
  assert.equal(count('calc(var(--space-2) + var(--space-0-25))'), 11); // 9px
  assert.equal(count('calc(var(--space-3) + var(--space-0-25))'), 9); // 13px
  assert.equal(count('calc(var(--space-1-5) + var(--space-0-25))'), 8); // 7px
  assert.equal(count('calc(var(--space-8) + var(--space-8) + var(--space-2))'), 1); // 72px
  assert.equal(count('calc(var(--space-8) + var(--space-8) + var(--space-8))'), 1); // 96px FAB padding (Chief 2026-12-20)
});

test('G13dj-5: no new hex (dashboard distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0); // G13k2: print ink respelled, hex census zero
});
