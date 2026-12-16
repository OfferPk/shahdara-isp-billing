// CSS Phase 4 G13n0 — components clip + text tail 64 (components.css only).
// The splitter port number/Rx lines, DFIB core number and history
// list, branch-guard voided delta note, relocation timeline date,
// billing register totals, bulk-import counts, forecast area figures,
// self-test verdict and expense budget figures/level lines had no
// overflow-wrap. They are prose/value lines whose long unbroken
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
  const m = bare.match(new RegExp(`(?:^|[,}])\\s*${esc}(?:\\s*,[^{]*)?\\s*\\{([^}]*)\\}`));
  assert.ok(m, `${selector} rule exists`);
  return m[1];
}

const ANYWHERE_SELECTORS = [
  '.splitter-port-number',
  '.splitter-port-rx',
  '.dfib-core-number',
  '.dfib-history ul',
  '.branch-guard-delta-voided',
  '.relocation-timeline-date',
  '.billing-register-totals',
  '.bci-counts',
  '.fcst-area-figures',
  '.self-test-verdict',
  '.expense-budget-figures',
  '.expense-budget-level',
];

test('G13n0-1: splitter/DFIB/branch/relocation/register/bulk lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(0, 6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13n0-2: remaining totals/counts/forecast/verdict/budget lines now anywhere', () => {
  for (const sel of ANYWHERE_SELECTORS.slice(6)) {
    assert.match(ruleBody(sel), /overflow-wrap:\s*anywhere;/, sel);
  }
});

test('G13n0-3: wrap census pinned after the twelve new lines', () => {
  // G13n0: break-word unchanged (376 total).
  assert.equal((bare.match(/overflow-wrap:\s*break-word;/g) || []).length, 376);
  // G13o1: +12 prose/container rows anywhere (554 total).
  assert.equal((bare.match(/overflow-wrap:\s*anywhere;/g) || []).length, 554);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/word-break:\s*break-all;/g) || []).length, 0);
});

test('G13n0-4: design ellipsis and nowrap sites kept', () => {
  assert.match(ruleBody('.mohalla-card-name'), /text-overflow:\s*ellipsis;/);
  assert.match(ruleBody('.vel-row-label'), /text-overflow:\s*ellipsis;/);
  assert.ok((bare.match(/white-space:\s*nowrap;/g) || []).length >= 50);
});

test('G13n0-5: lines keep their styling, only wrap added; no hex', () => {
  assert.match(ruleBody('.billing-register-totals'), /font-size:\s*var\(--text-md\);/);
  assert.match(ruleBody('.bci-counts'), /font-size:\s*13px;/);
  assert.match(ruleBody('.fcst-area-figures'), /font-variant-numeric:\s*var\(--numeric\);/);
  const distinct = new Set(bare.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []);
  assert.equal(distinct.size, 0);
});
