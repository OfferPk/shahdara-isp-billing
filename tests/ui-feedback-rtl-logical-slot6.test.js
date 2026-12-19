// Slot6 (local prep during GitHub rate-limit; PR after #2697, the
// new-customer-tag, customer-import and payments-inbox patches):
// ui-feedback.css Urdu RTL logical sides. The toast accent was a
// physical border-left, its asymmetric padding and the countdown
// bar's left origin were physical, the bulk-tools chevron was
// pushed by margin-left:auto, and the compact customer rows
// indented status/package/controls from the physical left — in
// Urdu (dir=rtl) the accent sat on the far edge and the indents
// pointed away from the avatar column. All are logical now; LTR
// values are unchanged. No letter-spacing/uppercase exists in
// this sheet, so no Urdu tracking reset is needed (checked).
// Deliberate remainders, pinned: toast stack left:50% +
// translateX(-50%) (physical centring, direction-free); the
// legacy-toast left:auto reset and the desktop in-dialog corner
// left:auto/right:calc(... safe-area-inset-right) pair (physical
// corner paired with its physical safe-area env; g49f pins it);
// body safe-area padding-left/right env pair (device notch is
// physical; g12 pins it); spinner border-right-color:transparent
// x2 (rotating gap, direction-free); transform-origin left/right
// pair (no logical keyword exists — RTL rule flips it).
// Fixture data: none — pure CSS-source assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../ui-feedback.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('slot6 ui-feedback: toast accent, padding and countdown are logical', () => {
  assert.ok(css.includes('border-inline-start: var(--border-width-4) solid var(--tsx-accent, var(--color-emerald-light));'));
  assert.ok(css.includes('padding-block: var(--space-3) 14px; padding-inline: var(--space-3) var(--space-2-5);'));
  assert.ok(css.includes('position: absolute; inset-inline-start: 0; bottom: 0;'));
  assert.ok(css.includes('[dir="rtl"] .tsx-progress { transform-origin: right center; }'));
  assert.equal(count(/transform-origin: left center;/g), 1);
  assert.equal(count(/transform-origin: right center;/g), 1);
});

test('slot6 ui-feedback: chevron and compact indents ride inline-start', () => {
  assert.ok(css.includes(".cust-bulk-tools-summary::after { content: '▾'; margin-inline-start: auto;"));
  // The dead compact indent rules (manual-state, package, controls)
  // named classes the current card no longer renders and are gone;
  // the live compact indents are token padding on the rows.
  assert.ok(!css.includes('.cust-compact .customer-manual-state'));
  assert.ok(!css.includes('.cust-compact .customer-card-package'));
  assert.ok(!css.includes('.cust-compact .customer-card-controls'));
  assert.ok(css.includes('.cust-list-toolbar { padding-inline: 17px; }'));
});

test('slot6 ui-feedback: only the pinned physical remainders stay', () => {
  assert.equal(count(/border-left/g), 0);
  assert.equal(count(/margin-left/g), 0);
  assert.equal(count(/margin-right/g), 0);
  assert.equal(count(/text-align: (left|right)/g), 0);
  // body safe-area env pair only
  assert.equal(count(/padding-left:/g), 1);
  assert.equal(count(/padding-right:/g), 1);
  assert.ok(css.includes('padding-left: env(safe-area-inset-left, 0px);'));
  assert.ok(css.includes('padding-right: env(safe-area-inset-right, 0px);'));
  // centring + legacy reset + desktop corner
  assert.equal(count(/(?<![\w-])left\s*:/g), 3);
  assert.ok(css.includes('left: 50%;'));
  assert.equal(count(/left: auto;/g), 2);
  assert.equal(count(/(?<![\w-])right\s*:/g), 1);
  assert.ok(css.includes('right: calc(var(--space-4) + env(safe-area-inset-right, 0px));'));
  // spinner gap, both twins
  assert.equal(count(/border-right-color: transparent;/g), 2);
  // no tracked labels: the only tracking/case declarations are the
  // recovery-count reset itself (letter-spacing:0 + text-transform:
  // none, #3059), which is the Urdu-safe direction
  assert.equal(count(/letter-spacing/g), 1);
  assert.equal(count(/text-transform/g), 1);
  assert.ok(css.includes('letter-spacing:0;text-transform:none;'));
});
