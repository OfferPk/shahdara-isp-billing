// December item36 — clip-pinned value rows pin-update ride (components).
// Item33/34/35 left ticket/shop-scorecard/group-billing/suspense value
// rows physical because clip-series tests pinned text-align:right on
// them (g13l4/g13k4/g13k9/g13l2). This ride converts those four
// families (desktop right->end, phone left->start where present) and
// updates the four clip pins plus the item33/34/35 remainder lists in
// the same patch, so no pin is silently broken. Fifth fix: inline gap
// spacers margin-left -> margin-inline-start (saad payment actions,
// defaulter contact picker, pending add-phone button; pin grep clean).
// Keyword/property-name only: no new token read, no new declaration,
// no hex, ellipsis/overflow-wrap untouched. LTR identical, RTL mirror.
// Disjoint from item31 PR 2702 region, item32 PR 2703 append block and
// item33/34/35 selectors. Numeric roznamcha/roster/speed and the 2702
// region rows stay physical, pinned below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

function bodies(selector) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...bare.matchAll(new RegExp(`(?:^|[{}])\\s*${esc}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => m[1]);
}

const GROUPS = [
  ['item36: ticket value end/start', ['.ticket-card p strong']],
  ['item36: shop scorecard value end/start', ['.shop-scorecard-card p strong']],
  ['item36: group billing value end', ['.group-billing-card p strong']],
  ['item36: suspense value end', ['.suspense-card p strong']],
];

for (const [name, selectors] of GROUPS) {
  test(name, () => {
    for (const sel of selectors) {
      const found = bodies(sel);
      assert.ok(found.length >= 1, `${sel} rule exists`);
      for (const body of found) {
        assert.doesNotMatch(body, /text-align:\s*(left|right);/, `${sel} has no physical align`);
      }
      assert.ok(found.some((b) => /text-align:\s*end;/.test(b)),
        `${sel} rides logical end`);
    }
  });
}

test('item36: inline gap spacers ride margin-inline-start', () => {
  for (const sel of ['.saad-visits-payment-actions',
    '.defaulter-contact-picker', '.pending-add-phone-btn']) {
    const found = bodies(sel);
    assert.ok(found.length >= 1, `${sel} rule exists`);
    for (const body of found) {
      assert.doesNotMatch(body, /margin-left:/, `${sel} has no physical margin`);
    }
    assert.ok(found.some((b) => /margin-inline-start:/.test(b)),
      `${sel} rides margin-inline-start`);
  }
});

test('item36: deliberate physical remainders stay pinned, not silently swept', () => {
  // Item31 PR 2702 region families (settlement/wizard/complaint/
  // upstream) and numeric roznamcha/roster/speed-rownum stay physical.
  for (const sel of ['.shop-settlement-card p strong',
    '.billing-cycle-totals p strong', '.month-end-wizard-rows p strong',
    '.complaint-register-card p strong', '.upstream-sla-card p strong',
    '.roznamcha-note-input', '.roster-pill-grid .roster-pill-total',
    '.speed-entry-rownum']) {
    assert.ok(bodies(sel).some((b) => /text-align:\s*right;/.test(b)), `${sel} untouched`);
  }
});
