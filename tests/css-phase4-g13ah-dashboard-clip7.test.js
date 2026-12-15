// CSS Phase 4 G13ah — dashboard clip tail 7 (dashboard.css only).
// Twelve value/label/meta lines still had no overflow-wrap, so a
// long unbroken word could push its card. Eleven wrap between words
// (break-word, the G13a/G13f/G13h/G13r sentence-line treatment);
// the worklist flex meta row takes anywhere, since break-word
// cannot shrink a flex item's min-content. Ellipsis and nowrap KPI
// lines stay one-line by design. No new hex.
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

const BREAK_WORD_SELECTORS = [
  '.sim-kpi-val',
  '.ltv-kpi-val',
  '.srv6-stat-val',
  '.flex-algo-stat-val',
  '.optical-evm-stat-val',
  '.worklist-amount-col .amount-label',
  '.worklist-amount-col .amount-val',
  '.worklist-empty-state',
  '.worklist-field label',
  '.qc6-insights-tile-label',
  '.dash-meta',
];

test('G13ah-1: value/label/meta lines wrap between words', () => {
  for (const sel of BREAK_WORD_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13ah-2: worklist flex meta row wraps anywhere', () => {
  assert.match(ruleBody('.worklist-item-meta'), /overflow-wrap:\s*anywhere;/);
});
test('G13ah-3: exact dashboard overflow-wrap census after tail 7', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106); // G13ao: eight more heading/meta lines joined (four flex rows took anywhere)
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined // G13ec: twelve flex/grid containers joined // G13ao: four more flex rows joined // G13ar: twelve card header flex rows joined // G13ax: twelve modal/item flex rows joined // G13bh: eleven remaining space-between flex rows joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13ah-4: no word-break anywhere in dashboard.css', () => {
  assert.equal((bare.match(/word-break\s*:/g) || []).length, 0);
});

test('G13ah-5: ellipsis lines keep nowrap, hidden overflow and truncation', () => {
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*text-overflow:\s*ellipsis;[^{}]*)\}/g)) {
    assert.match(m[2], /white-space:\s*nowrap;/, m[1].trim());
    assert.match(m[2], /overflow:\s*hidden;/, m[1].trim());
  }
});

test('G13ah-6: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2);
});
