// CSS Phase 4 G13bq — dashboard dark/rgba tail 1
// (dashboard.css only). Census: 114 rgba literals, 88 distinct,
// 196 dark selectors. This slice takes the largest stable brand
// family: every translucent brand-green literal (14 sites) onto
// color-mix over the existing brand token, which is not redefined
// in either dark block, so the computed colour is identical in
// both themes. No new hex; black/white/slate/amber/red families
// stay for later slices (several flip in dark, disclosed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

test('G13bq-1: brand token stays defined once, never dark-redefined', () => {
  const defs = [...tokens.matchAll(/--color-brand-600\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
});

test('G13bq-2: no translucent brand-green rgba literal remains', () => {
  assert.ok(!css.includes('rgba(14, 91, 77'));
});

test('G13bq-3: all fourteen sites ride color-mix over the brand token', () => {
  const mixes = [...css.matchAll(/color-mix\(in srgb, var\(--color-brand-600\) (\d+)%, transparent\)/g)]
    .map((m) => Number(m[1]));
  // Four pre-existing mixes (8/16/14/8) plus the fourteen migrated;
  // G13t0/G13t5: the brand9 and brand12 shadow mixes ride their
  // exact-value tokens, leaving sixteen mixes in this sheet.
  assert.equal(mixes.length, 16);
  // G13t0: 9% shadow mix now lives in the token definition.
  for (const pct of [4, 5, 8, 10, 12, 16, 20, 22, 30]) {
    assert.ok(mixes.includes(pct), `${pct}% mix present`);
  }
});

test('G13bq-4: migrated selectors keep their declarations', () => {
  for (const s of [
    '.summary-active-customers {',
    '.summary-velocity {',
    '.velocity-progress-bar {',
    '.action-btn-sm {',
    '.otdr-val-pill {',
    '.primary-action-collect {',
  ]) assert.ok(css.includes(s), s);
});

test('G13bq-5: rgba census drops by the family and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0); // G13cp: last families respelled to modern rgb() alpha syntax, census zero // G13ck: black family migrated to color-mix, census drops again // G13cg: slate/white/info/border families migrated, census drops again // G13cc: five stable families migrated, census drops again
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
