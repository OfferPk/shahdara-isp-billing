// CSS Phase 4 G13f2 — nav clip tail 41. Summary, diagnostics
// and route prose lines upgraded from break-word to anywhere
// (fallback kept) so a long unbroken word wraps inside its
// line and the line can shrink in a flex row. No new hex.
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

test('G13f2: wizard summary prose wraps anywhere', () => {
  for (const sel of ['.wizard-summary-title', '.summary-k', '.summary-v', '.wizard-step-indicator']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13f2: diagnostics prose wraps anywhere', () => {
  for (const sel of ['.diag-field label', '.diag-metric-label', '.diag-metric-value']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13f2: route metric and filter prose wraps anywhere', () => {
  for (const sel of ['.route-metric-label', '.route-metric-value', '.route-filter-group label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13f2: route card prose wraps anywhere', () => {
  for (const sel of ['.route-card-name', '.route-card-username', '.route-card-addr', '.route-card-due', '.route-empty-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13f2: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
