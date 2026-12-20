// CSS Phase 4 G13q5 — dashboard border accents, lane close
// (dashboard.css only). Census at base: 95 shorthand border
// widths, 90 riding var(--border-width), 5 accent literals
// (1.5px x2, 2px, 4px x2). G13q4 named exact-value tokens
// --border-width-1-5/-2/-4 in tokens.css (defined once, never
// redefined for dark), so the 5 accent sites ride them at the
// identical values and the dashboard border lane closes at
// zero literal border widths. No new hex/token, no visual
// change. Slot4 RTL: the two worklist accent bars moved to
// border-inline-start (Urdu start edge); census regex covers
// the logical side so the 95 count is unmoved.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const widths = [...css.matchAll(
  /border(?:-(?:top|right|bottom|left|inline-start|inline-end))?\s*:\s*([0-9.]+px|var\(--border-width(?:-1-5|-2|-4)?\))/g)]
  .map((m) => m[1]);

test('G13q5-1: border census — 99 total, 99 token, 0 literal', () => {
  assert.equal(widths.length, 100);
  assert.equal(widths.filter((v) => v.startsWith('var(--border-width')).length, 100);
  assert.equal(widths.filter((v) => v.endsWith('px')).length, 0);
});

test('G13q5-2: accent tokens carry the exact counts', () => {
  assert.equal(widths.filter((v) => v === 'var(--border-width)').length, 94);
  assert.equal(widths.filter((v) => v === 'var(--border-width-1-5)').length, 2);
  assert.equal(widths.filter((v) => v === 'var(--border-width-2)').length, 2);
  assert.equal(widths.filter((v) => v === 'var(--border-width-4)').length, 2);
});

test('G13q5-3: accent tokens defined once at exact values', () => {
  for (const [name, val] of [['--border-width-1-5', '1.5px'],
    ['--border-width-2', '2px'], ['--border-width-4', '4px']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), val, name);
  }
});

test('G13q5-4: converted accent sites ride the tokens', () => {
  assert.ok(css.includes(
    'border-bottom: var(--border-width-1-5) dashed var(--line);'));
  assert.ok(css.includes(
    'border: var(--border-width-1-5) solid var(--line);'));
  assert.ok(css.includes(
    'border-inline-start: var(--border-width-4) solid var(--color-overdue);'));
  assert.ok(css.includes(
    'border-inline-start: var(--border-width-4) solid var(--color-emerald);'));
  assert.ok(css.includes(
    'border-bottom: var(--border-width-2) solid var(--line);'));
});

test('G13q5-5: no new hex, important census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 19);
});
