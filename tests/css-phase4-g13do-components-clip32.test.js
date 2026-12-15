// CSS Phase 4 G13do — components clip + text tail 32 (components.css only).
// The shop-settlement, billing-cycle, complaint-register,
// downtime-analytics and upstream-SLA summary stacks, plus the
// settlement cards, complaint register, downtime cause/customer,
// upstream, splitter weak/sim and DFIB cable lists, had no
// overflow-wrap. They are flex/grid containers whose long unbroken
// words cannot shrink min-content under break-word, so they gain
// anywhere. Pill/badge/amount nowrap and design-pinned one-line
// ellipsis stay. No hex.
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
  '.shop-settlement-summary',
  '.billing-cycle-summary',
  '.complaint-register-summary',
  '.downtime-analytics-summary',
  '.upstream-sla-summary',
  '.shop-settlement-cards',
  '.complaint-register-list',
  '.downtime-analytics-customer-list',
  '.upstream-sla-list',
  '.splitter-map-weak-list',
  '.splitter-sim-list',
  '.dfib-cable-list',
];

test('G13do-1: summary stacks now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 5)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13do-2: card/list grids now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(5)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13do-3: wrap census pinned after the twelve new lines', () => {
  // G13do: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13dv: +12 head/row/list flex-grid lines anywhere (158 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 158);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13do-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13do-5: lines keep their layout, only wrap added; no hex', () => {
  assert.match(ruleBody('.shop-settlement-summary'), /display:\s*flex;/);
  assert.match(ruleBody('.complaint-register-list'), /display:\s*grid;/);
  assert.match(ruleBody('.dfib-cable-list'), /flex-direction:\s*column;/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
