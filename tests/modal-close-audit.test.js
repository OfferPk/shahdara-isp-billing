// SISP-87: Unified Modal Close Glyph Audit.
// PR #453 gave every dialog ONE shared close design (red circle ↩, 48px,
// theme tokens) and tests/modal-close-redesign.test.js ratchets buttons that
// already carry a close class. Its blind spot: a dialog whose header close
// never got a close class (e.g. a plain secondary-button with a ✕ glyph) is
// invisible to that enumeration. This audit closes the gap:
//   1. EVERY <dialog> in index.html and in every dynamic JS modal builder
//      (root .js template literals) is enumerated, and each one must contain
//      a conforming close button: shared close class + ↩ glyph + a Close
//      aria-label. A dialog with no conforming close (missing button) fails.
//   2. The FIRST close-intent button of every dialog (shared class,
//      data-close*, or a Close aria-label / close id) must be the conforming
//      header close — a ✕ header button cannot hide behind a footer button.
//   3. EVERY button carrying a shared close class, anywhere in the tree,
//      must render ↩ with a Close aria-label (no aria-less escape hatch).
//   4. A button whose whole label is a bare ✕ / × glyph is allowed ONLY as
//      an item-level micro-control on the explicit allowlist below (remove a
//      row, clear an input, dismiss a banner/drawer). Any new bare-glyph
//      button fails until a human classifies it here.
//   5. The one DOM-built dialog (ui-feedback.js confirm dialog, created via
//      createElement + innerHTML, so rule 1 cannot see its <dialog> tag) is
//      pinned explicitly, as is its toast dismiss (.tsx-close, a
//      notification control — not a modal close).
// Documented exclusions (NOT dialog close buttons, left by design):
//   - #navDrawerClose (.nav-drawer-close): app navigation drawer chrome with
//     its own nav.css design system (incl. dark + responsive rules).
//   - .wdm-remove-btn: PR #453's documented channel-remove exception.
//   - #helpGuideCloseBtn: QC Modal Fix item 14 (2026-11-13) — the ONE
//     documented exception to the ↩ rule. The user specified a standard
//     circular ✕ close for the help guide popup; it keeps the shared
//     close class and a Close aria-label, only the glyph differs.
//     See DIALOG_CLOSE_EXCEPTIONS below.
//   - #closeBulkCollectBtn: Bulk Collect Modal Fix item 5 (2026-11-13) —
//     the second documented exception to the ↩ rule. The user specified
//     a clean neutral ✕ close for the Bulk Collect modal; it keeps the
//     shared close class and a Close aria-label, only the glyph differs.
//     See DIALOG_CLOSE_EXCEPTIONS below.
//   - Footer action-row buttons (secondary/primary "Close" / "Cancel" /
//     "Done") inside dialogs that already have a conforming header close:
//     form actions, not the dialog's close glyph (cf. PR #490's approved
//     slim daily-closing footer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

const CLOSE_CLASSES = [
  'close-button',
  'modal-close-btn',
  'billing-modal-close',
  'modal-close',
  'close-btn',
  'field-tools-close-btn',
  'sheet-close-btn',
];
const BUTTON_RE = /<button\b[^>]*>([\s\S]*?)<\/button>/g;
const DIALOG_RE = /<dialog\b[^>]*>[\s\S]*?<\/dialog>/g;
const BARE_GLYPHS = ['✕', '×', '&times;', '╳'];

function parseButton(full) {
  const openTag = full.slice(0, full.indexOf('>') + 1);
  const attr = (name) => {
    const m = openTag.match(new RegExp(`${name}="([^"]*)"`));
    return m ? m[1] : '';
  };
  const cls = attr('class');
  return {
    id: attr('id'),
    cls,
    aria: attr('aria-label'),
    text: full.slice(full.indexOf('>') + 1, full.lastIndexOf('</button>')).replace(/<[^>]*>/g, '').trim(),
    // Fast Customer Search 5 fixes: the raw inner HTML, so the exception
    // check can recognise the shared X SVG (data-ds-icon="X") as an ✕.
    raw: full.slice(full.indexOf('>') + 1, full.lastIndexOf('</button>')),
    sharedClass: CLOSE_CLASSES.some((c) => cls.split(/\s+/).includes(c)),
    dataClose: /data-close/.test(openTag),
  };
}
const ariaClose = (b) => /close/i.test(b.aria);
const idClose = (b) => /close/i.test(b.id);
const conforming = (b) => b.sharedClass && b.text === '↩' && ariaClose(b);
const closeIntent = (b) => b.sharedClass || b.dataClose || ariaClose(b) || idClose(b);

