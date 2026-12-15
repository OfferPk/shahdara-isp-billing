// CSS Phase 4 G13i2 — components clip + text tail 50 (components.css only).
// The overheads/mohalla/receipt/register rows, bci lists, forecast line,
// install-gate rows and field-dispatch containers had no overflow-wrap.
// They are prose/container lines whose long unbroken words cannot shrink
// min-content under break-word, so they gain anywhere. Pill/badge/amount
// nowrap and design-pinned one-line ellipsis stay. No hex.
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
  '.overheads-due-top',
  '.mohalla-card-users',
  '.mohalla-card-stat',
  '.receipt-verify-row',
  '.register-ticket-row',
  '.bci-rows',
  '.bci-done-list',
  '.collection-forecast-line',
  '.install-gate-rows',
  '.install-gate-row-main',
  '.field-dispatch-list',
  '.field-dispatch-items',
];

test('G13i2-1: overheads/mohalla/receipt/register/bci lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13i2-2: forecast/install-gate/field-dispatch lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13i2-3: wrap census pinned after the twelve new lines', () => {
  // G13i2: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13l6: +12 prose/container rows anywhere (470 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 470);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13i2-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13i2-5: rows keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.overheads-due-top'), /min-width:\s*0;/);
  assert.match(ruleBody('.bci-rows'), /display:\s*grid;/);
  assert.match(ruleBody('.field-dispatch-list'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
