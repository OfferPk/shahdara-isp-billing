// CSS Phase 4 G13m1 — components clip + text tail 62 (components.css only).
// The stat-box value, dfib/daisy/tool-custody history headings, uptime
// period head strong, mohalla card head strong, register report status, field-mode
// actions heading small, supplier settled span and roznamcha inflow/
// outflow span/strong lines had no overflow-wrap. They are prose
// value/heading lines whose long unbroken words cannot shrink
// min-content under break-word, so they gain anywhere.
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
  '.ds-stat-box__value',
  '.dfib-history h4',
  '.daisy-zone h3',
  '.daisy-box h4',
  '.tool-custody-history h4',
  '.uptime-period-head strong',
  '.mohalla-card-head strong',
  '.field-mode-actions h3 small',
  '.register-customer-top .report-status',
  '.supplier-khata-settled span',
  '.roznamcha-inflows p span',
  '.roznamcha-inflows p strong',
];

test('G13m1-1: stat/history/daisy/uptime lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13m1-2: remaining mohalla/field/supplier/roznamcha lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13m1-3: wrap census pinned after the twelve new lines', () => {
  // G13m1: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u1: +12 prose/container rows anywhere (758 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 758);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13m1-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13m1-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.ds-stat-box__value'), /font-size:\s*var\(--text-lg\);/);
  assert.match(ruleBody('.daisy-zone h3'), /font-size:\s*15px;/);
  assert.match(ruleBody('.mohalla-card-head strong'), /font-size:\s*14px;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
