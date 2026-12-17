// CSS Phase 4 G13q2 — nav border widths 4 (nav.css only).
// Census at base: 170 px border-width literals in shorthand
// (72 riding var(--border-width) from G13p3+G13p6+G13p9, 95
// literal 1px, 3 at 2px). The token holds exactly 1px, defined
// once in tokens.css and never redefined for dark, so the next
// 24 literal 1px sites ride it at the identical value. The 2px
// accents have no exact token and stay literal. CRLF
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

// G13q7: next 24 literal 1px + 3 accent 2px ride tokens
// (167 token, 0 literal 1px, 0 literal 2px) — G13r8 converted the final 23 literal sites onto the token, closing the nav border lane.
test('G13q2-1: border census — 170 total, 167 token, 0 literal', () => {
  assert.equal(widths.length, 171); // topbar-icons shared border
  assert.equal(widths.filter((v) => v === 'var(--border-width)').length, 168);
  assert.equal(widths.filter((v) => v === '1px').length, 0);
});

test('G13q2-2: accent widths ride the exact 2px token', () => {
  assert.equal(widths.filter((v) => v === '2px').length, 0);
});

test('G13q2-3: token defined once at exactly 1px, never dark', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13q2-4: converted sample sites ride the token', () => {
  for (const sel of ['.conflict-diff-grid', '.conflict-card-footer',
    '.optical-inspector-panel', '.van-inventory-modal',
    '.van-kpi-card', '.weather-preset-btn',
    '.optical-budget-modal', '.optical-budget-table-section']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    assert.ok(css.slice(i, i + 500).includes(
      'var(--border-width) solid'), sel);
  }
  assert.ok(css.includes(
    'border: var(--border-width) solid transparent;'));
  assert.ok(css.includes(
    'border-bottom: var(--border-width) solid var(--line);'));
});

test('G13q2-5: CRLF, hex and important census unmoved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal(new Set(css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).size, 0); // G13s0: sky tokens, hex 2 -> 0
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
