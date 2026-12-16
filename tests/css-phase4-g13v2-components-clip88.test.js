// CSS Phase 4 G13v2 — components clip + text tail 88 (components.css only).
// The field mode view shell, uptime certificate month card, field mode
// remainder waada box, quick collect package and late fee waiver boxes and
// shop row, manual baqaya side column, owner pin toggle row, pending card
// actions, mohalla card head right cluster, speed entry head row and field
// mode hide contacted label row had no overflow-wrap on these rules. They are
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
  '.field-mode-view',
  '.uptime-certificate-month',
  '.field-mode-remainder-waada',
  '.qc-package-box',
  '.qc-late-fee-waiver-box',
  '.qc-shop-row',
  '.manual-baqaya-side',
  '.owner-pin-toggle',
  '.pending-card-actions',
  '.mohalla-card-head-right',
  '.speed-entry-head',
  '.field-mode-hide-contacted',
];

test('G13v2-1: shell/card/box lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13v2-2: remaining container/row lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13v2-3: wrap census pinned after the twelve new lines', () => {
  // G13v2: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13v2: +12 prose/container rows anywhere (806 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 806);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13v2-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13v2-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.field-mode-view'), /overflow-x:\s*hidden;/);
  assert.match(ruleBody('.manual-baqaya-side'), /display:\s*grid;/);
  assert.match(ruleBody('.owner-pin-toggle'), /display:\s*flex;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
