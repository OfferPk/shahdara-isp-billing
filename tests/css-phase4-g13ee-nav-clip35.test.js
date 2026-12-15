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
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  // G13i3 census: table, eyebrow, audit and badge meta lines upgraded to anywhere.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 538);
  assert.ok(!nav.includes('word-break: break-all'));
});
