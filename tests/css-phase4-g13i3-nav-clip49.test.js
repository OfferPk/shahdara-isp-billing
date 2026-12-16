// CSS Phase 4 G13i3 — nav clip tail 49. Table, eyebrow, audit
// and badge meta lines upgraded from break-word to anywhere
// (fallback kept) so a long unbroken word wraps inside its
// cell or line and the line can shrink. No new hex, CRLF kept.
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

test('G13i3: van and optical table cells wrap anywhere', () => {
  for (const sel of ['.van-stock-table th', '.van-stock-table td', '.optical-breakdown-table td', '.optical-breakdown-table th']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i3: eyebrow and inline cell lines wrap anywhere', () => {
  for (const sel of ['.pending-actions-header-info .eyebrow', '.pwa-status-eyebrow', '.nav-inline-empty-cell', '.nav-inline-small-cell']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i3: audit lines wrap anywhere', () => {
  for (const sel of ['.nav-audit-cell', '.nav-audit-strong', '.nav-audit-verdict']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i3: badge and semibold cell lines wrap anywhere', () => {
  for (const sel of ['.macro-history-badge', '.nav-history-badge', '.van-stock-badge', '.nav-cell-semibold']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i3: census put', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
