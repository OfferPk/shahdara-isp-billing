// CSS Phase 4 G13m6 — components clip + text tail 63 (components.css only).
// The commission totals, billing-cycle skipped list, month-end wizard
// step, contributors editor heading, splitter technician line, QR
// khata ISP line, welcome-slip heading/greeting/term lines, deposit
// offset heading, wallet duplicate list and power form heading had
// no overflow-wrap. They are prose heading/note lines whose long
// unbroken words cannot shrink min-content under break-word, so they
// gain anywhere. Pill/badge/amount nowrap and design-pinned one-line
// ellipsis stay. No hex.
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
  '.commission-totals',
  '.billing-cycle-skipped',
  '.month-end-wizard-step',
  '.profile-contributors-editor h4',
  '.splitter-map-technician',
  '.qr-khata-isp',
  '.welcome-slip-section h4',
  '.welcome-slip-greeting',
  '.welcome-slip-term',
  '.profile-deposit-offset h5',
  '.wallet-ledger-dup ul',
  '.power-form h3',
];

test('G13m6-1: commission/billing/wizard/contributors/splitter/QR lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13m6-2: remaining welcome/deposit/wallet/power lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13m6-3: wrap census pinned after the twelve new lines', () => {
  // G13m6: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13m6-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13m6-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.commission-totals'), /font-size:\s*var\(--text-md\);/);
  assert.match(ruleBody('.billing-cycle-skipped'), /font-size:\s*13px;/);
  assert.match(ruleBody('.qr-khata-isp'), /letter-spacing:\s*0\.02em;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
