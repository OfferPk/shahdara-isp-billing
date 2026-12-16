// CSS Phase 4 G13u1 — components clip + text tail 84 (components.css only).
// The field mode head actions, field mode search wrap, field mode action
// grid, visits card actions, install tracker card actions, morning
// briefing actions, prelock row, reminder cooldown toggle row, reminder
// contact row, defaulter block menu, archive customer actions, mohalla
// analytics grid and pending actions header actions had no overflow-wrap
// on these rules. They are prose/container rows whose long unbroken words
// cannot shrink min-content under break-word, so they gain anywhere
// (inherited by text descendants; the visits/install pair shares one
// grouped rule, twelve declarations in all).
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
  '.field-mode-head-actions',
  '.field-mode-search-wrap',
  '.field-mode-action-grid',
  '.saad-visits-card-actions',
  '.install-tracker-card-actions',
  '.morning-briefing-actions',
  '.prelock-row',
  '.reminder-cooldown-toggle-row',
  '.reminder-contact-row',
  '.defaulter-block-menu',
  '.archive-customer-actions',
  '.mohalla-analytics-grid',
  '.pending-actions-header-actions',
];

test('G13u1-1: card/form/section lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13u1-2: remaining container/form lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13u1-3: wrap census pinned after the twelve new lines', () => {
  // G13u1: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u4: +12 prose/container rows anywhere (770 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 770);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13u1-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13u1-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.field-mode-head-actions'), /display:\s*flex;/);
  assert.match(ruleBody('.mohalla-analytics-grid'), /display:\s*grid;/);
  assert.match(ruleBody('.defaulter-block-menu'), /flex-wrap:\s*wrap;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
