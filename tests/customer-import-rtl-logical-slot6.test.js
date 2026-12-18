// Slot6 (local prep during GitHub rate-limit; PR after #2697 and the
// new-customer-tag patch): customer-import.css Urdu RTL logical
// sides. The preview row status accent was physical border-left
// (width + ok/warn/error colours + forced-colors twin), so in Urdu
// (dir=rtl) the accent sat on the far edge while the row text
// started at the right; the done-list was text-align:left. All six
// declarations are now logical; LTR values are unchanged.
// Deliberate remainders, pinned: text-align:center x3 (.ci-empty,
// .ci-done, .bog-empty — centred in both directions); no numeric
// text-align:right exists in this sheet (done-list amounts ride the
// flex space-between end side, which mirrors on its own).
// Fixture data: none — pure CSS-source assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../customer-import.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('slot6 ci: no physical side remains in customer-import.css', () => {
  for (const bad of ['margin-left', 'margin-right', 'padding-left',
    'padding-right', 'border-left', 'border-right',
    'text-align: left', 'text-align: right']) {
    assert.ok(!css.includes(bad), `physical ${bad} remains`);
  }
  assert.ok(!/(?<![\w-])left\s*:/.test(css), 'physical left: remains');
  assert.ok(!/(?<![\w-])right\s*:/.test(css), 'physical right: remains');
});

test('slot6 ci: row status accent rides inline-start, colours kept', () => {
  assert.ok(css.includes('border-inline-start-width: var(--border-width-4);'));
  assert.ok(css.includes('.ci-row.is-ok { border-inline-start-color: var(--ds-success); }'));
  assert.ok(css.includes('.ci-row.is-warn { border-inline-start-color: var(--ds-warning); }'));
  assert.ok(css.includes('.ci-row.is-error { border-inline-start-color: var(--ds-danger-strong); }'));
  // Forced-colors twin mirrors with the accent.
  assert.ok(css.includes(
    '.ci-row.is-ok, .ci-row.is-warn, .ci-row.is-error { border-inline-start: var(--border-width-4) solid CanvasText; }'));
});

test('slot6 ci: done-list starts at inline-start, centres pinned', () => {
  assert.ok(css.includes('text-align: start; overflow-wrap: anywhere; }'));
  assert.equal((css.match(/text-align: center;/g) || []).length, 3);
  assert.equal((css.match(/border-inline-start/g) || []).length, 5);
});
