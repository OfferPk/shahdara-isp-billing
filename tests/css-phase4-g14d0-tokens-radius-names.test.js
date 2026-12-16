// CSS Phase 4 G14d0 — tokens radius names.
// The components radius slice (G14c9) rode every literal
// border-radius with an exact token, but four sites had
// no exact step and stayed literal, disclosed in that
// lane's PR body as a tokens.css naming call: 7px twice,
// 11px and 2px. This slice names those rendered values
// --radius-2/7/11, each defined once in :root in scale
// order and never redefined for dark, so the components
// consumer slice rides them at the identical value.
// Naming only: no consumer sheet changes here, no visual
// change in either theme. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14d0-1: the three steps are defined once at exact values, never redefined', () => {
  assert.deepEqual(defsOf('--radius-2'), ['2px']);
  assert.deepEqual(defsOf('--radius-7'), ['7px']);
  assert.deepEqual(defsOf('--radius-11'), ['11px']);
});

test('G14d0-2: the existing radius scale is unmoved', () => {
  for (const [name, value] of [
    ['--radius-none', '0'], ['--radius-3', '3px'],
    ['--radius-4', '4px'], ['--radius-5', '5px'],
    ['--radius-6', '6px'], ['--radius-xs', '8px'],
    ['--radius-9', '9px'], ['--radius-sm', '10px'],
    ['--radius-md', '14px'], ['--radius-16', '16px'],
    ['--radius-lg', '18px'], ['--radius-xl', '24px'],
    ['--radius-pill', '999px'],
  ]) {
    assert.deepEqual(defsOf(name), [value], name);
  }
});

test('G14d0-3: each sits in scale order in :root, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--radius-2: 2px;') > -1
    && at('--radius-3: 3px;') > at('--radius-2: 2px;'));
  assert.ok(at('--radius-7: 7px;') > at('--radius-6: 6px;')
    && at('--radius-xs: 8px;') > at('--radius-7: 7px;'));
  assert.ok(at('--radius-11: 11px;') > at('--radius-sm: 10px;')
    && at('--radius-md: 14px;') > at('--radius-11: 11px;'));
  assert.ok(dark > at('--radius-11: 11px;'));
});

test('G14d0-4: naming only — no sheet rides the new steps yet', () => {
  // G14d3 re-pin: the components consumer slice now rides
  // all three steps at the four sites they were named for;
  // the other sheets in this pin still do not.
  const comp = strip(read('components.css'));
  assert.equal((comp.match(/var\(--radius-7\)/g) || []).length, 2);
  assert.equal((comp.match(/var\(--radius-11\)/g) || []).length, 1);
  assert.equal((comp.match(/var\(--radius-2\)/g) || []).length, 1);
  for (const f of ['dashboard.css', 'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const n of ['--radius-2', '--radius-7', '--radius-11']) {
      assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
    }
  }
});

test('G14d0-5: the literal sites they will serve are still there, no hex added', () => {
  const comp = strip(read('components.css'));
  const vals = [...comp.matchAll(/border-radius\s*:\s*([^;{}]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => /^\d+px$/.test(v)).sort();
  // G14d3 re-pin: those literal sites now ride the tokens.
  assert.deepEqual(vals, []);
  for (const line of ['--radius-2: 2px;', '--radius-7: 7px;',
    '--radius-11: 11px;']) {
    assert.equal((line.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  }
});
