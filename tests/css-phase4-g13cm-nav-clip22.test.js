// CSS Phase 4 G13cm — nav clip tail 22. Van and fdt
// flex/grid lines gain anywhere so a long unbroken
// word wraps inside its row or card instead of
// pushing it wide. No new hex.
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

test('G13cm: van modal and kpi lines wrap anywhere', () => {
  for (const sel of ['.van-inventory-modal-card', '.van-kpi-ribbon', '.van-kpi-card', '.van-inventory-chart-wrap']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cm: van form lines wrap anywhere', () => {
  for (const sel of ['.van-transfer-form-grid', '.van-form-field', '.van-qty-control-row', '.van-form-actions-row']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cm: van details and fdt card lines wrap anywhere', () => {
  for (const sel of ['.van-details-split-grid', '.fdt-card', '.fdt-selector-group', '.fdt-metrics-bar']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cm: fdt edit lines wrap anywhere', () => {
  for (const sel of ['.fdt-port-edit-section', '.fdt-edit-header', '.fdt-form-grid']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cm: census put', () => {
  // G13cq clip23: +15 anywhere (fdt/ont/probe flex/grid lines).
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
