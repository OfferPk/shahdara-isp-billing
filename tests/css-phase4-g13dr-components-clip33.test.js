// CSS Phase 4 G13dr — components clip + text tail 33 (components.css only).
// The settlement receipt list, passbook rows, commission rule row,
// complaint chain list, profile complaints list, contributor rows/row,
// JC core list, DFIB add row, signal history list and area-signal
// list/rows had no overflow-wrap. They are flex/grid containers whose
// long unbroken words cannot shrink min-content under break-word, so
// they gain anywhere. Pill/badge/amount nowrap and design-pinned
// one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.shop-settlement-receipt-list',
  '.shop-passbook-rows',
  '.commission-rule-row',
  '.complaint-chain-list',
  '.profile-complaints-list',
  '.contrib-rows',
  '.contrib-row',
  '.jc-core-list',
  '.dfib-add-row',
  '.signal-history-list',
  '.area-signal-list',
  '.area-signal-rows',
];

test('G13dr-1: settlement/passbook/commission/complaint lists now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dr-2: contributor/JC/DFIB/signal/area rows now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13dr-3: wrap census pinned after the twelve new lines', () => {
  // G13dr: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13dv: +12 head/row/list flex-grid lines anywhere (158 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 158);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13dr-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13dr-5: lines keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-receipt-list'), /flex-direction:\s*column;/);
  assert.match(ruleBody('.jc-core-list'), /display:\s*grid;/);
  assert.match(ruleBody('.contrib-row'), /display:\s*flex;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
