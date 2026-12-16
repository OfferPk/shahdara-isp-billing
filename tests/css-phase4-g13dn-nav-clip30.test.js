// CSS Phase 4 G13dn — nav clip tail 30. Metrics-grid, pending,
// pwa and modal-card flex/grid lines gain anywhere so a long
// unbroken word wraps inside its row. No new hex.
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

test('G13dn: metrics grid lines wrap anywhere', () => {
  for (const sel of ['.identifier-metrics-grid', '.mpo-metrics-grid', '.pwa-status-metrics-grid', '.pwa-shortcuts-grid']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dn: pending lines wrap anywhere', () => {
  for (const sel of ['.topbar-pending-btn', '.diag-grid', '.pending-actions-list', '.pending-action-card', '.pending-card-actions']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dn: pwa lines wrap anywhere', () => {
  for (const sel of ['.pwa-install-banner', '.pwa-metric-item', '.pwa-modal-footer']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dn: search and action lines wrap anywhere', () => {
  for (const sel of ['.mobile-search-trigger', '.field-tools-grid', '.qc-form-actions']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dn: census put', () => {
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
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
