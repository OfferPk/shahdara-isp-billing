// CSS Phase 4 G13ez — components clip + text tail 42 (components.css only).
// The shop, billing-cycle, complaint-register, uptime-certificate and
// jc container lines had no overflow-wrap. They are container lines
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
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.shop-settlement-form',
  '.shop-passbook-controls',
  '.shop-passbook-actions',
  '.billing-cycle-form',
  '.billing-cycle-totals',
  '.complaint-register-form',
  '.complaint-register-filters',
  '.complaint-register-actions',
  '.complaint-bulk-bar',
  '.uptime-certificate-controls',
  '.jc-actions',
  '.jc-add-form',
];

test('G13ez-1: shop/billing-cycle lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 5)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ez-2: complaint-register/uptime/jc lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(5)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ez-3: wrap census pinned after the twelve new lines', () => {
  // G13ez: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13s5: +12 prose/container rows anywhere (698 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 698);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13ez-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13ez-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-form'), /display:\s*flex;/);
  assert.match(ruleBody('.complaint-register-filters'), /display:\s*grid;/);
  assert.match(ruleBody('.jc-add-form'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
