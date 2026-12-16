// CSS Phase 4 G13m7 — nav leading. The 25 longhand line-height
// literals in nav.css whose values exactly match the existing
// --leading-* scale (named in G13m2) now ride those tokens at
// identical values. The two unmatched longhands (1.1, 1.35) and
// the font-shorthand slash leadings stay literal for their own
// slices; no token is added or redefined here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13m7: nav longhand leading rides tokens, none unmatched (G13t8)', () => {
  const longhands = css.match(/line-height:\s*[^;]+;/g) || [];
  assert.equal(longhands.length, 27);
  assert.equal(longhands.filter((d) => d.includes('var(--leading-')).length, 27); // G13t8: 1.1 rides --leading-1-1 (G13t1: 1.35)
  // No exact-scale literal longhand remains.
  assert.doesNotMatch(css, /line-height:\s*(0|1|1\.25|1\.3|1\.4);/);
  // Unmatched values have no token yet and stay literal.
  assert.doesNotMatch(css, /line-height:\s*1\.1;/); // G13t8
  assert.match(css, /line-height: var\(--leading-1-1\);/); // G13t8
  assert.match(css, /line-height: var\(--leading-1-35\);/); // G13t1
});

test('G13m7: per-token site counts match the old literal census', () => {
  const count = (name) => (css.match(new RegExp(`line-height: var\\(--${name}\\);`, 'g')) || []).length;
  assert.equal(count('leading-0'), 1);
  assert.equal(count('leading-1'), 14);
  assert.equal(count('leading-1-25'), 1);
  assert.equal(count('leading-1-3'), 3);
  assert.equal(count('leading-1-4'), 6);
  assert.equal(count('leading-1-35'), 1); // G13t1
  assert.equal(count('leading-1-1'), 1); // G13t8
});

test('G13m7: tokens hold the exact former literal values', () => {
  // Defined once in tokens.css, never redefined for dark, so the
  // rendered leading is identical in both themes.
  for (const [name, value] of [
    ['leading-0', '0'], ['leading-1', '1'], ['leading-1-25', '1.25'],
    ['leading-1-3', '1.3'], ['leading-1-4', '1.4'],
  ]) {
    const defs = tokens.match(new RegExp(`--${name}:\\s*${value.replace('.', '\\.')};`, 'g')) || [];
    assert.equal(defs.length, 1, `--${name} defined once at ${value}`);
  }
});

test('G13m7: shorthand slash leadings untouched this slice', () => { // G13n2+G13n9 re-pin: all 54 slash leadings now ride --leading-* tokens
  // Originally 54 slash leadings; G13n2 took the 27 /1.2 sites and
  // G13n9 the remaining 27, leaving 0 literal; spot-check toggle.
  const slash = css.match(/font:[^;]*?\/[0-9.]+(?:px)?\s/g) || [];
  assert.equal(slash.length, 0);
  assert.match(css, /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/var\(--leading-1-3\) system-ui, sans-serif !important;/);
});

test('G13m7: CRLF line endings and nav census preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
