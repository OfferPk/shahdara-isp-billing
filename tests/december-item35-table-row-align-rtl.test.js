// December item35 — table/row align fresh re-derive (components lane).
// Parked #1680 (Field & Network Tools modal) unique check: its work is
// NOT in main (nav.css <=620px grid still 1fr 1fr, icon span has no
// tint chip, body has no overflow-x guard) — but that file is the nav
// lane, busy with the modal tail. Following the item29/30/32
// precedent, #1680 stays open, not closed or superseded, and this is
// a fresh five-fix components derive disjoint from item33 (slot5i),
// item34 (slot5j), item31 PR 2702 and item32 PR 2703 regions.
// Re-derived 2026-12-18 after item31 merged (b7c11bae): the monthly
// table and mmx row-header start decls were already in main via
// item31, so this slice carries the remaining 12 decls only.
// Bug: table cells, card buttons and value rows still align
// physically. In Urdu RTL a physical-left header/button label sits at
// the far edge and a physical-right value crowds the label. Logical
// start/end keep LTR identical and mirror in RTL. Keyword only: no
// new token read, no new declaration, no hex.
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
  ['item35: monthly report and mmx tables start/end', [
    '.monthly-report-table th, .monthly-report-table td',
    '.mmx-table th, .mmx-table td', '.mmx-table th[scope="row"]',
    '.mmx-card-item p strong']],
  ['item35: daisy node and mohalla card button start', [
    '.daisy-node', '.mohalla-card-main']],
  ['item35: welcome slip and owner khata phone value start', [
    '.welcome-slip-preview',
    '.owner-khata-body .owner-khata-section p strong']],
  ['item35: vel amount pct delta end, pct phone start', [
    '.vel-row-amount', '.vel-row-pct', '.vel-row-delta']],
  ['item35: fleet uptime row and chart caption start', [
    '.fleet-uptime-row', '.ops-info .chart-caption']],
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

test('item35: deliberate physical remainders stay pinned, not silently swept', () => {
  // Item31 PR 2702 region families (settlement/wizard/complaint/
  // upstream), clip-pinned ticket/shop/group/suspense, numeric
  // roznamcha/roster/speed-rownum. Later ride, with pin updates.
  for (const sel of ['.shop-settlement-card p strong',
    '.billing-cycle-totals p strong', '.month-end-wizard-rows p strong',
    '.complaint-register-card p strong', '.upstream-sla-card p strong',
    '.ticket-card p strong', '.shop-scorecard-card p strong',
    '.group-billing-card p strong', '.suspense-card p strong',
    '.roznamcha-note-input', '.roster-pill-grid .roster-pill-total',
    '.speed-entry-rownum']) {
    assert.ok(bodies(sel).some((b) => /text-align:\s*right;/.test(b)), `${sel} untouched`);
  }
});
