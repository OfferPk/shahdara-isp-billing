// CSS Phase 4 G13v5 — styles clip 5 (styles.css only).
// The pane heading, pane footer, welcome card, detail head, detail
// title row, customer meta, ledger heading, notice, history list,
// month card, month body and month summary lines had no
// overflow-wrap on these rules. They are prose/container rows whose
// long unbroken words cannot shrink min-content under break-word,
// so they gain anywhere (inherited by text descendants).
// Pill/badge/amount nowrap and design-pinned one-line ellipsis
// stay. No new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'g'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.pane-heading',
  '.pane-footer',
  '.welcome-card',
  '.detail-head',
  '.detail-title-row',
  '.customer-meta',
  '.ledger-heading',
  '.notice',
  '.history-list',
  '.month-card',
  '.month-body',
  '.month-summary',
];

test('G13v5-1: pane/welcome/detail/meta lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere/, sel);
  }
});

test('G13v5-2: ledger/notice/history/month lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere/, sel);
  }
});

test('G13v5-3: wrap census pinned after the twelve new lines', () => {
  assert.equal((bare.match(/overflow-wrap:\s*break-word/g) || []).length, 14);
  // G13v5: +12 prose/container rows anywhere (174 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere/g) || []).length, 187 /* batch26 wrap +1 */ /* Business Khooji wrap +6 2026-12-29 */ /* slot2 0753 expenses note/category wrap +2 */) // CSS finisher batch recovery count wrap +1;
  assert.equal((bare.match(/text-overflow:\s*ellipsis/g) || []).length, 50 /* install-screen 2026-12-27 */); // top-defaulters mobile fix: bar name ellipsis
  assert.equal((bare.match(/word-break:\s*break-all/g) || []).length, 0);
});

test('G13v5-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.customer-name'), /text-overflow:\s*ellipsis/);
  assert.match(ruleBody('.customer-name'), /white-space:\s*nowrap/);
  assert.ok((bare.match(/white-space:\s*nowrap/g) || []).length >= 150);
});

test('G13v5-5: lines keep their styling, only wrap added', () => {
  assert.match(ruleBody('.pane-heading'), /display:\s*flex/);
  assert.match(ruleBody('.welcome-card'), /text-align:\s*center/);
  assert.match(ruleBody('.history-list'), /display:\s*grid/);
  assert.match(ruleBody('.month-summary'), /flex-wrap:\s*wrap/);
});
