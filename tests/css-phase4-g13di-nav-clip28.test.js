// CSS Phase 4 G13di — nav clip tail 28. Optical-budget and
// svg-wrap flex/grid lines gain anywhere so a long unbroken
// word wraps inside its row instead of pushing it wide.
// No new hex.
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

test('G13di: optical budget card lines wrap anywhere', () => {
  for (const sel of ['.optical-budget-card', '.optical-budget-kpis', '.budget-kpi-item', '.optical-budget-grid']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13di: budget field and action lines wrap anywhere', () => {
  for (const sel of ['.budget-field-group', '.optical-budget-actions', '.budget-notes-wrap', '.budget-buttons-row']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13di: budget history and probe wrap lines wrap anywhere', () => {
  for (const sel of ['.optical-budget-history-list', '.probe-svg-wrap', '.splitter-tree-svg-wrap']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13di: svg wrap lines wrap anywhere', () => {
  for (const sel of ['.attenuator-svg-wrap', '.orl-svg-wrap', '.cleaver-svg-wrap', '.olts-svg-wrap']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13di: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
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
