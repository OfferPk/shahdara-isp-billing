// CSS Phase 4 G13k4 — components clip + text tail 55 (components.css only).
// The card/section value lines (p strong / p small / li strong) of the
// shop-settlement card, complaint-register head, profile complaints list,
// profile downtime/referral/splitter/outage sections, upstream-sla total
// card, pon-cap row, saad-visits payment list and shop-scorecard card had
// no overflow-wrap. They are prose lines whose long unbroken words cannot
// shrink min-content under break-word, so they gain anywhere.
// Pill/badge/amount nowrap and design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.shop-settlement-card p strong',
  '.complaint-register-head strong',
  '.profile-complaints-list li strong',
  '.profile-downtime-section p strong',
  '.profile-referral-section p strong',
  '.upstream-sla-total-card p small',
  '.pon-cap-row p strong',
  '.pon-cap-row p small',
  '.profile-splitter-section p strong',
  '.profile-outage-section p strong',
  '.saad-visits-payment-list p strong',
  '.shop-scorecard-card p strong',
];

test('G13k4-1: card/head/list value lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k4-2: pon-cap/profile/saad/scorecard lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k4-3: wrap census pinned after the twelve new lines', () => {
  // G13k4: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13k4-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13k4-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-card p strong'), /font-variant-numeric:\s*var\(--numeric\);/);
  assert.match(ruleBody('.upstream-sla-total-card p small'), /color:\s*var\(--muted\);/);
  assert.match(ruleBody('.shop-scorecard-card p strong'), /text-align:\s*end;/); // item36 pin-update ride: logical end, LTR identical
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
