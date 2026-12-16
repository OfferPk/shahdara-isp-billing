// CSS Phase 4 G14e4 — tokens font names.
// The dashboard tail audit (G14e1) accounted for the
// sheet's three literal sans stacks but could not
// retire them for want of exact tokens: --font-sans
// leads with Inter, so riding it would change
// rendering. This slice names those rendered values
// --font-system (briefing slip), --font-system-ui
// (fluid SVG card) and --font-system-compact (fluid
// SVG alt card), each defined once in :root and never
// redefined for dark or print, so the dashboard
// consumer slice rides them at the identical value in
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

test('G14e4-1: the three names are defined once at exact values, never redefined', () => {
  assert.deepEqual(defsOf('--font-system'),
    ['-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif']);
  assert.deepEqual(defsOf('--font-system-ui'),
    ['system-ui, -apple-system, sans-serif']);
  assert.deepEqual(defsOf('--font-system-compact'),
    ['-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif']);
});

test('G14e4-2: the neighbouring font scale is unmoved', () => {
  for (const [name, value] of [
    ['--font-sans',
      '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif'],
    ['--font-urdu', '"Noto Nastaliq Urdu", "Noto Naskh Arabic", serif'],
    ['--font-mono', 'ui-monospace, SFMono-Regular, Menlo, monospace'],
  ]) {
    assert.deepEqual(defsOf(name), [value], name);
  }
  // None of the three equals --font-sans, which is why
  // they needed their own names instead of riding it.
  for (const n of ['--font-system', '--font-system-ui', '--font-system-compact']) {
    assert.notEqual(defsOf(n)[0], defsOf('--font-sans')[0], n);
  }
});

test('G14e4-3: each sits with the font family in :root, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--font-system:') > at('--font-mono:'));
  assert.ok(at('--font-system-ui:') > at('--font-system:'));
  assert.ok(at('--font-system-compact:') > at('--font-system-ui:'));
  assert.ok(at('--text-2xs:') > at('--font-system-compact:'));
  for (const n of ['--font-system:', '--font-system-ui:', '--font-system-compact:']) {
    assert.ok(dark > at(n), n);
  }
});

test('G14e4-4: naming only — no sheet rides the new names yet', () => {
  // G14e6 re-pin: dashboard is the consumer slice and
  // rides each name exactly once; every other sheet
  // still does not ride them.
  const dash = strip(read('dashboard.css'));
  for (const n of ['--font-system', '--font-system-ui', '--font-system-compact']) {
    assert.equal(dash.split('var(' + n + ')').length - 1, 1, 'dashboard.css ' + n);
  }
  for (const f of ['components.css', 'nav.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const n of ['--font-system', '--font-system-ui', '--font-system-compact']) {
      assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
    }
  }
});

test('G14e4-5: the literal sites they will serve are still there, no hex added', () => {
  // G14e6 re-pin: the three literal sites now ride their
  // tokens, so no literal stack spelling remains here.
  const dash = strip(read('dashboard.css'));
  for (const stack of [
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    'system-ui, -apple-system, sans-serif',
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  ]) {
    assert.equal(dash.split('font-family: ' + stack + ';').length - 1, 0, stack);
  }
  for (const line of ['--font-system:', '--font-system-ui:', '--font-system-compact:']) {
    const def = tokens.slice(tokens.indexOf(line)).split(';')[0];
    assert.equal((def.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, line);
  }
});
