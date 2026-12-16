// CSS Phase 4 G13i8 — components clip + text tail 51 (components.css only).
// The morning-briefing card/header, uptime grid/list/head, fleet-uptime
// list/row, qc-package row, bci row/top and collection-forecast
// card/header had no overflow-wrap. They are prose/container lines whose
// long unbroken words cannot shrink min-content under break-word, so they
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
  '.morning-briefing-card',
  '.morning-briefing-header',
  '.uptime-summary-grid',
  '.uptime-period-list',
  '.uptime-period-head',
  '.fleet-uptime-list',
  '.fleet-uptime-row',
  '.qc-package-row',
  '.bci-row',
  '.bci-row-top',
  '.collection-forecast-card',
  '.collection-forecast-header',
];

test('G13i8-1: morning-briefing/uptime/fleet lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13i8-2: qc-package/bci/forecast lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13i8-3: wrap census pinned after the twelve new lines', () => {
  // G13i8: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13n3: +12 prose/container rows anywhere (530 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 530);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13i8-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13i8-5: rows keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.morning-briefing-header'), /display:\s*flex;/);
  assert.match(ruleBody('.uptime-summary-grid'), /display:\s*grid;/);
  assert.match(ruleBody('.fleet-uptime-row'), /display:\s*flex;/);
  assert.match(ruleBody('.bci-row'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
