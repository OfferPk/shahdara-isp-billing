// CSS Phase 4 G13r2 — small border 5 (payments-inbox.css only).
// G13r0 named --border-width-5 at exactly 5px, defined once in
// :root and never redefined for dark. The three payments-inbox
// 5px left borders (the last literal accent widths in the small
// sheets) now ride it at the identical value, closing the small
// border lane. No new hex/token, no visual change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const inbox = strip(read('payments-inbox.css'));
const tokens = strip(read('tokens.css'));

test('G13r2-1: census — three token sites, no literal 5px border', () => {
  assert.equal((inbox.match(/border-inline-start: var\(--border-width-5\) solid/g) || []).length, 3);
  assert.equal((inbox.match(/border(?:-(?:top|right|bottom|left))?\s*:\s*5px\b/g) || []).length, 0);
});

test('G13r2-2: token defined once at exactly 5px, base widths unmoved', () => {
  const defs = (name) => [...tokens.matchAll(
    new RegExp(name.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+);', 'g'))]
    .map((m) => m[1].trim());
  assert.deepEqual(defs('--border-width-5'), ['5px']);
  assert.deepEqual(defs('--border-width'), ['1px']);
  assert.deepEqual(defs('--border-width-4'), ['4px']);
});

test('G13r2-3: all three accent samples ride the token, colours kept', () => {
  assert.ok(inbox.includes('.easypaisa-kpi-card.highlight-green {\n  border-inline-start: var(--border-width-5) solid var(--green);'));
  assert.ok(inbox.includes('.easypaisa-kpi-card.highlight-blue {\n  border-inline-start: var(--border-width-5) solid var(--color-slate-500);'));
  assert.ok(inbox.includes('border-inline-start: var(--border-width-5) solid var(--ds-brand);'));
});

test('G13r2-4: 1px token census and important count unmoved', () => {
  assert.equal((inbox.match(/border(?:-(?:top|right|bottom|left))?\s*:\s*var\(--border-width\)/g) || []).length, 19);
  assert.equal((inbox.match(/!important/g) || []).length, 1);
});

test('G13r2-5: no other small sheet rides the 5px token', () => {
  for (const f of ['bulk-collect.css', 'customer-import.css',
    'field-view.css', 'new-customer-tag.css', 'profile-ui.css',
    'screen-router.css', 'ui-feedback.css']) {
    assert.ok(!strip(read(f)).includes('var(--border-width-5)'), f);
  }
});