// Documented exceptions to the ↩ close rule. Each maps a dialog id to
// its ✕ close button id. The button keeps the shared close class and a
// Close aria-label; only the glyph differs from the unified ↩.
//   - helpGuideDialog (QC Modal Fix item 14, 2026-11-13): the user
//     specified a standard circular ✕ close for the help guide popup —
//     a nested overlay that must stay put, and the ✕ is its explicit
//     dismiss control.
//   - bulkCollectModal (Bulk Collect Modal Fix item 5, 2026-11-13): the
//     user specified a clean neutral ✕ close for the Bulk Collect modal.
//   - topDefaultersModal (Top Defaulters Modal Fix item 2, 2026-11-13):
//     the user specified a clean neutral ✕ close for the Top Defaulters
//     modal (the bottom green Close is removed with it).
//   - quickCollectModal (QC Modal Overhaul 2, 2026-11-13; REVERSED by
//     the QC receipt micro-polish, user instruction 2026-11-20): the
//     glyph is '✕' on EVERY step now, and on success it is a true
//     close via closeModal() — a NAMED REVERSAL of PR #1365 and of
//     the QC-top D7(a) KEEP (the success button used to be BACK via
//     collectAnotherCustomer()). The one-tap back-to-picker from the
//     header is gone; "Next Customer" still offers it. showStep()
//     sets ✕ unconditionally, and the static markup is '✕' (the modal
//     opens on the picker).
//   - pendingActionsModal (Pending Actions Center Modal Compression,
//     2026-11-13): the user specified a standard 32x32px neutral ✕
//     close for the Pending Actions modal (modal-scoped override
//     mirroring the Quick Collect precedent) — the universal 48px red
//     ↩ rule is NOT changed. (Superseded 2026-12-06: the modal layout
//     item makes it a 34x34 circle, identical to the Copy button.)
//   - profileSectionSheet (Connection & Installation strip, user
//     decision 2026-12-07 — supersedes the 2026-12-05 44px neutral ✕
//     square): the user asked for this sheet's close to be the global
//     close sweep's unified form — a 34px soft-slate circle with a
//     16px SVG X (id-scoped override in styles.css), NOT the shared
//     48px red circle. The sheet is an <aside>, not a <dialog>, so the
//     per-dialog test never consults this map entry — the operative
//     skip is the rule-3 inline skip (the button shows SVG, not ↩,
//     and carries no bare glyph, so it needs no allowlist entry).
//   - fieldModeView (Field Mode 6 fixes, user decision 2026-12-06):
//     the user specified a clean 34px soft-red ✕ close for the Field
//     Mode header — the SEVENTH documented exception. The glyph is an
//     SVG X (data-ds-icon="X"), not a text glyph, so no
//     BARE_GLYPH_ALLOWLIST entry is needed. The view is a <section>,
//     not a <dialog>, so the per-dialog test never consults this map
//     entry — the operative skip is the rule-3 inline skip below.
//   - mobileCustomerSearchModal (Fast Customer Search 5 fixes, user
//     decision 2026-12-06): the user specified a clean 34px soft-slate
//     ✕ close for the Fast Customer Search modal — the EIGHTH
//     documented exception. It keeps the shared close class and a Close
//     aria-label; the ✕ is the shared X SVG (data-ds-icon="X", reused
//     from the Field Mode header), not a text glyph — the per-dialog
//     assertion accepts the SVG form.
//   - networkHealthModal (Connection & Storage Health modal polish,
//     user decision 2026-12-06): the user asked for this modal's close
//     to be redesigned — the TENTH documented exception. It is a 34px
//     soft-slate ✕ circle (id-scoped override in styles.css), NOT the
//     shared 48px red circle.
const DIALOG_CLOSE_EXCEPTIONS = {
  helpGuideDialog: 'helpGuideCloseBtn',
  bulkCollectModal: 'closeBulkCollectBtn',
  topDefaultersModal: 'closeTopDefaultersModalBtn',
  quickCollectModal: 'closeQuickCollectModalBtn',
  pendingActionsModal: 'closePendingActionsModalBtn',
  profileSectionSheet: 'profileSectionSheetClose',
  fieldModeView: 'fieldModeCloseBtn',
  mobileCustomerSearchModal: 'closeMobileCustomerSearchModalBtn',
  networkHealthModal: 'networkHealthModalClose',
};

