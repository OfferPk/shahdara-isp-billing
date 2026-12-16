// CSS Phase 4 G13n7 — tokens small rem.
// The exact rem font sizes inside small-sheet font shorthands
// (16 sites in bulk-collect, customer-import and
// new-customer-tag) are named in tokens.css as --text-rem-*
// at their identical values, so nothing renders differently
// in either theme. The rem longhand family rode the same
// tokens in G13o3. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const REM = {
  '--text-rem-0-75': '0.75rem', '--text-rem-0-95': '0.95rem',
  '--text-rem-1': '1rem', '--text-rem-1-15': '1.15rem',
  '--text-rem-1-2': '1.2rem', '--text-rem-1-25': '1.25rem',
  '--text-rem-1-3': '1.3rem',
};
const count = (css, t) => css.split(t).length - 1;

test('G13n7-1: rem tokens hold the exact former literals once', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of Object.entries(REM)) {
    assert.equal(count(tokens, name + ':'), 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13n7-2: no rem shorthand literal remains in the small lane', () => {
  let literal = 0;
  for (const f of SMALL) {
    literal += [...strip(read(f)).matchAll(/font:\s*\d+\s+[\d.]+rem/g)].length;
  }
  assert.equal(literal, 0);
});

test('G13n7-3: all 16 shorthand sites ride their exact rem token', () => {
  const rides = {
    'bulk-collect.css': {
      '--text-rem-0-75': 1, '--text-rem-0-95': 2, '--text-rem-1': 2,
      '--text-rem-1-15': 1, '--text-rem-1-2': 1, '--text-rem-1-25': 2,
    },
    'customer-import.css': { '--text-rem-1-25': 1, '--text-rem-1-3': 1 },
    'new-customer-tag.css': {
      '--text-rem-0-75': 1, '--text-rem-0-95': 1,
      '--text-rem-1': 1, '--text-rem-1-25': 2,
    },
  };
  let total = 0;
  for (const [f, per] of Object.entries(rides)) {
    const css = strip(read(f));
    for (const [name, n] of Object.entries(per)) {
      const got = [...css.matchAll(new RegExp('font:\\s*\\d+\\s+var\\(' + name + '\\)', 'g'))].length;
      assert.equal(got, n, `${f} ${name}`);
      total += n;
    }
  }
  assert.equal(total, 16);
});

test('G13n7-4: weights and family spellings are untouched', () => {
  const all = SMALL.map((f) => strip(read(f))).join('\n');
  for (const spelling of [
    'font: 700 var(--text-rem-0-95) var(--font-sans)',
    'font: 700 var(--text-rem-1-25) var(--font-sans)',
    'font: 800 var(--text-rem-1) var(--font-sans)',
    'font: 700 var(--text-rem-0-75) var(--font-sans)',
    'font: 800 var(--text-rem-1-25) var(--font-sans)',
    'font: 800 var(--text-rem-1-15) var(--font-sans)',
    'font: 700 var(--text-rem-1-2) var(--font-sans)',
    'font: 800 var(--text-rem-0-95) var(--font-sans)',
    'font: 800 var(--text-rem-1-3) var(--font-sans)',
  ]) {
    assert.ok(all.includes(spelling), spelling);
  }
});

test('G13n7-5: rem longhand family rode tokens in G13o3', () => {
  // G13o3: the 52 rem longhand sites now ride --text-rem-*
  // at identical values; no rem longhand literal remains.
  let longhand = 0;
  for (const f of SMALL) {
    longhand += [...strip(read(f)).matchAll(/font-size:\s*[\d.]+rem/g)].length;
  }
  assert.equal(longhand, 0);
});
