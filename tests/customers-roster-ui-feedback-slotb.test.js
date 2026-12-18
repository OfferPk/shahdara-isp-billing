// Customers roster batch (slot B, ui-feedback lane only): compact
// heading pills give the name width back, the health pill cannot
// shrink into ellipsis, tenure chrome stays stripped, dark health
// high/low pairs flip, search help hit area reaches 44 without
// moving layout, dead compact rules are gone, and setup re-entry
// cannot stack toggle handlers or roster observers. Pattern-fake
// labels only; no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('ui-feedback.css');
const js = read('ui-feedback.js');

test('slotB: compact heading gap and pill padding give the name width', () => {
  assert.ok(css.includes('.cust-compact .customer-card-heading { gap: var(--space-1) var(--space-1-5); flex-wrap: nowrap;'));
  assert.ok(css.includes('.cust-compact .customer-card-heading :is(.customer-id-pill, .customer-billing-badge) { padding-inline: var(--space-1-5);'));
});

test('slotB: health pill never shrinks, tenure stays the shrinking middle', () => {
  assert.ok(css.includes('.cust-compact .customer-card-health-pill { flex: 0 0 auto;'));
  assert.ok(css.includes('.cust-compact .customer-card-pill-row--spread .customer-card-tenure-pill { padding-inline: 0;'));
  assert.ok(css.includes('.cust-compact .customer-card-pill-row { column-gap: var(--space-1); }'));
  assert.ok(css.includes('.cust-compact .additional-pending-btn { padding-inline: var(--space-2);'));
});

test('slotB: dark health high and low/critical pairs flip, token only', () => {
  assert.ok(css.includes('[data-theme="dark"] .customer-card-health-pill.health-score-high { background: var(--ds-success-bg); color: var(--ds-success); border-color: var(--dk-line);'));
  assert.ok(css.includes('[data-theme="dark"] .customer-card-health-pill.health-score-low, [data-theme="dark"] .customer-card-health-pill.customer-card-health-pill.health-critical { background: var(--color-danger-bg); color: var(--color-danger); border-color: var(--dk-line);'));
});

test('slotB: search help hit area is 44, layout stays 32', () => {
  assert.match(css, /\.search-help > summary \{ position: relative;[^}]*min-width: 32px; min-height: 32px;/);
  assert.ok(css.includes('.search-help > summary::after { content: ""; position: absolute; inset: -6px; }'));
});

test('slotB: density toggle stays one line in the toolbar', () => {
  assert.match(css, /\.cust-density-toggle:not\(\[hidden\]\) \{ min-width: 0; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 44px;/);
});

test('slotB: dead compact rules for the old card shape are gone', () => {
  for (const dead of ['.customer-copy', '.customer-card-package',
    '.customer-card-stats', '.customer-health-badge',
    '.customer-card-open-hint', '.service-choice-group',
    '.customer-card-controls', '.customer-number-line',
    '.cust-compact .customer-manual-state',
    '.customer-card-heading .avatar',
    '.customer-card-heading .customer-name']) {
    assert.ok(!css.includes(dead), dead);
  }
});

test('slotB: setup re-entry cannot stack handlers or observers', () => {
  assert.ok(js.includes("toggle.dataset.densityBound = '1'"));
  assert.ok(js.includes("density = list.classList.contains('cust-compact') ? 'detailed' : 'compact';"));
  assert.ok(js.includes("list.dataset.rosterObserved = '1'"));
  assert.ok(js.includes("archivedEl.dataset.rosterObserved = '1'"));
  assert.ok(js.includes("win.addEventListener('shahdara:language-change', () => apply(true));"));
});
