// G49b re-pin: dashboard spacing in space-token form (value-identical).
// CSS Phase 4 G45e — dashboard inline-style slice 2: the table-cell
// padding/alignment family named as G45b's tail. Census at base: 465
// inline style attributes across dashboard JS, 166 of them on td/th.
// The bounded family here is pure alignment plus padding+alignment
// cells: 62 copies across 9 dashboard JS files, migrated to classes
// owned by dashboard.css with identical computed values. Physical
// left/right stay physical, exactly as the inline styles were.
// Tail: bordered cells, print slips and dynamic colours stay inline
// for later slices, one family at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const dashboardJs = fs.readdirSync(root)
  .filter((name) => /^dashboard.*\.js$/.test(name));
const MIGRATED = [
  'style="text-align:center;"',
  'style="text-align:right;"',
  'style="text-align: center;"',
  'style="text-align: right;"',
  'style="text-align: left;"',
  'style="padding: 8px; text-align: right;"',
  'style="padding: 8px; text-align: center;"',
  'style="padding: 8px; text-align: left;"',
  'style="padding: 10px 12px; text-align: right;"',
];

test('G45e: migrated cell inline styles are gone from dashboard JS', () => {
  for (const name of dashboardJs) {
    const source = read(name);
    for (const inline of MIGRATED) {
      // Scoped to cells: the same string on a div is a later family.
      const cell = new RegExp('<(?:td|th)\\b[^>]*' + inline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      assert.ok(!cell.test(source), `${name} still has cell ${inline}`);
    }
  }
});

test('G45e: alignment classes carry the physical values', () => {
  assert.match(css, /table td\.text-right,\s*table th\.text-right \{ text-align: right; \}/);
  assert.match(css, /table td\.text-center,\s*table th\.text-center \{ text-align: center; overflow-wrap: anywhere; \}/); // G13y9: centred cells wrap long words
  assert.match(css, /table td\.text-left,\s*table th\.text-left \{ text-align: left; overflow-wrap: anywhere; \}/); // G13y3: descendant prose cells wrap);
});

test('G45e: padding classes carry the migrated cell padding', () => {
  assert.match(css, /table td\.dash-cell-pad,\s*table th\.dash-cell-pad \{ padding: var\(--space-2\); overflow-wrap: anywhere; \}/); // G13y9: padded cells wrap long words
  assert.match(css, /table td\.dash-cell-pad-lg,\s*table th\.dash-cell-pad-lg \{ padding: var\(--space-2-5\) var\(--space-3\); overflow-wrap: anywhere; \}/); // G13y9: padded cells wrap long words
});

test('G45e: migrated cells use the classes in the nine files', () => {
  const expected = {
    'dashboard-staff-performance.js': 19,
    'dashboard-package-revenue.js': 14,
    'dashboard-area-collections.js': 13,
    'dashboard-collection-target.js': 4,
    'dashboard-mom-growth.js': 4,
    'dashboard-pnl.js': 22, // 18 pre-existing alignment cells + 4 migrated
    'dashboard-worklists.js': 2,
    'dashboard-dues-aging.js': 1,
    'dashboard-top-defaulters.js': 1,
  };
  let total = 0;
  for (const [name, count] of Object.entries(expected)) {
    const found = (read(name).match(/<(?:td|th) class="(?:dash-cell-pad(?:-lg)? )?text-(?:left|right|center)"/g) || []).length;
    assert.equal(found, count, name);
    total += found;
  }
  assert.equal(total, 80); // 62 migrated + 18 pre-existing pnl cells
});

test('G45e: dashboard inline total only moves down', () => {
  let inlineTotal = 0;
  for (const name of dashboardJs) {
    inlineTotal += (read(name).match(/style="/g) || []).length;
  }
  // 465 at base (G45b census, incl. dashboard.js) minus 62 migrated.
  assert.ok(inlineTotal <= 403, `inline total ${inlineTotal}`);
});
