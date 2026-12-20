// CSS Phase 4 G13y0 — dashboard border census + outline ride
// (dashboard.css only). The shorthand border lane already closed
// at zero literal widths (G13q0/G13q5: 95 token sites). The
// remaining literal edge widths in the sheet were outlines:
// 3px focus rings x7 (no exact token named yet — tokens lane
// owns naming) and 2px forced-colors Highlight outlines x3.
// --border-width-2 is exactly 2px, defined once and never
// redefined for dark (G13q4), so the 3 Highlight sites ride it
// at the identical value. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const borderWidths = [...css.matchAll(
  /border(?:-(?:top|right|bottom|left|inline-start|inline-end))?\s*:\s*([0-9.]+px|var\(--border-width(?:-1-5|-2|-4)?\))/g)]
  .map((m) => m[1]);
const outlines = [...css.matchAll(
  /(?<![-\w])outline\s*:\s*([^;{}]+);/g)].map((m) => m[1].trim());

test('G13y0-1: border census — 95 total, 95 token, 0 literal', () => {
  assert.equal(borderWidths.length, 100);
  assert.equal(borderWidths.filter((v) => v.startsWith('var(--border-width')).length, 100);
  assert.equal(borderWidths.filter((v) => v.endsWith('px')).length, 0);
});

test('G13y0-2: outline census — 11 total, 10 token, 0 literal, 1 none', () => { // G13z4 re-pin: focus rings ride --border-width-3
  assert.equal(outlines.length, 12); // slot4 selected-state Highlight outline
  assert.equal(outlines.filter((v) => v === 'var(--border-width-2) solid Highlight').length, 4);
  assert.equal(outlines.filter((v) => v === 'var(--border-width-3) solid var(--green)').length, 7); // G13z4: exact 3px token ride
  assert.equal(outlines.filter((v) => v === '3px solid var(--green)').length, 0);
  assert.equal(outlines.filter((v) => v === 'none').length, 1);
});

test('G13y0-3: --border-width-2 defined once at exactly 2px', () => {
  const defs = [...tokens.matchAll(/--border-width-2\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '2px');
});

test('G13y0-4: Highlight and focus sites ride their tokens', () => { // G13z4 re-pin
  assert.equal((css.match(/outline: var\(--border-width-2\) solid Highlight;/g) || []).length, 4);
  assert.equal((css.match(/outline: 2px solid Highlight;/g) || []).length, 0);
  assert.equal((css.match(/outline: var\(--border-width-3\) solid var\(--green\);/g) || []).length, 7); // G13z4
  assert.equal((css.match(/outline: 3px solid var\(--green\);/g) || []).length, 0);
});

test('G13y0-5: no new hex, important + anywhere census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 19);
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 369); // G13y3: twelve descendant sites // G13y9: twelve more descendant sites
});
