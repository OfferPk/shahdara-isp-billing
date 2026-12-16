// CSS Phase 4 G13h2 — components clip + text tail 48 (components.css only).
// The downtime, roznamcha, inventory, saad-visits, owner-khata,
// owner-month and wallet prose rows, plus the qr-khata, payment-reassign,
// deposit-modal, roznamcha-note and owner-month containers, had no
// overflow-wrap. They are prose/container lines whose long unbroken words
// cannot shrink min-content under break-word, so they gain anywhere.
// Pill/badge/amount nowrap and design-pinned one-line ellipsis stay. No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}(?:\\s*,[^,{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.downtime-cause-card p',
  '.roznamcha-inflows p',
  '.inventory-stock-card p',
  '.saad-visits-day-card p',
  '.owner-khata-body .owner-khata-section p',
  '.owner-month-report-body .owner-month-report-section p',
  '.wallet-ledger-line p',
  '.qr-khata-card-body',
  '.payment-reassign-body',
  '.deposit-offset-modal .billing-modal-body',
  '.roznamcha-note-counter',
  '.owner-month-report-body .owner-month-report-section',
];

test('G13h2-1: downtime/roznamcha/inventory/saad/owner/wallet rows now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13h2-2: qr/payment/deposit/roznamcha/owner containers now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13h2-3: wrap census pinned after the twelve new lines', () => {
  // G13h2: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13u1: +12 prose/container rows anywhere (758 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 758);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13h2-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13h2-5: rows keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.downtime-cause-card p'), /display:\s*flex;/);
  assert.match(ruleBody('.payment-reassign-body'), /display:\s*grid;/);
  assert.match(ruleBody('.roznamcha-note-counter'), /display:\s*flex;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
