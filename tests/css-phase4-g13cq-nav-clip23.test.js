// CSS Phase 4 G13cq — nav clip tail 23. Fdt, ont and
// probe flex/grid lines gain anywhere so a long
// unbroken word wraps inside its row or card instead
// of pushing it wide. No new hex.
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

test('G13cq: fdt and ont card lines wrap anywhere', () => {
  for (const sel of ['.fdt-form-group', '.fdt-actions-row', '.ont-card', '.ont-form-grid']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cq: ont form and history lines wrap anywhere', () => {
  for (const sel of ['.ont-form-group', '.ont-history-section', '.ont-history-list', '.probe-card']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cq: probe grid lines wrap anywhere', () => {
  for (const sel of ['.probe-zone-grid', '.probe-meta-grid', '.probe-meta-group', '.probe-cleaning-controls']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cq: probe history and splitter lines wrap anywhere', () => {
  for (const sel of ['.probe-history-section', '.probe-history-list', '.splitter-tree-card']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13cq: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13cx census: route/work-order lines added anywhere.
  // G13da census: work-order/conflict lines added anywhere.
  // G13de census: conflict/optical lines added anywhere.
  // G13di census: optical-budget/svg-wrap lines added anywhere.
  // G13dl census: identifier/svg-wrap/pending lines added anywhere.
  // G13dn census: metrics-grid/modal-card lines added anywhere.
  // G13dq census: drawer/sheet/palette lines added anywhere.
  // G13dt census: health/speed-dial/field-tools lines added anywhere.
  // G13dx census: drawer/pending-promise/palette lines added anywhere.
  // G13eb census: modal-card/container lines added anywhere.
  // G13ee census: modal/dialog container lines added anywhere.
  // G13ei census: modal-card/section container lines added anywhere.
  // G13em census: modal/dialog container lines added anywhere.
  // G13er census: card/wrap/status container lines added anywhere.
  // G13ev census: prose label/meta lines upgraded to anywhere.
  // G13ey census: prose label/meta lines upgraded to anywhere.
  // G13f2 census: summary/diag/route prose lines upgraded to anywhere.
  // G13h5 census: wizard/diag/nav-history/van/ribbon/log prose lines upgraded to anywhere.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 508);
  assert.ok(!nav.includes('word-break: break-all'));
});
