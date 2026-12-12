// CSS Phase 4 G19 — unstyled modal/KPI (styles.css only).
// Fixes: 40-1, 42-5, 42-7, 40-4, 41-5, 42-6. The modal table scroll
// wrapper and the KPI value/sub/card classes had zero CSS rules
// anywhere: long modal tables clipped at their inline max-height
// with no scroll affordance, and KPI value, sub and label all
// rendered at the same inherited size. One pass in styles.css from
// defined tokens only (no undefined-token references, no new hex).
// Outside this lane, documented for the parent: .modal-table-wrap
// (dashboard screens) and .register-section-badge (no uses at base).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const stylesCss = read('styles.css');
const indexHtml = read('index.html');

const G19_CLASSES = [
  'modal-table-scroll-wrapper', 'modal-register-table', 'text-center',
  'empty-cell', 'num-cell', 'register-section-header',
  'register-table-wrap', 'table-responsive', 'section-count-badge',
  'ltv-kpi-value', 'ltv-kpi-sub', 'sim-stat-box', 'sim-stat-label',
  'otdr-kpi-card', 'kyc-kpi-card', 'kyc-kpi-label', 'kyc-kpi-val',
  'register-summary-card', 'register-summary-label',
  'register-summary-val', 'register-summary-sub', 'van-kpi-value',
];

// The G19 block is the appended section; scope assertions to it so
// unrelated rules elsewhere cannot satisfy them by accident.
const blockStart = stylesCss.indexOf('CSS Phase 4 G19');
assert.ok(blockStart > 0, 'G19 block present in styles.css');
const block = stylesCss.slice(blockStart);

test('G19: every modal/KPI class now has a rule in styles.css', () => {
  for (const cls of G19_CLASSES) {
    assert.ok(
      new RegExp(`\\.${cls}\\b`).test(block),
      `.${cls} has a rule in the G19 block`,
    );
    // Census guard: the class is still used in markup, so the rule
    // is styling real elements, not dead CSS.
    assert.ok(
      new RegExp(`class="[^"]*\\b${cls}\\b`).test(indexHtml),
      `.${cls} is used in index.html`,
    );
  }
});

test('G19: scroll wrappers actually scroll and contain overscroll', () => {
  for (const cls of ['modal-table-scroll-wrapper', 'register-table-wrap', 'table-responsive']) {
    const rule = block.match(new RegExp(`\\.${cls}[^{]*\\{([^}]*)\\}`));
    assert.ok(rule, `.${cls} wrapper rule present`);
    assert.match(rule[1], /overflow-x:\s*auto/);
    assert.match(rule[1], /overflow-y:\s*auto/);
    assert.match(rule[1], /overscroll-behavior:\s*contain/);
  }
});

test('G19: modal tables collapse borders and keep a sticky head', () => {
  assert.match(block, /\.modal-register-table[^{]*\{[^}]*border-collapse:\s*collapse/);
  assert.match(block, /\.modal-register-table thead th[^{]*\{[^}]*position:\s*sticky/);
  assert.match(block, /td\.num-cell,[^{]*\{[^}]*text-align:\s*end/);
  assert.match(block, /td\.num-cell,[^{]*\{[^}]*tabular-nums/);
  assert.match(block, /td\.empty-cell,[^{]*\{[^}]*text-align:\s*center/);
  assert.match(block, /\.text-center,[^{]*\{[^}]*text-align:\s*center/);
});

test('G19: KPI value outranks sub and label in the type scale', () => {
  assert.match(block, /\.ltv-kpi-value,[^{]*\{[^}]*font-size:\s*var\(--text-lg\)/);
  assert.match(block, /\.ltv-kpi-value,[^{]*\{[^}]*font-weight:\s*800/);
  assert.match(block, /\.ltv-kpi-sub,[^{]*\{[^}]*font-size:\s*var\(--text-xs\)/);
  assert.match(block, /\.sim-stat-label,[^{]*\{[^}]*text-transform:\s*uppercase/);
  // The van mismatch alias: value styled like the other KPI values.
  assert.match(block, /\.van-kpi-value\s*\{/);
});

test('G19: KPI cards stack label over value on a token surface', () => {
  assert.match(block, /\.sim-stat-box,[^{]*\{[^}]*flex-direction:\s*column/);
  assert.match(block, /\.sim-stat-box,[^{]*\{[^}]*background:\s*var\(--surface-soft\)/);
  assert.match(block, /\.register-section-header\s*\{[^}]*justify-content:\s*space-between/);
});

test('G19: print unclips the wrappers and unstickies the head', () => {
  const print = block.slice(block.indexOf('@media print'));
  assert.ok(print.length > 0, 'print block present');
  assert.match(print, /overflow:\s*visible/);
  assert.match(print, /max-height:\s*none/);
  assert.match(print, /position:\s*static/);
});

test('G19: no new hex and no undefined-token references in the block', () => {
  assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b/);
  const tokensCss = read('tokens.css');
  const defined = new Set(
    [...tokensCss.matchAll(/^\s*(--[a-z0-9-]+):/gim)].map((m) => m[1]),
  );
  for (const m of block.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
    assert.ok(defined.has(m[1]), `${m[1]} is defined in tokens.css`);
  }
});
