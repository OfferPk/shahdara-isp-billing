// CSS Phase 4 G13s3 - tokens ambient.
// Dashboard motion census left three ambient loop durations
// with no exact token: the sheen, strip-flow and summary-flow
// loops. This slice names those exact rendered values in
// tokens.css, defined once in :root and never redefined for
// dark, so the dashboard lane can ride them at identical
// values in its own consumer slice. Naming only: no consumer
// sheet changes here, no visual change, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const dashboard = strip(read('dashboard.css'));

const AMBIENT = {
  '--motion-ambient-5s': '5s',
  '--motion-ambient-6s': '6s',
  '--motion-ambient-7s': '7s',
};

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13s3-1: ambient tokens defined once at exact values', () => {
  for (const [name, value] of Object.entries(AMBIENT)) {
    assert.deepEqual(defsOf(name), [value], name);
  }
});

test('G13s3-2: ambient tokens sit in :root before any dark block', () => {
  const dark = tokens.indexOf('[data-theme="dark"]');
  assert.ok(dark > -1);
  for (const name of Object.keys(AMBIENT)) {
    const at = tokens.indexOf(name + ':');
    assert.ok(at > -1 && at < dark, name);
  }
});

test('G13s3-3: dashboard rides the tokens at the exact values', () => {
  // G13s6: the dashboard consumer slice rides the tokens:
  // summary flow twice, strip flow and sheen once each.
  assert.equal(dashboard.split(
    'animation: summary-line-flow var(--motion-ambient-7s) linear infinite;').length - 1, 2);
  assert.equal(dashboard.split(
    'animation: total-install-strip-flow var(--motion-ambient-6s) linear infinite;').length - 1, 1);
  assert.equal(dashboard.split(
    'animation: total-install-sheen var(--motion-ambient-5s) linear infinite;').length - 1, 1);
});

test('G13s3-4: ambient tokens sit inside the motion family', () => {
  const at = (name) => tokens.indexOf(name + ':');
  assert.ok(at('--motion-spin') < at('--motion-ambient-5s'));
  assert.ok(at('--motion-ambient-5s') < at('--motion-ambient-6s'));
  assert.ok(at('--motion-ambient-6s') < at('--motion-ambient-7s'));
  assert.ok(at('--motion-ambient-7s') < at('--motion-ease'));
});

test('G13s3-5: only dashboard rides the ambient tokens', () => {
  // G13s6: dashboard is the sole consumer; other sheets
  // still ride none of them.
  for (const f of ['nav.css', 'components.css',
    'styles.css']) {
    const css = strip(read(f));
    for (const name of Object.keys(AMBIENT)) {
      assert.ok(!css.includes('var(' + name + ')'), f + ' ' + name);
    }
  }
});
