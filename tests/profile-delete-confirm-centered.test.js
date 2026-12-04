// Delete-confirm popup — CENTRED dialog, not a bottom sheet (user
// decision 2026-12-03). As a bottom sheet the confirm's Delete/Cancel
// buttons sat under the fixed bottom nav (nav z-index 1050 > sheet
// 960) and only 4px of each 44px button showed; a tap landed on the
// nav, not on Delete. The fix is scoped: a modifier class on
// #profileSectionSheet ONLY on the delete-confirm path; the four
// section sheets and the Quick Actions sheet stay bottom sheets.
//
// Measured (headless-Chromium harness, 0 pageerrors, adapted from the
// prep repro ~/workspace/.delete-confirm-popup-prep-scratch/repro.mjs;
// probe scripts + screenshots in
// ~/workspace/.delete-confirm-popup-impl-scratch/ — probe.mjs,
// probe-360.png, probe-320.png, probe-land-long2.png,
// probe-360x360-long.png). BEFORE (prep, base 35b17427): at 360px and
// 320px deleteVisibleFraction 0.09 (4px of 44px), elementFromPoint at
// the Delete centre returned a nav button. AFTER (this branch):
//   360x835: sheet y 253-582 (centred), buttons y 514-558,
//     deleteVisibleFraction 1, cancelVisibleFraction 1,
//     elementFromPoint at both centres returns the button itself,
//     sheet bottom 189px above the nav top.
//   320x700: sheet y 180.7-519.3 (centred), buttons y 451.3-495.3,
//     fractions 1/1, elementFromPoint returns the buttons,
//     sheet bottom 116.7px above the nav top.
//   640x360 landscape (28-char name, 2-line title): sheet y 36.5-323.5
//     (centred), buttons y 255.5-299.5, fractions 1/1,
//     elementFromPoint returns the buttons; the mobile nav is not
//     rendered at this width (0x0 rect), so nothing can cover them.
//   360x360 extreme short viewport (28-char name): sheet capped at
//     82vh = 295.2px, scrollHeight 338 > clientHeight 294 — it scrolls
//     internally; after scrolling to the bottom (scrollTop 44),
//     elementFromPoint returns the buttons and the fractions are 0.84
//     (the bottom 7px of each 44px button sits under the nav; the
//     button CENTRES are above the nav, so taps land on the buttons).
//     Reachable, honestly recorded — not claimed as fully visible.
//   One probe-harness flake on the first 640x360 attempt ("NO DELETE
//   BUTTONS", reload race in the harness); the identical re-run passed
//   and an independent diagnostic confirmed the list renders at
//   640x360 — not an app defect.
// Harness: source-level, like the neighbour pin tests — read app.js,
// styles.css and nav.css as text and assert on the shapes. The live
// geometry above is harness-measured and RECORDED here (the suite's
// own pattern — see polish17-qc-success-fit.test.js); node --test
// runs without a browser, so no unit test spawns Chromium.
// Synthetic data only — generic placeholder names, no real customer
// names (screenshot-privacy rule).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(dir, '..', name), 'utf8');
const app = read('app.js');
const styles = read('styles.css');
const navCss = read('nav.css');

// Slice a top-level function body out of app.js by name.
function functionSlice(signature, endMarker) {
  const start = app.indexOf(signature);
  assert.notEqual(start, -1, `${signature} must exist`);
  const end = endMarker ? app.indexOf(endMarker, start) : -1;
  return app.slice(start, end === -1 ? start + 3000 : end);
}

// The centred-variant CSS block out of styles.css.
function centredBlock(selector) {
  const start = styles.indexOf(selector);
  assert.notEqual(start, -1, `${selector} must exist in styles.css`);
  const end = styles.indexOf('}', start);
  assert.notEqual(end, -1, `${selector} must close`);
  return styles.slice(start, end + 1);
}

test('delete confirm: openProfileDeleteConfirmSheet adds the centred class before opening', () => {
  const fn = functionSlice(
    'function openProfileDeleteConfirmSheet(options, onChoice)',
    'function requestDeleteCustomer(customer)',
  );
  const addAt = fn.indexOf("sheet.classList.add('profile-delete-centered')");
  assert.ok(addAt >= 0, 'the delete-confirm open must add the centred class');
  // The call, with its semicolon — the why-comment above the add mentions
  // showProfileSectionSheet() without one, so a bare search would match
  // the comment first.
  const showAt = fn.indexOf('showProfileSectionSheet();');
  assert.ok(showAt > addAt, 'the class must be added BEFORE showProfileSectionSheet() is called, so the open transition runs from the centred closed state');
  // TRAP: the toggle must NOT live inside requestDeleteCustomer — the
  // polish10/polish24/customer-cards-compact tests assert on that
  // routine's source slice, and the toggle belongs in the sheet
  // functions, not the routine.
  const routine = functionSlice('function requestDeleteCustomer(customer)', 'function requestDeleteCustomerFromCard');
  assert.ok(!routine.includes('profile-delete-centered'), 'requestDeleteCustomer must not mention the centred class');
});

