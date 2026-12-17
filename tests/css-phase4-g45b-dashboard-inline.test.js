// CSS Phase 4 G45b — dashboard inline-style slice. Census at base:
// 526 inline style attributes across dashboard JS; the single biggest
// family was one repeated SVG sizing string on 63 chart/diagram SVGs.
// The .chart-svg class already carried exactly those declarations, so
// 61 copies were redundant and are removed. The two MEF Ethernet SVGs
// keep theirs: their class caps max-width at a fixed measure and the
// inline percentage currently wins, so removing it would change the
// computed size. Tail: the remaining inline families (table cell
// padding/alignment, print slips, dynamic colours) stay for later
// slices, one family at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = new URL('../', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, root), 'utf8');
const css = read('dashboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
const INLINE = 'style="height: auto; max-width: 100%; display: block;"';
const dashboardJs = fs.readdirSync(root)
  .filter((name) => /^dashboard.*\.js$/.test(name));

test('G45b: repeated SVG sizing inline style gone except MEF pair', () => {
  let total = 0;
  for (const name of dashboardJs) {
    const count = read(name).split(INLINE).length - 1;
    total += count;
    if (name !== 'dashboard-mef-ethernet.js') {
      assert.equal(count, 0, name);
    }
  }
  // G45n: the MEF pair migrated to .dash-svg-block (later in the
  // sheet, so its max-width still wins over the class cap, exactly
  // as the inline percentage did); none of the string remains.
  assert.equal(total, 0);
});

test('G45b: chart-svg class owns the sizing declarations', () => {
  assert.match(css, /\.chart-svg \{\s*display: block;\s*max-width: 100%;\s*height: auto;\s*overflow: visible;\s*\}/);
});

test('G45b: daily-closing-svg class owns its sizing, no overflow change', () => {
  assert.match(css, /\.daily-closing-svg \{\s*display: block;\s*max-width: 100%;\s*height: auto;\s*\}/);
  assert.ok(read('dashboard-daily-closing.js').includes('class="daily-closing-svg"'));
});

test('G45b: diagram classes already size their SVGs in the sheet', () => {
  for (const cls of ['mclag-svg', 'micro-otdr-svg', 'mpls-tp-svg', 'otn-svg']) {
    assert.match(
      css,
      new RegExp('\\.' + cls + ' \\{[^}]*width: 100%;[^}]*height: auto;[^}]*display: block;'),
      cls,
    );
  }
});

test('G45b: MEF pair kept because its class caps max-width', () => {
  assert.match(css, /\.mef-ethernet-svg \{[^}]*max-width: var\(--modal-w-840\);/); // G14h1: mef svg rides modal token
  // G45n: MEF pair now rides .dash-svg-block instead of inline.
  assert.equal(read('dashboard-mef-ethernet.js').split(INLINE).length - 1, 0);
  assert.equal((read('dashboard-mef-ethernet.js').match(/dash-svg-block/g) || []).length, 2);
  // Census guard: the dashboard inline total only moves down from here.
  let inlineTotal = 0;
  for (const name of dashboardJs) {
    inlineTotal += (read(name).match(/style="/g) || []).length;
  }
  assert.ok(inlineTotal <= 465, `inline total ${inlineTotal}`);
  assert.ok(path.basename(new URL(import.meta.url).pathname).includes('g45b'));
});
