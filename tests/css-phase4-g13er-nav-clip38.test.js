// CSS Phase 4 G13er — nav clip tail 38. Card, wrap and status
// container lines gain anywhere so a long unbroken word wraps
// inside its container. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const nav = strip(read('nav.css'));
const rule = (sel) => {
  const i = nav.indexOf(sel + ' {');
  assert.ok(i >= 0, sel);
  return nav.slice(i, nav.indexOf('}', i));
};

test('G13er: health stat card variants wrap anywhere', () => {
  for (const sel of ['.health-stat-card--network', '.health-stat-card--cache', '.health-stat-card--storage']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13er: search group, canvas wrap and form field wrap anywhere', () => {
  for (const sel of ['.work-order-search-group', '.optical-map-canvas-wrap', '.van-form-field-full']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13er: chart wraps, log item and svg container wrap anywhere', () => {
  for (const sel of ['.aerial-catenary-chart-wrap', '.opm-log-item', '.optical-budget-chart-wrap', '.fdt-svg-container']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13er: status text, map group and empty lines wrap anywhere', () => {
  for (const sel of ['.text-pass.text-pass.text-pass', '.text-fail.text-fail.text-fail', '.map-node-group', '.nav-history-empty--pad', '.nav-history-empty--center']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13er: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