const sourceFiles = ['index.html', ...readdirSync(root).filter((f) => f.endsWith('.js'))];
const sources = sourceFiles.map((name) => [name, read(name)]);

test('SISP-87 audit: shared close rule still guarantees the 48px token design', () => {
  const css = read('components.css');
  for (const cls of CLOSE_CLASSES) assert.ok(css.includes(`.${cls},`) || css.includes(`.${cls} {`) || css.includes(`.${cls}:`), `components.css covers .${cls}`);
  assert.ok(css.includes('width: 48px;') && css.includes('height: 48px;'), 'close target stays 48px (never shrunk)');
  assert.ok(css.includes('min-width: 48px;') && css.includes('min-height: 48px;'), 'close target has 48px minimums');
  assert.ok(css.includes('background: var(--color-overdue);'), 'close background is the overdue-red token');
  assert.ok(css.includes('color: var(--color-neutral-0);'), 'close glyph is the neutral-0 token (dark-mode safe)');
  assert.ok(css.includes('border-radius: 50%;'), 'close button is a circle');
});

test('SISP-87 audit: every dialog in the tree renders the unified close button', () => {
  let dialogs = 0;
  let conformingButtons = 0;
  for (const [name, source] of sources) {
    for (const d of source.matchAll(DIALOG_RE)) {
      dialogs += 1;
      const block = d[0];
      const openTag = block.slice(0, block.indexOf('>') + 1);
      const id = (openTag.match(/id="([^"]*)"/) || [])[1] || '(no id)';
      const buttons = [...block.matchAll(BUTTON_RE)].map((m) => parseButton(m[0]));
      const good = buttons.filter(conforming);
      // Documented ↩ exceptions (see DIALOG_CLOSE_EXCEPTIONS): the
      // dialog's ✕ close (shared class + Close aria-label, ✕ glyph — or
      // the shared X SVG since the Fast Customer Search 5 fixes, whose
      // close renders data-ds-icon="X" instead of a text glyph) counts
      // as this dialog's conforming close, so the per-dialog invariant
      // still holds.
      const exceptionBtnId = DIALOG_CLOSE_EXCEPTIONS[id];
      if (exceptionBtnId) {
        const xclose = buttons.find((b) => b.id === exceptionBtnId);
        assert.ok(xclose && xclose.sharedClass && (xclose.text === '✕' || /data-ds-icon="X"/.test(xclose.raw)) && ariaClose(xclose),
          `${name}: dialog #${id} must carry the documented ✕ close (#${exceptionBtnId})`);
        conformingButtons += 1;
        continue;
      }
      conformingButtons += good.length;
      assert.ok(good.length >= 1, `${name}: dialog #${id} has no conforming ↩ close button (shared class + ↩ + Close aria-label)`);
      const firstIntent = buttons.find(closeIntent);
      assert.ok(firstIntent && conforming(firstIntent),
        `${name}: dialog #${id} first close control is not the unified close button (found #${firstIntent?.id || '?'} class="${firstIntent?.cls || ''}" text=${JSON.stringify(firstIntent?.text || '')})`);
    }
  }
  assert.ok(dialogs >= 200, `audit must enumerate 200+ dialogs, found ${dialogs}`);
  assert.ok(conformingButtons >= dialogs, `expected at least one conforming close per dialog, found ${conformingButtons} across ${dialogs} dialogs`);
});

