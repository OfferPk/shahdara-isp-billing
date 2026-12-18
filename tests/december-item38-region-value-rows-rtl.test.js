// December item38 — item31-region value rows logical end
// (components). Parked PR 1693 (Save Payment spinner + double-tap
// lock) verified from the local copy and left open, no supersede
// claim: the double-tap half already shipped as
// double-tap-save-guard.js (Plan 437, wired in app.js /
// nav-quick-collect.js), but the spinner overlay half is still
// UNIQUE — no save-payment-overlay.js, no showSaveOverlay /
// save-overlay code or test in the local copy. Its files are
// index.html / app.js / modal JS (collision-heavy), so this lane
// derives the next components cluster instead, per item29/30/32/
// 35/37 precedent; 1693 re-derives at its queue turn.
// The five value-strong rows item33/35/36 pinned as remainders
// (settlement / billing-cycle / month-end wizard / complaint
// register / upstream SLA) ride text-align:end: LTR identical,
// RTL the value sits at the reading end. Keyword only: same
// tokens, no new token/hex/declaration, weight untouched.
// Narrow (<=480px) counterparts are NOT touched here: pending
// PR 2702 already converts those five left->start in its work
// copy (verified line by line), so converting them again would
// duplicate 2702 — the item35 lesson. The five main-rule lines
// are byte-identical in both pending work copies (2702 slot5g,
// 2703 slot5h), so this patch is disjoint from both.
// Pin grep first (full tests/ in slot5h copy): g13c/g13k4 list
// these selectors for overflow-wrap only, g35d reads billing
// font-size/weight only, styles-lane census tests (g13w8/x7/y4/
// z3/z7, g14c5) read styles.css, nav census g14c6 reads nav.css
// — no components text-align census pin moves. Only the
// item33/35/36 remainder lists pinned these rows physical;
// updated in this patch.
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
  ['item38: shop settlement value end', '.shop-settlement-card p strong'],
  ['item38: billing cycle totals value end', '.billing-cycle-totals p strong'],
  ['item38: month-end wizard rows value end', '.month-end-wizard-rows p strong'],
  ['item38: complaint register value end', '.complaint-register-card p strong'],
  ['item38: upstream SLA value end', '.upstream-sla-card p strong'],
];

for (const [name, sel] of GROUPS) {
  test(name, () => {
    const found = bodies(sel);
    assert.ok(found.length >= 1, `${sel} rule exists`);
    // First body in document order is the main rule; the narrow
    // counterpart belongs to pending PR 2702 (left->start there).
    assert.match(found[0], /text-align:\s*end;/, `${sel} main rule rides end`);
    assert.doesNotMatch(found[0], /text-align:\s*(left|right);/,
      `${sel} main rule has no physical align`);
  });
}

test('item38: census — numeric remainders only, wrap counts unmoved', () => {
  // Bare right = roznamcha note input + roster pill total +
  // speed rownum (deliberate numeric remainders).
  assert.equal((bare.match(/text-align: right/g) || []).length, 3);
  assert.equal((bare.match(/text-align: end/g) || []).length, 42);
  assert.equal((bare.match(/overflow-wrap: anywhere/g) || []).length, 818);
  assert.equal((bare.match(/text-overflow:\s*ellipsis;/g) || []).length, 5);
  assert.equal((bare.match(/border-left/g) || []).length, 0);
});
