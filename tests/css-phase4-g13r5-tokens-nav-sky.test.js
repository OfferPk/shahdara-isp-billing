// CSS Phase 4 G13r5 - tokens nav sky.
// The last two live hex literals in nav.css are dark-scoped
// text hues: the page tag and the pending-promise note. This
// slice names those exact rendered values in tokens.css,
// defined once in :root and never redefined for dark, so the
// nav lane can ride them at the identical value in its own
// consumer slice. Naming only: no consumer sheet changes
// here, no visual change in either theme, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('tokens.css'));
const nav = strip(read('nav.css'));

const SKY = {
  '--nav-sky-tag-dark': '#93c5fd',
  '--nav-sky-promise-dark': '#7dd3fc',
};

const defsOf = (name) => [...tokens.matchAll(
  new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
  .map((m) => m[1].trim());

test('G13r5-1: sky hues defined once at exact values, never redefined', () => {
  for (const [name, value] of Object.entries(SKY)) {
    assert.deepEqual(defsOf(name), [value], name);
  }
});

test('G13r5-2: sky hues sit in :root before any dark block', () => {
  const dark = tokens.indexOf('[data-theme="dark"]');
  assert.ok(dark > -1);
  for (const name of Object.keys(SKY)) {
    const at = tokens.indexOf(name + ':');
    assert.ok(at > -1 && at < dark, name);
  }
});

test('G13r5-3: values are the exact literals formerly rendered in nav.css', () => {
  // G13s0: nav consumer slice rides the tokens, literals gone.
  for (const value of Object.values(SKY)) {
    assert.equal(nav.split('color: ' + value + ';').length - 1, 0, value);
  }
});

test('G13r5-4: both nav consumers are dark-scoped rules', () => {
  assert.ok(nav.includes('[data-theme="dark"] .tag-page'));
  assert.ok(nav.includes('[data-theme="dark"] .pending-promise-note'));
});

test('G13r5-5: only nav.css rides the sky tokens', () => {
  // G13s0: nav is the consumer; other sheets still do not ride.
  for (const name of Object.keys(SKY)) {
    assert.ok(nav.includes('var(' + name + ')'), 'nav.css ' + name);
  }
  for (const f of ['dashboard.css', 'components.css', 'styles.css']) {
    const css = strip(read(f));
    for (const name of Object.keys(SKY)) {
      assert.ok(!css.includes('var(' + name + ')'), f + ' ' + name);
    }
  }
});
