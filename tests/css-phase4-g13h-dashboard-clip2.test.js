// CSS Phase 4 G13h — dashboard clip tail 2 (dashboard.css only).
// G13f named the empty-state lines as the remaining tail: eleven
// empty-state text rules had no overflow-wrap, so a long unbroken
// word could push the card. They now wrap between words. The last
// seven bare 13px font-size declarations ride the exact --text-tab
// token (value-identical). No new hex.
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

const EMPTY_SELECTORS = [
  '.acquisition-roi-empty-title',
  '.acquisition-roi-empty-subtitle',
  '.worklist-empty-state h4',
  '.worklist-empty-state p',
  '.recent-payments-empty',
  '.upsell-empty',
  '.hwaudit-empty',
  '.revleak-empty',
  '.winback-empty',
  '.advance-holders-empty',
  '.fuel-efficiency-empty',
];

test('G13h-1: empty-state lines wrap between words', () => {
  for (const sel of EMPTY_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13h-2: exact dashboard overflow-wrap census after tail 2', () => {
  // G13r: twelve prose/meta lines joined break-word.
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106); // G13ao: eight more heading/meta lines joined (four flex rows took anywhere)
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined // G13ec: twelve flex/grid containers joined // G13ao: four more flex rows joined // G13ar: twelve card header flex rows joined // G13ax: twelve modal/item flex rows joined // G13bh: eleven remaining space-between flex rows joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13h-3: no bare 13px font-size remains in dashboard.css', () => {
  assert.equal((bare.match(/font-size:\s*13px;/g) || []).length, 0);
});

test('G13h-4: ellipsis lines keep nowrap, hidden overflow and truncation', () => {
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13h-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2);
});
