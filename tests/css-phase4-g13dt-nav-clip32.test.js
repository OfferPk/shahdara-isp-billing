// CSS Phase 4 G13dt — nav clip tail 32. Health, speed-dial,
// field-tools and diag flex lines gain anywhere so a long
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

test('G13dt: health lines wrap anywhere', () => {
  for (const sel of ['.network-health-grid', '.health-stat-card', '.network-health-actions', '.offline-sync-banner']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dt: speed-dial lines wrap anywhere', () => {
  for (const sel of ['.speed-dial-menu', '.speed-dial-trigger']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dt: field-tools lines wrap anywhere', () => {
  for (const sel of ['.field-tools-header', '.field-tools-body', '.field-tools-group', '.queue-filter-bar']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13dt: breadcrumb, wizard and diag lines wrap anywhere', () => {
  for (const sel of ['.probe-zone-badge', '.diag-panel', '.diag-field', '.diag-results-box']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
  const i = nav.indexOf('\n.mobile-breadcrumb-bar {');
  assert.ok(nav.slice(i, nav.indexOf('}', i)).includes('overflow-wrap: anywhere'));
});

test('G13dt: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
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
