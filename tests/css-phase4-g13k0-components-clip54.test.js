// CSS Phase 4 G13k0 — components clip + text tail 54 (components.css only).
// The summary value lines (p strong) of the shop-settlement, billing-cycle,
// complaint-register, downtime-analytics, upstream-sla and roznamcha
// summaries, the splitter-map summary strong/small lines, the
// monthly-complaint-report summary span/strong lines, the inventory-low-note
// span and ds-note-text--md had no overflow-wrap. They are prose lines whose
// long unbroken words cannot shrink min-content under break-word, so they
// gain anywhere. Pill/badge/amount nowrap and design-pinned one-line
// ellipsis stay. No hex.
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
  '.shop-settlement-summary p strong',
  '.billing-cycle-summary p strong',
  '.complaint-register-summary p strong',
  '.downtime-analytics-summary p strong',
  '.upstream-sla-summary p strong',
  '.roznamcha-summary p strong',
  '.splitter-map-summary p strong',
  '.splitter-map-summary p small',
  '.monthly-complaint-report-summary p span',
  '.monthly-complaint-report-summary p strong',
  '.inventory-low-note span',
  '.ds-note-text--md',
];

test('G13k0-1: summary value lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k0-2: splitter/monthly-complaint/note lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13k0-3: wrap census pinned after the twelve new lines', () => {
  // G13k0: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v2: +12 prose/container rows anywhere (806 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 806);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13k0-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13k0-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-summary p strong'), /font-variant-numeric:\s*var\(--numeric\);/);
  assert.match(ruleBody('.splitter-map-summary p small'), /color:\s*var\(--muted\);/);
  assert.match(ruleBody('.inventory-low-note span'), /font-weight:\s*700;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