test('SISP-87 audit: every shared-class close button renders the back arrow with a Close label', () => {
  let checked = 0;
  for (const [name, source] of sources) {
    for (const m of source.matchAll(BUTTON_RE)) {
      const b = parseButton(m[0]);
      if (!b.sharedClass) continue;
      // Documented ↩ exceptions (see DIALOG_CLOSE_EXCEPTIONS): the help
      // guide's ✕ close (QC Modal Fix item 14), the Bulk Collect
      // modal's ✕ close (Bulk Collect Modal Fix item 5), the Top
      // Defaulters modal's ✕ close (Top Defaulters Modal Fix item 2),
      // the Quick Collect modal's ✕-on-close-steps close (QC
      // Modal Overhaul 2 — '✕' on picker/form/confirm, '↩' kept on
      // success per PR #1365) and the Pending Actions modal's ✕ close
      // (Pending Actions Center Modal Compression — user-specified
      // standard 34px neutral ✕ close, per the modal layout item
      // 2026-12-06 which supersedes the 32px)
      // and the network health modal's ✕ close (Connection & Storage
      // Health modal polish — user specified standard 34px soft-slate
      // ✕ close, the tenth documented exception).
      if (b.id === 'helpGuideCloseBtn' || b.id === 'closeBulkCollectBtn' || b.id === 'closeTopDefaultersModalBtn' || b.id === 'closeQuickCollectModalBtn' || b.id === 'closePendingActionsModalBtn' || b.id === 'profileSectionSheetClose' || b.id === 'fieldModeCloseBtn' || b.id === 'closeMobileCustomerSearchModalBtn' || b.id === 'networkHealthModalClose') continue;
      checked += 1;
      assert.equal(b.text, '↩', `${name}: .${b.cls} button #${b.id || '?'} must show ↩, found ${JSON.stringify(b.text)}`);
      assert.ok(ariaClose(b), `${name}: .${b.cls} button #${b.id || '?'} must carry a Close aria-label`);
    }
  }
  assert.ok(checked >= 200, `expected 200+ shared-class close buttons, found ${checked}`);
});

