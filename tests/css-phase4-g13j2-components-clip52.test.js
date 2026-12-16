// CSS Phase 4 G13j2 — components clip + text tail 52 (components.css only).
// The expansion-estimator card, mmx card/header/item, collection-velocity
// card/header/row, field-dispatch card/header/zone-head and manual-baqaya
// list/row had no overflow-wrap. They are prose/container lines whose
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
  '.expansion-estimator-card',
  '.mmx-card',
  '.mmx-header',
  '.mmx-card-item',
  '.collection-velocity-card',
  '.collection-velocity-header',
  '.vel-row',
  '.field-dispatch-card',
  '.field-dispatch-header',
  '.field-dispatch-zone-head',
  '.manual-baqaya-list',
  '.manual-baqaya-row',
];

test('G13j2-1: expansion/mmx/velocity lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13j2-2: field-dispatch/manual-baqaya lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(7)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13j2-3: wrap census pinned after the twelve new lines', () => {
  // G13j2: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13t2: +12 prose/container rows anywhere (734 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 734);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13j2-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13j2-5: rows keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.mmx-header'), /display:\s*flex;/);
  assert.match(ruleBody('.vel-row'), /display:\s*grid;/);
  assert.match(ruleBody('.field-dispatch-header'), /display:\s*flex;/);
  assert.match(ruleBody('.manual-baqaya-list'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
