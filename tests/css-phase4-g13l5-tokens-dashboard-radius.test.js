// CSS Phase 4 G13l5 — tokens dashboard radius.
// The dashboard radius census (G13j1/G13k6) held 29 px
// literals with no exact token (6/4/16/9/3px) plus one
// bare zero. This slice names the two missing exact
// values (--radius-3/--radius-4) in tokens.css, reuses
// the G13l0 --radius-6/9/16 and the existing
// --radius-none, and rides all 30 literal sites on
// them, value-identical in both themes (defined once,
// never redefined for dark). The three 50% circle
// radii stay. No visual change, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const dash = () => strip(read('dashboard.css'));
const count = (t) => dash().split(t).length - 1;

test('G13l5: new radius tokens defined once at exact values', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-3: 3px;', '--radius-4: 4px;']) {
    assert.equal(tokens.split(t.split(':')[0] + ':').length - 1, 1, t);
    assert.ok(tokens.includes(t), t);
  }
});

test('G13l5: existing radius scale unmoved', () => {
  const tokens = read('tokens.css');
  for (const t of ['--radius-none: 0;', '--radius-5: 5px;',
    '--radius-6: 6px;', '--radius-xs: 8px;', '--radius-9: 9px;',
    '--radius-sm: 10px;', '--radius-md: 14px;',
    '--radius-16: 16px;', '--radius-lg: 18px;',
    '--radius-xl: 24px;', '--radius-pill: 999px;']) {
    assert.ok(tokens.includes(t), t);
  }
});

test('G13l5: all 30 literal sites ride the named tokens', () => {
  assert.equal(count('border-radius: var(--radius-6)'), 13);
  assert.equal(count('border-radius: var(--radius-4)'), 9);
  assert.equal(count('border-radius: var(--radius-16)'), 5);
  assert.equal(count('border-radius: var(--radius-9)'), 1);
  assert.equal(count('border-radius: var(--radius-3)'), 1);
  assert.equal(count('border-radius:var(--radius-none)'), 1);
});

test('G13l5: no literal radius px left, circles stay', () => {
  const vals = [...dash().matchAll(/border-radius\s*:\s*([^;{}]+)/g)]
    .flatMap((m) => [...m[1].matchAll(/(-?[\d.]+)px/g)]
      .map((x) => Number(x[1])));
  assert.deepEqual(vals, []);
  assert.equal(count('border-radius: 50%'), 3);
});

test('G13l5: dashboard hex stays 0', () => {
  assert.equal(dash().match(/#[0-9a-fA-F]{3,8}\b/g), null);
});
