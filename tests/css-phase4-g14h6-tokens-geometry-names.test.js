// CSS Phase 4 G14h6 — tokens geometry names.
// The dashboard grid ride (G14h4) left twelve px
// literals in dashboard.css: four letter-spacing
// fractions and eight one-off geometry widths and
// heights (fuel input, worklist search and item
// floors, chart floor, staff-perf flex basis, OTDR
// flex basis, modal table cap, briefing slip), with
// no token to ride. This slice names those rendered
// values --tracking-<step> and --geom-<px>, each
// defined once in :root beside the grid minimums
// and never redefined for dark or print, so the
// dashboard consumer slice rides them at the
// identical value in either theme and the dashboard
// px census can close. No breakpoint or grid token
// is borrowed across meaning for a geometry width
// that happens to share its value. Naming only: no
// consumer sheet changes, no visual change. No new
// hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dash = strip(read('dashboard.css'));

const GEOM = [170, 180, 190, 200, 220, 280, 380, 480];
const TRACKING = [
  ['--tracking-neg-0-3', '-0.3px'],
  ['--tracking-neg-0-2', '-0.2px'],
  ['--tracking-0-5', '0.5px'],
  ['--tracking-0-6', '0.6px'],
];
const NAMES = [...TRACKING.map(([n]) => n),
  ...GEOM.map((w) => '--geom-' + w)];

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G14h6-1: the twelve names are defined once at exact values, never redefined', () => {
  for (const [n, v] of TRACKING) assert.deepEqual(defsOf(n), [v], n);
  for (const w of GEOM) {
    assert.deepEqual(defsOf('--geom-' + w), [w + 'px'], String(w));
  }
});

test('G14h6-2: each sits in order in :root, after the grid minimums, before any dark block', () => {
  const at = (s) => tokens.indexOf(s);
  const dark = at('[data-theme="dark"]');
  assert.ok(at('--grid-min-200:') < at('--tracking-neg-0-3:'));
  for (let i = 1; i < NAMES.length; i++) {
    assert.ok(at(NAMES[i - 1] + ':') < at(NAMES[i] + ':'), NAMES[i]);
  }
  for (const n of NAMES) assert.ok(dark > at(n + ':'), n);
});

test('G14h6-3: the twelve literals they served now ride in dashboard.css', () => {
  // G14h8 re-pin: each literal is replaced by its
  // named token at the identical value, closing the
  // dashboard px census.
  for (const decl of [
    'letter-spacing: var(--tracking-neg-0-3);',
    'min-height: var(--geom-190);',
    'max-height: var(--geom-380);',
    'flex: 1 1 var(--geom-280);',
    'max-width: var(--geom-480);',
    'letter-spacing: var(--tracking-0-5);',
    'letter-spacing: var(--tracking-neg-0-2);',
    'letter-spacing: var(--tracking-0-6);',
    'min-width: var(--geom-180);',
    'min-width: var(--geom-220);',
    'flex: 1 1 var(--geom-200);',
    'width: var(--geom-190);', // fuel month input widened for 16px floor
  ]) {
    assert.equal(dash.split(decl).length - 1, 1, decl);
  }
});

test('G14h6-4: only the dashboard consumer rides the new names', () => {
  // G14h8 re-pin: dashboard.css is the consumer; every
  // other sheet still leaves the names alone.
  // G14i2 re-pin: nav.css now also rides the tracking
  // and geom steps its own census held (0.5/-0.3/-0.2,
  // 180/220/380); the remaining names stay dashboard-only.
  for (const f of ['components.css',
    'styles.css', 'index.html']) {
    const txt = strip(read(f));
    for (const n of NAMES) {
      assert.ok(!txt.includes('var(' + n + ')'), f + ' ' + n);
    }
  }
  const nav = strip(read('nav.css'));
  for (const n of ['--tracking-0-6', '--geom-170', '--geom-190',
    '--geom-200', '--geom-280', '--geom-480']) {
    assert.ok(!nav.includes('var(' + n + ')'), 'nav.css ' + n);
  }
});

test('G14h6-5: no hex added, neighbouring registry unmoved', () => {
  for (const n of NAMES) {
    const line = n + ':';
    const def = tokens.slice(tokens.indexOf(line)).split(';')[0];
    assert.equal((def.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, line);
  }
  assert.deepEqual(defsOf('--grid-min-200'), ['200px']);
  assert.deepEqual(defsOf('--modal-w-980'), ['980px']);
  assert.deepEqual(defsOf('--bp-480'), ['480px']);
});
