// CSS Phase 4 G13o9 — nav shadow audit. Ten shadow sites ride
// exact-value frozen tokens; the remaining literal shadows have no
// exact frozen token (black/white/brand-dark hues) and stay until a
// tokens.css naming slice. Values unchanged in both themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

test('G13o9: brand shadows ride the frozen brand token at exact alphas', () => {
  assert.equal((css.match(/box-shadow: [^;]*color-mix\(in srgb, var\(--color-brand-600\)/g) || []).length, 7);
  assert.equal(/box-shadow: [^;]*rgba\(14, 91, 77/.test(css), false);
  assert.equal((tokens.match(/--color-brand-600:/g) || []).length, 1);
});

test('G13o9: emerald and blue ring shadows ride exact tokens', () => {
  assert.match(css, /box-shadow: 0 0 0 2px color-mix\(in srgb, var\(--color-emerald\) 25%, transparent\);/);
  assert.match(css, /box-shadow: 0 0 0 2px color-mix\(in srgb, var\(--ds-strip-blue\) 25%, transparent\);/);
  assert.equal((tokens.match(/--color-emerald:/g) || []).length, 1);
});

test('G13o9: the none shadow rides elevation-0', () => {
  assert.match(css, /box-shadow: var\(--elevation-0\);/);
  assert.match(tokens, /--elevation-0: none;/);
});

test('G13o9: shadow census pinned', () => {
  const decls = css.match(/box-shadow:\s*[^;]+;/g) || [];
  assert.equal(decls.length, 79); // topbar-icons dot ring
  // G14e0+G14e3+G14e5+G14e7 re-pin: every black/white
  // shadow rgba rides color-mix at identical alpha.
  // G14e9 re-pin: emerald-dark shadow rides its stable token.
  // G14f1 re-pin: dark-green and teal-accent shadows ride exact hues.
  // G14f3 re-pin: final coloured shadow hues ride exact rgb.
  assert.equal(decls.filter((d) => d.includes('color-mix')).length, 40) // G14i7 shadow repeats ride tokens);
});

test('G13o9: CRLF and important census unchanged', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