// Item-level micro-controls whose entire label is a bare ✕ / ×. These remove
// a row, clear an input, or dismiss a banner/drawer — they never close a
// dialog. Matched by file + id or class or aria-label; the set must match
// EXACTLY, so a new bare-glyph button anywhere fails this test.
const BARE_GLYPH_ALLOWLIST = [
  { file: 'index.html', id: 'navDrawerClose', why: 'navigation drawer chrome (own nav.css design)' },
  { file: 'index.html', id: 'actionSheetClearContextBtn', why: 'clears the action-sheet customer context' },
  { file: 'index.html', id: 'offlineSyncDismissBtn', why: 'dismisses the offline banner' },
  { file: 'index.html', id: 'fastCustomerSearchClearBtn', why: 'clears the customer search input' },
  { file: 'index.html', id: 'quickCollectSearchClearBtn', why: 'clears the Quick Collect search input' },
  // Customers search toolbar (user, 2026-11-21): the ✕ on the customer-list
  // search pill clears only that input — an inline search clear, never a
  // dialog close (same family as the two search clears above).
  { file: 'index.html', id: 'clearCustomerListSearch', why: 'clears the customer-list search input' },
  // Field Mode 6 fixes (user decision 2026-12-06): the × on the Field
  // Mode search input clears only that input — an inline search clear,
  // never a dialog close (same family as the three search clears above).
  { file: 'index.html', id: 'fieldModeSearchClearBtn', why: 'clears the Field Mode search input' },
  { file: 'customer-import.js', cls: 'ci-remove', why: 'removes one bulk-import line' },
  { file: 'nav-wdm-spectrum.js', cls: 'wdm-remove-btn', why: 'PR #453 documented channel-remove exception' },
  { file: 'qa-otdr-bidirectional-inspection.js', cls: 'event-remove-btn', why: 'removes one inspection event row' },
  { file: 'roznamcha.js', aria: 'Remove expense', why: 'removes one roznamcha expense row' },
  { file: 'field-mode.js', cls: 'field-mode-nearby-dismiss', why: 'SISP-168: dismisses the nearby-unpaid hint card (a banner above the list, never a dialog)' },
  // QC Cash Modal Overhaul: the × on the expanded end-of-day summary
  // dismisses only that panel inside the Quick Collect modal — a
  // panel dismiss, never a dialog close (same family as the
  // field-mode nearby-dismiss above). Its class is .eds-panel-dismiss,
  // not a close-button class, so the modal-close redesign scanner
  // (which matches close classes + Close labels) does not pick it up.
  { file: 'quick-collect-end-of-day-summary.js', id: 'edsEndOfDaySummaryClose', why: 'dismisses the expanded end-of-day summary panel inside the Quick Collect modal' },
  // QC Modal Fix item 14: the ✕ on the help guide popup IS a dialog
  // close — the one documented exception to the ↩ rule, classified
  // here so the audit enumerates it exactly once. Its class is the
  // shared .close-btn (plus its own .help-guide-close-btn hook), so
  // the redesign scanner picks it up too (see its own exception).
  { file: 'index.html', id: 'helpGuideCloseBtn', why: 'QC Modal Fix item 14: the help guide popup uses the user-specified standard circular ✕ close' },
  // Bulk Collect Modal Fix item 5: the ✕ on the Bulk Collect modal IS a
  // dialog close — the second documented exception to the ↩ rule,
  // classified here so the audit enumerates it exactly once. Its class
  // is the shared .close-button (plus its own .bc-close-btn hook), so
  // the redesign scanner picks it up too (see its own exception).
  { file: 'bulk-collect.js', id: 'closeBulkCollectBtn', why: 'Bulk Collect Modal Fix item 5: the Bulk Collect modal uses the user-specified clean neutral ✕ close' },
  // Top Defaulters Modal Fix item 2: the ✕ on the Top Defaulters modal
  // IS a dialog close — the third documented exception to the ↩ rule,
  // classified here so the audit enumerates it exactly once. Its class
  // is the shared .close-btn (plus its own .td-close-btn hook), so the
  // redesign scanner picks it up too (see its own exception).
  { file: 'index.html', id: 'closeTopDefaultersModalBtn', why: 'Top Defaulters Modal Fix item 2: the Top Defaulters modal uses the user-specified clean neutral ✕ close' },
  // QC Modal Overhaul 2: the ✕ on the Quick Collect modal IS a dialog
  // close — the fourth documented exception to the ↩ rule, classified
  // here so the audit enumerates it exactly once. The glyph follows
  // the action: '✕' on picker/form/confirm, '↩' KEPT on the success
  // step (PR #1365) — showStep() swaps it per step, and the static
  // markup is '✕'. Its class is the shared .close-button, so the
  // redesign scanner picks it up too (see its own exception).
  { file: 'index.html', id: 'closeQuickCollectModalBtn', why: 'QC Modal Overhaul 2: the Quick Collect modal uses ✕ on close steps and ↩ on the success step (glyph follows action, PR #1365)' },
  // Pending Actions Center Modal Compression: the ✕ on the Pending
  // Actions modal IS a dialog close — the fifth documented exception
  // to the ↩ rule, classified here so the audit enumerates it exactly
  // once. Its class is the shared .modal-close-btn, so the redesign
  // scanner picks it up too (see its own exception). The universal
  // 48px red ↩ rule is NOT changed; the 34px neutral ✕ is a
  // modal-scoped override mirroring the Quick Collect precedent
  // (32px -> 34px by the modal layout item 2026-12-06, so Copy +
  // close are identical circles).
  { file: 'index.html', id: 'closePendingActionsModalBtn', why: 'Pending Actions modal layout 2026-12-06: the Pending Actions modal uses the user-specified standard 34px neutral ✕ close (identical to the Copy button)' },
  // Connection & Installation strip (user decision 2026-12-07): the
  // profile section sheet close carries NO bare glyph any more — it is
  // a 16px SVG X in a 34px circle, so it needs no allowlist entry
  // (the rule-3 skip and the DIALOG_CLOSE_EXCEPTIONS entry above
  // still cover it: the button shows SVG, not ↩). The 2026-12-05
  // allowlist entry for the 44px neutral ✕ square was removed with
  // the glyph. SWEEP REBASE NOTE: when the global close sweep
  // rebases onto a main containing this change, its own allowlist
  // entry for this button must be dropped too (the rule-3 skip stays
  // — the button shows SVG, not ↩).
  { file: 'index.html', id: 'bottomSheetPickerClose', why: 'Bottom-sheet picker (2026-12-06): the generic picker sheet uses the user-specified 34px neutral ✕ close' },
  // Connection & Storage Health modal polish (user decision 2026-12-06):
  // the ✕ on the network health modal IS a dialog close — the tenth
  // documented exception to the ↩ rule, classified here so the audit
  // enumerates it exactly once. Its class is the shared .close-button,
  // so the redesign scanner picks it up too (see its own exception).
  { file: 'index.html', id: 'networkHealthModalClose', why: 'Connection & Storage Health modal polish: the network health modal uses the user-specified standard 34px soft-slate ✕ close' },
  // Plan 459: the × on a saved filter row removes only that filter —
  // an item-level micro-control, never a dialog close.
  { file: 'saved-search-filters.js', cls: 'fcs-clear-recent-btn', why: 'removes one saved filter row' },
  // Reports Tab Part 4A: the × on the Mohalla Analytics area-filter
  // chip clears only that filter (same family as the saved-filter
  // row above) — never a dialog close.
  { file: 'app.js', cls: 'report-area-chip-clear', why: 'clears the Mohalla Analytics area filter chip' },
  // Sharafat 31: the × on the global-search chip clears only that
  // filter (same family as the Mohalla Analytics area-filter chip
  // above) — never a dialog close.
  { file: 'index.html', id: 'clearGlobalSearchChip', why: 'clears the global-search filter chip' },
  // Standalone Wada section (2026-12-08): the ✕ on the picked-customer
  // chip clears only the quick-add selection (same family as the
  // area-filter chip above) — never a dialog close.
  { file: 'app.js', cls: 'wada-selected-clear', why: 'clears the picked customer in the Wada quick-add' },
  // Home Tab M3 polish (user decision 2026-11-22): the ✕ on the backup
  // critical chip dismisses only the chip for this session (a
  // sessionStorage flag) — a chip dismiss, never a dialog close (same
  // family as the toast dismiss and the field-mode nearby-dismiss).
  { file: 'index.html', id: 'homeBackupCriticalChipDismiss', why: 'dismisses the backup critical chip for this session' },
];

