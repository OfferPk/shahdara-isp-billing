// CSS Phase 4 G13s0 — nav sky hexes ride their named tokens.
// The last two live hex literals in nav.css (dark-scoped sky
// colours) now ride the exact tokens named in G13r5; each token
// holds the identical value and is never redefined for dark,
// so rendering is unchanged and nav hex census reaches zero.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G13s0: tag sky hex rides its exact token', () => {
  assert.ok(!css.toLowerCase().includes('#93c5fd'), 'literal gone');
  assert.ok(css.includes('color: var(--nav-sky-tag-dark);'));
  assert.equal((tokens.match(/--nav-sky-tag-dark\s*:/g) || []).length, 1,
    'token defined once, no dark redefinition');
  assert.ok(/--nav-sky-tag-dark:\s*#93c5fd;/.test(tokens),
    'token holds the exact former literal');
});

test('G13s0: promise sky hex rides its exact token', () => {
  assert.ok(!css.toLowerCase().includes('#7dd3fc'), 'literal gone');
  assert.ok(css.includes('color: var(--nav-sky-promise-dark);'));
  assert.equal((tokens.match(/--nav-sky-promise-dark\s*:/g) || []).length, 1,
    'token defined once, no dark redefinition');
  assert.ok(/--nav-sky-promise-dark:\s*#7dd3fc;/.test(tokens),
    'token holds the exact former literal');
});

test('G13s0: nav hex census is zero', () => {
  const distinct = new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0, `nav.css has ${distinct.size} distinct hex`);
});

test('G13s0: CRLF line endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});

test('G13s0: nav important census unchanged', () => {
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
