// CSS Phase 4 G13cv — dashboard spacing tail 2
// (dashboard.css only). Off-scale census: padding 89/159,
// margin 44/144 and gap 40/140 declarations still carry
// hardcoded px (14, 2, 6, 9, 13, 3, 7px families). This slice
// takes the largest family, 14px, onto a scale sum:
// calc(var(--space-2-5) + var(--space-1)) is 10px + 4px,
// value-identical at every site. The 2/6/9/13/7/3/5/1/11/15px
// families have no scale sum and need a half-step token
// decision in tokens.css (outside this lane); 18/22/30px are
// sum-expressible in a later slice. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const SPACING = /(?<![-\w])((?:padding|margin|gap)(?:-[a-z-]+)?)\s*:\s*([^;{}]+);/g;
const spacing = [...bare.matchAll(SPACING)].map((m) => [m[1], m[2].trim()]);

test('G13cv-1: scale-sum tokens stay defined at exact values', () => {
  assert.ok(tokens.includes('--space-2-5: 10px;'));
  assert.ok(tokens.includes('--space-1: 4px;'));
});

test('G13cv-2: no 14px literal remains in spacing declarations', () => {
  const hits = spacing.filter(([, v]) => /\b14px\b/.test(v));
  assert.deepEqual(hits, []);
});

test('G13cv-3: forty sites ride the scale sum', () => {
  const rides = spacing.flatMap(([, v]) =>
    v.match(/calc\(var\(--space-2-5\) \+ var\(--space-1\)\)/g) || []);
  assert.equal(rides.length, 40);
});

test('G13cv-4: off-scale tail stays named (2/6px families remain)', () => {
  const px = spacing.flatMap(([, v]) => v.match(/(?<![\w.-])\d+(?:\.\d+)?px/g) || []);
  const count = (x) => px.filter((v) => v === x).length;
  // G13dg: half-step decision landed; both ride tokens now.
  assert.equal(count('6px'), 0);
  assert.equal(count('2px'), 0);
});

test('G13cv-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0); // G13k2: print ink respelled, hex census zero
});
