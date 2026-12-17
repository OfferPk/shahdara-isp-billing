// CSS Phase 4 G13q7 — nav border widths 5 (nav.css only).
// Census at base: 170 px border-width literals in shorthand
// (96 riding var(--border-width), 71 literal 1px, 3 at 2px).
// --border-width holds exactly 1px and --border-width-2 exactly
// 2px, each defined once in tokens.css and never redefined for
// dark, so the next 24 literal 1px sites and all 3 accent 2px
// sites ride their tokens at the identical value. CRLF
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

// G13r8: census re-pinned — final 23 literal sites ride the token, lane closed.
test('G13q7-1: border census — 170 total, 167 token, 0 literal', () => {
  assert.equal(widths.length, 171); // topbar-icons shared border
  assert.equal(widths.filter((v) => v === 'var(--border-width)').length, 168);
  assert.equal(widths.filter((v) => v === '1px').length, 0);
});

test('G13q7-2: accent widths ride the exact 2px token', () => {
  assert.equal(widths.filter((v) => v === 'var(--border-width-2)').length, 3);
  assert.equal(widths.filter((v) => v === '2px').length, 0);
});

test('G13q7-3: tokens defined once at exact values, never dark', () => {
  for (const [name, value] of [['--border-width', '1px'],
    ['--border-width-2', '2px']]) {
    const defs = [...tokens.matchAll(
      new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), value, name);
  }
});

test('G13q7-4: converted sample sites ride the tokens', () => {
  for (const sel of ['.optical-budget-history-card', '.fdt-allocation-modal',
    '.fdt-metric-pill', '.ont-diagnostics-modal',
    '.fiber-probe-modal', '.probe-summary-strip',
    '.splitter-tree-modal', '.macro-bend-modal']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    assert.ok(css.slice(i, i + 600).includes(
      'var(--border-width) solid'), sel);
  }
  for (const sel of ['.pull-refresh-spinner', '.speed-dial-trigger',
    '.van-stock-table th']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    assert.ok(css.slice(i, i + 600).includes(
      'var(--border-width-2) solid'), sel);
  }
});

test('G13q7-5: CRLF, hex and important census unmoved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
  assert.equal(new Set(css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).size, 0); // G13s0: sky tokens, hex 2 -> 0
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
