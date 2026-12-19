// CSS Phase 4 G13es — dashboard tail 6 (dashboard.css only).
// Census at base: break-word 106, anywhere 89, normal 3, ellipsis 6,
// spacing px literals 0, dark rgba 0, important 19 load-bearing.
// Twelve flex/grid card and container rules still had no
// overflow-wrap, so a long unbroken word in a child label could
// push the card wider than a phone. They take anywhere, inherited
// by the text children. Ellipsis/nowrap lines stay by design.
// No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|})\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.quick-action-tile',
  '.chart-actions-scroll',
  '.health-filter-group',
  '.heatmap-filter-group',
  '.sim-presets-bar',
  '.acquisition-roi-bar-row',
  '.home-kpi-head',
  '.worklist-item-header',
  '.staff-perf-toolbar',
  '.upsell-item',
  '.recent-payment-row',
  '.expired-hold-row',
];

test('G13es-1: flex/grid containers wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13es-2: containers stay flex or grid', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /display:\s*(flex|grid);/, sel);
  }
});

test('G13es-3: exact dashboard overflow-wrap census after tail 6', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13es-4: no word-break, ellipsis lines kept', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
});

test('G13es-5: spacing and dark tails stay exhausted', () => {
  assert.equal((bare.match(/rgba\(/g) || []).length, 0);
  for (const m of bare.matchAll(/^\s*(?:margin|padding|gap)[^:]*:([^;]*);/gm)) {
    assert.doesNotMatch(m[1], /\dpx/, m[0]);
  }
});

test('G13es-6: staff-perf toolbar controls keep the 16px input floor', () => {
  // 12px (text-xs) beat the global input/select 16px floor on
  // specificity, so iPhone Safari auto-zoomed on focus in the Staff
  // Performance modal. text-md is the 16px floor token.
  const m = bare.match(/\.staff-perf-toolbar select,\s*\.staff-perf-toolbar input\[type="search"\] \{([^}]*)\}/);
  assert.ok(m, 'staff-perf toolbar control rule exists');
  assert.match(m[1], /font-size:\s*var\(--text-md\);/);
  assert.doesNotMatch(m[1], /font-size:\s*var\(--text-xs\);/);
});
