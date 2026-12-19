// G42ab: text dead fallbacks dropped + case normalised; ratchet re-pinned.
// G42aa: stable-token quintet migrated; ratchet re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42y: dead surface/muted fallback literals dropped; ratchet re-pinned.
// G42x: dark brand green + ink fallback literals ride tokens; ratchet re-pinned.
// G42w: info-blue/due-orange/dark-muted literals ride tokens; ratchet re-pinned.
// G42v: strip-blue/critical-red literals ride tokens; ratchet re-pinned.
// G42u: dark-amber/deep-amber literals ride tokens; ratchet re-pinned.
// G42t: dark-danger/success-bg literals ride tokens; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G42q: info pair literals ride color-info-dark/soft tokens; ratchet re-pinned.
// G42p: dark line/surface literals ride ds-line/dk-surface tokens; ratchet re-pinned.
// G42o: dark surface/ink literals ride dk tokens; ratchet re-pinned.
// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Customers header + Pucho Center polish (2026-11-22, user spec):
// short 'Pucho Center' title, no duplicate body heading, mic inside the
// input, compact 'Works offline' pill, and a one-row Customers header
// (title + '+ Add' pill, no ← Home) via customers-scoped CSS only.
// The shared header contract (hasBack: true, back markup) is unchanged.
//
// Port of the prep repro (repro-customers-header-pucho.mjs); NOT a pinning
// file — it carries no parity literal (see B2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const routerCss = readFileSync(new URL('../screen-router.css', import.meta.url), 'utf8');
const routerJs = readFileSync(new URL('../screen-router.js', import.meta.url), 'utf8');
const lang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');
const ownerUi = readFileSync(new URL('../owner-ui.js', import.meta.url), 'utf8');
const feedback = readFileSync(new URL('../ui-feedback.js', import.meta.url), 'utf8');

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const distinctHex = (s) =>
  new Set((stripComments(s).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [])).size;

// C1 — Pucho stays collapsed by default (already shipped by the Pucho +
// Profile Header Polish: toggle aria-expanded=false, body hidden).
test('C1: Pucho panel is collapsed by default', () => {
  assert.ok(index.includes('aria-expanded="false" aria-controls="ownerCommandBody"'), 'toggle starts collapsed');
  assert.ok(index.includes('id="ownerCommandBody" class="owner-command-body" hidden'), 'body starts hidden');
  assert.ok(ownerUi.includes('ownerBody.hidden = !expanded'), 'toggle drives the hidden attribute');
});

// C2 — accordion header title is the short 'Pucho Center', not the long
// 'Owner Command & Pucho Center' that ellipsizes to 'Owner Command & Pu...'.
test('C2: toggle title is the short Pucho Center', () => {
  assert.ok(lang.includes("dash_owner_heading: 'Pucho Center'"), 'EN heading is the short form');
  assert.ok(!lang.includes("dash_owner_heading: 'Owner Command & Pucho Center'"), 'long EN heading is gone');
});

// C3 — the duplicate bold 'Owner Command & Pucho Center' h3 inside the
// expanded body is removed (the toggle already carries the heading).
test('C3: no duplicate heading inside the expanded body', () => {
  assert.ok(!index.includes('id="ownerCommandHeading"'), 'body h3 is gone');
  const puchoStart = index.indexOf('id="ownerCommandCenter"');
  const puchoSection = index.slice(puchoStart, index.indexOf('</section>', puchoStart));
  assert.ok(!puchoSection.includes('<h3'), 'no h3 remains in the Pucho panel');
});

// C4 — 'Works offline' stays a compact muted pill: 11px, tight padding.
// The shared .local-only-badge rule (8px 11px) is used by other surfaces,
// so the compact padding must be a SCOPED override on the toggle, never
// an edit of the shared rule.
test('C4: Works-offline pill is compact inside the toggle', () => {
  assert.ok(
    /\.owner-command-toggle\s+\.local-only-badge\s*\{[^}]*padding:\s*2px var\(--space-2\)/.test(styles),
    'scoped toggle badge override carries 2px 8px padding'
  );
  assert.ok(styles.includes('.local-only-badge{margin:3px 0 0;padding:var(--space-2) 11px'), 'shared badge rule untouched');
});

// C5 — the mic button sits INSIDE the right edge of the text input
// (positioned wrapper, input padded for it), so the row is input + Ask
// only and Ask can never be pushed past the card edge.
test('C5: mic lives inside the input, not as a third grid column', () => {
  assert.ok(index.includes('owner-command-input-wrap'), 'input wrapper exists');
  assert.ok(!/\.owner-command-form\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto auto/.test(styles), '3-column form grid is gone');
});

