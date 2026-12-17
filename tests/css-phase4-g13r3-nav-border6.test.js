// CSS Phase 4 G13r3 — nav border widths 6 (nav.css only).
// Census at base: 170 px border-width literals in shorthand
// (120 riding var(--border-width), 47 literal 1px, 3 riding
// var(--border-width-2)). --border-width holds exactly 1px,
// defined once in tokens.css and never redefined for dark, so
// the next 24 literal 1px sites ride it at the identical
// value. CRLF preserved, no new hex/token, no visual change.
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

// G13r8: census re-pinned — final 23 literal sites ride the token, lane closed.
test('G13r3-1: border census — 170 total, 167 token, 0 literal', () => {
  assert.equal(widths.length, 171); // topbar-icons shared border
  assert.equal(widths.filter((v) => v === 'var(--border-width)').length, 168);
  assert.equal(widths.filter((v) => v === '1px').length, 0);
});

test('G13r3-2: accent widths still ride the exact 2px token', () => {
  assert.equal(widths.filter((v) => v === 'var(--border-width-2)').length, 3);
  assert.equal(widths.filter((v) => v === '2px').length, 0);
});

test('G13r3-3: token defined once at exact value, never dark', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13r3-4: converted sample sites ride the token', () => {
  for (const sel of ['.attenuator-modal', '.orl-modal',
    '.mobile-cleaver-modal', '.olts-metric-card',
    '.identifier-advisory-panel', '.mpo-metric-card',
    '.language-toggle-btn', '.mobile-search-trigger',
    '.pending-actions-modal', '.pending-action-card']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    assert.ok(css.slice(i, i + 600).includes(
      'var(--border-width) solid'), sel);
  }
});

test('G13r3-5: CRLF, hex and important census unmoved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal(new Set(css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).size, 0); // G13s0: sky tokens, hex 2 -> 0
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
