// SISP-87: Unified Modal Close Glyph Audit.
// PR #453 gave every dialog ONE shared close design (red circle ↩, 48px,
// theme tokens) and tests/modal-close-redesign.test.js ratchets buttons that
// already carry a close class. Its blind spot: a dialog whose header close
// never got a close class (e.g. a plain secondary-button with a ✕ glyph) is
// invisible to that enumeration. This audit closes the gap:
//   1. EVERY <dialog> in index.html and in every dynamic JS modal builder
//      (root .js template literals) is enumerated, and each one must contain
//      a conforming close button: shared close class + SVG X icon +
//      a Close aria-label. A dialog with no conforming close (missing
//      button) fails.
//   2. The FIRST close-intent button of every dialog (shared class,
//      data-close*, or a Close aria-label / close id) must be the conforming
//      header close — a ✕ header button cannot hide behind a footer button.
//   3. EVERY button carrying a shared close class, anywhere in the tree,
//      must render the SVG X with a Close aria-label (no aria-less
//      escape hatch).
//   4. A button whose whole label is a bare ✕ / × glyph is allowed ONLY as
//      an item-level micro-control on the explicit allowlist below (remove a
//      row, clear an input, dismiss a banner/drawer). Any new bare-glyph
//      button fails until a human classifies it here.
//   5. The one DOM-built dialog (ui-feedback.js confirm dialog, created via
//      createElement + innerHTML, so rule 1 cannot see its <dialog> tag) is
//      pinned explicitly, as is its toast dismiss (.tsx-close, a
//      notification control — not a modal close).
// Global close-button sweep (2026-12-06, user decision "Bilkul sahi faisla
// hai"): the unified close is now a 34px soft-slate circle (#f1f5f9 /
// #334155, 1px var(--ds-line) border) with ONE Lucide X icon
// (dsIcon('X', 16) in JS template literals; the same SVG inlined in
// static index.html markup). It SUPERSEDES the PR #453 red circle ↩
// (48px, var(--color-overdue)) and the seven documented ✕ exceptions
// (help guide, Bulk Collect, Top Defaulters, Quick Collect, Pending
// Actions, network health, bottom-sheet picker) — all seven now carry
// the SVG X. The mobile 48px rule is
// deleted; the shared rule in components.css is the one source of truth
// at every width.
// Documented exclusions (NOT dialog close buttons, left by design):
//   - #navDrawerClose (.nav-drawer-close): app navigation drawer chrome with
//     its own nav.css design system (incl. dark + responsive rules).
//   - .wdm-remove-btn: PR #453's documented channel-remove exception.
//   - #profileSectionSheetClose: no outlier any more (Connection &
//     Installation strip, user decision 2026-12-07 — a 34px soft-slate
//     circle with a 16px SVG X like every other close). The sheet is an
//     <aside>, not a <dialog>, so the per-dialog test never sees it;
//     rule 3 sees it as a shared-class button and it conforms.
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
  const inner = full.slice(full.indexOf('>') + 1, full.lastIndexOf('</button>'));
  return {
    id: attr('id'),
    cls,
    aria: attr('aria-label'),
    text: inner.replace(/<[^>]*>/g, '').trim(),
    // The unified close is an SVG X icon: either the inline <svg> in static
    // markup, the dsIcon('X', 16) call in a JS template literal, or the
    // data-ds-icon="X" hook (Fast Customer Search close — the icon is
    // rendered as SVG at runtime by the ds-icon hook). A bare text glyph
    // (↩ / ✕) is NOT a conforming close any more.
    svg: /<svg[\s>]/.test(inner) || inner.includes("dsIcon('X'") || /data-ds-icon="X"/.test(inner),
    sharedClass: CLOSE_CLASSES.some((c) => cls.split(/\s+/).includes(c)),
    dataClose: /data-close/.test(openTag),
  };
}
const ariaClose = (b) => /close/i.test(b.aria);
const idClose = (b) => /close/i.test(b.id);
const conforming = (b) => b.sharedClass && b.svg && ariaClose(b);
const closeIntent = (b) => b.sharedClass || b.dataClose || ariaClose(b) || idClose(b);

const sourceFiles = ['index.html', ...readdirSync(root).filter((f) => f.endsWith('.js'))];
const sources = sourceFiles.map((name) => [name, read(name)]);