test('delete confirm: openProfileSectionSheet does NOT add the centred class (no-leak pin)', () => {
  const fn = functionSlice('function openProfileSectionSheet(key)', '// Polish #28 Phase A');
  assert.ok(!fn.includes("classList.add('profile-delete-centered')"), 'the section-sheet open must never add the centred class — section sheets stay bottom sheets');
  // Belt-and-braces removal: the class is only ever added by the delete
  // path and the close path removes it, but a second removal site makes
  // a leak impossible by construction.
  assert.ok(fn.includes("sheet.classList.remove('profile-delete-centered')"), 'the section-sheet open must remove the centred class');
});

test('delete confirm: closeProfileSectionSheet removes the centred class (no-leak pin)', () => {
  const fn = functionSlice(
    'function closeProfileSectionSheet()',
    'function openProfileDeleteConfirmSheet(options, onChoice)',
  );
  assert.ok(fn.includes("sheet.classList.remove('is-open')"), 'the close path must still remove is-open');
  assert.ok(fn.includes("sheet.classList.remove('profile-delete-centered')"), 'the single close path must remove the centred class, so it can never leak into a later section-sheet open');
});

test('delete confirm: the centred CSS rules exist in styles.css (top 50%, translateY(-50%), 20px radius, handle hidden)', () => {
  // The centred variant lives in styles.css next to the profile-sheet
  // rules — never in nav.css (nav.css owns the shared sheet).
  assert.ok(!navCss.includes('profile-delete-centered'), 'the centred variant must not live in nav.css');
  const base = centredBlock('.mobile-action-sheet.profile-delete-centered {');
  assert.ok(base.includes('top: 50%'), 'the centred variant must sit at top: 50%');
  assert.ok(base.includes('bottom: auto'), 'the centred variant must un-anchor from the bottom');
  assert.ok(base.includes('transform: translateY(calc(-50% + 24px))'), 'the closed centred state must start 24px below centre for the slide-up');
  assert.ok(base.includes('opacity: 0'), 'the closed centred state must start transparent');
  assert.ok(base.includes('border-radius: 20px'), 'a floating card needs its bottom corners rounded too (the base is 20px 20px 0 0)');
  const open = centredBlock('.mobile-action-sheet.profile-delete-centered.is-open {');
  assert.ok(open.includes('transform: translateY(-50%)'), 'the open centred state must centre on translateY(-50%)');
  assert.ok(open.includes('opacity: 1'), 'the open centred state must be opaque');
  const handle = centredBlock('.mobile-action-sheet.profile-delete-centered .sheet-handle {');
  assert.ok(handle.includes('display: none'), 'a centred dialog has no drag-down affordance — the handle must be hidden (the close button, backdrop tap and Escape still close it)');
  // The shared sheet itself is untouched: section sheets and Quick
  // Actions still anchor to the bottom.
  const shared = navCss.slice(navCss.indexOf('.mobile-action-sheet {'), navCss.indexOf('}', navCss.indexOf('.mobile-action-sheet {')) + 1);
  assert.ok(shared.includes('bottom: 0'), 'the shared .mobile-action-sheet must still anchor to bottom: 0');
});

test('delete confirm: geometry probe — the centred sheet clears the nav band and scrolls internally when capped (harness-measured, recorded above)', () => {
  // The geometry that makes the recorded measurements true:
  // vertical centring only (horizontal centring is already free via
  // left: 0 / right: 0 / margin: auto on the base sheet), and the
  // inherited 82vh cap + overflow-y: auto, so a sheet taller than the
  // viewport scrolls internally instead of pushing its buttons under
  // the nav.
  const base = centredBlock('.mobile-action-sheet.profile-delete-centered {');
  assert.ok(base.includes('top: 50%'), 'centring needs top: 50%');
  const open = centredBlock('.mobile-action-sheet.profile-delete-centered.is-open {');
  assert.ok(open.includes('transform: translateY(-50%)'), 'centring needs translateY(-50%) on the open state');
  const shared = navCss.slice(navCss.indexOf('.mobile-action-sheet {'), navCss.indexOf('}', navCss.indexOf('.mobile-action-sheet {')) + 1);
  assert.ok(shared.includes('max-height: 82vh'), 'the sheet must keep the inherited 82vh cap so a short viewport scrolls it internally');
  assert.ok(shared.includes('overflow-y: auto'), 'the sheet must keep overflow-y: auto so its buttons stay reachable when capped');
  // Recorded probe outcome (see the file header for the full numbers):
  // 360px + 320px fractions 1/1 with elementFromPoint returning the
  // buttons; 640x360 landscape fractions 1/1; 360x360 after scrolling
  // to the bottom the buttons are reachable (elementFromPoint returns
  // them) at 0.84 visible — honestly recorded, not claimed as 1.
});
