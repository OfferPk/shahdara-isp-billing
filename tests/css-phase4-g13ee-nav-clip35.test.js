// CSS Phase 4 G13ee — nav clip tail 35. Modal and dialog container
// lines gain anywhere so a long unbroken word wraps inside its
// container. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const nav = strip(read('nav.css'));
const rule = (sel) => {
  const i = nav.indexOf('\n' + sel + ' {');
  assert.ok(i >= 0, sel);
  return nav.slice(i, nav.indexOf('}', i));
};

test('G13ee: shortcuts, orl and palette containers wrap anywhere', () => {
  for (const sel of ['.shortcuts-modal', '.orl-modal', '.command-palette-dialog', '.network-health-modal', '.field-tools-dialog']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ee: queue, shortcuts-footer and qc containers wrap anywhere', () => {
  for (const sel of ['.queue-modal', '.shortcuts-modal-footer', '.qc-more-options']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ee: optical, fdt and ont containers wrap anywhere', () => {
  for (const sel of ['.optical-budget-modal', '.fdt-allocation-modal', '.ont-diagnostics-modal']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ee: probe, splitter, bend and attenuator containers wrap anywhere', () => {
  for (const sel of ['.fiber-probe-modal', '.splitter-tree-modal', '.macro-bend-modal', '.attenuator-modal']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ee: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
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
