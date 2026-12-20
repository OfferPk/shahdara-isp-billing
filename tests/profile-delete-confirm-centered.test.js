// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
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
// Delete-modal POLISH (user decision 2026-12-05, 6 items) — measured
// by the repro harness in ~/workspace/.delete-modal-polish-6-impl-scratch/
// (probe.mjs, probe-360.png / probe-360x360.png / probe-320.png,
// 0 page errors on all three runs):
//   360x835: sheet x 16-344 (16px gutters), y 251.7-583.3, z 10000;
//     backdrop z 9999, elementFromPoint at a nav button returns the
//     BACKDROP; sheet margin resolves to 0px 16px, padding 20px,
//     shadow 0 20px 45px rgba(15,23,42,0.25); badge 44×44 #fef2f2 /
//     #dc2626 / 1px #fecaca, Trash2 SVG, disabled + aria-hidden,
//     opacity 1; warning box 288px, undo line semibold #7f1d1d below
//     it; heading contains <bdi>; button order Cancel-then-Delete
//     (Cancel 146px #f1f5f9/#334155, Delete 132px #dc2626 + 🗑️);
//     Delete :active transform matrix(0.97, ...) — it RENDERS.
//     Fractions 1/1. After Cancel: ✕ restored, enabled, no SVG,
//     backdrop + sheet classes removed.
//   360x360 extreme short viewport: sheet capped at 82vh = 295.2px,
//     scrollHeight 331.6 > clientHeight 295.2 — it scrolls internally;
//     after scrolling to the bottom (scrollTop 37) the fractions are
//     1/1 (better than the #1645 baseline 0.84 — the polish content is
//     shorter than the old two-paragraph sheet). Buttons reachable.
//   320x700: sheet x 16-304, fractions 1/1, :active 0.97, restore OK.
//   Known inherited quirk (NOT a regression): the two action buttons
//   are uneven despite both flex: 1 — Delete 132 vs Cancel 146 at
//   360px (Δ14, same Δ14 as the #1645 base 150 vs 164); their content
//   widths are equal (120px each — Delete carries the UA 1px 6px
//   padding, Cancel the .secondary-button 0 13px). The spec does not
//   ask for equal widths; recorded, not fixed.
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
  assert.ok(handle.includes('display: none'), 'a centred dialog has no drag-down affordance — the handle must be hidden (Cancel, backdrop tap and Escape still close it; the top-right badge is decorative)');
  // The shared sheet itself is untouched: section sheets and Quick
  // Actions still anchor to the bottom.
  const shared = navCss.slice(navCss.indexOf('.mobile-action-sheet {'), navCss.indexOf('}', navCss.indexOf('.mobile-action-sheet {')) + 1);
  assert.ok(shared.includes('bottom: 0'), 'the shared .mobile-action-sheet must still anchor to bottom: 0');
});

