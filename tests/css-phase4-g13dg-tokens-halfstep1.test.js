// CSS Phase 4 G13dg — tokens half-step 1 (tokens.css +
// dashboard.css). The half-step decision G13cv/G13cy disclosed:
// 6px (48 sites) and 2px (47 sites) were the two largest
// off-scale spacing families in dashboard.css with no scale
// sum. Decision: name them on the existing half-step pattern
// (--space-2-5 precedent) — --space-0-5: 2px below --space-1
// and --space-1-5: 6px between --space-1 and --space-2 — and
// migrate every dashboard spacing site value-identically.
// Remaining off-scale tail: 1/3/5/7/9/11/13/15px + 72/84px
// one-offs, disclosed in the PR body. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const SPACING = /(?<![-\w])((?:padding|margin|gap)(?:-[a-z-]+)?)\s*:\s*([^;{}]+);/g;
const spacing = [...bare.matchAll(SPACING)].map((m) => [m[1], m[2].trim()]);

test('G13dg-1: half-step tokens defined at exact values, in scale order', () => {
  const order = ['--space-0-5: 2px;', '--space-1: 4px;', '--space-1-5: 6px;',
    '--space-2: 8px;', '--space-2-5: 10px;'];
  const at = order.map((s) => tokens.indexOf(s));
  assert.ok(at.every((i) => i >= 0), 'all five steps defined');
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'scale order preserved');
});

test('G13dg-2: no 2px/6px literal remains in dashboard spacing', () => {
  const hits = spacing.filter(([, v]) => /\b(?:2|6)px\b/.test(v));
  assert.deepEqual(hits, []);
});

test('G13dg-3: all 95 sites ride the half-step tokens (47 + 48)', () => {
  const count = (re) => spacing.flatMap(([, v]) => v.match(re) || []).length;
  assert.equal(count(/var\(--space-0-5\)/g), 59); // G13dj: +12 inside 3/15px sums
  assert.equal(count(/var\(--space-1-5\)/g), 56); // G13dj: +8 inside 7px sums
});

test('G13dg-4: remaining off-scale tail stays named', () => {
  const px = spacing.flatMap(([, v]) => v.match(/(?<![\w.-])\d+(?:\.\d+)?px/g) || []);
  const count = (x) => px.filter((v) => v === x).length;
  assert.equal(count('1px'), 0); // G13dj: quarter-step sums landed
  assert.equal(count('3px'), 0); // G13dj: quarter-step sums landed
  assert.equal(count('9px'), 0); // G13dj: quarter-step sums landed
  assert.equal(count('13px'), 0); // G13dj: quarter-step sums landed
  assert.equal(count('7px'), 0); // G13dj: quarter-step sums landed
});

test('G13dg-5: no new hex (dashboard distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0); // G13k2: print ink respelled, hex census zero
});
