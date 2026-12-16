// CSS Phase 4 G13r0 — tokens border 5.
// The small-border accent slice (G13q8) rode every 1.5px / 2px /
// 4px accent edge onto its exact token, but the 5px left borders
// in payments-inbox.css had no exact token and stayed literal,
// disclosed in that lane's PR body as a tokens.css naming call.
// This slice names that exact rendered value --border-width-5,
// defined once in :root and never redefined for dark, so the
// payments-inbox consumer slice rides it at the identical value.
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

test('G13r0-1: the 5px width is defined once at its exact value, never redefined', () => {
  assert.deepEqual(defsOf('--border-width-5'), ['5px']);
});

test('G13r0-2: the base and accent width tokens are unmoved', () => {
  assert.deepEqual(defsOf('--border-width'), ['1px']);
  assert.deepEqual(defsOf('--border-width-1-5'), ['1.5px']);
  assert.deepEqual(defsOf('--border-width-2'), ['2px']);
  assert.deepEqual(defsOf('--border-width-4'), ['4px']);
});

test('G13r0-3: it sits beside the accent widths in :root, before any dark block', () => {
  const accent = tokens.indexOf('--border-width-4: 4px;');
  const dark = tokens.indexOf('[data-theme="dark"]');
  const at = tokens.indexOf('--border-width-5:');
  assert.ok(accent > -1 && dark > accent);
  assert.ok(at > accent && at < dark);
});

test('G13r0-4: 5px is the exact rendered literal still in payments-inbox', () => {
  // Census at base: three literal 5px left borders in
  // payments-inbox.css, no other sheet carries a 5px border
  // width — naming only, so the literals remain until the
  // consumer slice rides the token.
  const count = (css) => (css.match(
    /border(?:-(?:top|right|bottom|left))?\s*:\s*5px\b/g) || []).length;
  assert.equal(count(strip(read('payments-inbox.css'))), 3);
  for (const f of ['dashboard.css', 'nav.css', 'components.css',
    'styles.css']) {
    assert.equal(count(strip(read(f))), 0, f);
  }
});

test('G13r0-5: no sheet rides the new token yet, no hex added', () => {
  for (const f of ['payments-inbox.css', 'dashboard.css', 'nav.css',
    'components.css', 'styles.css']) {
    assert.ok(!strip(read(f)).includes('var(--border-width-5)'), f);
  }
  assert.equal(('--border-width-5: 5px;'
    .match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
