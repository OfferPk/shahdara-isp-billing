// CSS Phase 4 G13a — clip family, dashboard part (dashboard.css only).
// Selector-wise overflow-wrap audit (4b-6 + 4ad-3): text, name, label
// and sentence lines move anywhere -> break-word so long names wrap
// between words instead of shredding mid-word; a single over-long
// word still breaks rather than clipping. The one bare amount/count
// value keeps anywhere, and row amounts stay nowrap + flex-shrink 0
// so amounts never clip. No blanket conversion: every selector is
// listed below. Fence: no new hex (distinct stays 2 (G42d hex tail, print slip only), plan581).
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

// Name lines: customer / node / holder names (some with mohalla).
const NAME_SELECTORS = [
  '.recent-payment-name',
  '.power-outage-name',
  '.expired-hold-name',
  '.hwaudit-name',
  '.revleak-name',
  '.winback-name',
  '.advance-holder-name',
];
// Label / meta / sentence lines: method+date, pause dates, package
// and complaint lines, reason lines, provider summary sentences,
// unmatched-fuel date+amount rows, recovery line and tile label.
const TEXT_SELECTORS = [
  '.hisaab-provider-line',
  '.recent-payment-sub',
  '.expired-hold-meta',
  '.hwaudit-sub-line',
  '.revleak-sub-line',
  '.revleak-flag',
  '.winback-sub-line',
  '.advance-holder-sub',
  '.fuel-efficiency-unmatched li',
  '.qc5-line',
  '.qc5-field-recovery-tile-label',
];

test('G13a-1: dashboard name lines wrap between words (break-word)', () => {
  for (const sel of NAME_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
    assert.doesNotMatch(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13a-2: dashboard label/meta/sentence lines use break-word', () => {
  for (const sel of TEXT_SELECTORS) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*break-word;/, sel);
    assert.doesNotMatch(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13a-3: bare amount/count tile value keeps anywhere', () => {
  assert.match(
    ruleBody('.qc5-field-recovery-tile-value'),
    /overflow-wrap:\s*anywhere;/,
  );
});

test('G13a-4: exact dashboard overflow-wrap census after audit', () => {
  // 18 converted text/name/label selectors, 1 kept amount value,
  // 3 pre-existing normal rules (hisaab KPI value, upsell name/sub).
  // G13f: ten section sub lines join break-word, census moves up.
  // G13r: twelve prose/meta lines joined break-word.
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 106); // G13ao: eight more heading/meta lines joined (four flex rows took anywhere)
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 209); // G13i1: twelve prose lines upgraded // G13h7: twelve prose lines upgraded // G13h3: twelve prose lines upgraded // G13g9: twelve prose lines upgraded // G13g5: twelve prose lines upgraded // G13f8: twelve prose lines upgraded // G13f4: twelve more containers joined // G13f0: twelve more containers joined // G13ew: twelve more containers joined // G13es: twelve more containers joined // G13eo: twelve more containers joined // G13ek: twelve more containers joined // G13eh: twelve more containers joined // G13ec: twelve flex/grid containers joined // G13ao: four more flex rows joined // G13ar: twelve card header flex rows joined // G13ax: twelve modal/item flex rows joined // G13bh: eleven remaining space-between flex rows joined
  assert.equal((bare.match(/overflow-wrap:\s*normal;/g) || []).length, 3);
});

test('G13a-5: row amounts never clip (nowrap, flex-shrink 0)', () => {
  for (const sel of [
    '.recent-payment-amount',
    '.revleak-amount',
    '.advance-holder-amount',
  ]) {
    const body = ruleBody(sel);
    assert.match(body, /white-space:\s*nowrap;/, sel);
    assert.match(body, /flex-shrink:\s*0;/, sel);
  }
});

test('G13a-6: no new hex in dashboard.css (distinct fence 2 (G42d))', () => {
  // Same counting as plan581/G14a: comments stripped first (raw
  // count including comments is higher on base and after alike).
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 2); // G42d: hex tail, print slip only
});
