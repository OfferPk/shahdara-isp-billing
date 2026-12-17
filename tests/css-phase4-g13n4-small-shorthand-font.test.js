// CSS Phase 4 G13n4 — small shorthand font.
// The on-scale px sizes inside small-sheet font shorthands
// (12/13/14/16px, 17 sites) now ride the existing type-scale
// tokens at their exact values (--text-xs 12px, --text-tab
// 13px, --text-sm 14px, --text-md 16px), so nothing renders
// differently in either theme. The two 15px shorthand sites
// stay literal: the only 15px tokens are the semantic
// card-name and profile-header value sizes (G13j4 audit).
// The rem shorthand family rode --text-rem-* tokens in
// G13n7. No new
// token, no new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const SCALE = {
  '--text-xs': '12px', '--text-tab': '13px',
  '--text-sm': '14px', '--text-md': '16px',
};
const count = (css, t) => css.split(t).length - 1;

test('G13n4-1: scale tokens hold the exact former literals once', () => {
  const tokens = read('tokens.css');
  for (const [name, value] of Object.entries(SCALE)) {
    assert.equal(count(tokens, name + ':'), 1, name);
    assert.ok(tokens.includes(name + ': ' + value + ';'), name);
  }
});

test('G13n4-2: no px shorthand literal remains (15px rides --text-px-15)', () => {
  let literal = 0;
  for (const f of SMALL) {
    const css = strip(read(f));
    for (const m of css.matchAll(/font:\s*\d+\s+([\d.]+)px/g)) {
      assert.equal(m[1], '15', `${f}: font shorthand ${m[1]}px literal remains`);
      literal += 1;
    }
  }
  assert.equal(literal, 0); // G13o6: both 15px shorthands ride --text-px-15
});

test('G13n4-3: all 17 sites ride their exact scale token', () => {
  const rides = {
    'customer-import.css': { '--text-tab': 1 },
    'payments-inbox.css': { '--text-sm': 1, '--text-md': 5 }, // item28: inbox controls ride the 16px floor
    'payments-list.css': { '--text-xs': 1, '--text-tab': 1 },
    'screen-router.css': { '--text-sm': 2, '--text-tab': 2, '--text-md': 1 },
    'ui-feedback.css': { '--text-sm': 1, '--text-tab': 1, '--text-md': 1 },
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
  assert.equal(total, 17);
});

test('G13n4-4: weights and leading spellings are untouched', () => {
  const all = SMALL.map((f) => strip(read(f))).join('\n');
  for (const spelling of [
    'font: 700 var(--text-tab) var(--font-sans)',
    'font: 500 var(--text-sm) var(--font-sans)',
    'font: 600 var(--text-md) var(--font-sans)', // item28 filter selects
    'font: 700 var(--text-tab)/var(--leading-1-3) var(--font-sans)',
    'font: 700 var(--text-xs) var(--font-sans)',
    'font: 500 var(--text-tab)/var(--leading-1-3) var(--font-sans)',
    'font: 700 var(--text-md) var(--font-sans)',
    'font: 800 var(--text-md)/var(--leading-1) system-ui, sans-serif',
    'font: 700 var(--text-sm)/var(--leading-1-3) var(--font-sans)',
  ]) {
    assert.ok(all.includes(spelling), spelling);
  }
});

test('G13n4-5: rem shorthand family rode tokens in G13n7', () => {
  // G13n7: the 16 rem shorthand sites now ride --text-rem-*
  // at identical values; no rem shorthand literal remains.
  const all = SMALL.map((f) => strip(read(f))).join('\n');
  const rem = [...all.matchAll(/font:\s*\d+\s+[\d.]+rem/g)].length;
  assert.equal(rem, 0);
});
