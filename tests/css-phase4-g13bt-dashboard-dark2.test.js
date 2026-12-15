// CSS Phase 4 G13bt — dashboard dark/rgba tail 2
// (dashboard.css only). Census after G13bq: 98 rgba literals.
// This slice takes the emerald family: every translucent emerald
// literal (13 sites) and emerald-light literal (4 sites) onto
// color-mix over the existing tokens, neither redefined in either
// dark block, so the computed colour is identical in both themes.
// No new hex; black/red/amber/blue/slate families stay for later
// slices (several flip in dark, disclosed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

test('G13bt-1: emerald tokens stay defined once, never dark-redefined', () => {
  for (const t of ['--color-emerald', '--color-emerald-light']) {
    const defs = [...tokens.matchAll(new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, t);
  }
});

test('G13bt-2: no translucent emerald rgba literal remains', () => {
  assert.ok(!css.includes('rgba(16, 185, 129'));
  assert.ok(!css.includes('rgba(52, 211, 153'));
});

test('G13bt-3: all seventeen sites ride color-mix over the tokens', () => {
  const em = [...css.matchAll(/color-mix\(in srgb, var\(--color-emerald\) (\d+)%, transparent\)/g)]
    .map((m) => Number(m[1]));
  assert.equal(em.length, 13);
  for (const pct of [4, 12, 15, 20, 22, 25, 35]) {
    assert.ok(em.includes(pct), `${pct}% emerald mix present`);
  }
  const light = [...css.matchAll(/color-mix\(in srgb, var\(--color-emerald-light\) (\d+)%, transparent\)/g)]
    .map((m) => Number(m[1]));
  assert.deepEqual(light.sort((a, b) => a - b), [6, 10, 22, 25]);
});

test('G13bt-4: migrated selectors keep their declarations', () => {
  for (const s of [
    '.summary-month-revenue {',
    '.health-btn-good {',
    '[data-theme="dark"] .chart-action-link,',
  ]) assert.ok(css.includes(s), s);
});

test('G13bt-5: rgba census drops by the family and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0); // G13cp: last families respelled to modern rgb() alpha syntax, census zero // G13ck: black family migrated to color-mix, census drops again // G13cg: slate/white/info/border families migrated, census drops again // G13cc: five stable families migrated, census drops again
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
