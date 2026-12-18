// December item39 — last main-rule text-align:left cluster rides
// start (components). Parked item39 is PR 1701 (HD receipt): the
// slot6 queue record lists it among receipt work already merged
// after 6 Dec (sender name, footer/polish, RTL colon followed),
// and the local copy carries the receipt image stack
// (png-receipt.js, receipt-share-draft.js, receipt-preview.js),
// so no parked file is re-derived or closed here; this lane
// derives the next components cluster instead, per item29/30/32/
// 35/37/38 precedent.
// Five fixes, keyword/property-name only, no new token/hex/
// declaration, weight untouched: dms stat value, complaint/ticket
// root-cause body+fix, field-mode customer button, field-mode
// nearby row, roster pill label (align + its 10px gap margin).
// LTR identical; Urdu RTL each label sits at the reading start
// beside its marker instead of the far physical-left edge.
// Family overlap check first (item35/38 lesson): the whole
// remaining left family was verified against both pending work
// copies — ds-table th and the five narrow value rows are
// already left->start in pending PR 2702 (slot5g), so they are
// NOT touched here (duplicate); the six declarations below are
// byte-identical in slot5g (2702) and slot5h (2703), disjoint
// from both, and item33-38 patches touch none of them (item37
// only as context lines around root-cause-banner).
// Pin grep first (full tests/ in slot5h copy): roster label
// physical pins in polish27 + status-summary (2 asserts each)
// updated in this patch; clip lists (g13c/g13h8/g13ed/g13u4/
// g13bn) read overflow-wrap only, customers-stat-cards-tint
// reads label min-width/overflow/ellipsis only, styles/nav
// census tests read their own sheets — no components census
// pin moves. Signal/register margin-left pins (g13k7/g22e) were
// remainders then; the post-December physical-tail ride closed
// them (margin-left 5 -> 0), census below re-pinned there.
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
  ['item39: dms stat value start', '#dmsMethodRows .ds-stat-box__value'],
  ['item39: root-cause body/fix start',
    '.complaint-register-card .root-cause-body, .complaint-register-card .root-cause-fix, .ticket-card .root-cause-body, .ticket-card .root-cause-fix'],
  ['item39: field-mode customer button start', '.field-mode-customer-btn'],
  ['item39: field-mode nearby row start', '.field-mode-nearby-row'],
  ['item39: roster pill label start', '.roster-pill-grid .roster-pill-label'],
];

for (const [name, sel] of GROUPS) {
  test(name, () => {
    const found = bodies(sel);
    assert.ok(found.length >= 1, `${sel} rule exists`);
    assert.match(found[0], /text-align:\s*start;/, `${sel} rides start`);
    assert.doesNotMatch(found[0], /text-align:\s*(left|right);/,
      `${sel} has no physical align`);
  });
}

test('item39: roster label gap margin logical', () => {
  const found = bodies('.roster-pill-grid .roster-pill-label');
  assert.match(found[0], /margin-inline-start:\s*var\(--space-2-5\);/);
  assert.doesNotMatch(found[0], /margin-left:/);
});

test('item39: census — physical left is zero after item31 merged', () => {
  // Bare left 0: ds-table th + five narrow value rows rode start
  // in item31 (merged b7c11bae); this slice closes the rest.
  // Right 3 = deliberate numeric remainders
  // (roznamcha note, roster total, speed rownum).
  assert.equal((bare.match(/text-align: left/g) || []).length, 0);
  assert.equal((bare.match(/text-align: start/g) || []).length, 46);
  assert.equal((bare.match(/text-align: right/g) || []).length, 3);
  assert.equal((bare.match(/text-align: end/g) || []).length, 42);
  assert.equal((bare.match(/margin-left:/g) || []).length, 0);
  assert.equal((bare.match(/overflow-wrap: anywhere/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/border-left/g) || []).length, 0);
});
