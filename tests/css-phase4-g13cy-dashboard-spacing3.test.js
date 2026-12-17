// CSS Phase 4 G13cy — dashboard spacing tail 3
// (dashboard.css only). Sum-expressible census: 18px (3 sites),
// 22px (4 sites) and 30px (1 site) were the last spacing
// literals a scale sum can spell exactly. This slice rides them
// on calc() sums — 18 = 10 + 8, 22 = 12 + 10, 30 = 20 + 10 —
// value-identical at every site. The 1/2/3/5/6/7/9/11/13/15px
// families (and the 72/84px one-offs) have no scale sum and
// need a half-step token decision in tokens.css (outside this
// lane), disclosed in the PR body. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const SPACING = /(?<![-\w])((?:padding|margin|gap)(?:-[a-z-]+)?)\s*:\s*([^;{}]+);/g;
const spacing = [...bare.matchAll(SPACING)].map((m) => [m[1], m[2].trim()]);

test('G13cy-1: scale-sum tokens stay defined at exact values', () => {
  assert.ok(tokens.includes('--space-2: 8px;'));
  assert.ok(tokens.includes('--space-2-5: 10px;'));
  assert.ok(tokens.includes('--space-3: 12px;'));
  assert.ok(tokens.includes('--space-5: 20px;'));
});

test('G13cy-2: no 18/22/30px literal remains in spacing declarations', () => {
  const hits = spacing.filter(([, v]) => /\b(?:18|22|30)px\b/.test(v));
  assert.deepEqual(hits, []);
});

test('G13cy-3: eight sites ride the scale sums (3 + 4 + 1)', () => {
  const count = (re) => spacing.flatMap(([, v]) => v.match(re) || []).length;
  assert.equal(count(/calc\(var\(--space-2-5\) \+ var\(--space-2\)\)/g), 2); // charts header margin reworked for sticky tab bar
  assert.equal(count(/calc\(var\(--space-3\) \+ var\(--space-2-5\)\)/g), 4);
  assert.equal(count(/calc\(var\(--space-5\) \+ var\(--space-2-5\)\)/g), 1);
});

test('G13cy-4: half-step tail stays named (6/2px families remain)', () => {
  const px = spacing.flatMap(([, v]) => v.match(/(?<![\w.-])\d+(?:\.\d+)?px/g) || []);
  const count = (x) => px.filter((v) => v === x).length;
  // G13dg: the half-step decision landed — 6px/2px now ride
  // --space-1-5 / --space-0-5, so both literal counts are 0.
  assert.equal(count('6px'), 0);
  assert.equal(count('2px'), 0);
  assert.equal(count('15px'), 0); // G13dj: quarter-step sum landed
});

test('G13cy-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0); // G13k2: print ink respelled, hex census zero
});
