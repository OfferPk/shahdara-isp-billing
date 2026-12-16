// CSS Phase 4 G13h9 — nav clip tail 48. Badge, tag, pill and
// pending meta lines upgraded from break-word to anywhere
// (fallback kept) so a long unbroken word wraps inside its
// line and the line can shrink in a flex row. No new hex,
// CRLF kept.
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

test('G13h9: drawer, sheet and palette tags wrap anywhere', () => {
  for (const sel of ['.nav-drawer-badge', '.sheet-context-tag', '.palette-type-tag']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h9: queue and optional tags wrap anywhere', () => {
  for (const sel of ['.queue-badge', '.queue-status-tag', '.optional-tag']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h9: wizard and budget badge lines wrap anywhere', () => {
  for (const sel of ['.wizard-summary-card', '.wizard-status-tag', '.budget-kpi-badge-wrap .badge']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h9: pending meta and method lines wrap anywhere', () => {
  for (const sel of ['.pending-card-badge', '.pending-card-date', '.pending-cust-num', '.pending-area-tag', '.method-tag', '.tab-count-pill']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13h9: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
