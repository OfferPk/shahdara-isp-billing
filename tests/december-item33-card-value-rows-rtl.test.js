// December item33 — card value rows fresh re-derive (components lane).
// No parked PR exists for item33 and the original list is not
// recoverable, so following the item26/27/28/31 precedent this is a
// fresh five-fix derive. No parked PR is closed or superseded here.
// Bug: eight card families align their value strong physically
// (right on desktop, left on a phone). In Urdu RTL the label sits at
// the inline-start (right) edge, so a physical-right value crowds the
// label and a physical-left phone value floats to the far edge.
// Logical end/start keep LTR identical and mirror in RTL. No new
// token read, no new declaration, no hex: only the keyword changes.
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
  ['item33: stock book values end/start', [
    '.inventory-stock-card p strong, .inventory-log-card p strong',
    '.inventory-stock-card p strong', '.inventory-log-card p strong']],
  ['item33: field bag and fiber drum values end/start', [
    '.field-bag-card p strong', '.fiber-drum-card p strong']],
  ['item33: outage and storm values end/start', [
    '.outage-impact-card p strong', '.storm-inspection-card p strong']],
  ['item33: visit log and install tracker values end/start', [
    '.saad-visits-day-card p strong, .saad-visits-card p strong',
    '.install-tracker-card p strong']],
  ['item33: pending works and WDM matcher values end/start', [
    '.pending-works-card p strong', '.wdm-matcher-card p strong']],
];

for (const [name, selectors] of GROUPS) {
  test(name, () => {
    for (const sel of selectors) {
      const found = bodies(sel);
      assert.ok(found.length >= 1, `${sel} rule exists`);
      for (const body of found) {
        assert.doesNotMatch(body, /text-align:\s*(left|right);/, `${sel} has no physical align`);
      }
      assert.ok(found.some((b) => /text-align:\s*(start|end);/.test(b)),
        `${sel} rides a logical align`);
    }
  });
}

test('item33: deliberate physical remainders stay pinned, not silently swept', () => {
  // Item36 converted the clip-pinned ticket/shop/group/suspense rows
  // with their pin updates; the still-physical remainders are the
  // numeric roznamcha/roster/speed rows. Item38 converted the
  // item31 region value rows (settlement/billing/wizard/complaint/
  // upstream) to logical end.
  for (const sel of ['.roznamcha-note-input',
    '.roster-pill-grid .roster-pill-total', '.speed-entry-rownum']) {
    assert.ok(bodies(sel).some((b) => /text-align:\s*right;/.test(b)), `${sel} untouched`);
  }
});
