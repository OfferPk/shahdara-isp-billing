// CSS Phase 4 G13k9 — components clip + text tail 57 (components.css only).
// The label/value lines (span / small / strong) of the owner khata and
// owner month-report sections, partner-settlement receivable, overheads
// posting row, group-billing card, wdm matcher warning, ticket card,
// month-end wizard sub line and shop-scorecard warning had no
// overflow-wrap. They are prose lines whose long unbroken words cannot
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
  '.owner-khata-body .owner-khata-section p span',
  '.owner-khata-body .owner-khata-section p small',
  '.owner-month-report-body .owner-month-report-section p span',
  '.owner-month-report-body .owner-month-report-section p small',
  '.owner-month-report-body .owner-month-report-section p strong',
  '.partner-settlement-receivable strong',
  '.overheads-posting-row small',
  '.group-billing-card p strong',
  '.wdm-matcher-warning span',
  '.ticket-card p span:first-child',
  '.month-end-wizard-rows p.month-end-wizard-sub',
  '.shop-scorecard-card p.shop-scorecard-warn',
];

test('G13k9-1: owner khata/month-report lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k9-2: overheads/group/wdm/ticket/wizard/scorecard lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k9-3: wrap census pinned after the twelve new lines', () => {
  // G13k9: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13k9-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13k9-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.owner-month-report-body .owner-month-report-section p strong'), /font-variant-numeric:\s*var\(--numeric\);/);
  assert.match(ruleBody('.overheads-posting-row small'), /color:\s*var\(--muted\);/);
  assert.match(ruleBody('.group-billing-card p strong'), /text-align:\s*end;/); // item36 pin-update ride: logical end, LTR identical
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
