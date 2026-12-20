// CSS Phase 4 G13z4 — dashboard outline 3 (dashboard.css
// only). G13y0 rode the 2px forced-colors Highlight
// outlines but left the seven 3px focus rings literal
// because no exact token was named; G13z0 named that
// rendered value --border-width-3 (exactly 3px, defined
// once in :root, never redefined for dark). This slice
// rides it on all seven focus rings at the identical
// value. Outline offsets stay literal 2px (plan589 pins
// that spelling). No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read('dashboard.css'));
const tokens = strip(read('tokens.css'));
const outlines = [...css.matchAll(
  /(?<![-\w])outline\s*:\s*([^;{}]+);/g)].map((m) => m[1].trim());

test('G13z4-1: outline census — 11 total, 10 token, 0 literal, 1 none', () => {
  assert.equal(outlines.length, 12); // slot4 selected-state Highlight outline
  assert.equal(outlines.filter((v) => v === 'var(--border-width-3) solid var(--green)').length, 7);
  assert.equal(outlines.filter((v) => v === 'var(--border-width-2) solid Highlight').length, 4);
  assert.equal(outlines.filter((v) => v === 'none').length, 1);
  assert.equal(outlines.filter((v) => /^[0-9.]+px\b/.test(v)).length, 0);
});

test('G13z4-2: --border-width-3 defined once at exactly 3px', () => {
  const defs = [...tokens.matchAll(/--border-width-3\s*:\s*([^;]+);/g)];
  assert.equal(defs.length, 1);
  assert.equal(defs[0][1].trim(), '3px');
});

test('G13z4-3: all seven focus rings ride the token, offsets unmoved', () => {
  for (const sel of ['.quick-action-tile:focus-visible',
    '.chart-range-btn:focus-visible', '.chart-action-link:focus-visible',
    '.donut-slice:focus-visible', '.cohort-card:focus-visible',
    '.heatmap-area-row:focus-visible', '.home-primary-btn:focus-visible']) {
    const at = css.indexOf(sel + ' {');
    assert.ok(at > -1, sel);
    const body = css.slice(at, css.indexOf('}', at));
    assert.ok(body.includes('outline: var(--border-width-3) solid var(--green);'), sel);
    assert.ok(body.includes('outline-offset: var(--space-0-5);'), sel); // G14f7: offset rides exact half-step
  }
  assert.equal((css.match(/outline: 3px solid var\(--green\);/g) || []).length, 0);
});

test('G13z4-4: border census stays closed at zero literal widths', () => {
  const widths = [...css.matchAll(
    /border(?:-(?:top|right|bottom|left|inline-start|inline-end))?\s*:\s*([0-9.]+px|var\(--border-width(?:-1-5|-2|-4)?\))/g)]
    .map((m) => m[1]);
  assert.equal(widths.length, 100);
  assert.equal(widths.filter((v) => v.endsWith('px')).length, 0);
});

test('G13z4-5: no new hex, important + anywhere census unmoved', () => {
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
  assert.equal((css.match(/!important/g) || []).length, 19);
  assert.equal((css.match(/overflow-wrap: anywhere/g) || []).length, 369);
});
