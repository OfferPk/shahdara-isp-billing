// Quick Collect priority fixes (babar screenshots 2026-12-18): the
// dues card carries FOUR action buttons (Call / Map / Bill Reminder /
// Collect) but the grid was built for three, so Bill Reminder was
// squeezed with a clipped label and Collect wrapped alone beside
// empty space. Pins the button COUNT (not just the grid string — the
// old pin passed while the layout was broken) plus the sibling
// same-screen fixes: 92dvh cap, radio exemption, RTL area-select
// padding, amount/validation token colours, tier-label dark colour.
// Fixture data only — pattern-fake phone, no real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectCustomerListHtml } from '../nav-quick-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');

function ruleBlock(src, selector) {
  const start = src.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector} rule`);
  return src.slice(start, src.indexOf('}', start));
}

test('qc card: dues card has 4 action buttons, settled card has 3', () => {
  const pool = [
    { id: 'c-1', customerNumber: 1, name: 'Fixture One', area: 'BARRIAN', packageName: 'Package 3,000', totalDues: 3000, callHref: 'tel:03012345678', mapsUrl: 'https://maps.example.invalid/a' },
    { id: 'c-2', customerNumber: 2, name: 'Fixture Two', area: 'BARRIAN', packageName: 'Package 3,000', totalDues: 0, callHref: 'tel:03012345678', mapsUrl: 'https://maps.example.invalid/b' },
  ];
  const out = renderQuickCollectCustomerListHtml(pool, null, null, '', new Map());
  const rows = out.split('qc3-card-actions').slice(1);
  assert.equal(rows.length, 2, 'both cards render an action row');
  const count = (row) => (row.match(/data-qc3-action=/g) || []).length
    + (row.match(/data-bill-reminder=/g) || []).length;
  assert.equal(count(rows[0]), 4, 'dues card: Call + Map + Bill Reminder + Collect');
  assert.ok(rows[0].includes('Bill Reminder'), 'dues card keeps the full Bill Reminder label');
  assert.equal(count(rows[1]), 3, 'settled card: Call + Map + Advance, no Bill Reminder');
});

test('qc card: Bill Reminder row puts Collect full-width on row two', () => {
  const collect = ruleBlock(stylesSrc,
    '#quickCollectModal .qc3-card-actions:has(> [data-bill-reminder]) > .qc3-collect {');
  assert.ok(collect.includes('grid-column: 1 / -1'),
    'Collect spans the full width when Bill Reminder is present');
  const bill = ruleBlock(stylesSrc,
    '#quickCollectModal .qc3-card-actions > [data-bill-reminder] {');
  assert.ok(bill.includes('height: 38px'), 'Bill Reminder matches the 38px row height');
});

test('qc same-screen fixes: dvh cap, radio exemption, RTL padding, tokens', () => {
  const card = ruleBlock(stylesSrc, '#quickCollectModal .quick-collect-card {');
  assert.ok(card.includes('max-height: 92dvh'),
    'card cap tracks the visible viewport so the footer stays on screen');
  assert.ok(stylesSrc.includes('#quickCollectModal input[type="radio"]'),
    'overpayment radios are exempt from the full-width modal input rules');
  assert.ok(stylesSrc.includes('padding-inline: var(--space-2-5) var(--space-7)'),
    'area select chevron clearance is logical (RTL-safe), same sizes');
  const amount = ruleBlock(stylesSrc, '\n#quickCollectModal .qc-amount-input {');
  assert.ok(amount.includes('color: var(--ds-success)'),
    'typed amount uses the flipping token (dark-readable, light identical)');
  const error = ruleBlock(stylesSrc, '\n.qc-phone-error {');
  assert.ok(error.includes('color: var(--ds-danger-strong)'),
    'validation error uses the flipping token (dark-readable, light identical)');
  const tier = ruleBlock(stylesSrc, '[data-theme="dark"] #quickCollectModal .qc2-tier-label {');
  assert.ok(tier.includes('color: var(--ds-danger-strong)'),
    'tier label is readable on dark priority tints');
});