test('delete confirm: geometry probe — the centred sheet clears the nav band and scrolls internally when capped (harness-measured, recorded above)', () => {
  // The geometry that makes the recorded measurements true:
  // vertical centring (top: 50% + translateY(-50%)) AND horizontal
  // centring (the centred block sets width + margin: 0 auto — the base
  // sheet's computed margin is 0px, so centring is NOT free), and the
  // inherited 82vh cap + overflow-y: auto, so a sheet taller than the
  // viewport scrolls internally instead of pushing its buttons under
  // the nav.
  const base = centredBlock('.mobile-action-sheet.profile-delete-centered {');
  assert.ok(base.includes('top: 50%'), 'centring needs top: 50%');
  assert.ok(base.includes('width: calc(100% - 32px)'), 'horizontal centring needs the definite width');
  assert.ok(base.includes('margin: 0 auto'), 'horizontal centring needs margin: 0 auto');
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

// Delete-confirm polish (user decision 2026-12-05, 6 items) —
// measured by the repro harness in
// ~/workspace/.delete-modal-polish-6-impl-scratch/ (probe.mjs,
// 360×835 + 360×360 + 320px, 0 page errors; numbers recorded in the
// file header after the probe run). Source-level pins below, same
// pattern as the centred tests above.

test('delete confirm polish: the backdrop gets the centred class on the delete path and loses it on every close path', () => {
  const open = functionSlice(
    'function openProfileDeleteConfirmSheet(options, onChoice)',
    'function requestDeleteCustomer(customer)',
  );
  const sheetAddAt = open.indexOf("sheet.classList.add('profile-delete-centered')");
  const backdropAddAt = open.indexOf("backdrop.classList.add('profile-delete-centered')");
  assert.ok(sheetAddAt >= 0, 'the delete-confirm open must add the centred class to the sheet');
  assert.ok(backdropAddAt >= 0, 'the delete-confirm open must add the centred class to the BACKDROP too (it must cover the nav)');
  const showAt = open.indexOf('showProfileSectionSheet();');
  assert.ok(showAt > backdropAddAt && backdropAddAt > sheetAddAt, 'both classes must be added before showProfileSectionSheet(), so the open transition runs from the centred state');
  // No-leak: the single close path removes it, and the section-sheet
  // open removes it too (belt-and-braces, like the sheet class).
  const close = functionSlice(
    'function closeProfileSectionSheet()',
    'function openProfileDeleteConfirmSheet(options, onChoice)',
  );
  assert.ok(close.includes("backdrop.classList.remove('profile-delete-centered')"), 'the close path must remove the centred class from the backdrop');
  const section = functionSlice('function openProfileSectionSheet(key)', '// Polish #28 Phase A');
  assert.ok(section.includes("backdrop.classList.remove('profile-delete-centered')"), 'the section-sheet open must remove the centred class from the backdrop');
  // TRAP (same as the sheet class): the toggle must NOT live inside
  // requestDeleteCustomer — polish10/polish24 assert on that routine's
  // source slice.
  const routine = functionSlice('function requestDeleteCustomer(customer)', 'function requestDeleteCustomerFromCard');
  assert.ok(!routine.includes('profile-delete-centered'), 'requestDeleteCustomer must not mention the centred class');
});

test('delete confirm polish: backdrop 9999 + sheet 10000, both delete-scoped in styles.css', () => {
  // The sheet rise to 10000 is NOT optional: with the backdrop at 9999
  // and the sheet at 960, the sheet falls UNDER its own backdrop —
  // dimmed and unclickable.
  assert.ok(!navCss.includes('profile-delete-centered'), 'the centred variant must not live in nav.css');
  const backdrop = centredBlock('.mobile-action-sheet-backdrop.profile-delete-centered {');
  assert.ok(backdrop.includes('z-index: 9999'), 'the delete backdrop must sit at 9999 (above the nav at 1050)');
  const sheet = centredBlock('.mobile-action-sheet.profile-delete-centered {');
  assert.ok(sheet.includes('z-index: 10000'), 'the delete sheet must rise to 10000 (above its own backdrop)');
});

test('delete confirm polish: breathing room — width, max-width, margin, padding, shadow', () => {
  const sheet = centredBlock('.mobile-action-sheet.profile-delete-centered {');
  assert.ok(sheet.includes('width: calc(100% - 32px)'), 'the sheet must leave 16px gutters each side');
  assert.ok(sheet.includes('max-width: 380px'), 'the sheet caps at 380px');
  assert.ok(sheet.includes('margin: 0 auto'), 'auto margins centre the definite width (the base sheet has margin: 0 — centring is NOT free)');
  assert.ok(sheet.includes('padding: var(--space-5)'), 'the sheet pads 20px');
  assert.ok(sheet.includes('box-shadow: 0 20px 45px rgba(15, 23, 42, 0.25)'), 'the sheet carries the soft elevation shadow');
  assert.ok(sheet.includes('border-radius: 20px'), 'the 20px radius stays');
});

test('delete confirm polish: the top-right ✕ becomes a decorative soft-red trash badge', () => {
  // Static markup is a 16px SVG X now (Connection & Installation strip,
  // user decision 2026-12-07 — supersedes the 44px neutral ✕ close of
  // 2026-12-05) — the trash-badge swap is still runtime-only, on the
  // delete path.
  const index = read('index.html');
  assert.ok(index.includes('id="profileSectionSheetClose"'), 'the sheet close button exists in the static markup');
  assert.ok(index.includes('id="profileSectionSheetClose" class="sheet-close-btn" type="button" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>'), 'the static close button shows the SVG X');
  // Global close-button sweep (2026-12-06): the month-picker sheet's ↩
  // is superseded by the unified SVG X (it shares the class, not the id).
  const monthMatch = index.match(/<button id="newCustomersMonthSheetClose"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(monthMatch, 'the month-picker sheet close exists');
  assert.ok(monthMatch[1].includes('<svg') && monthMatch[1].includes('M18 6 6 18'), 'the month-picker sheet close is the unified SVG X (the sweep supersedes its ↩)');
  const open = functionSlice(
    'function openProfileDeleteConfirmSheet(options, onChoice)',
    'function requestDeleteCustomer(customer)',
  );
  assert.ok(open.includes("dsIcon('Trash2', 20)"), 'the delete open renders the Trash2 badge (20px)');
  assert.ok(open.includes('closeBtn.disabled = true'), 'the badge is disabled — it cannot close the sheet');
  assert.ok(open.includes("setAttribute('aria-hidden', 'true')"), 'the badge is aria-hidden — decorative, not a control');
  // Restore on both close paths (the close fn and the section-sheet
  // open), so the ✕ can never leak away.
  const close = functionSlice(
    'function closeProfileSectionSheet()',
    'function openProfileDeleteConfirmSheet(options, onChoice)',
  );
  assert.ok(close.includes('restoreProfileSectionSheetCloseButton()'), 'the close path restores the X button');
  const section = functionSlice('function openProfileSectionSheet(key)', '// Polish #28 Phase A');
  assert.ok(section.includes('restoreProfileSectionSheetCloseButton()'), 'the section-sheet open restores the X button');
  // The badge CSS: 44×44 soft-red circle, scoped (0,3,0) so it beats
  // the global close rule (0,1,0) without !important — and the global
  // disabled dimming must not apply to it.
  const badge = centredBlock('.mobile-action-sheet.profile-delete-centered .sheet-close-btn {');
  assert.ok(badge.includes('width: 44px') && badge.includes('height: 44px'), 'the badge is 44×44');
  assert.ok(badge.includes('min-width: 44px') && badge.includes('min-height: 44px'), 'the badge overrides the global 34px min-size (components.css) — without this the used width is 34px');
  assert.ok(badge.includes('background: #fef2f2'), 'the badge background is #fef2f2');
  assert.ok(badge.includes('color: #dc2626'), 'the badge colour is #dc2626');
  assert.ok(badge.includes('border: 1px solid var(--color-danger-border-soft)'), 'the badge border is 1px #fecaca');
  const badgeDisabled = centredBlock('.mobile-action-sheet.profile-delete-centered .sheet-close-btn:disabled {');
  assert.ok(badgeDisabled.includes('opacity: 1'), 'the disabled badge must stay fully opaque (the global disabled rule dims to .58)');
});

test('delete confirm polish: duplicate paragraph gone — warning box + undo line instead', () => {
  const open = functionSlice(
    'function openProfileDeleteConfirmSheet(options, onChoice)',
    'function requestDeleteCustomer(customer)',
  );
  assert.ok(!open.includes("t('prof_danger_zone_help')"), 'the duplicate first paragraph is gone from the template');
  assert.ok(open.includes('profile-delete-warning'), 'the permanent-deletion copy lives in the warning box');
  assert.ok(open.includes('profile-delete-undo'), 'the undo window is its own line below the box');
  assert.ok(open.includes('options.undoNote'), 'the undo line comes from the caller as undoNote');
  // The warning box + undo line CSS (one-line rules — no space after
  // the colon, matching the file's minified style).
  const warning = centredBlock('.profile-delete-warning{');
  assert.ok(warning.includes('background:#fef2f2'), 'the warning box background is #fef2f2');
  assert.ok(warning.includes('border:1px solid var(--color-danger-border-soft)'), 'the warning box border is 1px #fecaca');
  assert.ok(warning.includes('border-radius:var(--ds-radius)'), 'the warning box radius is 12px');
  assert.ok(warning.includes('padding:var(--space-3)'), 'the warning box padding is 12px');
  assert.ok(warning.includes('font-size:0.85rem'), 'the warning box font is 0.85rem');
  assert.ok(warning.includes('color:#7f1d1d'), 'the warning box colour is #7f1d1d');
  const undo = centredBlock('.profile-delete-undo{');
  assert.ok(undo.includes('font-weight:600'), 'the undo line is semibold');
  assert.ok(undo.includes('color:#7f1d1d'), 'the undo line is #7f1d1d');
});

test('delete confirm polish: the heading wraps the customer name in <bdi> via innerHTML', () => {
  const routine = functionSlice('function requestDeleteCustomer(customer)', 'function requestDeleteCustomerFromCard');
  assert.ok(routine.includes("title:`Are you sure you want to delete <bdi>${escapeHtml(customer.name)}</bdi>'s profile?`"), 'the title wraps the escaped name in <bdi>');
  const open = functionSlice(
    'function openProfileDeleteConfirmSheet(options, onChoice)',
    'function requestDeleteCustomer(customer)',
  );
  assert.ok(open.includes('heading.innerHTML = options.title'), 'the heading is set via innerHTML so the <bdi> renders');
  assert.ok(!open.includes('heading.textContent = options.title'), 'textContent would not render the <bdi>');
});

test('delete confirm polish: Cancel left (neutral) / Delete right (red + trash icon + :active 0.97)', () => {
  const open = functionSlice(
    'function openProfileDeleteConfirmSheet(options, onChoice)',
    'function requestDeleteCustomer(customer)',
  );
  // Button order in the template: Cancel first, Delete second.
  const templateStart = open.indexOf('content.innerHTML = `');
  const templateEnd = open.indexOf('`;', templateStart);
  assert.ok(templateStart >= 0 && templateEnd > templateStart, 'the content template must exist');
  const template = open.slice(templateStart, templateEnd);
  const cancelAt = template.indexOf('data-profile-sheet-cancel');
  const deleteAt = template.indexOf('profileDeleteConfirmButton');
  assert.ok(cancelAt >= 0 && deleteAt >= 0 && cancelAt < deleteAt, 'Cancel must come first in the template, Delete second');
  // Global delete-icon sweep (user decision 2026-12-06): the Trash2 SVG
  // is replaced by the 🗑️ emoji span (the decorative 20px Trash2
  // badge above the warning box is untouched — it is not a button).
  assert.ok(template.includes('<span class="del-emoji" aria-hidden="true">🗑️</span>'), 'the Delete button carries the 🗑️ emoji span');
  assert.ok(!template.includes("dsIcon('Trash2', 14)"), 'no Trash2 SVG on the confirm Delete button any more');
  // Delete: solid #dc2626 (literal, not the shared --qc-rose-text
  // token), white text, icon + label centred. (One-line rule — no
  // space after the colon, matching the file's minified style.)
  const del = centredBlock('.profile-delete-confirm{');
  assert.ok(del.includes('background:var(--ds-danger-strong)'), 'Delete background rides ds-danger-strong (G14g2 hex7, same red)');
  assert.ok(del.includes('color:var(--surface)'), 'Delete text rides the surface token (white light, dark ink on bright danger)');
  assert.ok(del.includes('display:inline-flex'), 'Delete centres its icon + label');
  // The Delete press is NO scale (Phase 3 P3-2c, parent decision
  // 2026-12-11): danger confirms press solid, colour deepen only — the
  // global filter brightness(0.94) still applies. The (0,3,0) selector
  // beats Task F's global button:active (0,2,1), so the no-scale
  // actually renders (a plain (0,2,0) rule would lose and the global
  // 0.95 would scale it).
  assert.ok(styles.includes('.profile-sheet-actions .profile-delete-confirm:active{transform:none}'), 'Delete :active is no-scale via the winning (0,3,0) selector');
  assert.ok(!styles.includes('.profile-sheet-actions .profile-delete-confirm:active{transform:scale(0.97)}'), 'the old Delete :active 0.97 is gone');
  // Cancel: neutral fill, scoped to the actions row (never the global
  // .secondary-button). (One-line rule — no space after the colon.)
  const cancel = centredBlock('.profile-sheet-actions .secondary-button{');
  assert.ok(cancel.includes('background:var(--color-slate-100)'), 'Cancel background rides slate-100 (G14g2 hex7, same fill)');
  assert.ok(cancel.includes('color:var(--color-slate-700)'), 'Cancel text rides slate-700 (G14g2 hex7, same ink)');
  assert.ok(cancel.includes('font-weight:600'), 'Cancel is semibold');
});
