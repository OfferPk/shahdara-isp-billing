// Slot6 (local prep during GitHub rate-limit; PR after #2697, the
// new-customer-tag, customer-import, payments-inbox and ui-feedback
// patches): profile-ui.css Urdu RTL logical sides. The More Actions
// category buttons and the profile form-error banner were pinned to
// physical text-align:left, and the back-dated entry chevron was
// pushed to the row end by margin-left:auto — in Urdu (dir=rtl) the
// labels hugged the far edge and the chevron sat at the inline-start
// instead of the inline-end. All three are logical now; LTR values
// are unchanged. No letter-spacing/text-transform exists in this
// sheet, so no Urdu tracking reset is needed (checked, pinned 0/0).
// Deliberate remainder, pinned: the sticky save bar's symmetric
// left/right pair (same space-3 both sides, direction-free — an
// inset-inline rewrite would be visual churn for zero RTL gain).
// The sr-only label clip/margin and the zero-x box-shadows are
// direction-free by construction.
// Fixture data: none — pure CSS-source assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../profile-ui.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('slot6 profile-ui: action labels and form error align to inline-start', () => {
  assert.equal(count(/text-align: start;/g), 2);
  const gridBtn = css.match(/\.profile-more-actions-category-grid > button \{([^}]*)\}/);
  assert.ok(gridBtn && gridBtn[1].includes('text-align: start;'));
  const err = css.match(/\.profile-form-error:not\(\[hidden\]\) \{([^}]*)\}/);
  assert.ok(err && err[1].includes('text-align: start;'));
});

test('slot6 profile-ui: back-dated chevron rides inline-start auto', () => {
  assert.ok(css.includes(
    '.profile-more-actions-category-grid > .backdated-payment-link .qa-backdated-chevron { margin-inline-start: auto; }'));
  // the empty-months disclosure chevron already used the logical form
  assert.equal(count(/margin-inline-start: auto;/g), 2);
});

test('slot6 profile-ui: only the pinned physical remainder stays', () => {
  assert.equal(count(/text-align: (left|right)/g), 0);
  assert.equal(count(/margin-left/g), 0);
  assert.equal(count(/margin-right/g), 0);
  assert.equal(count(/padding-left/g), 0);
  assert.equal(count(/padding-right/g), 0);
  assert.equal(count(/border-left/g), 0);
  assert.equal(count(/border-right/g), 0);
  assert.equal(count(/float:/g), 0);
  // sticky save bar symmetric pair only
  assert.equal(count(/(?<![\w-])left\s*:/g), 1);
  assert.equal(count(/(?<![\w-])right\s*:/g), 1);
  assert.ok(css.includes('position: fixed; left: var(--space-3); right: var(--space-3);'));
  // no tracked labels: nothing for an Urdu tracking reset to fix
  assert.equal(count(/letter-spacing/g), 0);
  assert.equal(count(/text-transform/g), 0);
});
