// Slot6 (local prep during GitHub rate-limit; PR after #2697, the
// new-customer-tag, customer-import, payments-inbox, ui-feedback and
// profile-ui patches): screen-router.css Urdu RTL logical sides. The
// home collapsible badge was pushed to the row end by
// margin-left:auto with a physical margin-right gap before the arrow
// — in Urdu (dir=rtl) the badge hugged the inline-start instead of
// sitting at the inline-end beside the arrow. Both margins are
// logical now; LTR values are unchanged.
// Urdu tracking: .sr-screen-title carries -0.3px letter-spacing and
// its text is Urdu in Urdu mode; WebKit puts tracking inside cursive
// Arabic script and breaks the joins (eyebrow/dashboard precedent),
// so RTL resets it to normal. Deliberate remainders, pinned: the
// numeric .today-cell-val keeps -0.3px (digits, tabular-nums; the
// payments-inbox kpi-value precedent), .home-today-badge uppercase
// has no tracking and Urdu has no case, the phone bottom-nav
// left/right 0 pair is symmetric, and the loading-bar gradient is a
// symmetric transparent-brand-transparent sweep (motion only). The
// summary-arrow rotate(180deg) and zero-x box-shadows are
// direction-free by construction.
// Fixture data: none — pure CSS-source assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../screen-router.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const count = (re) => (css.match(re) || []).length;

test('slot6 screen-router: collapsible badge rides logical margins', () => {
  const badge = css.match(/\.home-collapsible-summary \.collapsible-badge \{([^}]*)\}/);
  assert.ok(badge && badge[1].includes('margin-inline-start: auto;'));
  assert.ok(badge && badge[1].includes('margin-inline-end: var(--space-2);'));
});

test('slot6 screen-router: Urdu title tracking resets in RTL only', () => {
  assert.ok(css.includes('[dir="rtl"] .sr-screen-title { letter-spacing: normal; }'));
  // title -0.3px (LTR) + numeric today value -0.3px + the RTL reset
  assert.equal(count(/letter-spacing/g), 3);
  assert.equal(count(/letter-spacing: -0\.3px;/g), 2);
  const val = css.match(/\.today-cell-val \{([^}]*)\}/);
  assert.ok(val && val[1].includes('letter-spacing: -0.3px;'));
  assert.ok(val && val[1].includes('font-variant-numeric: tabular-nums;'));
});

test('slot6 screen-router: only the pinned physical remainders stay', () => {
  assert.equal(count(/text-align: (left|right)/g), 0);
  assert.equal(count(/margin-left/g), 0);
  assert.equal(count(/margin-right/g), 0);
  assert.equal(count(/padding-left/g), 0);
  assert.equal(count(/padding-right/g), 0);
  assert.equal(count(/border-left/g), 0);
  assert.equal(count(/border-right/g), 0);
  assert.equal(count(/float:/g), 0);
  // phone bottom-nav symmetric pair only
  assert.equal(count(/(?<![\w-])left\s*:/g), 1);
  assert.equal(count(/(?<![\w-])right\s*:/g), 1);
  assert.ok(css.includes('.mobile-bottom-nav { position: fixed; left: 0; right: 0; bottom: 0; }'));
  // uppercase badge carries no tracking; loading sweep is symmetric
  assert.equal(count(/text-transform: uppercase;/g), 1);
  assert.ok(css.includes('linear-gradient(90deg, transparent, var(--color-brand-500), transparent)'));
});
