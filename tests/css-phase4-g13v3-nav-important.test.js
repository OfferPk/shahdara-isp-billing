// CSS Phase 4 G13v3 — nav important audit: census 21 -> 11.
// Ten flags demoted by class-tripling; specificity now beats every
// rival those flags beat, values unchanged. The 11 remaining each
// beat a flagged rival or an inline style and stay load-bearing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

test('G13v3: nav important census is 11 after demotions', () => {
  assert.equal((css.match(/!important/g) || []).length, 11);
});

test('G13v3: desktop drawer transform demoted, tripled class beats RTL', () => {
  assert.match(css, /\.nav-drawer\.nav-drawer\.nav-drawer \{\s*display: flex;[\s\S]*?transform: none;/);
  assert.ok(!/transform: none !important/.test(css));
  // RTL rival still present at (0,2,0), later in the file.
  assert.match(css, /\[dir="rtl"\] \.nav-drawer,[\s\S]*?transform: translateX\(100%\);/);
});

test('G13v3: speed-dial tools light and dark demoted', () => {
  assert.match(css, /\.speed-dial-action-tools\.speed-dial-action-tools\.speed-dial-action-tools \{\s*background: var\(--ds-footer-good\);\s*border-color: var\(--color-brand-600\);\s*color: var\(--color-brand-600\);\s*font-weight: 700;\s*\}/);
  assert.match(css, /\[data-theme="dark"\] \.speed-dial-action-tools\.speed-dial-action-tools\.speed-dial-action-tools \{\s*background: var\(--ds-footer-good\);\s*border-color: var\(--green\);\s*color: var\(--green\);\s*\}/);
});

test('G13v3: enrollment button and pass/fail text demoted', () => {
  assert.match(css, /\.btn-complete-enrollment\.btn-complete-enrollment\.btn-complete-enrollment \{\s*background: var\(--green\);/);
  assert.match(css, /\.text-pass\.text-pass\.text-pass \{\s*color: var\(--ds-success\);/);
  assert.match(css, /\.text-fail\.text-fail\.text-fail \{\s*color: var\(--ds-danger\);/);
});

test('G13v3: remaining 11 flags stay, CRLF preserved', () => {
  const kept = [
    /\[hidden\],[\s\S]*?display: none !important;/,
    /body\.drawer-open \{\s*overflow: auto !important;/,
    /\.scroll-top-button:not\(\[hidden\]\) \{\s*min-height: var\(--control-40\) !important;/,
    /#mobileSpeedDial\.is-suppressed \{\s*display: none !important;/,
    /#fieldRouteModal \.route-modal-actions \{[^}]*flex-wrap: nowrap !important;/,
    // G13v9: header gained overflow-wrap anywhere in the clip close audit; flags unchanged.
    /#pendingActionsModal \.pending-actions-header \{\s*overflow-wrap: anywhere;\s*padding: var\(--space-2\) var\(--space-3\) !important;\s*align-items: center !important;/,
    /#pendingActionsModal \.btn-tool-secondary \{\s*min-height: var\(--control-34\) !important;/,
    /\.pending-card-receipt \.pending-card-actions button \{[^}]*min-height: var\(--control-38\) !important;/,
    /\.qc-success-banner h3:focus-visible \{\s*outline: none !important;/,
    /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/var\(--leading-1-3\) system-ui, sans-serif !important;/,
  ];
  for (const re of kept) assert.match(css, re);
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
