// CSS Phase 4 G14h3 — tokens grid names.
// The dashboard modal ride (G14h1) left seventeen px
// literals in dashboard.css; five of them are the
// auto-fit grid track minimums, on three distinct
// widths, with no grid token to ride. This slice names
// those rendered minimums --grid-min-<px>, each defined
// once in :root beside the modal widths and never
// redefined for dark or print, so the dashboard
// consumer slice rides them at the identical value in
// either theme. The remaining px tail (letter-spacing
// fractions, flex bases, min-widths, chart/table/fuel
// geometry, the briefing slip) stays for its own naming
// slices. Naming only: no consumer sheet changes, no
// visual change. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dash = strip(read('dashboard.css'));

const WIDTHS = [130, 170, 200];

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14h3-1: the three names are defined once at exact values, never redefined', () => {
  for (const w of WIDTHS) {
    assert.deepEqual(defsOf('--grid-min-' + w), [w + 'px'], String(w));
  }
});

test('G14h3-2: each sits in width order in :root, after the modal widths, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--modal-w-980:') < at('--grid-min-130:'));
  for (let i = 1; i < WIDTHS.length; i++) {
    assert.ok(at('--grid-min-' + WIDTHS[i - 1] + ':')
      < at('--grid-min-' + WIDTHS[i] + ':'), String(WIDTHS[i]));
  }
  for (const w of WIDTHS) assert.ok(dark > at('--grid-min-' + w + ':'), String(w));
});

test('G14h3-3: the literal grid minimums they served now ride', () => {
  // G14h4 re-pin: the five auto-fit tracks ride the
  // named minimums; no literal track minimum remains.
  const mins = [...dash.matchAll(/minmax\(([0-9]+)px, 1fr\)/g)]
    .map((m) => Number(m[1]));
  assert.deepEqual(mins, []);
  const rides = [...dash.matchAll(/minmax\(var\(--grid-min-([0-9]+)\), 1fr\)/g)]
    .map((m) => Number(m[1]));
  assert.deepEqual(rides.sort((a, b) => a - b), [130, 130, 130, 170, 200]);
});

test('G14h3-4: only the dashboard consumer rides the new names', () => {
  // G14i1 re-pin: nav.css now rides the covered 130/200
  // steps too (pinned in the G14i1 test); it still leaves
  // the 170 step alone, as do the other sheets.
  assert.ok(!strip(read('nav.css')).includes('var(--grid-min-170)'));
  for (const f of ['components.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const w of WIDTHS) {
      assert.ok(!txt.includes('var(--grid-min-' + w + ')'), f + ' ' + w);
    }
  }
});

test('G14h3-5: no hex added, neighbouring registry unmoved', () => {
  for (const w of WIDTHS) {
    const line = '--grid-min-' + w + ':';
    const def = tokens.slice(tokens.indexOf(line)).split(';')[0];
    assert.equal((def.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, line);
  }
  assert.deepEqual(defsOf('--modal-w-980'), ['980px']);
  assert.deepEqual(defsOf('--bp-1150'), ['1150px']);
});
