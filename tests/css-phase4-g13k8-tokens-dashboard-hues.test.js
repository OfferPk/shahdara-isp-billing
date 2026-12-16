// G13p0: border width rides var(--border-width) (exactly 1px);
// exact-rule spelling updated, intent preserved.
// CSS Phase 4 G13k8 — tokens dashboard hues
// (tokens.css + dashboard.css only). Census at base: 22 rgb()
// alpha sites + 2 solid rgb() sites in dashboard.css, seven
// hues with no token at their exact value (G13cg/G13cp/G13k2
// decision, deferred as a tokens.css naming call). This slice
// names all seven in tokens.css at their exact rendered values
// and rides them via color-mix at identical alphas: the
// deep-green card shadow (7 sites) and the primary-action tile
// accents (customer/installation light, collect/customer/
// closing/installation dark, dark quick-action icon). Tokens
// are defined in :root ONLY, never redefined in either dark
// block, so every computed colour is identical in both themes.
// Remaining literal rgb() in dashboard.css: the dark
// daily-closing info twin pair (its token flips pale in dark)
// and the print briefing-slip ink. No new colour anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));

const HUES = {
  '--dash-shadow': '#16342b',
  '--dash-accent-customer': '#0d6ea3',
  '--dash-accent-installation': '#0d9488',
  '--dash-accent-collect-dark': '#4da686',
  '--dash-accent-customer-dark': '#38bdf8',
  '--dash-accent-closing-dark': '#a78bfa',
  '--dash-accent-installation-dark': '#6ee7b7',
};

const defsOf = (t) => [...tokens.matchAll(new RegExp(t + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim().toLowerCase());

test('G13k8-1: each hue is named once, frozen in both themes', () => {
  for (const [name, hex] of Object.entries(HUES)) {
    assert.deepEqual(defsOf(name), [hex], name);
  }
});

test('G13k8-2: every alpha site rides its token at the same alpha', () => {
  const want = {
    // G13t0/G13t5: every tint shadow mix rides an exact-value
    // token, so no dash-shadow mix remains in this sheet.
    '--dash-shadow': [],
    '--dash-accent-customer': [12, 30],
    '--dash-accent-installation': [12, 30],
    '--dash-accent-collect-dark': [15, 18, 30],
    '--dash-accent-customer-dark': [18, 30],
    '--dash-accent-closing-dark': [18, 30],
    '--dash-accent-installation-dark': [18, 30],
  };
  for (const [name, alphas] of Object.entries(want)) {
    const got = [...css.matchAll(new RegExp(
      'color-mix\\(in srgb, var\\(' + name + '\\) (\\d+)%, transparent\\)', 'g'))]
      .map((m) => Number(m[1])).sort((a, b) => a - b);
    assert.deepEqual(got, alphas, name);
  }
});

test('G13k8-3: solid installation sites ride the token', () => {
  assert.ok(css.includes(
    '.primary-action-installation .home-primary-icon {\n'
    + '  background: color-mix(in srgb, var(--dash-accent-installation) 12%, transparent);\n'
    + '  color: var(--dash-accent-installation);\n'
    + '}'));
  assert.ok(css.includes(
    '.primary-action-installation:hover {\n'
    + '    border-color: var(--dash-accent-installation);\n'
    + '  }'));
  assert.ok(!css.includes('rgb(13 148 136)'));
});

test('G13k8-4: dark twins keep their own hues, rules unmoved', () => {
  for (const s of [
    '[data-theme="dark"] .primary-action-collect {\n'
    + '  border-color: color-mix(in srgb, var(--dash-accent-collect-dark) 30%, transparent);',
    '[data-theme="dark"] .primary-action-customer .home-primary-icon {\n'
    + '  background: color-mix(in srgb, var(--dash-accent-customer-dark) 18%, transparent);',
    '[data-theme="dark"] .primary-action-closing {\n'
    + '  border-color: color-mix(in srgb, var(--dash-accent-closing-dark) 30%, transparent);',
    '[data-theme="dark"] .primary-action-installation .home-primary-icon {\n'
    + '  background: color-mix(in srgb, var(--dash-accent-installation-dark) 18%, transparent);',
    '[data-theme="dark"] .quick-action-icon {\n'
    + '  background: color-mix(in srgb, var(--dash-accent-collect-dark) 15%, transparent);',
  ]) assert.ok(css.includes(s), s);
});

test('G13k8-5: only the disclosed literals remain, hex census zero', () => {
  const sites = [...css.matchAll(/rgb\((\d+) (\d+) (\d+) \/ (\d+(?:\.\d+)?)%\)/g)];
  assert.equal(sites.length, 2);
  assert.ok(css.includes('rgb(37 99 235 / 5%)')); // dark info twin
  assert.ok(css.includes('border: var(--border-width) solid rgb(24 46 42) !important;')); // print ink
  assert.ok(!css.includes('rgba('));
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []);
});
