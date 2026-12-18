// Slot6 (local prep during GitHub rate-limit, PR after #2697):
// New-customer-tag Urdu RTL logical sides — the same search bug
// fixed in bulk-collect (item31). The search icon sat physical-left
// while its 42px input padding was physical-left too, so in RTL the
// text started at the right with only 14px and the icon stranded at
// the far edge; the count chip gap was physical-left. LTR values are
// unchanged. The row amount keeps text-align:right on purpose:
// numeric amounts stay right-aligned in both directions (deliberate
// remainder, 1, same precedent as bulk-collect amount).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../new-customer-tag.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('slot6 nct: search icon and its padding ride the inline-start side', () => {
  assert.ok(css.includes('.nct-search-icon { position: absolute; inset-inline-start: var(--space-3);'));
  assert.ok(css.includes('min-height: 52px; padding-block: 0; padding-inline: 42px 14px;'));
  assert.ok(!css.includes('padding: 0 14px 0 42px'));
  assert.ok(!/(?<![\w-])left\s*:/.test(css));
});

test('slot6 nct: count chip gap is logical, amount stays numeric-right', () => {
  assert.ok(css.includes('.nct-count { margin-inline-start: var(--space-1-5);'));
  assert.ok(!css.includes('margin-left'));
  assert.equal((css.match(/text-align: right;/g) || []).length, 1);
  assert.ok(css.includes('.nct-row-amount { display: grid; gap: var(--space-0-5); text-align: right;'));
  assert.ok(!css.includes('text-align: left'));
});
