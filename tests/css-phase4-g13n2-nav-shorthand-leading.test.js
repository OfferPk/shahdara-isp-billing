// CSS Phase 4 G13n2 — nav shorthand leading. The 27 font-shorthand
// slash leadings in nav.css at exactly 1.2 now ride the existing
// --leading-1-2 token (named in G13m2) at the identical value.
// The remaining 27 literal slash leadings (1.3 x16, 1 x6, 1.4 x3,
// 1.25, 18px) stay for the next bounded shorthand slice; the
// flagged More-menu toggle keeps its system-ui behaviour. No
// token is added or redefined here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13n2: all 27 slash-1.2 shorthands ride --leading-1-2', () => {
  const rides = css.match(/font:[^;]*?\/var\(--leading-1-2\)\s/g) || [];
  assert.equal(rides.length, 27);
  // No literal /1.2 shorthand leading remains (1.25 is distinct).
  assert.doesNotMatch(css, /font:[^;]*?\/1\.2\s/);
});

test('G13n2: remaining literal slash leadings census', () => {
  const slash = css.match(/font:[^;]*?\/[0-9.]+(?:px)?\s/g) || [];
  assert.equal(slash.length, 27);
  const count = (v) => slash.filter((d) => d.endsWith(`/${v} `)).length;
  assert.equal(count('1.3'), 16);
  assert.equal(count('1'), 6);
  assert.equal(count('1.4'), 3);
  assert.equal(count('1.25'), 1);
  assert.equal(count('18px'), 1);
});

test('G13n2: token holds the exact former literal value', () => {
  // Defined once in tokens.css, never redefined for dark, so the
  // rendered leading is identical in both themes.
  const defs = tokens.match(/--leading-1-2:\s*1\.2;/g) || [];
  assert.equal(defs.length, 1);
});

test('G13n2: weights, sizes and families untouched at sample sites', () => {
  assert.match(css, /\.nav-drawer-title \{[^}]*font: 700 var\(--text-card-name\)\/var\(--leading-1-2\) var\(--font-sans\);/);
  assert.match(css, /\.sheet-title \{[^}]*font: 700 var\(--text-md\)\/var\(--leading-1-2\) var\(--font-sans\);/);
  assert.match(css, /\.wizard-header h2 \{[^}]*font: 700 18px\/var\(--leading-1-2\) var\(--font-sans\);/);
  // Flagged toggle shorthand unchanged this slice.
  assert.match(css, /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/1\.3 system-ui, sans-serif !important;/);
});

test('G13n2: CRLF line endings and nav census preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal((css.match(/!important/g) || []).length, 21);
  // Longhand census from G13m7 unmoved.
  assert.equal((css.match(/line-height:\s*[^;]+;/g) || []).length, 27);
});
