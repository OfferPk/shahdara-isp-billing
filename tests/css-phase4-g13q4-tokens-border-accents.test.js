// CSS Phase 4 G13q4 — tokens border accents.
// The border lanes closed their literal 1px sites onto
// --border-width, but the accent widths (1.5px / 2px / 4px
// edges in dashboard, nav and the small sheets) had no exact
// token and stayed literal, disclosed in each lane's PR body
// as a tokens.css naming call. This slice names those exact
// rendered values --border-width-1-5 / -2 / -4, defined once
// in :root and never redefined for dark, so a later consumer
// slice in each lane rides them at the identical value.
// Naming only: no consumer sheet changes here, no visual
// change in either theme. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));

const SCALE = {
  '--border-width-1-5': '1.5px',
  '--border-width-2': '2px',
  '--border-width-4': '4px',
};

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13q4-1: accent widths defined once at exact values, never redefined', () => {
  for (const [name, value] of Object.entries(SCALE)) {
    assert.deepEqual(defsOf(name), [value], name);
  }
});

test('G13q4-2: the base 1px width token is unmoved', () => {
  assert.deepEqual(defsOf('--border-width'), ['1px']);
});

test('G13q4-3: accents sit beside the base width in :root, before any dark block', () => {
  const base = tokens.indexOf('--border-width: 1px;');
  const dark = tokens.indexOf('[data-theme="dark"]');
  assert.ok(base > -1 && dark > base);
  for (const name of Object.keys(SCALE)) {
    const at = tokens.indexOf(name + ':');
    assert.ok(at > base && at < dark, name);
  }
});

test('G13q4-4: accent values are the exact rendered literals still in the lanes', () => {
  // Census at base: dashboard 1.5x2/2/4x2, nav 2x3, small
  // sheets carry 1.5/2/4 accent edges too — naming only, so
  // the literals remain until each lane's consumer slice.
  // G13q5: dashboard consumer slice landed — its accents now
  // ride the tokens at the identical values, literals zero.
  const dash = strip(read('dashboard.css'));
  const nav = strip(read('nav.css'));
  const count = (css, v) => (css.match(new RegExp(
    'border(?:-(?:top|right|bottom|left))?\\s*:\\s*'
    + v.replace('.', '\\.') + '\\b', 'g')) || []).length;
  assert.equal(count(dash, '1.5px'), 0); // G13q5
  assert.equal(count(dash, '2px'), 0); // G13q5
  assert.equal(count(dash, '4px'), 0); // G13q5
  // G13q7: nav accent sites now ride var(--border-width-2).
  assert.equal(count(nav, '2px'), 0);
});

test('G13q4-5: dashboard, nav and small sheets ride, other sheets do not yet, no hex added', () => {
  // G13q5: dashboard.css rides the accent tokens at its 5 sites.
  const dashCss = strip(read('dashboard.css'));
  assert.equal((dashCss.match(/var\(--border-width-1-5\)/g) || []).length, 2);
  // G13y0: +3 forced-colors outline sites ride the same exact
  // 2px token (1 border accent + 3 outlines).
  assert.equal((dashCss.match(/var\(--border-width-2\)/g) || []).length, 5); // slot4 selected-state Highlight outline
  assert.equal((dashCss.match(/var\(--border-width-4\)/g) || []).length, 2);
  // G13q7: nav.css rides --border-width-2 at its 3 accent sites.
  // G14f6: +2 forced-colours outline sites ride the same token.
  // G13q8: the small sheets now ride the accent tokens too; the
  // remaining sheets keep their own later slices.
  const navCss = strip(read('nav.css'));
  assert.equal((navCss.match(/var\(--border-width-2\)/g) || []).length, 5); // G14f6
  assert.ok(!navCss.includes('var(--border-width-1-5)'));
  // G14i3: nav inline-start accent bars ride --border-width-4 at 7 sites.
  assert.equal((navCss.match(/var\(--border-width-4\)/g) || []).length, 7);
  // G13w1: components.css now rides the accent tokens at its
  // 15 sites (1.5 x1, 2 x5, 4 x9); styles.css keeps its own
  // later slice.
  const compCss = strip(read('components.css'));
  assert.equal((compCss.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((compCss.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((compCss.match(/var\(--border-width-4\)/g) || []).length, 9);
  for (const f of ['styles.css']) {
    const css = strip(read(f));
    for (const name of Object.keys(SCALE)) {
      assert.ok(!css.includes('var(' + name + ')'), f + ' ' + name);
    }
  }
  const added = Object.entries(SCALE)
    .map(([n, v]) => `${n}: ${v};`).join('\n');
  assert.equal((added.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
