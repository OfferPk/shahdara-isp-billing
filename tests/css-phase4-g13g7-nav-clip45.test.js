// CSS Phase 4 G13g7 — nav clip tail 45. MPO, pending, PWA
// and QC prose lines upgraded from break-word to anywhere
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

test('G13g7: mpo prose wraps anywhere', () => {
  for (const sel of ['.mpo-metric-label', '.mpo-metric-val', '.mpo-advisory-panel']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13g7: pending prose wraps anywhere', () => {
  for (const sel of ['.pending-actions-header-info', '.pending-promise-note', '.pending-actions-empty h3', '.pending-actions-empty p']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g7: pwa banner and status prose wraps anywhere', () => {
  for (const sel of ['.pwa-banner-text', '.pwa-banner-title', '.pwa-status-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g7: pwa metric and qc prose wraps anywhere', () => {
  for (const sel of ['.pwa-metric-label', '.pwa-metric-value', '.pwa-shortcuts-title', '.qc-more-options-summary', '.qc-duplicate-msg']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13g7: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
