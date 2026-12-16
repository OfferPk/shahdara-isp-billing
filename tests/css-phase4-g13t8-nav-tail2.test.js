// CSS Phase 4 G13t8 — nav tail 2, lane close. The nine
// exact-value tokens named in G13t6 now ride at the last
// nav.css font/leading literal sites: 11.5px x4 (three
// shorthand, one longhand), 13.5px, rem 0.7 / 0.72 x3 /
// 0.84 / 0.86 / 1.1 / 1.8 and line-height 1.1 — 14 sites,
// no visual change, no new token or hex, parity untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const count = (re) => (css.match(re) || []).length;

test('G13t8: px tail sites ride exact tokens, census closed', () => {
  assert.equal(count(/var\(--text-px-11-5\)/g), 4);
  assert.equal(count(/font-size: var\(--text-px-13-5\);/g), 1);
  assert.equal(count(/(?<![\d.])11\.5px\b/g), 0);
  assert.equal(count(/(?<![\d.])13\.5px\b/g), 0);
  // No literal px font size remains in nav.css at all.
  assert.equal(count(/font-size:\s*[0-9.]+px;/g), 0);
});

test('G13t8: rem tail sites ride exact tokens, census closed', () => {
  assert.equal(count(/font-size: var\(--text-rem-0-7\);/g), 1);
  assert.equal(count(/font-size: var\(--text-rem-0-72\);/g), 3);
  assert.equal(count(/font-size: var\(--text-rem-0-84\);/g), 1);
  assert.equal(count(/font-size: var\(--text-rem-0-86\);/g), 1);
  assert.equal(count(/font-size: var\(--text-rem-1-1\);/g), 1);
  assert.equal(count(/font-size: var\(--text-rem-1-8\);/g), 1);
  assert.equal(count(/font-size:\s*[0-9.]+rem;/g), 0);
});

test('G13t8: leading tail rides exact token, census closed', () => {
  assert.equal(count(/line-height: var\(--leading-1-1\);/g), 1);
  assert.equal(count(/line-height:\s*[0-9.]+;/g), 0);
});

test('G13t8: nine tokens hold exact values, defined once', () => {
  for (const [name, value] of [
    ['text-px-11-5', '11.5px'], ['text-px-13-5', '13.5px'],
    ['text-rem-0-7', '0.7rem'], ['text-rem-0-72', '0.72rem'],
    ['text-rem-0-84', '0.84rem'], ['text-rem-0-86', '0.86rem'],
    ['text-rem-1-1', '1.1rem'], ['text-rem-1-8', '1.8rem'],
    ['leading-1-1', '1.1'],
  ]) {
    const defs = tokens.match(
      new RegExp(`--${name}:\\s*${value.replace('.', '\\.')};`, 'g')) || [];
    assert.equal(defs.length, 1, `--${name} defined once at ${value}`);
  }
});

test('G13t8: CRLF and nav census preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal(count(/!important/g), 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)]
    .map((m) => m[0].toLowerCase()));
  assert.equal(hex.size, 0);
});
