// CSS Phase 4 G13k7 — components clip + text tail 56 (components.css only).
// The value lines (strong / small / span) of the shop-settlement gross
// line, month-end wizard intro and step head, jc core name, signal-history
// and area-signal rows, low-inventory card, field-mode due line and
// receipt, monthly-report stat card and post-repair checkin head had no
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
  '.shop-settlement-gross-line strong',
  '.month-end-wizard-intro strong',
  '.month-end-wizard-step-head strong',
  '.jc-core-name strong',
  '.signal-history-row strong',
  '.area-signal-row strong',
  '.area-signal-row small',
  '.inventory-stock-card.inventory-low p strong',
  '.field-mode-due-line strong',
  '.field-mode-receipt p strong',
  '.monthly-report-stat-card span',
  '.post-repair-checkin-head strong',
];

test('G13k7-1: settlement/wizard/jc/signal value lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k7-2: area/inventory/field/report/checkin lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k7-3: wrap census pinned after the twelve new lines', () => {
  // G13k7: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13k7-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13k7-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-gross-line strong'), /font-variant-numeric:\s*var\(--numeric\);/);
  assert.match(ruleBody('.area-signal-row small'), /color:\s*var\(--muted\);/);
  assert.match(ruleBody('.signal-history-row strong'), /margin-inline-start:\s*auto;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
