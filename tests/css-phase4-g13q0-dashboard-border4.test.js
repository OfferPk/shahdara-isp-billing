// CSS Phase 4 G13q0 — dashboard border widths 4, lane close
// (dashboard.css only). Census at base: 95 shorthand border
// widths, 73 riding var(--border-width), 17 literal 1px, 5 accent
// literals (1.5px x2, 2px, 4px x2). The token holds exactly 1px,
// is defined once in tokens.css and never redefined for dark, so
// the last 17 literal 1px sites ride it at the identical value
// and the dashboard border lane closes at zero literal 1px.
// Accents have no exact token and stay literal — not
// approximated. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const widths = [...css.matchAll(
  /border(?:-(?:top|right|bottom|left|inline-start|inline-end))?\s*:\s*([0-9.]+px|var\(--border-width(?:-1-5|-2|-4)?\))/g)]
  .map((m) => m[1]);

test('G13q0-1: border census — 99 total, 99 token, 0 literal, lane closed', () => {
  assert.equal(widths.length, 100);
  assert.equal(widths.filter((v) => v.startsWith('var(--border-width')).length, 100); // G13q5: accents ride exact tokens, lane closed
  assert.equal(widths.filter((v) => v === '1px').length, 0);
});

test('G13q0-2: accent widths ride exact tokens (G13q5)', () => {
  assert.equal(widths.filter((v) => v === 'var(--border-width-1-5)').length, 2);
  assert.equal(widths.filter((v) => v === 'var(--border-width-2)').length, 2);
  assert.equal(widths.filter((v) => v === 'var(--border-width-4)').length, 2);
});

test('G13q0-3: token defined once at exactly 1px, never dark', () => {
  const defs = [...tokens.matchAll(/--border-width\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '1px');
});

test('G13q0-4: converted sample sites ride the token', () => {
  for (const sel of ['.revleak-card', '.winback-card',
    '.winback-offer-btn', '.fuel-efficiency-card', '.qc6-dod-badge',
    '.qc5-field-recovery-tile']) {
    const i = css.indexOf(sel + ' {');
    assert.ok(i >= 0, sel);
    assert.ok(css.slice(i, i + 400).includes(
      'border: var(--border-width) solid'), sel);
  }
  assert.ok(css.includes(
    'border: var(--border-width) solid CanvasText;'));
  assert.ok(css.includes(
    'border: var(--border-width) solid var(--muted);'));
});

test('G13q0-5: no new hex, important census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 19);
});
