// CSS Phase 4 G13ar — dashboard clip tail 9 (dashboard.css only).
// Re-census: prose/title lines are done; the remaining clip risk is
// the twelve space-between card header flex rows, whose title child
// cannot shrink below min-content with break-word alone. They take
// anywhere (inherited by the title), the earlier flex-row treatment.
// Ellipsis and nowrap KPI lines stay one-line by design. No new hex.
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
  '.daily-closing-header',
  '.chart-card-header-flex',
  '.dashboard-secondary-header',
  '.recent-payments-header',
  '.power-outage-header',
  '.expired-holds-header',
  '.upsell-header',
  '.partner-digest-header',
  '.hwaudit-header',
  '.revleak-header',
  '.winback-header',
  '.fuel-efficiency-header',
];

test('G13ar-1: card header flex rows wrap anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ar-2: header rows stay space-between flex rows', () => {
  for (const sel of ANYWHERE_SELECTORS) {
    assert.match(ruleBody(sel), /display:\s*flex;/, sel);
    assert.match(ruleBody(sel), /justify-content:\s*space-between;/, sel);
  }
});

test('G13ar-3: exact dashboard overflow-wrap census after tail 9', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106);
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined // G13ec: twelve flex/grid containers joined // G13ar: twelve header rows joined // G13ax: twelve modal/item flex rows joined // G13bh: eleven remaining space-between flex rows joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13ar-4: no word-break, ellipsis lines keep their truncation', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13ar-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2);
});
