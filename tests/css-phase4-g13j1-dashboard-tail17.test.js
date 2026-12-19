// CSS Phase 4 G13j1 — dashboard tail 17 (dashboard.css only).
// Census at base: break-word 106, anywhere 221, normal 3, ellipsis 6,
// nowrap 38. The only break-word-only lines left outside the G13a
// name/meta family (kept by design) are the stat/table/subtitle lines
// below, upgraded to anywhere with the break-word fallback kept:
// break-word cannot shrink a flex/grid item's min-content, anywhere
// can. Clip tail is then exhausted. Radius px literals (29) have no
// exact radius token, so they stay; the font family starts here:
// the four font-size 15px literals become the exact Plan A token
// (value-identical). No new hex.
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
  '.dashboard-modal-table th',
  '.flex-algo-stat-val',
  '.optical-evm-stat-val',
  '#workListModal .worklist-modal-header .urdu-subtitle',
];

const FONT_SELECTORS = [
  '.sim-kpi-val',
  '.worklists-card-header h3',
  '.worklist-amount-col .amount-val',
  '.staff-perf-kpi-val',
];

test('G13j1-1: stat/table/subtitle lines wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13j1-2: break-word fallback kept before anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    const body = ruleBody(sel);
    assert.ok(body.indexOf('break-word') < body.indexOf('anywhere'), sel);
  }
});

test('G13j1-3: exact dashboard overflow-wrap census after tail 17', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13j1-4: font-size literals use the exact Plan A token', () => {
  assert.equal((bare.match(/font-size:\s*15px;/g) || []).length, 0);
  for (const sel of FONT_SELECTORS) {
    assert.match(ruleBody(sel), /font-size:\s*var\(--text-card-name\);/, sel);
  }
});

test('G13j1-5: no word-break, ellipsis and radius tails unchanged', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
  assert.equal((bare.match(/border-radius:\s*\d+px/g) || []).length, 0); // G13l5: radius tail named as tokens, sites ride them
});
