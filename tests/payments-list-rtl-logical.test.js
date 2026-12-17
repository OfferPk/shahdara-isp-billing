// Slot6 December item29 fallback — Transactions (payments-list.css)
// Urdu RTL mirroring. The parked #1681 menu-emoji work is unique but
// its files (index.html, nav.css) are busy in open PRs, so this round
// takes the takrao-free bug in this sheet instead: every physical
// side pinned the layout to the left, so in Urdu (dir=rtl) the row
// text, the expanded-details indent under the avatar, the filter
// popover and the summary label spacing all stayed on the wrong
// side while the grid itself flipped. All sides are now logical;
// LTR values are byte-for-byte the same sizes as before.
// Fixture data: none — pure CSS-source assertions, no names/numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../payments-list.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('payments-list has no physical side left', () => {
  for (const bad of ['margin-left', 'margin-right', 'padding-left',
    'padding-right', 'border-left', 'border-right',
    'text-align: left', 'text-align: right']) {
    assert.ok(!css.includes(bad), `physical ${bad} remains`);
  }
  assert.ok(!/(?<![\w-])left\s*:/.test(css), 'physical left: remains');
  assert.ok(!/(?<![\w-])right\s*:/.test(css), 'physical right: remains');
});

test('tx-row mirrors: logical padding and start-aligned text', () => {
  assert.ok(css.includes('padding-inline-start: var(--space-3); margin: 0;'));
  assert.ok(css.includes('text-align: start; cursor: pointer;'));
  // Tighter and phone rows keep the same start inset, mirrored.
  assert.ok(css.includes('padding-inline-start: var(--space-2-5);'));
  assert.ok(css.includes('padding: 5px var(--space-1-5); padding-inline-start: var(--space-2);'));
});

test('expanded details indent sits under the avatar in both directions', () => {
  assert.ok(css.includes('padding-inline-start: 58px;'));
  assert.ok(css.includes('.tx-details { padding-inline-start: var(--space-3); }'));
});

test('number, summary label and filter popover use logical sides', () => {
  assert.ok(css.includes('.transaction-customer-number { color: var(--color-muted-soft); font-weight: 600; margin-inline-end: var(--space-1-5);'));
  assert.ok(css.includes('.tx-summary-label-short { display: inline; font-size: var(--text-xs); margin-inline-end: var(--space-1);'));
  assert.ok(css.includes('inset-inline-start: 0; width: min(420px, 80vw);'));
});
