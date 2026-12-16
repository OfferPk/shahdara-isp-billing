// CSS Phase 4 G13s5 — components clip + text tail 79 (components.css only).
// The profile contributors editor, optical budget form, monthly report
// table wrap, charity reserve control, supplier khata pay bar, tool
// custody history, receipt verify facts, register customer column,
// calculation rules, mohalla analytics, pending actions list and ops
// accordion had no overflow-wrap on these rules. They are prose/container
// rows whose long unbroken words cannot shrink min-content under
// break-word, so they gain anywhere (inherited by text descendants).
// Pill/badge/amount nowrap and design-pinned one-line ellipsis stay.
// No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'g'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.profile-contributors-editor',
  '.optical-budget-form',
  '.monthly-report-table-wrap',
  '.charity-reserve-control',
  '.supplier-khata-pay-bar',
  '.tool-custody-history',
  '.receipt-verify-facts',
  '.register-customer',
  '.calculation-rules',
  '.mohalla-analytics',
  '.pending-actions-list',
  '.ops-accordion',
];

test('G13s5-1: card/form/section lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13s5-2: remaining container/form lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13s5-3: wrap census pinned after the twelve new lines', () => {
  // G13s5: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13t2: +12 prose/container rows anywhere (734 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 734);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13s5-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13s5-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.charity-reserve-control'), /display:\s*flex;/);
  assert.match(ruleBody('.optical-budget-form'), /display:\s*grid;/);
  assert.match(ruleBody('.receipt-verify-facts'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
