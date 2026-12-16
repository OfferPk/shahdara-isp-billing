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
