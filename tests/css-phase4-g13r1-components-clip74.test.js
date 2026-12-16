// CSS Phase 4 G13r1 — components clip + text tail 74 (components.css only).
// The collection forecast and expansion estimator sections, expansion
// field, self-test panel, field-mode contact row, P&L budget panel,
// field dispatch section, manual baqaya section, additional pending row,
// lineman payout list, runbook contact block and revenue stream card
// had no overflow-wrap on these rules. They are prose/container rows
// whose long unbroken words cannot shrink min-content under break-word,
// so they gain anywhere (inherited by their text descendants).
// Pill/badge/amount nowrap and design-pinned one-line ellipsis stay.
// No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.collection-forecast-section',
  '.expansion-estimator-section',
  '.xest-field',
  '.self-test-panel',
  '.field-mode-contact-row',
  '.pnl-budget-panel',
  '.field-dispatch-section',
  '.manual-baqaya-section',
  '.additional-pending-row',
  '.lineman-payout-list',
  '.runbook-contact-block',
  '.revstream-card',
];

test('G13r1-1: section and panel lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13r1-2: remaining dispatch/baqaya/pending/payout/contact/card lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13r1-3: wrap census pinned after the twelve new lines', () => {
  // G13r1: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13r1-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13r1-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.xest-field'), /min-width:\s*0;/);
  // G13y8 rode the width onto var(--border-width) (exactly
  // 1px); the line colour and styling intent are unchanged.
  assert.match(ruleBody('.self-test-panel'), /border-top:\s*var\(--border-width\) solid var\(--line\);/);
  assert.match(ruleBody('.revstream-card'), /box-shadow:\s*var\(--shadow\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
