// CSS Phase 4 G13ec — dashboard tail 2 (dashboard.css only).
// Census at base: break-word 106, anywhere 41, normal 3, ellipsis 6,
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
  '.quick-action-text',
  '.dashboard-chart-card',
  '.dashboard-modal-card',
  '.sim-kpi-summary-grid',
  '.sim-kpi-card',
  '.ltv-kpi-summary-grid',
  '.ltv-kpi-card',
  '.acquisition-roi-row',
  '.channel-name-cell',
  '.home-kpi-card',
  '.home-primary-text',
  '.worklist-item-main',
];

test('G13ec-1: flex/grid containers wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ec-2: containers stay flex or grid', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /display:\s*(flex|grid);/, sel);
  }
});

test('G13ec-3: exact dashboard overflow-wrap census after tail 2', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13ec-4: no word-break, ellipsis lines kept', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
});

test('G13ec-5: spacing and dark tails stay exhausted', () => {
  assert.equal((bare.match(/rgba\(/g) || []).length, 0);
  for (const m of bare.matchAll(/^\s*(?:margin|padding|gap)[^:]*:([^;]*);/gm)) {
    assert.doesNotMatch(m[1], /\dpx/, m[0]);
  }
});
