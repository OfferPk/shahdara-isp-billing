// CSS Phase 4 G13s2 — dashboard tail 2 (dashboard.css
// only). G13r9 named the five exact values the G13r6 tail
// census pinned literal; this consumer slice rides them at
// the identical rendered values, closing the dashboard
// font-size, unitless line-height and z-index tails. The
// ambient motion durations and literal shadows stay pinned
// literal per G13r6. No new hex, no visual change, parity
// untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const count = (re) => [...css.matchAll(re)].length;

test('G13s2-1: font tail rides exact tokens, flag kept', () => {
  assert.equal(count(/font-size:\s*var\(--text-px-14-5\);/g), 1);
  assert.equal(count(/font-size:\s*var\(--text-px-15-5\) !important;/g), 1);
  assert.equal(count(/font-size:\s*[\d.]+px/g), 0);
  assert.ok(tokens.includes('--text-px-14-5: 14.5px;'));
  assert.ok(tokens.includes('--text-px-15-5: 15.5px;'));
});

test('G13s2-2: unitless leading tail rides exact tokens', () => {
  assert.equal(count(/line-height:\s*var\(--leading-1-35\);/g), 2);
  assert.equal(count(/line-height:\s*var\(--leading-1-55\);/g), 1);
  assert.equal(count(/line-height:\s*[0-9.]+(?:px)?\s*;/g), 0);
  assert.ok(tokens.includes('--leading-1-35: 1.35;'));
  assert.ok(tokens.includes('--leading-1-55: 1.55;'));
});

test('G13s2-3: z tail rides --z-1, census closed', () => {
  const decls = [...css.matchAll(/z-index\s*:\s*([^;]+);/g)]
    .map((m) => m[1].trim()).sort();
  assert.deepEqual(decls, ['var(--z-1)', 'var(--z-2)']);
  assert.ok(tokens.includes('--z-1: 1;'));
});

test('G13s2-4: tokens defined once, never redefined for dark', () => {
  for (const name of ['--text-px-14-5', '--text-px-15-5',
    '--leading-1-35', '--leading-1-55', '--z-1']) {
    const defs = [...tokens.matchAll(
      new RegExp(name.replace(/-/g, '\\-') + '\\s*:', 'g'))];
    assert.equal(defs.length, 1, name);
  }
});

test('G13s2-5: census otherwise unmoved', () => {
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
  assert.equal((css.match(/!important/g) || []).length, 19);
  assert.equal((css.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
});
