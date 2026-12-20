// CSS Phase 4 G28c — components list performance (31-2 + 4b-9),
// components.css lane. Every scroll container in the file contains
// its overscroll so lists and sheets stop chaining to the page
// behind them; long-list rows carry content-visibility auto with
// probe-measured contain-intrinsic-size so offscreen rows skip
// rendering and the browser remembers each row's real height
// after first paint. Small files were G28; dashboard is G28b.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

function rules(css) {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => [m[1].trim(), m[2]]);
}

test('G28c: every components scroll container contains its overscroll', () => {
  const missing = [];
  for (const [sel, body] of rules(read('components.css'))) {
    if (/overflow(?:-[xy])?:\s*(?:auto|scroll)/.test(body)
      && !/overscroll-behavior/.test(body)) {
      missing.push(sel);
    }
  }
  assert.deepEqual(missing, []);
});

test('G28c: vertical containers contain, x-only rows contain x', () => {
  const css = read('components.css');
  for (const sel of ['.field-mode-view', '.welcome-slip-preview',
    '.group-billing-members', '.bci-rows', '.prelock-list',
    '.speed-entry-rows', '.mikrotik-script-box']) {
    const rule = rules(css).find(([s]) => s === sel);
    assert.ok(rule, `${sel} rule exists`);
    assert.match(rule[1], /overscroll-behavior:\s*contain/, sel);
  }
  for (const sel of ['#fieldModeZoneFilters', '#fieldModeShiftFilters',
    '.mmx-table-wrap', '.daily-method-matrix-scroll', '.roster-pill-bar',
    '.roster-pill-row', '#collectorPerformanceBody', '.area-analytics-tabs']) {
    // G13v6: match the scroll declaration only; a bare /overflow/ also
    // hits overflow-wrap on the plain row rule (.roster-pill-row clip89).
    const rule = rules(css).find(([s, b]) => s === sel && /overflow(?:-[xy])?:/.test(b));
    assert.ok(rule, `${sel} scroll rule exists`);
    assert.match(rule[1], /overscroll-behavior-x:\s*contain/, sel);
  }
});

test('G28c: long-list rows skip offscreen rendering', () => {
  const rows = [
    ['.group-billing-member', '43px'], // slot2-0557 checkbox 20px row
    ['.bci-row', '50px'],
    ['.prelock-row', '94px'], // slot2-css-1926: reserved height matches wrapped row
    ['.speed-entry-row', '40px'],
    ['.ticket-card', '53px'],
  ];
  const css = read('components.css');
  for (const [sel, size] of rows) {
    const rule = rules(css).find(([s]) => s === sel);
    assert.ok(rule, `${sel} rule exists`);
    assert.match(rule[1], /content-visibility:\s*auto/, `${sel} cv auto`);
    assert.match(
      rule[1],
      new RegExp(`contain-intrinsic-size:\\s*auto ${size}`),
      `${sel} intrinsic size`,
    );
  }
});

test('G28c: prelock row does not shrink in its flex column', () => {
  // content-visibility skips offscreen content, so a flex item
  // without flex-shrink 0 collapses to padding height (probe:
  // 66px -> 18px, scroll height 8872 -> 3112 before this pin).
  const rule = rules(read('components.css')).find(([s]) => s === '.prelock-row');
  assert.match(rule[1], /flex-shrink:\s*0/);
});

test('G28c: no new hex in components.css', () => {
  const css = read('components.css');
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0);
});
