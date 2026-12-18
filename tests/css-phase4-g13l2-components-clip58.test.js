// CSS Phase 4 G13l2 — components clip + text tail 58 (components.css only).
// The strong value lines of the mohalla stat, suspense, power,
// supplier-khata, tool-custody, lineman and system-health cards, the
// credit-transfer list/row, manual-baqaya stat, zone-sheet month and
// pending-card meta line had no overflow-wrap. They are prose lines
// whose long unbroken words cannot shrink min-content under
// break-word, so they gain anywhere.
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
  '.mohalla-card-stat strong',
  '.suspense-card p strong',
  '.power-card p strong',
  '.supplier-khata-card p strong',
  '.tool-custody-card p strong',
  '.lineman-card p strong',
  '.system-health-card p strong',
  '.credit-transfer-list li strong',
  '.credit-transfer-row strong',
  '.manual-baqaya-stat strong',
  '.zone-sheet-month strong',
  '.pending-card-meta-line strong',
];

test('G13l2-1: card strong value lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13l2-2: credit/baqaya/zone/pending lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13l2-3: wrap census pinned after the twelve new lines', () => {
  // G13l2: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13l2-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13l2-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.system-health-card p strong'), /font-variant-numeric:\s*var\(--numeric\);/);
  assert.match(ruleBody('.manual-baqaya-stat strong'), /color:\s*var\(--color-overdue\);/);
  assert.match(ruleBody('.suspense-card p strong'), /text-align:\s*end;/); // item36 pin-update ride: logical end, LTR identical
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
