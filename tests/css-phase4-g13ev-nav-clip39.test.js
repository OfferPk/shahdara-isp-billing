// CSS Phase 4 G13ev — nav clip tail 39. Prose title, label and
// meta lines upgraded from break-word to anywhere (fallback
// kept) so a long unbroken word wraps inside its line and the
// line can shrink in a flex row. No new hex.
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

test('G13ev: drawer title, subtitle and group title wrap anywhere', () => {
  for (const sel of ['.nav-drawer-title', '.nav-drawer-subtitle', '.nav-drawer-group-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13ev: shortcuts tip and sheet title/context wrap anywhere', () => {
  for (const sel of ['.shortcuts-tip', '.sheet-title', '.sheet-context-name', '.sheet-context-meta']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ev: palette empty state wraps anywhere', () => {
  for (const sel of ['.palette-empty-state', '.palette-empty-state p']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ev: health stat and offline/field-tools prose wrap anywhere', () => {
  for (const sel of ['.health-stat-info', '.health-stat-label', '.health-stat-value', '.health-stat-detail', '.offline-sync-text', '.field-tools-subtitle']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13ev: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
