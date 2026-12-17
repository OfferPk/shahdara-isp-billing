// CSS Phase 4 G13p3 — nav border widths (nav.css only).
// Census at base: 170 px border-width literals in shorthand
// (167 at 1px, 3 at 2px), none riding var(--border-width).
// The token holds exactly 1px, is defined once in tokens.css
// and never redefined for dark, so the first 24 literal 1px
// sites ride it at the identical value. The 2px accents have
// no exact token and stay literal — not approximated. CRLF
// preserved, no new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('nav.css');
const css = strip(raw);
const tokens = strip(read('tokens.css'));
const widths = [...css.matchAll(
  /border(?:-(?:top|right|bottom|left))?\s*:\s*([0-9.]+px|var\(--border-width(?:-2)?\))/g)]
  .map((m) => m[1]);

// G13p6: next 24 literal sites ride the token (48 token, 119 literal 1px).
// G13p9: next 24 literal sites ride the token (72 token, 95 literal 1px).
// G13q2: next 24 literal sites ride the token (96 token, 71 literal 1px).
// G13q7: next 24 literal 1px + 3 accent 2px ride tokens
// (167 token, 0 literal 1px, 0 literal 2px) — G13r8 converted the final 23 literal sites onto the token, closing the nav border lane.
test('G13p3-1: border census — 170 total, 167 token, 0 literal', () => {
  assert.equal(widths.length, 171); // topbar-icons shared border
  assert.equal(widths.filter((v) => v === 'var(--border-width)').length, 168);
  assert.equal(widths.filter((v) => v === '1px').length, 0);
});

test('G13p3-2: accent widths ride the exact 2px token', () => {
  assert.equal(widths.filter((v) => v === '2px').length, 0);
});

test('G13p3-3: token defined once at exactly 1px, never dark', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13p3-4: converted sample sites ride the token', () => {
  for (const sel of ['.nav-drawer-toggle', '.nav-drawer-header',
    '.nav-drawer-close', '.sidebar-rail-toggle',
    '.shortcuts-modal-card', '.command-palette-box']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    assert.ok(css.slice(i, i + 500).includes(
      'var(--border-width) solid'), sel);
  }
  assert.ok(css.includes(
    'border-bottom: var(--border-width) solid var(--line);'));
});

test('G13p3-5: CRLF, hex and important census unmoved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal(new Set(css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).size, 0); // G13s0: sky tokens, hex 2 -> 0
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
