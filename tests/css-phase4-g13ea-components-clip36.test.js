// CSS Phase 4 G13ea — components clip + text tail 36 (components.css only).
// The ds card/row/sheet/toast/stat-box/table-card, analytics button row,
// shop passbook section, profile referral list, PON cap row, splitter-map
// GPS row and splitter port grid had no overflow-wrap. They are container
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
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.ds-card',
  '.ds-row',
  '.ds-sheet',
  '.ds-toast',
  '.ds-stat-box',
  '.ds-table-card',
  '.analytics-btn-row',
  '.shop-passbook-section',
  '.profile-referral-list',
  '.pon-cap-row',
  '.splitter-map-gps-row',
  '.splitter-port-grid',
];

test('G13ea-1: ds card/row/sheet/toast/stat/table lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ea-2: analytics/passbook/referral/pon/splitter lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13ea-3: wrap census pinned after the twelve new lines', () => {
  // G13ea: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13r7: +12 prose/container rows anywhere (662 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 662);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13ea-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13ea-5: containers keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.ds-row'), /display:\s*flex;/);
  assert.match(ruleBody('.ds-table-card'), /overflow:\s*hidden;/);
  assert.match(ruleBody('.splitter-port-grid'), /grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
