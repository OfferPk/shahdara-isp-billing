// December item31 (slot6 fresh re-derive, no parked PR): Bulk Collect
// Urdu RTL logical sides. The search icon sat physical-left while its
// 42px input padding was physical-left too, so in RTL the text started
// at the right with only 14px and the icon stranded at the far edge.
// Settings/date/method/sheet-option labels were physical-left, and the
// batch count chip gap was physical-left. LTR values are unchanged.
// The amount input keeps text-align:right on purpose: numeric entry
// stays right-aligned in both directions (deliberate remainder, 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../bulk-collect.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('item31: search icon and its padding ride the inline-start side', () => {
  assert.ok(css.includes('.bc-search-icon { position: absolute; inset-inline-start: var(--space-3);'));
  assert.ok(css.includes('min-height: 52px; padding-block: 0; padding-inline: 42px 14px;'));
  assert.ok(!css.includes('padding: 0 14px 0 42px'));
});

test('item31: summary, date/method and sheet-option labels align start', () => {
  assert.equal((css.match(/text-align: start;/g) || []).length, 3);
  assert.ok(!css.includes('text-align: left'));
});

test('item31: batch count chip gap is logical, amount stays numeric-right', () => {
  assert.ok(css.includes('.bc-count { margin-inline-start: var(--space-1-5);'));
  assert.ok(!css.includes('margin-left'));
  assert.equal((css.match(/text-align: right;/g) || []).length, 1);
  assert.ok(css.includes('.bc-amount'));
});
