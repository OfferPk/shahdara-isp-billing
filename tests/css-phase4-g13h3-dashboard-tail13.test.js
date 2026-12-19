// CSS Phase 4 G13h3 — dashboard tail 13 (dashboard.css only).
// Census at base: break-word 106, anywhere 173, normal 3, ellipsis 6,
// spacing px literals 0, dark rgba 0, important 19 load-bearing.
// Flex/grid containers without overflow-wrap are down to fixed icon
// tiles and the nowrap filter strip (by design), so this slice
// upgrades twelve prose title/label/value lines from break-word to
// anywhere (break-word fallback kept): break-word cannot shrink a
// flex/grid item's min-content, anywhere can. No new hex.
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
  '.home-primary-subtitle',
  '.dashboard-secondary-title',
  '.worklists-card-kpi-label',
  '.worklists-card-kpi-value',
  '.worklists-card-kpi-sub',
  '.worklist-cust-name',
  '.worklist-empty-state',
  '.worklist-field-desc',
  '.staff-perf-kpi-label',
  '.staff-perf-kpi-val',
  '.recent-payments-showing',
  '.recent-payments-title',
];

test('G13h3-1: prose lines wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13h3-2: break-word fallback kept before anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    const body = ruleBody(sel);
    assert.ok(body.indexOf('break-word') < body.indexOf('anywhere'), sel);
  }
});

test('G13h3-3: exact dashboard overflow-wrap census after tail 13', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 368); // G13z8: twelve descendant filter/badge/tile/print sites upgraded // G13x5: nine sections + three home cards upgraded // G13x2: eleven modal cards + charts region upgraded // G13y3: twelve descendant prose/cell sites upgraded // G13y9: twelve more descendant prose/cell sites upgraded
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13h3-4: no word-break, ellipsis lines kept', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 6);
});

test('G13h3-5: spacing and dark tails stay exhausted', () => {
  assert.equal((bare.match(/rgba\(/g) || []).length, 0);
  for (const m of bare.matchAll(/^\s*(?:margin|padding|gap)[^:]*:([^;]*);/gm)) {
    assert.doesNotMatch(m[1], /\dpx/, m[0]);
  }
});
