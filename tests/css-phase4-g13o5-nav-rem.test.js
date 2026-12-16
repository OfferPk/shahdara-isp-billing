// CSS Phase 4 G13o5 — nav rem. The three nav.css font-size sites
// whose rem value already has an exact --text-rem-* token (named
// for the small lane) now ride that token at the identical value:
// 0.75rem x2 and 0.95rem x1. No token is added or redefined, so
// the rendered size is identical in both themes. The other 16
// rem font-size literals in nav.css (0.7, 0.72 x3, 0.78 x2, 0.8
// x2, 0.82 x3, 0.84, 0.86, 0.88, 1.1, 1.8) have no exact token
// yet and stay literal until a tokens.css naming slice outside
// this nav-only lane; they are never approximated to a near token.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13o5: the three exact-value sites ride their tokens', () => {
  assert.equal((css.match(/font-size: var\(--text-rem-0-75\);/g) || []).length, 2);
  assert.equal((css.match(/font-size: var\(--text-rem-0-95\);/g) || []).length, 1);
  assert.match(css, /\.pending-total-badge \{[^}]*font-size: var\(--text-rem-0-75\);/);
  assert.match(css, /\.pending-card-title \{[^}]*font-size: var\(--text-rem-0-95\);/);
  assert.match(css, /\.pending-area-tag \{[^}]*font-size: var\(--text-rem-0-75\);/);
});

test('G13o5: no 0.75rem or 0.95rem literal remains in nav.css', () => {
  assert.equal((css.match(/font-size:\s*0\.75rem;/g) || []).length, 0);
  assert.equal((css.match(/font-size:\s*0\.95rem;/g) || []).length, 0);
});

test('G13o5: tokens hold the exact former literal values', () => {
  // Defined once in tokens.css, never redefined for dark.
  for (const [name, value] of [
    ['text-rem-0-75', '0.75rem'], ['text-rem-0-95', '0.95rem'],
  ]) {
    const defs = tokens.match(
      new RegExp(`--${name}:\\s*${value.replace('.', '\\.')};`, 'g')) || [];
    assert.equal(defs.length, 1, `--${name} defined once at ${value}`);
  }
});

test('G13o5: rem literals all ride exact tokens (G13t8)', () => {
  const literals = css.match(/font-size:\s*[0-9.]+rem;/g) || [];
  assert.equal(literals.length, 0); // G13t8: last 8 rem sites ride exact tokens
  for (const value of ['0.7', '0.72', '0.84', '0.86', '1.1', '1.8']) { // G13t1
    assert.ok(
      !literals.some((d) => d.includes(`${value}rem`)),
      `${value}rem no longer literal`); // G13t8
  }
});

test('G13o5: CRLF line endings and nav census preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
