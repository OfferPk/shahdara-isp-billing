// CSS Phase 4 G13f — dashboard clip + text tail (dashboard.css only).
// G13a audited the anywhere sites; the remaining tail was section
// sub lines with no overflow-wrap at all (a long unbroken word could
// push the card), ellipsis lines that are flex/grid items without
// min-width 0 (ellipsis cannot truncate), and name lines on a bare
// 13px instead of the exact --text-tab token. No new hex.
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

const SUB_SELECTORS = [
  '.dashboard-charts-sub',
  '.dashboard-modal-sub',
  '.power-outage-sub',
  '.expired-holds-sub',
  '.upsell-sub',
  '.partner-digest-sub',
  '.hwaudit-sub',
  '.revleak-sub',
  '.winback-sub',
  '.fuel-efficiency-sub',
];
const ELLIPSIS_SELECTORS = [
  '.quick-action-sub',
  '.home-kpi-label',
  '.home-kpi-val',
  '.home-kpi-sub',
  '.qc6-insights-tile-value',
];
const NAME_SELECTORS = [
  '.recent-payment-name',
  '.power-outage-name',
  '.expired-hold-name',
  '.upsell-name',
  '.hwaudit-name',
  '.revleak-name',
  '.winback-name',
  '.advance-holder-name',
];

test('G13f-1: dashboard section sub lines wrap between words', () => {
  for (const sel of SUB_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
  }
});

test('G13f-2: ellipsis flex/grid items can actually truncate', () => {
  for (const sel of ELLIPSIS_SELECTORS) {
    const body = ruleBody(sel);
    assert.match(body, /text-overflow:\s*ellipsis;/, sel);
    assert.match(body, /min-width:\s*0;/, sel);
  }
});

test('G13f-3: name lines ride the exact text-tab token', () => {
  for (const sel of NAME_SELECTORS) {
    assert.match(ruleBody(sel), /font-size:\s*var\(--text-tab\);/, sel);
    assert.doesNotMatch(ruleBody(sel), /font-size:\s*13px;/, sel);
  }
});

test('G13f-4: exact dashboard overflow-wrap census after tail', () => {
  // G13a left break-word at eighteen; ten sub lines join it. The one
  // anywhere amount value and three normal rules are unchanged.
  // G13r: twelve prose/meta lines joined break-word.
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106); // G13ao: eight more heading/meta lines joined (four flex rows took anywhere)
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined // G13ec: twelve flex/grid containers joined // G13ao: four more flex rows joined // G13ar: twelve card header flex rows joined // G13ax: twelve modal/item flex rows joined // G13bh: eleven remaining space-between flex rows joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13f-5: no new hex in dashboard.css (distinct fence 2)', () => {
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2);
});
