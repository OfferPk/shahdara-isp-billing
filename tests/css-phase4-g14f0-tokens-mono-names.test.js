// CSS Phase 4 G14f0 — tokens mono names.
// The nav tail audit (G14e0) and the small-sheet tail
// audit (G14e8) accounted for the literal mono stacks
// that do not match --font-mono exactly, so riding it
// would change fallback resolution. This slice names
// those rendered values --font-mono-extended (the
// Monaco/Consolas stack), --font-mono-short (the short
// ui-monospace stack) and --font-mono-generic (the
// bare generic), each defined once in :root and never
// redefined for dark or print, so the nav and small
// consumer slices ride them at the identical value in
// either theme. Naming only: no consumer sheet changes
// here, no visual change. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14f0-1: the three names are defined once at exact values, never redefined', () => {
  assert.deepEqual(defsOf('--font-mono-extended'),
    ['ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace']);
  assert.deepEqual(defsOf('--font-mono-short'),
    ['ui-monospace, monospace']);
  assert.deepEqual(defsOf('--font-mono-generic'),
    ['monospace']);
});

test('G14f0-2: the neighbouring font scale is unmoved', () => {
  for (const [name, value] of [
    ['--font-sans',
      '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif'],
    ['--font-urdu', '"Noto Nastaliq Urdu", "Noto Naskh Arabic", serif'],
    ['--font-mono', 'ui-monospace, SFMono-Regular, Menlo, monospace'],
    ['--font-system',
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'],
  ]) {
    assert.deepEqual(defsOf(name), [value], name);
  }
  // None of the three equals --font-mono, which is why
  // they needed their own names instead of riding it.
  for (const n of ['--font-mono-extended', '--font-mono-short',
    '--font-mono-generic']) {
    assert.notEqual(defsOf(n)[0], defsOf('--font-mono')[0], n);
  }
});

test('G14f0-3: each sits with the mono family in :root, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--font-mono-extended:') > at('--font-mono:'));
  assert.ok(at('--font-mono-short:') > at('--font-mono-extended:'));
  assert.ok(at('--font-mono-generic:') > at('--font-mono-short:'));
  assert.ok(at('--font-system:') > at('--font-mono-generic:'));
  for (const n of ['--font-mono-extended:', '--font-mono-short:',
    '--font-mono-generic:']) {
    assert.ok(dark > at(n), n);
  }
});

test('G14f0-4: naming only — no sheet rides the new names yet', () => {
  // G14f2 re-pin: payments-inbox rides extended + short.
  // G14f3 re-pin: nav rides extended (twice) + generic
  // (three times); every other sheet still does not ride.
  const navRide = strip(read('nav.css'));
  assert.equal(navRide.split('var(--font-mono-extended)').length - 1, 2);
  assert.equal(navRide.split('var(--font-mono-generic)').length - 1, 3);
  assert.ok(!navRide.includes('var(--font-mono-short)'));
  for (const f of ['components.css', 'dashboard.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const n of ['--font-mono-extended', '--font-mono-short',
      '--font-mono-generic']) {
      assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
    }
  }
  const inbox = strip(read('payments-inbox.css'));
  assert.equal(inbox.split('var(--font-mono-extended)').length - 1, 1);
  assert.equal(inbox.split('var(--font-mono-short)').length - 1, 1);
  assert.ok(!inbox.includes('var(--font-mono-generic)'));
});

test('G14f0-5: the literal sites they will serve are still there, no hex added', () => {
  const nav = strip(read('nav.css'));
  const inbox = strip(read('payments-inbox.css'));
  const extended =
    'font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;';
  assert.equal(nav.split(extended).length - 1, 0); // G14f3 re-pin: nav rides --font-mono-extended
  // G14f2 re-pin: inbox literal sites rode their tokens.
  assert.equal(inbox.split(extended).length - 1, 0);
  assert.equal(inbox.split('font-family: ui-monospace, monospace;').length - 1, 0);
  assert.equal(nav.split('font-family: monospace;').length - 1, 0); // G14f3 re-pin: nav rides --font-mono-generic
  for (const line of ['--font-mono-extended:', '--font-mono-short:',
    '--font-mono-generic:']) {
    const def = tokens.slice(tokens.indexOf(line)).split(';')[0];
    assert.equal((def.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, line);
  }
});
