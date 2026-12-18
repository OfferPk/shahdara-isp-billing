// CSS Phase 4 G13o6 — tokens small 15px.
// The seven formerly semantic-blocked 15px font sites in
// the small sheets (5 longhand + 2 shorthand; the only
// 15px tokens were the semantic card-name / phs-value
// sizes, G13j4 audit) now ride a named exact-value token
// --text-px-15, and the profile-ui clamp pair rides the
// existing --text-px-22 / --text-px-30 tokens. Every value
// is identical, so nothing renders differently in either
// theme. No new hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const SMALL = ['bulk-collect.css', 'customer-import.css', 'field-view.css',
  'new-customer-tag.css', 'payments-inbox.css', 'payments-list.css',
  'profile-ui.css', 'screen-router.css', 'ui-feedback.css'];
const count = (css, t) => css.split(t).length - 1;
const all = () => SMALL.map((f) => strip(read(f))).join('\n');

test('G13o6-1: --text-px-15 defined once at exactly 15px, never for dark', () => {
  const tokens = read('tokens.css');
  assert.equal(count(tokens, '--text-px-15:'), 1);
  assert.ok(tokens.includes('--text-px-15: 15px;'));
});

test('G13o6-2: all seven 15px sites ride the token', () => {
  const css = all();
  assert.equal(count(css, 'font-size: var(--text-px-15);'), 5);
  assert.equal(count(css, 'font: 500 var(--text-px-15)/var(--leading-1-5)'), 1);
  assert.equal(count(css, 'font: 800 var(--text-px-15) var(--font-sans)'), 1);
  assert.equal(count(read('field-view.css'), 'var(--text-px-15)'), 2);
  assert.equal(count(read('payments-inbox.css'), 'var(--text-px-15)'), 3);
});

test('G13o6-3: no px font literal remains in the small lane', () => {
  for (const f of SMALL) {
    const css = strip(read(f));
    assert.equal((css.match(/font-size:\s*[\d.]+px/g) || []).length, 0, f);
    assert.equal((css.match(/font:\s*\d+\s+[\d.]+px/g) || []).length, 0, f);
  }
});

test('G13o6-4: profile clamp pair rides existing px tokens', () => {
  assert.ok(read('profile-ui.css').includes(
    'font-size: clamp(var(--text-px-22), 2.6vw, var(--text-px-30));'));
  const tokens = read('tokens.css');
  assert.ok(tokens.includes('--text-px-22: 22px;'));
  assert.ok(tokens.includes('--text-px-30: 30px;'));
});

test('G13o6-5: no semantic-token misuse, hex stays 0', () => {
  const css = all();
  assert.ok(!css.includes('font-size: var(--text-phs-value)'));
  // The dead compact card-name rule is removed; no site remains.
  assert.equal(count(css, 'font-size: var(--text-card-name)'), 0);
  for (const f of SMALL) {
    assert.equal(strip(read(f)).match(/#[0-9a-fA-F]{3,8}\b/g), null, f);
  }
});
