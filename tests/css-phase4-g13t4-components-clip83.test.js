// CSS Phase 4 G13t4 — components clip + text tail 83 (components.css only).
// The visits payment actions, reminder contact badge row, billing register
// controls, billing register actions, BCI input actions, MMX controls,
// speed entry toolbar, pending actions toolbar, manual baqaya actions,
// additional pending controls, lineman payout actions and report row
// actions had no overflow-wrap on these rules. They are prose/container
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
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'gm'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.saad-visits-payment-actions',
  '.reminder-contact-badge-row',
  '.billing-register-controls',
  '.billing-register-actions',
  '.bci-input-actions',
  '.mmx-controls',
  '.speed-entry-toolbar',
  '.pending-actions-toolbar',
  '.manual-baqaya-actions',
  '.additional-pending-controls',
  '.lineman-payout-actions',
  '.report-row-actions',
];

test('G13t4-1: card/form/section lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13t4-2: remaining container/form lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13t4-3: wrap census pinned after the twelve new lines', () => {
  // G13t4: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v2: +12 prose/container rows anywhere (806 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 806);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13t4-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13t4-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.billing-register-controls'), /display:\s*flex;/);
  assert.match(ruleBody('.reminder-contact-badge-row'), /display:\s*block;/);
  assert.match(ruleBody('.pending-actions-toolbar'), /gap:/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
