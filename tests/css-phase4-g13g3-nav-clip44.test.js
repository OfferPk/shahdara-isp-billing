// CSS Phase 4 G13g3 — nav clip tail 44. Optical, van, budget
// and metric prose lines upgraded from break-word to anywhere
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

test('G13g3: optical and van prose wraps anywhere', () => {
  for (const sel of ['.optical-customer-sub', '.van-kpi-label', '.van-kpi-val', '.van-section-heading']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13g3: budget prose wraps anywhere', () => {
  for (const sel of ['.budget-kpi-label', '.budget-kpi-val', '.budget-section-heading', '.budget-summary-text']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g3: metric prose wraps anywhere', () => {
  for (const sel of ['.metric-label', '.metric-val']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g3: olts and identifier prose wraps anywhere', () => {
  for (const sel of ['.olts-metric-label', '.olts-metric-val', '.identifier-metric-label', '.identifier-metric-val', '.identifier-advisory-panel']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g3: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
