// CSS Phase 4 G13el — components clip + text tail 39 (components.css only).
// The saad-visits, install-tracker, pending-works, hardware-recovery and
// shop-scorecard summary/list/card/actions/head container lines had no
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
  '.saad-visits-summary-cards',
  '.install-tracker-summary-cards',
  '.install-tracker-list',
  '.install-tracker-card',
  '.pending-works-summary-cards',
  '.pending-works-list',
  '.pending-works-card',
  '.pending-works-actions',
  '.hardware-recovery-list',
  '.hardware-recovery-head',
  '.hardware-recovery-actions',
  '.shop-scorecard-cards',
];

test('G13el-1: saad-visits/install-tracker container lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 4)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13el-2: pending-works/hardware/shop-scorecard lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(4)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13el-3: wrap census pinned after the twelve new lines', () => {
  // G13el: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13r7: +12 prose/container rows anywhere (662 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 662);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13el-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13el-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.install-tracker-list'), /display:\s*grid;/);
  assert.match(ruleBody('.pending-works-actions'), /display:\s*flex;/);
  assert.match(ruleBody('.shop-scorecard-cards'), /display:\s*grid;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
