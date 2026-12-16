// CSS Phase 4 G13aw — nav clip tail 11. Palette, summary,
// metric, pwa and nav-inline label lines gain break-word so
// a long unbroken word wraps inside its card instead of
// pushing it wide. Flex rows take anywhere. No new hex.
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

test('G13aw: palette and field-tools label lines wrap', () => {
  for (const sel of ['.palette-enter-hint', '.speed-action-label', '.field-tools-title-group h2']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13aw: summary and route label lines wrap', () => {
  for (const sel of ['.summary-k', '.summary-v', '.route-visit-history-summary']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13aw: metric, pwa and nav-inline label lines wrap', () => {
  for (const sel of ['.metric-label', '.metric-val', '.pwa-status-eyebrow', '.pwa-shortcuts-title', '.nav-inline-meta', '.nav-inline-strong-meta']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13aw: flex rows wrap anywhere', () => {
  // Flex rows: break-word cannot shrink min-content.
  for (const sel of ['.drawer-technical-summary', '.qc-duplicate-title', '.nav-drawer-status']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
});

test('G13aw: census stays put', () => {
  // G13az clip12: +10 break-word, +5 anywhere (pending/queue/nav-inline lines).
  // G13bd clip13: +10 break-word, +5 anywhere (badge/tag/audit lines).
  // G13bg clip14: +10 break-word, +5 anywhere (route/work-order/diff/diag lines).
  // G13bl clip15: +10 break-word, +5 anywhere (conflict/audit/log/shortcuts lines).
  // G13bp clip16: +2 break-word, +13 anywhere (metric/status/wizard/pwa lines).
  // G13bu clip17: +2 break-word, +13 anywhere (identifier/mpo/gps/breadcrumb/offline-sync lines).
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
