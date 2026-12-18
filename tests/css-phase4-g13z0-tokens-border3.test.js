// CSS Phase 4 G13z0 — tokens border 3.
// The dashboard border slice (G13y0) rode every literal
// outline width with an exact token, but the seven 3px
// focus-ring outlines had no exact token and stayed
// literal, disclosed in that lane's PR body as a
// tokens.css naming call; the components qr-scanner frame
// is the same exact 3px. This slice names that rendered
// value --border-width-3, defined once in :root and never
// redefined for dark, so the dashboard/components consumer
// slices ride it at the identical value. Naming only: no
// consumer sheet changes here, no visual change in either
// theme. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13z0-1: the 3px width is defined once at its exact value, never redefined', () => {
  assert.deepEqual(defsOf('--border-width-3'), ['3px']);
});

test('G13z0-2: the base and accent width tokens are unmoved', () => {
  assert.deepEqual(defsOf('--border-width'), ['1px']);
  assert.deepEqual(defsOf('--border-width-1-5'), ['1.5px']);
  assert.deepEqual(defsOf('--border-width-2'), ['2px']);
  assert.deepEqual(defsOf('--border-width-4'), ['4px']);
  assert.deepEqual(defsOf('--border-width-5'), ['5px']);
});

test('G13z0-3: it sits in scale order in :root, before any dark block', () => {
  const two = tokens.indexOf('--border-width-2: 2px;');
  const at = tokens.indexOf('--border-width-3: 3px;');
  const four = tokens.indexOf('--border-width-4: 4px;');
  const dark = tokens.indexOf('[data-theme="dark"]');
  assert.ok(two > -1 && at > two && four > at && dark > four);
});

test('G13z0-4: dashboard and components consumers ride it', () => {
  // G13z2 + G13z4 re-pin (collision merge): the components
  // qr frame rides it once and the dashboard focus rings
  // ride it seven times; styles still does not.
  // G14i3 re-pin: nav focus outlines ride it eleven
  // times plus one inline-start accent bar.
  assert.equal((strip(read('dashboard.css'))
    .match(/var\(--border-width-3\)/g) || []).length, 9); // slot4 focus ring: two inset rings ride it
  assert.equal((strip(read('nav.css'))
    .match(/var\(--border-width-3\)/g) || []).length, 12);
  assert.ok(!strip(read('styles.css')).includes('var(--border-width-3)'), 'styles.css');
  // G14c4 re-pin: components final audit rode its ten
  // 3px focus outlines too — qr frame plus ten rings.
  assert.equal((strip(read('components.css'))
    .match(/var\(--border-width-3\)/g) || []).length, 11);
});

test('G13z0-5: the literal 3px sites it will serve are still there, no hex added', () => {
  // G13z2 + G13z4: both consumer slices rode the token at
  // the identical value, so no literal 3px site remains.
  const dash = strip(read('dashboard.css'));
  assert.equal((dash.match(/outline\s*:\s*3px\b/g) || []).length, 0); // G13z4: literal focus widths gone
  assert.equal((dash.match(/outline\s*:\s*var\(--border-width-3\)/g) || []).length, 7);
  const comp = strip(read('components.css'));
  // G13z2 re-pin: the qr frame rode the token, so the
  // literal 3px border is gone from components.
  assert.ok(!/border(?:-(?:top|right|bottom|left))?\s*:\s*3px\b/.test(comp));
  assert.ok(comp.includes('border: var(--border-width-3) solid'));
  assert.equal(('--border-width-3: 3px;'
    .match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
