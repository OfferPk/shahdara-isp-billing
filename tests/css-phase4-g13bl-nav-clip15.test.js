// CSS Phase 4 G13bl — nav clip tail 15. Conflict, audit, log
// and shortcuts label lines gain break-word so a long unbroken
// word wraps inside its card instead of pushing it wide. The
// flex rows and shrink-to-fit amount pill take anywhere.
// No new hex.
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

test('G13bl: shortcuts tip and section heading wrap', () => {
  for (const sel of ['.shortcuts-tip', '.shortcuts-section h3']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13bl: audit row, cell and verdict lines wrap', () => {
  for (const sel of ['.nav-audit-row', '.nav-audit-cell', '.nav-audit-verdict']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13bl: log alert and clean-audit risk lines wrap', () => {
  for (const sel of ['.nav-log-alert', '.clean-audit-risk']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13bl: ribbon, nav log and vfl core lines wrap', () => {
  for (const sel of ['.ribbon-log-item', '.nav-log-item', '.vfl-log-core']) {
    assert.ok(rule(sel).includes('overflow-wrap: break-word'), sel);
  }
});

test('G13bl: flex rows and amount pill wrap anywhere, census put', () => {
  // Flex rows and shrink-to-fit pills: break-word cannot
  // shrink min-content, anywhere can.
  for (const sel of ['.shortcuts-list li', '.conflict-card-header', '.conflict-card-title-group', '.ont-log-row', '.conflict-amount-pill']) {
    assert.ok(rule(sel).includes('overflow-wrap: anywhere'), sel);
  }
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