test('SISP-87 audit: shared close rule still guarantees the 34px slate token design', () => {
  const css = read('components.css');
  for (const cls of CLOSE_CLASSES) assert.ok(css.includes(`.${cls},`) || css.includes(`.${cls} {`) || css.includes(`.${cls}:`), `components.css covers .${cls}`);
  // Ratchet the shared rule's own block (the 7-class selector list ending
  // in .sheet-close-btn { ... }), not the whole file — the 44px floor in
  // styles.css legitimately mentions 44px.
  const m = css.match(/\.close-button,[\s\S]*?\.sheet-close-btn \{([^}]*)\}/);
  assert.ok(m, 'shared close rule block found in components.css');
  const block = m[1];
  assert.ok(block.includes('width: 34px;') && block.includes('height: 34px;'), 'close target is 34px (the sweep supersedes the 48px PR #453 size)');
  assert.ok(block.includes('min-width: 34px;') && block.includes('min-height: 34px;'), 'close target has 34px minimums');
  assert.ok(block.includes('background: var(--color-slate-100);'), 'close background is the soft-slate token');
  assert.ok(block.includes('color: var(--color-slate-700);'), 'close glyph is the slate-700 token (dark-mode safe)');
  // G13y5: width rides var(--border-width), still exactly 1px.
  assert.ok(block.includes('border: var(--border-width) solid var(--ds-line);'), 'close has the 1px slate-line border');
  assert.ok(block.includes('font-size: 16px;'), 'close icon renders at 16px (the SVG is 16x16)');
  assert.ok(block.includes('border-radius: 50%;'), 'close button is a circle');
  assert.ok(!block.includes('var(--color-overdue)'), 'shared rule carries no overdue-red');
  assert.ok(!block.includes('48px'), 'shared rule carries no 48px');
  // padding: 0 is load-bearing — dashboard.css gives .modal-close-btn
  // `padding: 6px 10px`, which squeezes the 16px SVG to 12px wide on the
  // pending-actions close (the only .modal-close-btn in the app).
  assert.ok(block.includes('padding: 0;'), 'close has no padding (probe-proven SVG squeeze)');
  // The hover/active background lives in the rule right after the shared
  // block; the :active scale(0.92) comes from the P3-2d icon-press rule
  // (.modal-close-btn carries .icon-button).
  assert.ok(css.includes('background: var(--ds-line);'), 'close hover/active background is the slate-line token');
  // The separate phone close rule is DELETED — the shared rule is the one
  // source of truth at every width (the old ≤640px rule forced 48px red
  // with !important and beat the shared rule).
  assert.ok(!read('styles.css').includes('Universal 48px x 48px close touch target'),
    'styles.css keeps no separate phone close rule');
  // The 34px close sits below the 44px global floor, so the sweep adds a
  // class-scoped defeater (0,2,1) right after the floor — without it a
  // close renders 34x44 (an ellipse).
  assert.ok(read('styles.css').includes('button:not([hidden]).close-button'),
    'styles.css carries the class-scoped 34px floor defeater');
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
      conformingButtons += good.length;
      assert.ok(good.length >= 1, `${name}: dialog #${id} has no conforming SVG X close button (shared class + SVG X + Close aria-label)`);
      const firstIntent = buttons.find(closeIntent);
      assert.ok(firstIntent && conforming(firstIntent),
        `${name}: dialog #${id} first close control is not the unified close button (found #${firstIntent?.id || '?'} class="${firstIntent?.cls || ''}" text=${JSON.stringify(firstIntent?.text || '')})`);
    }
  }
  assert.ok(dialogs >= 200, `audit must enumerate 200+ dialogs, found ${dialogs}`);
  assert.ok(conformingButtons >= dialogs, `expected at least one conforming close per dialog, found ${conformingButtons} across ${dialogs} dialogs`);
});

test('SISP-87 audit: every shared-class close button renders the SVG X with a Close label', () => {
  let checked = 0;
  for (const [name, source] of sources) {
    for (const m of source.matchAll(BUTTON_RE)) {
      const b = parseButton(m[0]);
      if (!b.sharedClass) continue;
      // No skips: every shared-class close is the unified SVG X now — the
      // sweep converted all seven documented ✕ exceptions (help guide,
      // Bulk Collect, Top Defaulters, Quick Collect, Pending Actions,
      // network health, bottom-sheet picker), and the profile sheet,
      // Field Mode and Fast Customer Search closes already render it
      // (inline SVG, or the data-ds-icon="X" hook for Fast Customer
      // Search, which the svg check recognises as an SVG X). A future
      // bare-glyph close fails here until it is unified or classified.
      checked += 1;
      assert.ok(b.svg, `${name}: .${b.cls} button #${b.id || '?'} must render the SVG X icon, found text ${JSON.stringify(b.text)}`);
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
    assert.ok(allowed, `${b.file}: bare-glyph button #${b.id || '?'} class="${b.cls}" is not a dialog close and not on the SISP-87 allowlist — unify it to the SVG X close design or classify it in the allowlist with a reason`);
  }
  assert.equal(found.length, BARE_GLYPH_ALLOWLIST.length,
    `expected exactly the ${BARE_GLYPH_ALLOWLIST.length} allowlisted bare-glyph micro-controls, found ${found.length}: ${found.map((b) => `${b.file}#${b.id || b.cls}`).join(', ')}`);
});

test('SISP-87 audit: the four post-#453 dialogs use the unified close (regression pin)', () => {
  const html = read('index.html');
  for (const id of ['waadaChipCloseBtn', 'voidPaymentCloseBtn', 'advancePaymentCloseBtn', 'paymentProofCloseBtn']) {
    const m = html.match(new RegExp(`<button id="${id}"[^>]*>([\\s\\S]*?)</button>`));
    assert.ok(m, `${id} exists`);
    assert.ok(m[0].includes('class="close-btn"'), `${id} uses the shared .close-btn class`);
    assert.ok(m[1].includes('<svg') && m[1].includes('M18 6 6 18'), `${id} shows the unified SVG X close`);
    assert.ok(/aria-label="Close/.test(m[0]), `${id} keeps its Close aria-label`);
  }
});

test('SISP-87 audit: the DOM-built confirm dialog and toast dismiss stay classified', () => {
  const source = read('ui-feedback.js');
  // createElement('dialog') + innerHTML: no literal <dialog> block for rule 1
  // to enumerate, so pin its close button here.
  assert.ok(source.includes('id="appConfirmCloseBtn" class="close-button"'), 'confirm dialog close uses .close-button');
  assert.ok(source.includes('aria-label="Close">${dsIcon(\'X\', 16)}</button>'), 'confirm dialog close shows the SVG X with aria-label="Close"');
  // The toast dismiss is a notification micro-control (aria-label "Dismiss
  // notification"), not a modal close — pinned so it is a conscious choice.
  assert.ok(source.includes("close.className = 'tsx-close'"), 'toast dismiss keeps .tsx-close');
  assert.ok(source.includes("'Dismiss notification'"), 'toast dismiss is labelled as a notification dismiss');
});
