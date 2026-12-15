// CSS Phase 4 G13eu — components clip + text tail 41 (components.css only).
// The letterhead, pole-registry, credit-transfer, system-health,
// speed-entry and bulk-tariff container lines had no overflow-wrap.
// They are container lines whose long unbroken words cannot shrink
// min-content under break-word, so they gain anywhere.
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
  '.letterhead-controls',
  '.pole-registry-card',
  '.pole-registry-card-actions',
  '.credit-transfer-list',
  '.credit-transfer-actions',
  '.system-health-actions',
  '.system-health-list',
  '.system-health-card',
  '.speed-entry-rows',
  '.speed-entry-footer',
  '.bulk-tariff-list',
  '.bulk-tariff-row',
];

test('G13eu-1: letterhead/pole-registry/credit-transfer lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 5)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13eu-2: system-health/speed-entry/bulk-tariff lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(5)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13eu-3: wrap census pinned after the twelve new lines', () => {
  // G13eu: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13l6: +12 prose/container rows anywhere (470 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 470);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13eu-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13eu-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.letterhead-controls'), /display:\s*flex;/);
  assert.match(ruleBody('.system-health-list'), /display:\s*grid;/);
  assert.match(ruleBody('.speed-entry-rows'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
