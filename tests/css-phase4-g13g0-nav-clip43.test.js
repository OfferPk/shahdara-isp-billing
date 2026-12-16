// CSS Phase 4 G13g0 — nav clip tail 43. Work-order, conflict
// and optical prose lines upgraded from break-word to anywhere
// (fallback kept) so a long unbroken word wraps inside its line
// and the line can shrink in a flex row. No new hex, CRLF kept.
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

test('G13g0: work-order notes and empty prose wraps anywhere', () => {
  for (const sel of ['.wo-card-res-notes', '.work-order-empty-state', '.work-order-empty-title', '.work-order-empty-sub']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13g0: conflict metric and title prose wraps anywhere', () => {
  for (const sel of ['.conflict-metric-label', '.conflict-metric-val', '.conflict-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g0: diff prose wraps anywhere', () => {
  for (const sel of ['.diff-column-header', '.diff-content']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g0: optical inspector and stat prose wraps anywhere', () => {
  for (const sel of ['.optical-inspector-title', '.optical-inspector-specs', '.optical-stat-label', '.optical-stat-val', '.optical-sim-label', '.optical-customers-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g0: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
