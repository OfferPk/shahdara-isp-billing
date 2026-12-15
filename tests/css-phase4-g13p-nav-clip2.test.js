// CSS Phase 4 G13p — nav clip tail 2. The remaining prose
// empty/note/sub lines named as the G13n tail gain break-word so
// a long unbroken word wraps inside its card instead of pushing
// it wide. Anywhere stays for unbroken values. No new hex.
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

test('G13p: pending-actions and history empty lines wrap', () => {
  for (const sel of ['.pending-actions-empty p', '.macro-history-empty', '.nav-history-empty']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13p: audit, transfer and ribbon empty lines wrap', () => {
  for (const sel of ['.clean-audit-empty', '.van-transfer-empty', '.ribbon-log-empty']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13p: history sub and budget summary lines wrap', () => {
  for (const sel of ['.nav-history-sub', '.budget-summary-text']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13p: health, agreement, promise and sheet meta lines wrap', () => {
  for (const sel of ['.health-stat-detail', '.agreement-label', '.route-stop-promise-info', '.sheet-context-meta']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13p: census stays put', () => {
  // G13u added twelve title/name break-word lines; census moved on.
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
  // G13cx census: route/work-order lines added anywhere.
  // G13da census: work-order/conflict lines added anywhere.
  // G13de census: conflict/optical lines added anywhere.
  // G13di census: optical-budget/svg-wrap lines added anywhere.
  // G13dl census: identifier/svg-wrap/pending lines added anywhere.
  // G13dn census: metrics-grid/modal-card lines added anywhere.
  // G13dq census: drawer/sheet/palette lines added anywhere.
  // G13dt census: health/speed-dial/field-tools lines added anywhere.
  // G13dx census: drawer/pending-promise/palette lines added anywhere.
  // G13eb census: modal-card/container lines added anywhere.
  // G13ee census: modal/dialog container lines added anywhere.
  // G13ei census: modal-card/section container lines added anywhere.
  // G13em census: modal/dialog container lines added anywhere.
  // G13er census: card/wrap/status container lines added anywhere.
  // G13ev census: prose label/meta lines upgraded to anywhere.
  // G13ey census: prose label/meta lines upgraded to anywhere.
  // G13f2 census: summary/diag/route prose lines upgraded to anywhere.
  // G13h5 census: wizard/diag/nav-history/van/ribbon/log prose lines upgraded to anywhere.
  assert.equal(nav.split('overflow-wrap: anywhere').length - 1, 508);
  assert.ok(!nav.includes('word-break: break-all'));
});
