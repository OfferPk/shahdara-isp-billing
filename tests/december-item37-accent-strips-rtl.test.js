// December item37 — border-left accent strips pin-update ride
// (components). Parked PR 1689 (Field Work Orders modal) verified
// UNIQUE from the local copy and left open: its files are nav.css /
// index.html / nav.js (slot3 lane), so this lane derives the next
// components cluster instead, per item29/30/32/35 precedent.
// All 11 physical accent strips in components.css ride
// border-inline-start / border-inline-start-color: LTR identical,
// RTL the strip mirrors to the reading-start edge instead of
// staying on the far edge. Property-name only: same
// var(--border-width-4) token, same colours, no new token/hex/
// declaration, weight/ellipsis/overflow-wrap untouched.
// Pin grep first: g13w1-3 (3 strings), g13w6-3 (1 string) and
// g13cr-5 (1 regex) pinned border-left; updated in this patch.
// Accent census regexes in g13w1/g13w6 do not match
// border-inline-start, literal counts stay 0 and the
// var(--border-width-4) read count stays 9.
// Disjoint from item33/34/35/36 selectors and from pending PR
// 2702/2703 work-copy diffs (border-left lines byte-identical in
// both work copies, verified before deriving).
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
  ['item37: complaint chain + occupancy strips logical',
    ['.complaint-chain-banner', '.occupancy-risk-warning']],
  ['item37: complaint upchain strip + warn colour logical',
    ['.complaint-upchain-banner', '.complaint-upchain-banner-warn']],
  ['item37: root-cause + profile-polish warning strips logical',
    ['.root-cause-banner', '.profile-polish-warning']],
  ['item37: backup preaction strip + critical colour logical',
    ['.backup-preaction-banner', '.backup-preaction-banner.is-critical']],
  ['item37: shop scorecard warn + settlement aging strips logical',
    ['.shop-scorecard-card-warn', '.shop-settlement-card--aging-amber',
     '.shop-settlement-card--aging-red']],
];

for (const [name, selectors] of GROUPS) {
  test(name, () => {
    for (const sel of selectors) {
      const found = bodies(sel);
      assert.ok(found.length >= 1, `${sel} rule exists`);
      for (const body of found) {
        assert.doesNotMatch(body, /border-left/, `${sel} has no physical strip`);
      }
      assert.ok(found.some((b) => /border-inline-start(-color)?:/.test(b)),
        `${sel} rides border-inline-start`);
    }
  });
}

test('item37: census — physical strips zero, token reads unmoved', () => {
  assert.equal((bare.match(/border-left/g) || []).length, 0);
  assert.equal((bare.match(/border-inline-start:/g) || []).length, 9);
  assert.equal((bare.match(/border-inline-start-color:/g) || []).length, 3); // 2 here + smart-alert-card (item32)
  assert.equal((bare.match(/var\(--border-width-4\)/g) || []).length, 9);
  assert.equal((bare.match(/overflow-wrap: anywhere/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
});
