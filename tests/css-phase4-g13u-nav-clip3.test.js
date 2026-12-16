// CSS Phase 4 G13u — nav clip tail 3. The title/name prose
// lines named as the G13p tail gain break-word so a long
// unbroken word wraps inside its card instead of pushing it
// wide. Anywhere stays for unbroken values. No new hex.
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

test('G13u: drawer, sheet and context titles wrap', () => {
  for (const sel of ['.nav-drawer-title', '.sheet-title', '.sheet-context-name']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13u: palette empty and wizard titles wrap', () => {
  for (const sel of ['.palette-empty-state p', '.wizard-slide-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13u: route card and empty titles wrap', () => {
  for (const sel of ['.route-card-name', '.route-empty-title']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13u: work-order, conflict, optical and pending titles wrap', () => {
  for (const sel of ['.wo-card-name', '.work-order-empty-title', '.conflict-title', '.optical-inspector-title', '.pending-actions-empty h3']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
  assert.ok(rule('.pending-actions-empty h3').includes('min-width: 0') && rule('.pending-actions-empty h3').includes('max-width: 100%'));
});

test('G13u: census stays put', () => {
  // G13y added twelve label/meta break-word lines; census moved on.
  // G13ac added ten label/meta break-word lines; census moved on.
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
  // G13aw palette/summary/metric/pwa/nav-inline label lines; census moved on.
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
