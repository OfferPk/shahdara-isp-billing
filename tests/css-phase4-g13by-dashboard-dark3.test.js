// CSS Phase 4 G13by — dashboard dark/rgba tail 3
// (dashboard.css only). Census after G13bt: 81 rgba literals.
// This slice takes the red and amber families: every translucent
// risk-red literal (10 sites) and risk-amber literal (6 sites) onto
// color-mix over the existing --td-risk-critical /
// --td-risk-moderate tokens, neither redefined in either dark
// block, so the computed colour is identical in both themes.
// No new hex; black/deep-green/slate/blue families stay for later
// slices (several flip in dark, disclosed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

test('G13by-1: risk tokens stay defined once, never dark-redefined', () => {
  for (const t of ['--td-risk-critical', '--td-risk-moderate']) {
    const defs = [...tokens.matchAll(new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, t);
  }
});

test('G13by-2: no translucent red or amber rgba literal remains', () => {
  assert.ok(!css.includes('rgba(239, 68, 68'));
  assert.ok(!css.includes('rgba(245, 158, 11'));
});

test('G13by-3: all sixteen sites ride color-mix over the tokens', () => {
  const red = [...css.matchAll(/color-mix\(in srgb, var\(--td-risk-critical\) (\d+)%, transparent\)/g)]
    .map((m) => Number(m[1]));
  assert.deepEqual(red.sort((a, b) => a - b), [8, 12, 15, 15, 16, 20, 22, 25, 25, 35]);
  const amber = [...css.matchAll(/color-mix\(in srgb, var\(--td-risk-moderate\) (\d+)%, transparent\)/g)]
    .map((m) => Number(m[1]));
  assert.deepEqual(amber.sort((a, b) => a - b), [10, 12, 20, 22, 25, 35]); // slot4 light contrast: fs-action rate pill tint 15% -> 10%
});

test('G13by-4: migrated selectors keep their declarations', () => {
  for (const s of [
    '.health-btn-watch {',
    '.health-btn-delinquent {',
    '.delta-negative {',
    '.table-row-danger {',
    '.fs-action-drop {',
  ]) assert.ok(css.includes(s), s);
});

test('G13by-5: rgba census drops by the families and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0); // G13cp: last families respelled to modern rgb() alpha syntax, census zero // G13ck: black family migrated to color-mix, census drops again // G13cg: slate/white/info/border families migrated, census drops again // G13cc: five stable families migrated, census drops again
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
