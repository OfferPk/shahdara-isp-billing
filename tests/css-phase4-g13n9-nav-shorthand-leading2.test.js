// CSS Phase 4 G13n9 — nav shorthand leading 2. The remaining 27
// font-shorthand slash leadings in nav.css (1.3 x16, 1 x6, 1.4 x3,
// 1.25, 18px) now ride the existing --leading-* tokens (named in
// G13m2/G13m5) at the identical values, closing the nav shorthand
// leading family: all 54 slash leadings are token-ridden, 0 literal.
// The flagged More-menu toggle keeps its system-ui behaviour; only
// its leading spelling changes. No token is added or redefined.
// Unmatched longhands (1.1, 1.35) and the two dark sky hexes still
// need a tokens.css naming slice outside this nav-only lane.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13n9: all 27 remaining slash leadings ride their tokens', () => {
  const rides = (name) =>
    (css.match(new RegExp(`font:[^;]*?/var\\(--${name}\\)\\s`, 'g')) || []).length;
  assert.equal(rides('leading-1-3'), 16);
  assert.equal(rides('leading-1'), 6);
  assert.equal(rides('leading-1-4'), 3);
  assert.equal(rides('leading-1-25'), 1);
  assert.equal(rides('leading-px-18'), 1);
  // With the G13n2 /1.2 family, all 54 slash leadings ride tokens.
  assert.equal(rides('leading-1-2'), 27);
});

test('G13n9: no literal slash leading remains', () => {
  const slash = css.match(/font:[^;]*?\/[0-9.]+(?:px)?\s/g) || [];
  assert.equal(slash.length, 0);
});

test('G13n9: tokens hold the exact former literal values', () => {
  // Defined once in tokens.css, never redefined for dark, so the
  // rendered leading is identical in both themes.
  for (const [name, value] of [
    ['leading-1', '1'], ['leading-1-25', '1.25'],
    ['leading-1-3', '1.3'], ['leading-1-4', '1.4'],
    ['leading-px-18', '18px'],
  ]) {
    const defs = tokens.match(
      new RegExp(`--${name}:\\s*${value.replace('.', '\\.')};`, 'g')) || [];
    assert.equal(defs.length, 1, `--${name} defined once at ${value}`);
  }
});

test('G13n9: weights, sizes and families untouched at sample sites', () => {
  assert.match(css, /font: 600 var\(--text-md\)\/var\(--leading-1-3\) var\(--font-sans\);/);
  assert.match(css, /font: 500 var\(--text-md\)\/var\(--leading-1-4\) var\(--font-sans\);/);
  assert.match(css, /font: 800 var\(--text-2xs\)\/var\(--leading-px-18\) var\(--font-sans\);/);
  assert.match(css, /font: 600 var\(--text-tab\)\/var\(--leading-1-25\) var\(--font-sans\);/);
  // Flagged toggle keeps system-ui + flag; only leading spelling rides.
  assert.match(css, /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/var\(--leading-1-3\) system-ui, sans-serif !important;/);
});

test('G13n9: CRLF line endings and nav census preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
  // Longhand census from G13m7 unmoved.
  assert.equal((css.match(/line-height:\s*[^;]+;/g) || []).length, 27);
});
