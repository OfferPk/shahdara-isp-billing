// CSS Phase 4 G13o8 — components clip + text tail 68 (components.css only).
// The Urdu text helper, PON cap flag, profile polish matched line, custody
// recovered/pending lines, void payment effects list, overheads stale
// line, tool custody history list, bulk import attention line, pole
// registry zone, credit transfer available line and system health
// findings list had no overflow-wrap on these rules. They are prose/value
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
  '.ds-urdu',
  '.pon-cap-flag',
  '.profile-polish-matched',
  '.custody-recovered',
  '.custody-pending',
  '.void-payment-effects',
  '.overheads-posting-row .overheads-stale',
  '.tool-custody-history ul',
  '.bci-attn',
  '.pole-registry-zone',
  '.credit-transfer-available',
  '.system-health-findings',
];

test('G13o8-1: urdu/flag/matched/custody/effects lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13o8-2: remaining stale/history/attention/zone/findings lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13o8-3: wrap census pinned after the twelve new lines', () => {
  // G13o8: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13o8-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13o8-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.ds-urdu'), /font-family:\s*var\(--font-urdu\);/);
  assert.match(ruleBody('.void-payment-effects'), /display:\s*grid;/);
  assert.match(ruleBody('.system-health-findings'), /font-size:\s*13px;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
