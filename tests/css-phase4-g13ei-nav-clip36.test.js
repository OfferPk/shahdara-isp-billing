// CSS Phase 4 G13ei — nav clip tail 36. Modal-card and section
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

test('G13ei: drawer, otdr and wizard containers wrap anywhere', () => {
  for (const sel of ['.drawer-technical-tools', '.otdr-empty-chart', '.wizard-form-group', '.wizard-checkbox-row']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ei: work-order, pwa and van containers wrap anywhere', () => {
  for (const sel of ['.work-order-new-panel', '.pwa-banner-desc', '.van-transfers-log-list', '.aerial-sectors-table-card']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ei: opm, vfl, fusion and wifi modal cards wrap anywhere', () => {
  for (const sel of ['.opm-testing-modal-card', '.vfl-modal-card', '.fusion-splice-modal-card', '.wifi-survey-modal-card']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ei: optical budget sections wrap anywhere', () => {
  for (const sel of ['.optical-budget-chart-section', '.optical-budget-table-section', '.optical-budget-history-section']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ei: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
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
