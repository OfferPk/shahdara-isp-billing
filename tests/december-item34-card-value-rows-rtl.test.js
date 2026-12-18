// December item34 — card value rows fresh re-derive (components lane).
// No parked PR exists for item34 (parked: 24, 25, 29, 30, 32, 35, 37,
// 38) and the original list is not recoverable, so following the
// item26/27/28/31/33 precedent this is a fresh five-fix derive. No
// parked PR is closed or superseded here. Disjoint from item33
// (slot5i), item31 PR 2702 and item32 PR 2703 regions.
// Bug: ten more card families align their value strong physically
// (right on desktop, left on a phone). In Urdu RTL the label sits at
// the inline-start (right) edge, so a physical-right value crowds the
// label and a physical-left phone value floats to the far edge.
// Logical end/start keep LTR identical and mirror in RTL. Keyword
// only: no new token read, no new declaration, no hex.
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
  ['item34: downtime cause and customer values end/start', [
    '.downtime-cause-card p strong, .downtime-customer-card p strong',
    '.downtime-cause-card p strong', '.downtime-customer-card p strong']],
  ['item34: splitter weak and optical budget values end/start', [
    '.splitter-weak-card p strong', '.optical-budget-rows p strong']],
  ['item34: wallet ledger and partner settlement values end/start', [
    '.wallet-ledger-line p strong, .wallet-ledger-payment p strong',
    '.partner-settlement-row strong']],
  ['item34: power and supplier khata values end', [
    '.power-card p strong', '.supplier-khata-card p strong']],
  ['item34: tool custody, lineman and system health values end/start', [
    '.tool-custody-card p strong', '.lineman-card p strong',
    '.system-health-card p strong', '.system-health-card .system-health-note']],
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

test('item34: deliberate physical remainders stay pinned, not silently swept', () => {
  // Ticket/shop/group/suspense carry clip-series right-align pins
  // (item33 remainder); roznamcha note is a numeric input and the
  // roster pill total is pinned right inside its fixed track
  // (status-summary-pills-alignment). Later ride, with pin updates.
  for (const sel of ['.ticket-card p strong', '.shop-scorecard-card p strong',
    '.group-billing-card p strong', '.suspense-card p strong',
    '.roznamcha-note-input', '.roster-pill-grid .roster-pill-total']) {
    assert.ok(bodies(sel).some((b) => /text-align:\s*right;/.test(b)), `${sel} untouched`);
  }
});
