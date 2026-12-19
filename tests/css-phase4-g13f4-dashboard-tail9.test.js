// CSS Phase 4 G13f4 — dashboard tail 9 (dashboard.css only).
// Census at base: break-word 106, anywhere 125, normal 3, ellipsis 6,
// spacing px literals 0, dark rgba 0, important 19 load-bearing.
// Twelve flex/grid container rules still had no overflow-wrap, so a
// long unbroken word in a child label could push the row wider than
// a phone. They take anywhere, inherited by the text children.
// Ellipsis/nowrap lines stay by design. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[},])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '#dailyRoznamchaSection .daily-closing-actions',
  '.chart-range-group',
  '.chart-card-health .health-filter-group',
  '.briefing-brand',
  '.chart-card-margin',
  '.home-primary-actions .home-primary-btn',
  '.worklist-tab-btn',
  '.worklist-pane:not([hidden])',
  '.worklist-wa-btn',
  '.fuel-efficiency-month',
  '#totalInstallationSection .total-install-value-row',
  '.winback-analytics p',
];

test('G13f4-1: flex/grid containers wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13f4-2: containers stay flex or grid', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /display:\s*(inline-)?(flex|grid);/, sel);
  }
});

test('G13f4-3: exact dashboard overflow-wrap census after tail 9', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13f4-4: no word-break, ellipsis lines kept', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
});

test('G13f4-5: spacing and dark tails stay exhausted', () => {
  assert.equal((bare.match(/rgba\(/g) || []).length, 0);
  for (const m of bare.matchAll(/^\s*(?:margin|padding|gap)[^:]*:([^;]*);/gm)) {
    assert.doesNotMatch(m[1], /\dpx/, m[0]);
  }
});
