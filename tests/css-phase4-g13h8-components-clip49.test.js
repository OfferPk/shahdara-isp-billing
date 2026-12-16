// CSS Phase 4 G13h8 — components clip + text tail 49 (components.css only).
// The complaint upchain/root-cause lines, downtime cards, inventory and
// saad-visits lists/cards, branch-guard/qr-khata/welcome-slip lines and
// wallet-ledger containers had no overflow-wrap. They are prose/container
// lines whose long unbroken words cannot shrink min-content under
// break-word, so they gain anywhere. Pill/badge/amount nowrap and
// design-pinned one-line ellipsis stay. No hex.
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
  '.complaint-register-card .complaint-upchain-body',
  '.complaint-register-card .complaint-upchain-warning',
  '.complaint-register-card .root-cause-body',
  '.downtime-cause-card',
  '.inventory-book-stock-list',
  '.saad-visits-day-list',
  '.saad-visits-day-card',
  '.branch-guard-delta-row',
  '.qr-khata-line',
  '.welcome-slip-line',
  '.wallet-ledger-breakdown',
  '.wallet-ledger-line',
];

test('G13h8-1: complaint/downtime/inventory/saad lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13h8-2: branch/qr/welcome/wallet lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13h8-3: wrap census pinned after the twelve new lines', () => {
  // G13h8: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13q1: +12 prose/container rows anywhere (602 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 602);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13h8-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13h8-5: rows keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.downtime-cause-card'), /min-width:\s*0;/);
  assert.match(ruleBody('.inventory-book-stock-list'), /display:\s*grid;/);
  assert.match(ruleBody('.wallet-ledger-breakdown'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
