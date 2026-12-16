// CSS Phase 4 G13v6 — components clip + text tail 89 (components.css only).
// The quick collect loose change chips row, group billing waada chips row,
// morning briefing pills grid, morning pill card and its value row, quick
// collect remainder waada and shop chips rows, bci enrich toggle label row,
// field mode contact chips row, roster pill grid and row, and the delta
// merge conflict row had no overflow-wrap on these rules. They are
// prose/container rows whose long unbroken words cannot shrink min-content
// under break-word, so they gain anywhere (inherited by text descendants,
// twelve declarations in all). No hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function ruleBody(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ms = [...bare.matchAll(new RegExp(`(?:^|[,{}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`, 'gm'))];
  assert.ok(ms.length, `${selector} rule exists`);
  return ms.map((m) => m[1]).join('\n');
}

const ANYWHERE_SELECTORS = [
  '.qc-loose-change-chips',
  '.group-billing-waada-chips',
  '.morning-briefing-pills',
  '.morning-pill',
  '.morning-pill-value-row',
  '.qc-remwaada-chips',
  '.qc-shop-chips',
  '.bci-enrich-toggle',
  '.field-mode-contact-chips',
  '.roster-pill-grid',
  '.roster-pill-row',
  '.delta-merge-conflict',
];

test('G13v6-1: chips/pills container lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13v6-2: remaining container/row lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13v6-3: wrap census pinned after the twelve new lines', () => {
  // G13v6: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v6: +12 prose/container rows anywhere (818 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13v6-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13v6-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.morning-briefing-pills'), /display:\s*grid;/);
  assert.match(ruleBody('.qc-shop-chips'), /grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\);/);
  assert.match(ruleBody('.roster-pill-row'), /flex-wrap:\s*wrap;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
