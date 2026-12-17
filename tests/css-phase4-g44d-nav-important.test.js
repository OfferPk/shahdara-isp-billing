// CSS Phase 4 G44d — nav important tail: 53 redundant flags
// stripped with cascade proof (specificity/order already wins, or
// a global important rule in styles.css supplies the same value).
// The 21 remaining flags are load-bearing and pinned below.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const nav = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const styles = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

test('G44d: nav important census fenced at the load-bearing set', () => {
  const count = (nav.match(/!important/g) || []).length;
  // G43j: +2 flags on the speed-dial tools dark twin (base rule is
  // flagged, so the twin must be too).
  // G13m4: -2 duplicate hidden guards (speed-dial-menu and
  // field-tools-dialog) already covered by the top-of-file guard.
  assert.equal(count, 11, `nav.css important declarations ${count}`);
});

test('G44d: reduced-motion and focus flags ride the global kills', () => {
  // styles.css global reduced-motion kill and focus baseline carry
  // the same values with the flag, so nav copies need none.
  assert.match(styles, /\*, \*::before, \*::after \{[^}]*transition: none !important;[^}]*animation: none !important;/);
  assert.match(styles, /:focus-visible \{\s*outline: 3px solid var\(--green\) !important;/);
  assert.ok(!/transition: none !important/.test(nav));
  assert.ok(!/animation: none !important/.test(nav));
  assert.match(nav, /\.view-nav-button:focus-visible,[\s\S]*?outline: var\(--border-width-3\) solid var\(--green\);/); // G14i3: 3px rides the border token
});

test('G44d: desktop sidebar and drawer flags stripped, values kept', () => {
  assert.match(nav, /\.nav-drawer \.drawer-theme-toggle \{\s*display: none;/);
  assert.match(nav, /margin-inline-start: 250px;/);
  assert.match(nav, /margin-inline-start: 72px;/);
  assert.match(nav, /\.nav-drawer:not\(\.is-open\) \{\s*display: none;/);
  assert.match(nav, /\.nav-drawer\.is-open \{\s*display: flex;[\s\S]*?z-index: 1200;/);
  assert.match(nav, /\.sidebar-rail-toggle \{\s*display: none;/);
});

test('G44d: double-id rules win by specificity without flags', () => {
  assert.match(nav, /#pendingActionsModal #closePendingActionsModalBtn \{[^}]*width: var\(--control-34\);[^}]*min-height: var\(--control-34\);/);
  assert.ok(!/#closePendingActionsModalBtn \{[^}]*!important/.test(nav));
  assert.match(nav, /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*display: flex;[^}]*width: 100%;/);
  // The font shorthand keeps its flag: the global font-family
  // important rule would otherwise swap the family.
  assert.match(nav, /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/var\(--leading-1-3\) system-ui, sans-serif !important;/); // G13l3: 13px rides --text-tab, same value; G33e: dead DM Sans name dropped, system-ui behaviour kept; G13n9: 1.3 leading rides --leading-1-3
});

test('G44d: load-bearing flags kept', () => {
  const kept = [
    /\[hidden\],[\s\S]*?display: none !important;/,
    /\.scroll-top-button:not\(\[hidden\]\) \{\s*min-height: var\(--control-40\) !important;/,
    /\.speed-dial-action-tools\.speed-dial-action-tools\.speed-dial-action-tools \{[^}]*background: var\(--ds-footer-good\);/,
    /\.btn-complete-enrollment\.btn-complete-enrollment\.btn-complete-enrollment \{\s*background: var\(--green\);/,
    /#fieldRouteModal \.route-modal-actions \{[^}]*flex-wrap: nowrap !important;/,
    /\.text-pass\.text-pass\.text-pass \{\s*color: var\(--ds-success\);/,
    /#pendingActionsModal \.pending-actions-header \{[^}]*padding: var\(--space-2\) var\(--space-3\) !important;/,
    /#pendingActionsModal \.btn-tool-secondary \{\s*min-height: var\(--control-34\) !important;/,
    /\.pending-card-receipt \.pending-card-actions button \{[^}]*min-height: var\(--control-38\) !important;/,
    /\.qc-success-banner h3:focus-visible \{\s*outline: none !important;/,
    /\.nav-drawer\.nav-drawer\.nav-drawer \{\s*display: flex;[\s\S]*?transform: none;/,
    /body\.drawer-open \{\s*overflow: auto !important;/,
  ];
  for (const re of kept) assert.match(nav, re);
});
