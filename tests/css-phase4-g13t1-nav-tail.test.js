// CSS Phase 4 G13t1 — nav tail. The remaining nav.css font and
// leading literals whose exact-value tokens have since been named
// (small/dashboard lanes) now ride them at identical values:
// 15px x2, 0.78rem x2, 0.8rem x2, 0.82rem x3, 0.88rem x1 and
// line-height 1.35 x1 — 11 sites, no visual change, no new token
// or hex. Still literal, disclosed, never approximated: 11.5px x4
// and 13.5px x1 (no exact px token), rem 0.7/0.72 x3/0.84/0.86/
// 1.1/1.8 (no exact rem token) and line-height 1.1 (no token).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const count = (re) => (css.match(re) || []).length;

test('G13t1: px and leading tail sites ride exact tokens', () => {
  assert.equal(count(/font-size: var\(--text-px-15\);/g), 2);
  assert.equal(count(/font-size: 15px;/g), 0);
  assert.equal(count(/line-height: var\(--leading-1-35\);/g), 1);
  assert.equal(count(/line-height:\s*1\.35;/g), 0);
});

test('G13t1: rem tail sites ride exact tokens', () => {
  assert.equal(count(/font-size: var\(--text-rem-0-78\);/g), 2);
  assert.equal(count(/font-size: var\(--text-rem-0-8\);/g), 2);
  assert.equal(count(/font-size: var\(--text-rem-0-82\);/g), 3);
  assert.equal(count(/font-size: var\(--text-rem-0-88\);/g), 1);
  assert.equal(count(/font-size:\s*0\.(78|8|82|88)rem;/g), 0);
});

test('G13t1: tokens hold exact values, defined once', () => {
  for (const [name, value] of [
    ['text-px-15', '15px'], ['text-rem-0-78', '0.78rem'],
    ['text-rem-0-8', '0.8rem'], ['text-rem-0-82', '0.82rem'],
    ['text-rem-0-88', '0.88rem'], ['leading-1-35', '1.35'],
  ]) {
    const defs = tokens.match(
      new RegExp(`--${name}:\\s*${value.replace('.', '\\.')};`, 'g')) || [];
    assert.equal(defs.length, 1, `--${name} defined once at ${value}`);
  }
});

test('G13t1: tail rides exact tokens (G13t8), never approximated', () => {
  assert.equal(count(/11\.5px/g), 0); // G13t8
  assert.equal(count(/var\(--text-px-11-5\)/g), 4); // G13t8
  assert.equal(count(/13\.5px/g), 0); // G13t8
  assert.equal(count(/var\(--text-px-13-5\)/g), 1); // G13t8
  const rem = css.match(/font-size:\s*[0-9.]+rem;/g) || [];
  assert.equal(rem.length, 0); // G13t8
  for (const v of ['0.7', '0.72', '0.84', '0.86', '1.1', '1.8']) {
    assert.ok(!rem.some((d) => d.includes(`${v}rem`)), `${v}rem tokenised`); // G13t8
  }
  assert.doesNotMatch(css, /line-height:\s*1\.1;/); // G13t8
  assert.match(css, /line-height: var\(--leading-1-1\);/); // G13t8
});

test('G13t1: CRLF and nav census preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal(count(/!important/g), 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
  const hex = new Set([...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)]
    .map((m) => m[0].toLowerCase()));
  assert.equal(hex.size, 0);
});
