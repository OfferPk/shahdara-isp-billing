// Dashboard worklist modal RTL: the disconnect/reconnect accent bars
// were physical border-left, so in Urdu mode they sat on the far edge
// next to the amount/buttons instead of the inline start beside the
// customer name. The amount column alignment and the phone
// buttons-group push were physical too (text-align right/left,
// margin-left:auto), so the mirrored row did not mirror. All five
// declarations now ride logical properties; LTR rendering is
// identical. Token-only, no new hex.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('worklist accent bars ride the inline start', () => {
  assert.match(css, /\.worklist-item-disconnect \{[^}]*border-inline-start: var\(--border-width-4\) solid var\(--color-overdue\);/);
  assert.match(css, /\.worklist-item-reconnect \{[^}]*border-inline-start: var\(--border-width-4\) solid var\(--color-emerald\);/);
  assert.doesNotMatch(css, /border-left:/);
});

test('worklist amount and buttons mirror in RTL', () => {
  assert.match(css, /\.worklist-amount-col \{[^}]*text-align: end;/);
  assert.match(css, /#workListModal \.worklist-amount-col \{[^}]*text-align: start;/);
  assert.match(css, /#workListModal \.worklist-buttons-group \{[^}]*margin-inline-start: auto;/);
  assert.doesNotMatch(css, /margin-left:/);
});
