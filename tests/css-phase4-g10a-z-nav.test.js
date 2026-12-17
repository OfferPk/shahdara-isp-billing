// CSS Phase 4 G10a — z-token nav part (40-5 sheet raise, 40-7 save bar).
//
// G07 defined --z-nav/--z-sticky/--z-modal/--z-toast at 100/200/300/400
// with no consumers. The real fixed stack sits at 950-10000 (bottom
// nav 1050, toast 1090), so adopting the literal scale would have put
// sheets and toasts BELOW the bottom nav. Parent decision 2026-12-11:
// amend the token values to the real scale, then adoption is
// value-preserving except the intended action-sheet raise.
//
// 40-5: .mobile-action-sheet sat at 960 / backdrop 950, under the
// bottom nav (1050) — the nav overlapped the sheet's bottom edge and
// its last button. Backdrop now var(--z-modal) = 1060, sheet
// calc(var(--z-modal) + 10) = 1070 (month-sheet level), padding-bottom
// gains the safe-area inset. Profile sheet pair 1055/1054 (user
// decision 2026-12-07) and drawer 1200/1190 stay deliberate
// exceptions, still above the nav; toast 1090 stays above the sheet.
//
// 40-7: while #profileStickySaveBar is shown (z 1030), the speed dial
// (1040) and scroll-top button (800) yield the corner via the same
// body:has family that already hides the dial for sheets/dialogs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const tokens = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');
const nav = readFileSync(new URL('../nav.css', import.meta.url), 'utf8');

function block(css, selector) {
  const i = css.indexOf(selector + ' {');
  assert.notEqual(i, -1, `missing ${selector}`);
  return css.slice(i, css.indexOf('}', i));
}

test('G10a z tokens carry the real stack values', () => {
  assert.ok(tokens.includes('--z-nav: 1050;'));
  assert.ok(tokens.includes('--z-sticky: 200;'));
  assert.ok(tokens.includes('--z-modal: 1060;'));
  assert.ok(tokens.includes('--z-toast: 1090;'));
  // Order is the contract: nav < modal < toast.
  assert.ok(1050 < 1060 && 1060 + 10 < 1090);
});

test('G10a action sheet and backdrop sit above the bottom nav', () => {
  assert.ok(block(nav, '.mobile-action-sheet-backdrop')
    .includes('z-index: var(--z-modal);'));
  const sheet = block(nav, '.mobile-action-sheet');
  assert.ok(sheet.includes('z-index: calc(var(--z-modal) + 10);'));
  assert.ok(sheet.includes(
    'padding: var(--space-3) var(--space-4-5) max(var(--space-6), env(safe-area-inset-bottom));')); // G14g0: 18px rides --space-4-5
  assert.ok(!nav.includes('z-index: 950;'));
  assert.ok(!nav.includes('z-index: 960;'));
});

test('G10a deliberate exceptions stay above the nav', () => {
  // Profile sheet pair (user decision 2026-12-07), drawer pair.
  // G14e0 re-pin: same step, now ridden on --z-1055.
  assert.ok(block(nav, '#profileSectionSheet')
    .includes('z-index: var(--z-1055);'));
  assert.ok(block(nav, '#profileSectionSheetBackdrop')
    .includes('z-index: 1054;'));
  assert.ok(nav.includes('z-index: 1200;')); // G44d: no competing z-index, flag stripped
  assert.ok(nav.includes('z-index: 1190;')); // G44d: flag stripped, value kept
});

test('G10a save bar hides speed dial and scroll-top while shown', () => {
  assert.ok(nav.includes(
    'body:has(#profileStickySaveBar:not([hidden])) #mobileSpeedDial,'));
  const mirror = block(nav,
    'body:has(#profileStickySaveBar:not([hidden])) #scrollTopButton');
  assert.ok(mirror.includes('opacity: 0;'));
  assert.ok(mirror.includes('pointer-events: none;'));
});