test('SISP-87 audit: bare ✕ / × buttons exist only as allowlisted micro-controls', () => {
  const found = [];
  for (const [name, source] of sources) {
    for (const m of source.matchAll(BUTTON_RE)) {
      const b = parseButton(m[0]);
      if (BARE_GLYPHS.includes(b.text)) found.push({ file: name, ...b });
    }
  }
  for (const b of found) {
    const allowed = BARE_GLYPH_ALLOWLIST.some((a) => a.file === b.file
      && (a.id ? a.id === b.id : a.cls ? b.cls.split(/\s+/).includes(a.cls) : a.aria === b.aria));
    assert.ok(allowed, `${b.file}: bare-glyph button #${b.id || '?'} class="${b.cls}" is not a dialog close and not on the SISP-87 allowlist — unify it to the ↩ close design or classify it in the allowlist with a reason`);
  }
  assert.equal(found.length, BARE_GLYPH_ALLOWLIST.length,
    `expected exactly the ${BARE_GLYPH_ALLOWLIST.length} allowlisted bare-glyph micro-controls, found ${found.length}: ${found.map((b) => `${b.file}#${b.id || b.cls}`).join(', ')}`);
});

test('SISP-87 audit: the four post-#453 dialogs use the unified close (regression pin)', () => {
  const html = read('index.html');
  for (const id of ['waadaChipCloseBtn', 'voidPaymentCloseBtn', 'advancePaymentCloseBtn', 'paymentProofCloseBtn']) {
    const m = html.match(new RegExp(`<button id="${id}"[^>]*>([^<]*)</button>`));
    assert.ok(m, `${id} exists`);
    assert.ok(m[0].includes('class="close-btn"'), `${id} uses the shared .close-btn class`);
    assert.equal(m[1], '↩', `${id} shows the unified back-arrow glyph`);
    assert.ok(/aria-label="Close/.test(m[0]), `${id} keeps its Close aria-label`);
  }
});

test('SISP-87 audit: the DOM-built confirm dialog and toast dismiss stay classified', () => {
  const source = read('ui-feedback.js');
  // createElement('dialog') + innerHTML: no literal <dialog> block for rule 1
  // to enumerate, so pin its close button here.
  assert.ok(source.includes('id="appConfirmCloseBtn" class="close-button"'), 'confirm dialog close uses .close-button');
  assert.ok(source.includes('aria-label="Close">↩</button>'), 'confirm dialog close shows ↩ with aria-label="Close"');
  // The toast dismiss is a notification micro-control (aria-label "Dismiss
  // notification"), not a modal close — pinned so it is a conscious choice.
  assert.ok(source.includes("close.className = 'tsx-close'"), 'toast dismiss keeps .tsx-close');
  assert.ok(source.includes("'Dismiss notification'"), 'toast dismiss is labelled as a notification dismiss');
});
