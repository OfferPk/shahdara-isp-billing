// CSS Phase 4 G13ck — dashboard dark/rgba tail 6
// (dashboard.css only). Census after G13cg: 35 rgba literals.
// The stable-token families are exhausted: every remaining
// literal either has no token at its exact value (deep-green
// shadow, primary-action accents) or its token flips in dark
// with no dark twin to catch it (daily-closing info pair).
// This slice takes the black family (13 sites): there is no
// black token, but the CSS colour keyword is theme-stable by
// definition and already rides color-mix in styles.css
// gradients, so color-mix(in srgb, black N%, transparent) is
// value-identical to the old literal at the same alpha in
// both themes. No new hex, no new token.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const styles = strip(read('styles.css'));

test('G13ck-1: black keyword color-mix is the established codebase spelling', () => {
  assert.ok(styles.includes('color-mix(in srgb, var(--green) 88%, black)'));
});

test('G13ck-2: no black rgba literal remains in dashboard.css', () => {
  assert.ok(!css.includes('rgba(0, 0, 0'));
  // Families with no stable token stay literal, disclosed.
  assert.ok(css.includes('box-shadow: var(--dash-shadow-1-4-tint4);')); // G13t5: tint shadow rides its exact-value token, same value
  assert.ok(css.includes('rgb(37 99 235 / 5%)')); // G13cp: modern alpha spelling, same value
});

test('G13ck-3: remaining sites ride color-mix at the same alphas', () => {
  // G13t0/G13t5: ten black shadow literals ride exact-value
  // dash-shadow tokens, leaving three black color-mix sites.
  const pcts = [...css.matchAll(/color-mix\(in srgb, black (\d+)%, transparent\)/g)]
    .map((m) => Number(m[1])).sort((a, b) => a - b);
  assert.deepEqual(pcts, [4, 5, 5]); // G13t5: shadow mixes live in token definitions
});

test('G13ck-4: migrated rules keep their geometry and properties', () => {
  for (const s of [
    'box-shadow: var(--dash-shadow-6-18-black35);', // G13t0: exact-value token spelling
    'box-shadow: var(--dash-shadow-20-48-black24);', // G13t0: exact-value token spelling
    'background: color-mix(in srgb, black 5%, transparent);',
    'box-shadow: var(--dash-shadow-1-3-black4);', // G13t5: exact-value token spelling
  ]) assert.ok(css.includes(s), s);
});

test('G13ck-5: rgba census drops by the family and no new hex enters', () => {
  const rgba = css.match(/rgba\(/g) || [];
  assert.equal(rgba.length, 0); // G13cp: last families respelled to modern rgb() alpha syntax, census zero
  const distinct = new Set((css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])
    .map((h) => h.toLowerCase()));
  assert.deepEqual([...distinct].sort(), []); // G13k2: print ink respelled rgb()/black, dashboard hex census zero
});
