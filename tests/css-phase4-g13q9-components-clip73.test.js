// CSS Phase 4 G13q9 — components clip + text tail 73 (components.css only).
// The zone sheet, prelock, bill voucher, expense voucher, daily method
// matrix, bulk tariff and runbook field containers, zone sheet waada row,
// sync code paste block, speed entry picks row, daisy node and splitter
// sim script line had no overflow-wrap on these rules. They are
// prose/container rows whose long unbroken words cannot shrink
// min-content under break-word, so they gain anywhere (inherited by
// their text descendants). Pill/badge/amount nowrap and design-pinned
// one-line ellipsis stay. No hex.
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
  '.zone-sheet-field',
  '.prelock-field',
  '.bill-voucher-field',
  '.expense-voucher-field',
  '.daily-method-matrix-field',
  '.bulk-tariff-field',
  '.runbook-field',
  '.zone-sheet-waada',
  '.sync-code-paste',
  '.speed-entry-picks',
  '.daisy-node',
  '.splitter-sim-script',
];

test('G13q9-1: field container lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13q9-2: remaining waada/paste/picks/node/script lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13q9-3: wrap census pinned after the twelve new lines', () => {
  // G13q9: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13q9-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13q9-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.zone-sheet-field'), /min-width:\s*180px;/);
  assert.match(ruleBody('.runbook-field'), /min-width:\s*140px;/);
  // G13x6: the 1px width rides var(--border-width) (exactly
  // 1px); the line colour token is unchanged.
  assert.match(ruleBody('.daisy-node'), /border:\s*var\(--border-width\) solid var\(--line\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
