// CSS Phase 4 G13f6 — nav clip tail 42. Route and work-order
// prose lines upgraded from break-word to anywhere (fallback
// kept) so a long unbroken word wraps inside its line and the
// line can shrink in a flex row. No new hex, CRLF preserved.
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

test('G13f6: route empty and progress prose wraps anywhere', () => {
  for (const sel of ['.route-empty-state', '.route-empty-sub', '.route-progress-label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13f6: route visit prose wraps anywhere', () => {
  for (const sel of ['.route-visit-history-summary', '.route-visit-time', '.route-visit-name', '.route-visit-outcome', '.route-visit-note']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13f6: work-order metric and title prose wraps anywhere', () => {
  for (const sel of ['.work-order-metric-label', '.work-order-metric-value', '.work-order-panel-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13f6: work-order card prose wraps anywhere', () => {
  for (const sel of ['.wo-card-category', '.wo-card-name', '.wo-card-user', '.wo-card-notes']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13f6: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
