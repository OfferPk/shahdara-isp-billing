// CSS Phase 4 G13i6 — nav clip tail 50 (final). The last nine
// inline form/filter labels plus the three media-scoped summary
// lines upgraded from break-word to anywhere (fallback kept) so
// a long unbroken word wraps inside its label or line. With
// these, no break-word-only rule remains in nav.css: the nav
// clip lane is exhausted. No new hex, CRLF kept.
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

test('G13i6: work-order and van labels wrap anywhere', () => {
  for (const sel of ['.work-order-filter-group label', '.work-order-form-field label', '.van-form-field label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i6: budget and fdt labels wrap anywhere', () => {
  for (const sel of ['.budget-field-group label', '.budget-notes-wrap label', '.fdt-form-group label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i6: ont, probe-meta and pending-promise labels wrap anywhere', () => {
  for (const sel of ['.ont-form-group label', '.probe-meta-group label', '.pending-promise-form label']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i6: media summary lines wrap anywhere', () => {
  for (const sel of ['.summary-value', '.summary-label', '.summary-period']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13i6: census — clip lane exhausted, next family named', () => {
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
  // Next family census: spacing px literals and important flags
  // are the remaining nav tail (see PR body for the breakdown).
  // G13m4: 23 -> 21, two duplicate hidden guards removed.
  assert.equal(nav.split('!important').length - 1, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});
