// CSS Phase 4 G13o3 — tokens small rem 2.
// The exact rem font sizes in small-sheet font-size longhands
// (52 sites in bulk-collect, customer-import and
// new-customer-tag) ride --text-rem-* tokens at their
// identical values: seven values named here, three already
// named by G13n7 for the shorthand family. Nothing renders
// differently in either theme. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const NEW = {
  '--text-rem-0-78': '0.78rem', '--text-rem-0-8': '0.8rem',
  '--text-rem-0-82': '0.82rem', '--text-rem-0-85': '0.85rem',
  '--text-rem-0-88': '0.88rem', '--text-rem-0-9': '0.9rem',
  '--text-rem-2-2': '2.2rem',
};
const count = (css, t) => css.split(t).length - 1;

test('G13o3-1: new rem tokens hold the exact former literals once', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of Object.entries(NEW)) {
    assert.equal(count(tokens, name + ':'), 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13o3-2: no rem longhand literal remains in the small lane', () => {
  let literal = 0;
  for (const f of SMALL) {
    literal += [...strip(read(f)).matchAll(/font-size:\s*[\d.]+rem/g)].length;
  }
  assert.equal(literal, 0);
});

test('G13o3-3: all 52 longhand sites ride their exact rem token', () => {
  const rides = {
    'bulk-collect.css': {
      '--text-rem-0-78': 3, '--text-rem-0-8': 4, '--text-rem-0-82': 1,
      '--text-rem-0-85': 5, '--text-rem-0-88': 1, '--text-rem-0-9': 2,
      '--text-rem-0-95': 4, '--text-rem-1': 4, '--text-rem-1-25': 1,
    },
    'customer-import.css': {
      '--text-rem-0-78': 1, '--text-rem-0-8': 2, '--text-rem-0-82': 2,
      '--text-rem-0-85': 4, '--text-rem-0-9': 4, '--text-rem-1': 1,
      '--text-rem-2-2': 1,
    },
    'new-customer-tag.css': {
      '--text-rem-0-78': 2, '--text-rem-0-8': 1, '--text-rem-0-82': 1,
      '--text-rem-0-85': 3, '--text-rem-0-9': 1, '--text-rem-0-95': 2,
      '--text-rem-1': 2,
    },
  };
  let total = 0;
  for (const [f, per] of Object.entries(rides)) {
    const css = strip(read(f));
    for (const [name, n] of Object.entries(per)) {
      const got = [...css.matchAll(new RegExp('font-size:\\s*var\\(' + name + '\\)', 'g'))].length;
      assert.equal(got, n, `${f} ${name}`);
      total += n;
    }
  }
  assert.equal(total, 52);
});

test('G13o3-4: shorthand rem family stays token-ridden from G13n7', () => {
  let literal = 0;
  for (const f of SMALL) {
    literal += [...strip(read(f)).matchAll(/font:\s*\d+\s+[\d.]+rem/g)].length;
  }
  assert.equal(literal, 0);
});

test('G13o3-5: no bare rem token spelling collides with the px scale', () => {
  const tokens = read('tokens.css');
  for (const name of Object.keys(NEW)) {
    assert.ok(name.startsWith('--text-rem-'), name);
  }
  // G13t6 names six more nav-tail rem steps on the same
  // spelling, so the family census grows 14 -> 20.
  assert.equal([...tokens.matchAll(/--text-rem-[\d-]+:/g)].length, 20);
});
