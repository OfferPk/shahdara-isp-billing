// CSS Phase 4 G13w1 — components border accents + dead font
// close-out (components.css only). Census at base: 15 accent
// border literals (1.5px x1 focus ring, 2px x5, 4px x9 left
// edges) and 6 dead font mentions (Manrope x2, DM Sans x4, all
// inside font: shorthands). The accent tokens named in G13q4
// (--border-width-1-5/-2/-4, defined once in tokens.css, never
// redefined for dark) now ride at those 15 sites at identical
// values; the dead stacks ride var(--font-sans), the Inter
// stack that already rendered via the body * lock (no
// @font-face exists for either dead family). Weights, sizes
// and leading untouched. Tail disclosed: the 1px shorthand
// sites and the single 3px qr-scanner frame stay literal for
// their own later slices. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const raw = read('components.css');
const css = strip(raw);
const tokens = strip(read('tokens.css'));
const accentLit = (v) => (css.match(new RegExp(
  'border(?:-(?:top|right|bottom|left))?(?:-width)?\\s*:\\s*'
  + v.replace('.', '\\.') + '\\b', 'g')) || []).length;

test('G13w1-1: accent census — literals zero, tokens carry exact counts', () => {
  assert.equal(accentLit('1.5px'), 0);
  assert.equal(accentLit('2px'), 0);
  assert.equal(accentLit('4px'), 0);
  assert.equal((css.match(/var\(--border-width-1-5\)/g) || []).length, 1);
  assert.equal((css.match(/var\(--border-width-2\)/g) || []).length, 5);
  assert.equal((css.match(/var\(--border-width-4\)/g) || []).length, 9);
});

test('G13w1-2: accent tokens defined once at exact values', () => {
  for (const [name, val] of [['--border-width-1-5', '1.5px'],
    ['--border-width-2', '2px'], ['--border-width-4', '4px']]) {
    const defs = [...tokens.matchAll(new RegExp(name + '\\s*:\\s*([^;]+);', 'g'))];
    assert.equal(defs.length, 1, name);
    assert.equal(defs[0][1].trim(), val, name);
  }
});

test('G13w1-3: converted accent sites ride the tokens', () => {
  for (const s of [
    'border-inline-start: var(--border-width-4) solid var(--color-pending);',
    'border-inline-start: var(--border-width-4) solid var(--amber);',
    '.splitter-port-weak { border-width: var(--border-width-2); }',
    '.dfib-core-damaged { border-color: var(--color-overdue); border-width: var(--border-width-2); }',
    'border: var(--border-width-1-5) solid var(--color-success);',
    '.pending-works-card.pending-works-due { border-width: var(--border-width-2); }',
    '.shop-scorecard-card-warn { border-inline-start: var(--border-width-4) solid var(--amber); }',
    'border-bottom: var(--border-width-2) solid var(--line);',
    'border-top: var(--border-width-2) solid var(--line);',
  ]) assert.ok(css.includes(s), s);
});

test('G13w1-4: dead font mentions zero, stacks ride var(--font-sans)', () => {
  assert.equal((raw.match(/Manrope/g) || []).length, 0);
  assert.equal((raw.match(/DM Sans/g) || []).length, 0);
  assert.ok(css.includes('font: 600 var(--text-xs)/1 var(--font-sans);'));
  assert.ok(css.includes('font: 700 15px var(--font-sans);'));
  assert.equal((css.match(/font: 600 16px var\(--font-sans\);/g) || []).length, 2);
  assert.equal((css.match(/font: 600 12px var\(--font-sans\);/g) || []).length, 2);
  const defs = [...tokens.matchAll(/--font-sans\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.ok(defs[0][1].includes('"Inter"'));
});

test('G13w1-5: tail pinned, hex zero, important and clip census unmoved', () => {
  // 1px shorthand sites and the 3px qr frame stay literal,
  // disclosed for their own later slices. G13w6 rode the
  // first 24 literal sites onto var(--border-width) and
  // G13w9 and G13x3 the next 24 each, so the disclosed tail
  // is now 0 (G13x6, G13y1, G13y5, G13y6, G13y8, G13z2,
  // G13z5 the next 24 each, G13z9 the final 12 — lane
  // closed); G13z2 also rode the qr frame onto
  // --border-width-3, leaving no literal 3px border.
  assert.equal(accentLit('1px'), 0);
  assert.equal(accentLit('3px'), 0);
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 18) // slot2-css-1558 recent pill 30px defeater +1; // +1 Installation Batch B scoped close (2026-12-18).
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 818);
});
