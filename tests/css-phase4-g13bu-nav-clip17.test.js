// CSS Phase 4 G13bu — nav clip tail 17. Identifier, mpo,
// gps badge, breadcrumb and offline-sync lines gain
// anywhere so a long unbroken word wraps inside its
// card, badge or flex row instead of pushing it wide;
// the advisory panels take break-word. No new hex.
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

test('G13bu: identifier and mpo cards wrap anywhere', () => {
  for (const sel of ['.identifier-metric-card', '.mpo-metric-card', '.identifier-card', '.mpo-card']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13bu: gps badges wrap anywhere', () => {
  for (const sel of ['.gps-badge-in', '.gps-badge-out']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13bu: breadcrumb item and link wrap anywhere', () => {
  for (const sel of ['.breadcrumb-item', '.breadcrumb-link']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13bu: offline-sync lines wrap anywhere', () => {
  for (const sel of ['.offline-sync-content', '.offline-sync-btn', '.offline-sync-btn-outline', '.offline-sync-actions', '.offline-queue-list']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13bu: advisory panels wrap break-word, census put', () => {
  for (const sel of ['.identifier-advisory-panel', '.mpo-advisory-panel']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
  // G13bx clip18: +2 break-word, +13 anywhere (summary/queue/wizard/route-tab/probe lines).
  // G13cb clip19: +2 break-word, +13 anywhere (pending/pwa/language/view-nav lines).
  // G13cf clip20: +1 break-word, +14 anywhere (drawer/sheet/palette/mobile-nav lines).
  // G13cj clip21: +15 anywhere (queue/wizard/van/fdt flex lines).
  // G13cm clip22: +15 anywhere (van/fdt flex/grid lines).
  // G13cq clip23: +15 anywhere (fdt/ont/probe flex/grid lines).
  assert.equal(nav.split('overflow-wrap: break-word').length - 1, 177);
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13i6 census: last inline labels + media summary lines upgraded to anywhere; nav clip lane exhausted.
  // G13v9 census: twelve container/prose rules gained anywhere in the close audit.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 562);
  assert.ok(!nav.includes('word-break: break-all'));
});
