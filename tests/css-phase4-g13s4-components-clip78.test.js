// CSS Phase 4 G13s4 — components clip + text tail 78 (components.css only).
// The roznamcha close block, relocation/receipt-verify/pole-registry forms,
// QR scanner manual row and group prompt, bulk-import step, collection
// forecast areas, expansion results, zone sheet controls, bulk tariff
// result and owner PIN footer had no overflow-wrap on these rules. They are
// prose/container rows whose long unbroken words cannot shrink min-content
// under break-word, so they gain anywhere (inherited by text descendants).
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
  '.roznamcha-close-block',
  '.relocation-form',
  '.receipt-verify-form',
  '.qr-scanner-manual-row',
  '.qr-scanner-group-prompt',
  '.bci-step',
  '.collection-forecast-areas',
  '.xest-results',
  '.zone-sheet-controls',
  '.pole-registry-form',
  '.bulk-tariff-result',
  '.owner-pin-footer',
];

test('G13s4-1: card/form/section lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13s4-2: remaining container/form lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13s4-3: wrap census pinned after the twelve new lines', () => {
  // G13s4: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13s4-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13s4-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.roznamcha-close-block'), /display:\s*flex;/);
  assert.match(ruleBody('.relocation-form'), /display:\s*grid;/);
  assert.match(ruleBody('.bci-step'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
