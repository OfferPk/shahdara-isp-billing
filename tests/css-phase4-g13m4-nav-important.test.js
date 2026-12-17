// CSS Phase 4 G13m4 — nav important audit. The 23 flagged
// declarations were re-audited one by one: two were duplicate
// hidden guards already covered selector-for-selector by the
// top-of-file guard and are removed; the remaining 21 each beat
// a flagged rival, an inline style, or a heavier later rule and
// stay load-bearing (reasons in the PR body).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const raw = fs.readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const css = raw.replace(/\/\*[\s\S]*?\*\//g, '');

test('G13m4: nav important census is the audited 11', () => {
  assert.equal((css.match(/!important/g) || []).length, 11) // G13v3: ten flags demoted by class-tripling, census 21 -> 11;
});

test('G13m4: duplicate hidden guards removed, top guard covers both', () => {
  // Each selector now appears exactly once, in the top guard.
  assert.equal((css.match(/\.speed-dial-menu\[hidden\]/g) || []).length, 1);
  assert.equal((css.match(/\.field-tools-dialog\[hidden\]/g) || []).length, 1);
  assert.match(css, /\[hidden\],[\s\S]*?\.speed-dial-menu\[hidden\],[\s\S]*?\.field-tools-dialog\[hidden\] \{\s*display: none !important;/);
});

test('G13m4: hidden elements still lose to nothing — guard kept flagged', () => {
  // The plain [hidden] arm plus the class arms keep the flag so
  // display:flex/grid component rules cannot resurrect them.
  assert.match(css, /\.offline-sync-banner\[hidden\],\s*\.field-tools-dialog\[hidden\] \{\s*display: none !important;/);
});

test('G13m4: load-bearing families keep their flags', () => {
  const kept = [
    // G13v3: tripled drawer class beats the later RTL transform, no flag.
    /\.nav-drawer\.nav-drawer\.nav-drawer \{\s*display: flex;[\s\S]*?transform: none;/,
    // Inline body overflow locks must keep losing on desktop.
    /body\.drawer-open \{\s*overflow: auto !important;/,
    // Flagged 44px floor defeaters.
    /\.scroll-top-button:not\(\[hidden\]\) \{\s*min-height: var\(--control-40\) !important;/,
    /#pendingActionsModal \.btn-tool-secondary \{\s*min-height: var\(--control-34\) !important;/,
    /\.pending-card-receipt \.pending-card-actions button \{[^}]*min-height: var\(--control-38\) !important;/,
    // G13v3: dark tools twin tripled (0,4,0), flags demoted.
    /\[data-theme="dark"\] \.speed-dial-action-tools\.speed-dial-action-tools\.speed-dial-action-tools \{\s*background: var\(--ds-footer-good\);\s*border-color: var\(--green\);\s*color: var\(--green\);/,
    // Global font-family flag would swap the toggle family.
    /#mobileMoreMenu #mobileActionSheetToggle \{[^}]*font: 600 var\(--text-tab\)\/var\(--leading-1-3\) system-ui, sans-serif !important;/,
  ];
  for (const re of kept) assert.match(css, re);
});

test('G13m4: CRLF line endings preserved', () => {
  assert.equal((raw.match(/\r\n/g) || []).length, 309);
});
