// CSS Phase 4 G13ed — components clip + text tail 37 (components.css only).
// The analytics button-grid variants, complaint upchain warning banner,
// JC core row and field-mode head/search/action/sort/list/nearby container
// lines had no overflow-wrap. They are container lines whose long
// unbroken words cannot shrink min-content under break-word, so they gain
// anywhere. Pill/badge/amount nowrap and design-pinned one-line ellipsis
// stay. No hex.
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
  '.analytics-btn-row--3',
  '.analytics-btn-row--2x2',
  '.complaint-upchain-banner-warn',
  '.jc-core-row',
  '.field-mode-head',
  '.field-mode-head-row',
  '.field-mode-search-row',
  '.field-mode-action-row',
  '.field-mode-sort-row',
  '.field-mode-list',
  '.field-mode-nearby-head',
  '.field-mode-nearby-row',
];

test('G13ed-1: analytics-grid/banner/jc lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 4)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ed-2: field-mode container lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(4)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ed-3: wrap census pinned after the twelve new lines', () => {
  // G13ed: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13n0: +12 prose/container rows anywhere (518 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 518);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13ed-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13ed-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.analytics-btn-row--3'), /display:\s*grid;/);
  assert.match(ruleBody('.field-mode-head'), /display:\s*flex;/);
  assert.match(ruleBody('.field-mode-list'), /flex-direction:\s*column;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
