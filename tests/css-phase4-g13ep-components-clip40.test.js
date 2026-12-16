// CSS Phase 4 G13ep — components clip + text tail 40 (components.css only).
// The expansion-estimator, xest, prelock, daily-method, self-test,
// install-gate and expense-budget container lines had no
// overflow-wrap. They are container lines whose long unbroken words cannot
// shrink min-content under break-word, so they gain anywhere.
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
  '.expansion-estimator-head',
  '.xest-grid',
  '.xest-result-row',
  '.prelock-list',
  '.daily-method-matrix-actions',
  '.self-test-list',
  '.install-gate-row',
  '.install-gate-actions',
  '.expense-budget-row',
  '.expense-budget-row-head',
  '.expense-budget-editor-grid',
  '.expense-budget-editor-row',
];

test('G13ep-1: expansion/xest/prelock container lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 4)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ep-2: self-test/install-gate/expense-budget lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(4)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ep-3: wrap census pinned after the twelve new lines', () => {
  // G13ep: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13m6: +12 prose/container rows anywhere (506 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 506);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13ep-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13ep-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.xest-grid'), /display:\s*grid;/);
  assert.match(ruleBody('.install-gate-actions'), /display:\s*flex;/);
  assert.match(ruleBody('.expense-budget-editor-grid'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