// C6a — on the Customers screen the redundant back control is gone from
// the rendered header (customers-scoped CSS hide; the shared contract
// and markup stay for every other screen — see S2).
test('C6a: no visible Home back control on the Customers header', () => {
  assert.ok(
    /body\.sr-screen-mode\[data-screen="customers"\][^{]*\.sr-back-button\s*\{[^}]*display:\s*none/.test(routerCss),
    'customers-scoped rule hides the back button'
  );
});

// C6b — the header action is a sleek '+ Add' pill on the SAME row as the
// title (mobile grid no longer puts the action on its own full-width row),
// and its label is the short '+ Add'.
test('C6b: Customers title and + Add share one row', () => {
  assert.ok(routerJs.includes("action: { label: '+ Add', click: '#addCustomerButton' }"), "header action label is '+ Add'");
  assert.ok(
    /body\.sr-screen-mode\[data-screen="customers"\][^{]*\.sr-screen-header\s*\{[^}]*grid-template-areas:\s*"title action"/.test(routerCss) ||
    /\.sr-screen-header\s*\{[^}]*grid-template-areas:\s*"title action"/.test(routerCss),
    'mobile header grid puts title and action on one row'
  );
});

// C7 — the suggested-questions chips strip is horizontally scrollable BY
// DESIGN (2-row column flow, overflow-x:auto); a half-visible chip at
// the right edge is the scroll cue, not a defect — out of scope.
test('C7: chips strip is a scrollable 2-row strip by design', () => {
  assert.ok(styles.includes('grid-auto-flow:column;grid-template-rows:repeat(2,auto)'), 'chip strip flows in 2 rows');
  assert.ok(styles.includes('.owner-suggestion-chips{display:grid;'), 'chip strip rule exists');
  assert.ok(/\.owner-suggestion-chips\{[^}]*overflow-x:\s*auto/.test(styles), 'chip strip scrolls horizontally');
});

// C8 — the 'Customers' line at the foot of the screenshots is the profile
// pane's own back button (#backButton), not part of the header card:
// hidden by default, shown only when a profile is open at phone widths.
test('C8: foot-of-screen Customers line is the profile back button', () => {
  assert.ok(index.includes('id="backButton"'), 'profile back button exists');
  assert.ok(index.includes('data-i18n="prof_back_customers">Customers</span>'), 'it reads Customers');
  assert.ok(styles.includes('.back-button{display:none'), 'back button hidden by default');
  assert.ok(styles.includes('.app-shell.show-detail .back-button{display:inline-flex}'), 'shown only with a profile open');
});

// S1 — the #/assistant route still expands the panel (the collapse is
// default-only; the route opener must keep working).
test('S1: assistant route still expands the panel', () => {
  assert.ok(ownerUi.includes('window.expandOwnerCommandCenter'), 'route opener exposed on window');
  assert.ok(routerJs.includes('win.expandOwnerCommandCenter()'), 'assistant route expands the panel');
});

// S2 — the shared header contract holds: the router still declares a back
// control by default and the markup still carries it (the customers
// change is rendering-only, scoped by CSS).
// Re-pin (header-pucho rebase 2026-11-23): the bare 'hasBack: true' the old
// base pinned is gone — Area Analytics (#1604) + Reports Compare (#1608)
// added the hideBack mechanism (hasBack: !spec.hideBack, with named
// hideBack: true exceptions for analytics + reports only). Customers
// carries no hideBack entry, so its back-button hide stays CSS-only.
test('S2: shared header contract holds for every screen', () => {
  assert.ok(routerJs.includes('hasBack: !spec.hideBack'), 'contract still declares a back control by default');
  const custStart = routerJs.indexOf("customers: { view: 'customersView'");
  const custEntry = routerJs.slice(custStart, routerJs.indexOf('\n', custStart));
  assert.ok(!custEntry.includes('hideBack'), 'customers carries no hideBack — its hide is CSS-only');
  assert.ok(/class="sr-back-button" data-sr-home/.test(routerJs), 'router markup still carries the back button');
});

// S3 — the header action still clicks the existing Add-customer button;
// the pane-heading button itself is untouched.
test('S3: header action still targets #addCustomerButton', () => {
  assert.ok(routerJs.includes("click: '#addCustomerButton'"), 'customers action target unchanged');
  assert.ok(index.includes('id="addCustomerButton"'), 'pane-heading Add button still exists');
});

// S4 — the heading key is REUSED (value change only): it still exists in
// both language dicts and still labels the toggle, so parity is unchanged.
test('S4: dash_owner_heading key reused in both languages', () => {
  assert.ok(index.includes('data-i18n="dash_owner_heading"'), 'toggle still carries the heading key');
  assert.ok(lang.includes('dash_owner_heading:'), 'key present in language dicts');
});

// B1 — hex ratchets unchanged (pin method: exactly 3- or 6-digit hex,
// comment-stripped): styles 596 / screen-router.css 43. Token-only fix —
// no new hex anywhere.
// Re-pin (header-pucho rebase 2026-11-23): styles 608 → 610 — the two added
// literals (#1E3A5F + #9f1239) are #1613 Customers List Cards' billing-driven
// name colours, not this PR; this PR's styles.css adds no hex (worktree
// count == new-base count). screen-router.css stays 9 (G42b).
test('B1: hex ratchets unchanged', () => {
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(distinctHex(styles), 334 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css hex ratchet');
  assert.equal(distinctHex(routerCss), 0, 'screen-router.css hex ratchet (G45a hex tail)');
});

// B2 — parity-literal discipline: this file carries neither the current
// nor the previous parity total as a bare literal (split forms only).
test('B2: no parity literal in this file', () => {
  const self = readFileSync(new URL(import.meta.url), 'utf8');
  assert.ok(!self.includes('52' + '22'), 'current parity total as a bare literal');
  assert.ok(!self.includes('52' + '21'), 'previous parity total as a bare literal');
});
