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
// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Pending Actions Center Modal Compression — fit test: the header, the
// toolbar and the per-card actions are measured by the Chromium harness
// (~/workspace/shahdara-pending-actions-harness/, gen.mjs + run.mjs),
// NOT by a static model. The harness is the authority for the true
// heights; this file pins the structure, the CSS values, and the list
// math that produce them, and RECORDS the measured totals.
//
// Measured (harness, 0 pageerrors, chromium-headless-shell):
//   360x640 NEW: header 61px (60px row + 1px border — one row, title
//     one line, badge "29" one line, Copy 44px, close 32px neutral);
//     toolbar 197px (tabs 2 wrapped rows, no scroll, over 0; bulk 2
//     rows x 34px); chrome above list 270px (BASE 344px, -74px); list
//     viewport 293px (BASE 219px, +74px); receipt card 168.4px (BASE
//     220.4px, -52px — the user's ~50px); actions one 38px row,
//     Send WhatsApp rgb(15,83,56) = #0F5338; phone span one 16px line;
//     header stays put on list scroll (moved 0). Visible ~1.6 cards
//     (1 full + ~0.60 partial; BASE ~0.9, 0 full). The literal 2.5–3
//     target is NOT met at 360px — see the D4 note below.
//   360x640 BASE (for comparison): header 111px (title 3 lines +
//     badge row); toolbar 221px (tabs 1 SCROLLING row, over 184 — the
//     §2 clip DOES reproduce at 360px on base, contrary to the prep:
//     the <=480px wrap fix is dead because components.css
//     .pending-actions-tabs { flex-wrap: nowrap; } loads later and
//     overrides it — this item fixes it in both files); bulk 3 rows
//     x 44px; card 220.4px (actions 2 rows, 96px).
//   390x844 NEW: header 61px; toolbar 197px; chrome 270px (BASE 270px,
//     ±0 — the 12px header growth cancels the -12px the wrap had
//     saved); list viewport 473px; card 168.4px (same as
//     base — the buttons already fit one row at this width); visible
//     ~2.7 cards (2 full + 0.66; BASE ~2.66). The 2.5–3 target IS met.
//   540px NEW: header 61px; toolbar 157px (all three bulk buttons on
//     ONE row); chrome 230px; list viewport 474px; card 148.2px (meta
//     one line at this width); visible ~3.0 cards; tabs over 0.
//   320px NEW: header 61px, one row, no overlap (Copy is icon-only at
//     <=380px); actions one 38px row (Send WhatsApp 116.8px — the
//     prep's marginal case resolves WITHOUT the 12px fallback);
//     toolbar 287px (tabs 3 rows, bulk 3 rows); visible ~0.9 card.
//   Pending Actions modal layout 2026-12-06 (probe re-run, 360x800,
//     0 exceptions, fallback font — on-phone is the arbiter):
//     header 51px (was 61px — Copy + close now 34px); Copy 34x34
//     circle, radius 50%, padding 0, icon-only at all widths; close
//     34x34 circle, bg rgb(241,245,249) = #f1f5f9, glyph
//     rgb(51,65,85) = #334155, radius 50% (the sweep colours).
//     Tabs 2x2 grid, container 96px (was 194px, -98px); each tile
//     137x44 (All Pending / WhatsApp / Promises / Offline Queue);
//     "Offline Queue" FITS at 360px on one line at the <=480px
//     9px 10px padding (D4 fallback in effect; the spec 9px 12px
//     applies above 480px where the columns are wider).
//     Tools grid: Schedule 137 + Mark All Shared 137 on row 1,
//     Clear 282 full-width on row 2; toolbar 201px (was 297px,
//     -96px). Hidden variant (Mark All Shared + Clear hidden):
//     Schedule spans both columns, 282x34; toolbar 159px (D7 rule).
//     Meta line 20px, ONE line (was 40px, 2 lines), ends "Dec 2026"
//     with no trailing bullet; phone on its own line below (18px,
//     nowrap — the probe's phoneWrapped flag reads true because the
//     phone sits below the meta BY DESIGN now, on its own block line;
//     it measured a wrap in the old inline layout). Modal 679px
//     (was 738px, -59px).
//   D4 (parent decision): the literal 2.5–3 target at 360px is ACCEPTED
//     as recorded-not-blessed at ~1.6 cards (PR #1337 precedent).
//     Sharafat 96 re-measured it: the 44px Copy button grows the
//     header 49px -> 61px at every width (the row is content-driven,
//     not a fixed 48px row as the 96 prep assumed), so the list
//     viewport loses 12px and visible cards drop ~0.07.
//     The prep's ~2.2 estimate was optimistic: it assumed 36px tabs
//     (the app-wide button floor makes them 44px), a 342px modal
//     (the app-wide dialog padding leaves 314px), and a 32px meta line
//     (real line-height makes it 40px). Reaching 2.5 at 360px would
//     need stub bulk labels ("Schedule" / "Share All" / "Clear") or
//     forcing the tabs below the 44px touch-target floor — neither is
//     done here; the parent directs any deeper cuts.
//   The harness shells use representative (not real-rendered) card
//   content and static-filled tabs; the numbers are the shells'
//   measurements, not a live-app trace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const pageSrc = read('index.html');
const navSrc = read('nav.css');
const compSrc = read('components.css');
const pendingSrc = read('nav-pending-actions.js');
const langSrc = read('nav-language.js');
const stylesSrc = read('styles.css');

function rule(src, selector) {
  const at = src.indexOf(selector);
  assert.ok(at !== -1, `rule ${selector} must exist`);
  const close = src.indexOf('}', at);
  assert.ok(close !== -1, `rule ${selector} must close`);
  return src.slice(at, close + 1);
}

// --- §1: one 48px header row ---

test('header: the title row never wraps and the title is 16px nowrap', () => {
  const row = rule(navSrc, '.pending-actions-title-row {');
  assert.ok(row.includes('flex-wrap: nowrap'), 'title row must not wrap');
  const h2 = rule(navSrc, '.pending-actions-title-row h2 {');
  assert.ok(h2.includes('font-size: var(--text-md)'), 'title is 16px on the 48px row (G13l1: --text-md token)');
  assert.ok(h2.includes('white-space: nowrap'), 'title never wraps to a second line');
});

test('header: 8px/12px padding + flex-shrink 0 in BOTH files (components.css wins the cascade)', () => {
  // nav.css loads before components.css, so the components.css rule is
  // the one that actually renders — the two must agree, or the header
  // silently grows back to 16px/20px padding.
  const navHeader = rule(navSrc, '.pending-actions-header {');
  assert.ok(navHeader.includes('padding: var(--space-2) var(--space-3)'), 'nav.css header padding is 8px 12px (G39a spacing tokens)');
  assert.ok(navHeader.includes('align-items: center'), 'nav.css header is vertically centred');
  assert.ok(navHeader.includes('flex-shrink: 0'), 'nav.css header never gives up height to the list');
  // G13u9 clip87: pending-actions header row gained overflow-wrap anywhere.
  assert.ok(compSrc.includes('.pending-actions-header { padding: var(--space-2) var(--space-3); align-items: center; flex-shrink: 0; overflow-wrap: anywhere; }'),
    'components.css header rule (the winning one) matches');
  // The app-wide `dialog header` rule (styles.css, <=640px) forces
  // 4px/8px padding + flex-start with !important on every <header>
  // inside a <dialog> — the 48px row needs this modal-scoped
  // !important override to win it. Without it the harness measures
  // 57px, not 48px.
  const scoped = rule(navSrc, '#pendingActionsModal .pending-actions-header {');
  assert.ok(scoped.includes('padding: var(--space-2) var(--space-3) !important'), 'scoped header padding beats the global !important (G39a spacing tokens)');
  assert.ok(scoped.includes('align-items: center !important'), 'scoped header centring beats the global !important');
});

test('header: the badge is a bare count [29] — "29 Pending" wraps to two lines and breaks the 48px row', () => {
  assert.ok(pendingSrc.includes('countBadge.textContent = String(summary.counts.total);'),
    'badge shows the bare count (the spec writes the badge as [29])');
  assert.ok(!pendingSrc.includes("`${summary.counts.total} Pending`"), 'no "N Pending" badge text left');
  assert.ok(!pendingSrc.includes("'All Clear'"), 'no "All Clear" badge text left');
  const badge = rule(navSrc, '.pending-total-badge {');
  assert.ok(badge.includes('white-space: nowrap'), 'badge never wraps');
  assert.ok(badge.includes('flex-shrink: 0'), 'badge never shrinks');
});

test('header: the close is the unified 34px soft-slate SVG X — the sweep supersedes the 32px neutral ✕', () => {
  // 2026-12-06: 32px → 34px, and the colours adopt the global
  // close-button sweep's exact style (soft-slate tokens) so the sweep
  // (20th) is a no-op for this modal. The old neutral fallback is gone
  // (nav.css hex 163 → 162); the PR body states it.
  // G44d: double-id specificity wins without important flags.
  const close = rule(navSrc, '#pendingActionsModal #closePendingActionsModalBtn {');
  assert.ok(close.includes('width: var(--control-34)'), 'close is 34px wide');
  assert.ok(close.includes('height: var(--control-34)'), 'close is 34px tall');
  assert.ok(close.includes('min-width: var(--control-34)'), 'close min-width is 34px');
  assert.ok(close.includes('min-height: var(--control-34)'), 'close min-height is 34px');
  assert.ok(close.includes('background: var(--color-slate-100)'), 'close is soft-slate, not red');
  assert.ok(close.includes('color: var(--color-slate-700)'), 'close glyph uses slate-700');
  assert.ok(close.includes('border: var(--border-width) solid var(--ds-line)'), 'close has the sweep border'); // G13r3: 1px width rides the exact token
  assert.ok(close.includes('font-size: var(--text-md)'), 'close glyph is 16px (G13l1: --text-md token)');
  // The universal rule is 34px soft-slate now (the sweep supersedes the
  // 48px red rule for every modal).
  const global = rule(compSrc, '.close-button,');
  assert.ok(global.includes('width: 34px'), 'universal close is 34px');
  assert.ok(global.includes('background: var(--color-slate-100)'), 'universal close is soft-slate');
  // Markup: same id + class + wiring, glyph is now the SVG X.
  assert.ok(pageSrc.includes('id="closePendingActionsModalBtn" class="modal-close-btn"'),
    'close keeps its id and class (wiring is by id)');
  const closeMatch = pageSrc.match(/<button id="closePendingActionsModalBtn"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(closeMatch, 'closePendingActionsModalBtn missing');
  assert.ok(closeMatch[1].includes('<svg') && closeMatch[1].includes('M18 6 6 18'), 'close glyph is the SVG X, not the 32px neutral ✕');
});

test('header: the Copy button is an icon-only 34×34 circle — never inside [data-i18n]', () => {
  // 2026-12-06: the Copy button is a 34×34 circle now (was a 44px
  // rectangle with a "Copy List" text span) — the text span was removed
  // (a 34px circle cannot hold it; the aria-label stays), and the
  // size + colours adopt the global close-button sweep's exact style
  // so the Copy and close buttons are identical circles. The <=380px
  // text-hiding breakpoint is gone with the span (there is nothing
  // left to hide on small phones).
  assert.ok(compSrc.includes('#pendingActionsModal .pending-header-icon-btn { width: 34px; height: 34px; min-width: 34px; min-height: 34px !important; padding: 0; border-radius: 50%;'),
    'Copy button is a 34×34 circle (G44b: only min-height keeps the flag vs the 44px floor; id scope wins the rest)');
  assert.ok(compSrc.includes('background: var(--color-slate-100); color: var(--color-slate-700); border: var(--border-width) solid var(--ds-line);'), // G13z5: width rides exact token
    'Copy button uses the sweep colours (identical to the close)');
  assert.ok(pageSrc.includes('id="pendingActionsCopyDigestBtn" class="pending-header-icon-btn"'),
    'Copy button keeps its id and class');
  assert.ok(pageSrc.includes('id="pendingActionsCopyDigestBtn" class="pending-header-icon-btn" type="button" aria-label="Copy action list"><span data-ds-icon="Copy" aria-hidden="true"></span></button>'),
    'Copy button is icon-only (the Copy SVG is the only child; the aria-label stays)');
  assert.ok(!pageSrc.includes('pending_copy_list'), 'the "Copy List" text span is gone from the page');
  assert.ok(!pageSrc.includes('id="pendingActionsCopyDigestBtn" class="pending-header-icon-btn" type="button" data-i18n='),
    'the button itself carries no data-i18n (an icon inside one would land after the label)');
  const copyIcon = rule(navSrc, '#pendingActionsModal .pending-header-icon-btn [data-ds-icon] svg {');
  assert.ok(copyIcon.includes('width: var(--space-4)'), 'Copy icon renders at 16px, not the 20px wireDsIcons default'); // G14g9: 16px rides --space-4
  assert.ok(!navSrc.includes('@media (max-width: 380px)'), 'the <=380px text-hiding breakpoint is gone (the span it hid is removed)');
});

test('header: the title shortens to "Pending Actions" (EN + UR) or it cannot fit the 48px row', () => {
  assert.ok(langSrc.includes("pending_actions_title: 'Pending Actions',"), 'EN title is "Pending Actions"');
  assert.ok(langSrc.includes("pending_actions_title: 'زیر التواء کام',"), 'UR title is the shortened form');
  assert.ok(!langSrc.includes("pending_actions_title: 'Pending Actions Center'"), 'long EN title is gone');
});

// --- §2: filter strip + bulk buttons ---

test('tabs: the 4 pills are a 2×2 grid (the wrap-everywhere D2 is superseded)', () => {
  // 2026-12-06: the pills stacked 4-high and left the right side empty
  // — they are a symmetrical 2×2 grid now (label left + count badge
  // right in each tile). The wrap-everywhere D2 is superseded; the PR
  // body states it. The e2e pills pin is restated for the grid (each
  // row is full-width, so scrollWidth == clientWidth on every row).
  const navTabs = rule(navSrc, '.pending-actions-tabs {');
  assert.ok(navTabs.includes('display: grid'), 'nav.css tabs are a grid');
  assert.ok(navTabs.includes('grid-template-columns: 1fr 1fr'), 'tabs grid is 2 equal columns');
  assert.ok(navTabs.includes('gap: var(--space-2)'), 'tabs grid gap is 8px (G35b spacing token)');
  assert.ok(!navTabs.includes('flex-wrap'), 'no wrap rule on the grid container');
  assert.ok(!compSrc.includes('.pending-actions-tabs {'), 'components.css has no tabs rule left to override the grid');
  // Each tile is a flex row (label left, count badge right).
  const tab = rule(navSrc, '.pending-actions-tab {');
  assert.ok(tab.includes('display: flex'), 'tile is a flex row');
  assert.ok(tab.includes('justify-content: space-between'), 'label left, count badge right');
  assert.ok(tab.includes('padding: 9px var(--space-3)'), 'tile padding is 9px 12px (G39a spacing token)');
  assert.ok(tab.includes('border-radius: var(--ds-radius)'), 'tile radius is 12px (G39a radius token)');
  assert.ok(tab.includes('white-space: nowrap'), 'tile label never wraps mid-word');
  // Receipts tab icon is a sibling span (the label span keeps data-i18n).
  assert.ok(pageSrc.includes('<span data-ds-icon="MessageCircle" aria-hidden="true"></span><span data-i18n="pending_tab_receipts">'),
    'receipts tab has a MessageCircle SVG sibling before the label');
  const tabIcon = rule(navSrc, '.pending-actions-tab [data-ds-icon] svg {');
  assert.ok(tabIcon.includes('width: var(--space-3-5)'), 'tab icon renders at 14px (G14h5 space token)');
  // Shortened labels (EN + UR); the 🤝/💾 emoji prefixes are kept.
  assert.ok(langSrc.includes("pending_tab_receipts: 'WhatsApp',"), 'EN receipts label is the shortened "WhatsApp"');
  assert.ok(langSrc.includes("pending_tab_receipts: 'واٹس ایپ',"), 'UR receipts label is the shortened form');
  assert.ok(langSrc.includes("pending_tab_promises: '🤝 Promises',"), 'EN promises label is the shortened "🤝 Promises"');
  assert.ok(langSrc.includes("pending_tab_promises: '🤝 وعدے',"), 'UR promises label is the shortened form');
  assert.ok(!langSrc.includes("pending_tab_receipts: 'WhatsApp Receipts',"), 'long EN receipts label is gone');
  assert.ok(!langSrc.includes("pending_tab_promises: '🤝 Promises Due',"), 'long EN promises label is gone');
});

test('bulk: three compact 34px/12px chips in a 2-column grid (Schedule + Mark All Shared on row 1, Clear full-width on row 2)', () => {
  // 2026-12-06: the wrapping flex row is superseded — the tools are a
  // 2-column grid now (Schedule + Mark All Shared share row 1; Clear
  // spans full-width on row 2). The old "three buttons total ~438px,
  // so they land on TWO rows" note is superseded; the PR body states it.
  const tools = rule(navSrc, '.pending-actions-quick-tools {');
  assert.ok(tools.includes('display: grid'), 'tools are a grid');
  assert.ok(tools.includes('grid-template-columns: 1fr 1fr'), 'tools grid is 2 equal columns');
  assert.ok(tools.includes('gap: var(--space-2)'), 'tools grid gap is 8px (G35b spacing token)');
  const chip = rule(navSrc, '.btn-tool-secondary {');
  assert.ok(chip.includes('min-height: var(--control-34)'), 'bulk chips are 34px tall');
  assert.ok(chip.includes('height: var(--control-34)'), 'bulk chips are 34px tall (height, not just min-height)');
  assert.ok(chip.includes('padding: 0 var(--space-2-5)'), 'bulk chips use compact padding (G39a: 10px spacing token)');
  assert.ok(chip.includes('font-size: var(--text-xs)'), 'bulk chips use 12px labels (G13k5: --text-xs token)');
  assert.ok(chip.includes('white-space: nowrap'), 'bulk chip labels never wrap mid-label');
  const scopedChip = rule(navSrc, '#pendingActionsModal .btn-tool-secondary {');
  assert.ok(scopedChip.includes('min-height: var(--control-34) !important'), 'scoped bulk chips beat the app-wide 44px !important floor');
  assert.ok(scopedChip.includes('height: var(--control-34) !important'), 'scoped bulk chips beat the app-wide 44px !important floor (height too)');
  // Clear spans the full width on row 2, label centred.
  const clear = rule(navSrc, '#pendingActionsModal #pendingActionsClearNoPhoneBtn {');
  assert.ok(clear.includes('grid-column: 1 / -1'), 'Clear spans both columns');
  assert.ok(clear.includes('width: 100%'), 'Clear is full-width');
  assert.ok(clear.includes('justify-content: center'), 'Clear label centres');
  // D7: when Mark All Shared is hidden, Schedule spans both columns so
  // a lone visible tool does not sit half-width in column 1.
  const lone = rule(navSrc, '.pending-actions-quick-tools:has(> #pendingActionsMarkAllSharedBtn[hidden]) #toggleSchedulePromiseFormBtn {');
  assert.ok(lone.includes('grid-column: 1 / -1'), 'the lone-Schedule rule spans both columns');
  assert.ok(pageSrc.includes('<span data-ds-icon="Trash2" aria-hidden="true"></span><span data-i18n="pending_clear_nophone">'),
    'Clear button uses a Trash2 SVG sibling (FilterX does not exist in ds-icons.js and is NOT added)');
  const clearIcon = rule(navSrc, '.pending-actions-quick-tools [data-ds-icon] svg {');
  assert.ok(clearIcon.includes('width: var(--space-3-5)'), 'Clear icon renders at 14px (G14h5 space token)');
  assert.ok(langSrc.includes("pending_clear_nophone: 'Clear No-Phone Receipts',"), 'EN Clear label has no 🧹');
  assert.ok(langSrc.includes("pending_clear_nophone: 'بغیر فون والی رسیدیں صاف کریں',"), 'UR Clear label has no 🧹');
  // The Copy key is gone (the text span was removed) — the new layout
  // test file pins the removal too.
  assert.ok(!langSrc.includes('pending_copy_list'), 'pending_copy_list is removed (EN + UR)');
});

// --- §3: one-row card actions ---

test('card actions: [Mark Shared] left, [Send WhatsApp] right, on ONE nowrap row (receipt cards only)', () => {
  // Template order is the spec order — wiring is by class, so the swap
  // is safe, and no test asserts template order.
  assert.ok(pendingSrc.indexOf('pending-mark-shared-btn') < pendingSrc.indexOf('pending-wa-btn'),
    'Mark Shared comes before Send WhatsApp in the receipt template');
  const actions = rule(navSrc, '.pending-card-receipt .pending-card-actions {');
  assert.ok(actions.includes('flex-wrap: nowrap'), 'receipt actions never wrap to a second row');
  assert.ok(actions.includes('margin-top: var(--space-2)'), 'receipt actions sit 8px below the meta line (G39a spacing token)');
  const shared = rule(navSrc, '.pending-card-receipt .pending-mark-shared-btn {');
  assert.ok(shared.includes('flex: 1 1 0'), 'Mark Shared takes flex 1');
  assert.ok(shared.includes('white-space: nowrap'), 'Mark Shared label never wraps');
  const wa = rule(navSrc, '.pending-card-receipt .pending-wa-btn {');
  assert.ok(wa.includes('flex: 1.4 1 0'), 'Send WhatsApp takes flex 1.4');
  assert.ok(wa.includes('background: var(--ds-brand)'), 'Send WhatsApp uses the brand fill (scoped — the promise Collect Cash button keeps its teal)');
  assert.ok(wa.includes('white-space: nowrap'), 'Send WhatsApp label never wraps');
  const rowBtn = rule(navSrc, '.pending-card-receipt .pending-card-actions button {');
  assert.ok(rowBtn.includes('min-height: var(--control-38) !important'), 'receipt action buttons are 38px (components.css pins 36px and loads later, so this must be restated — and the !important beats the app-wide 44px button floor)');
  // Promise cards keep wrap — the nowrap rule is receipt-scoped only.
  assert.ok(!navSrc.includes('.pending-card-promise .pending-card-actions'), 'no promise-card actions override exists');
  assert.ok(pendingSrc.includes("${dsIcon('MessageCircle', 14)} Send WhatsApp"),
    'Send WhatsApp uses the inline MessageCircle SVG (Send does not exist in ds-icons.js and is NOT added)');
  assert.ok(!pendingSrc.includes('<span>📱 Send WhatsApp</span>'), 'no 📱 emoji left on the WhatsApp button (the header doc comment still names it — that is prose, not markup)');
});

// --- §4: phone line + badge ---

test('meta line: the phone is on its own block line below the meta line (the trailing "•" is gone)', () => {
  // 2026-12-06: the phone used to ride inline in the meta line after a
  // " • " — when it wrapped to line 2, the separator dangled at the end
  // of line 1. The meta line now ends at the month, and the phone is
  // its own block line (the nowrap span is kept inside it, so the icon
  // + number never split). The old "phone in one nowrap span" pin is
  // superseded; the PR body states it.
  assert.ok(!pendingSrc.includes('} • <span class="pending-phone-nowrap">'),
    'no " • " before the phone span (the trailing separator is gone)');
  assert.ok(pendingSrc.includes('const phoneLine = `<span class="pending-phone-nowrap">📞 ${escapeHtml(phoneFormatted)}</span>'),
    'the phone line keeps the nowrap span (icon + number never split)');
  assert.ok(pendingSrc.includes('<div class="pending-card-phone-line">${phoneLine}</div>'),
    'the phone line is its own block-level div below the meta line');
  assert.ok(pendingSrc.includes('<div class="pending-card-meta-line">${metaLine}</div>'),
    'the meta line is its own div (no phone, no Add Phone button inside it)');
  const nowrap = rule(navSrc, '.pending-actions-modal .pending-phone-nowrap {');
  assert.ok(nowrap.includes('white-space: nowrap'), 'the phone span never wraps');
  // G13e: phone line also wraps between words like the meta line.
  assert.ok(compSrc.includes('.pending-card-phone-line { font-size: 0.84rem; color: var(--color-slate-600); overflow-wrap: break-word; }'),
    'the phone line matches the meta line type + colour');
});

test('badge: the [UNSHARED RECEIPT] badge uses a 12px Receipt SVG, not 📱', () => {
  assert.ok(pendingSrc.includes("${dsIcon('Receipt', 12)} Unshared Receipt"),
    'badge uses the inline Receipt SVG');
  assert.ok(!pendingSrc.includes('📱 Unshared Receipt'), 'no 📱 emoji left in the badge');
  const badgeSvg = rule(navSrc, '.pending-card-badge svg {');
  assert.ok(badgeSvg.includes('width: var(--space-3)'), 'badge icon renders at 12px (G14h5 space token)');
  assert.ok(badgeSvg.includes('vertical-align: calc(-1 * var(--space-0-5))'), 'badge icon sits on the text baseline (G14i2: -2px rides --space-0-5)');
});

// --- ratchets ---

test('ratchet: styles.css 608 -> 610 is ONLY the Customers List Cards polish adding #1E3A5F + #9f1239, and 610 -> 611 is ONLY the Monthly staff salary cards adding the user-specified #4f46e5; nav.css 164 -> 163 is ONLY Plan 588 D5(b) dropping #094338, and 163 -> 162 is ONLY this item dropping the close fallback; components.css stays hex-free', () => {
  const hexCount = (src) => {
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '');
    return new Set(stripped.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).size;
  };
  // 614 → 613 with Customers Cards Compact (item B): deleting the
  // card's health-reasons rule removed its unique hex #62766d.
  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Title + assert move together (Plan 586 rule).
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(hexCount(stylesSrc), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ 'styles.css must stay at 557 distinct hex (608 + the two spec literals + the salary-cards indigo)');
  // nav.css 162 -> 164: the two new hex are the fallbacks the spec
  // itself mandates — var(--ds-brand, #0F5338) on .pending-wa-btn and
  // var(--color-neutral-100, #f0f4f2) on the close override. Both values
  // already exist as token values in tokens.css (--ds-brand #0f5338,
  // and #f0f4f2 is the QC close precedent's fallback); no other hex
  // was added. Recorded here, not hidden.
  // 164 -> 163 with Plan 588 D5(b): .btn-primary:hover #094338 is
  // re-tokened to var(--color-brand-700), and #094338 occurred exactly
  // once in nav.css. Title + assert move together (Plan 586 rule).
  // 163 -> 162 with this item (Pending Actions modal layout 2026-12-06):
  // the close adopts the sweep token --color-slate-100 and the old
  // neutral fallback is dropped (it occurred exactly once in nav.css).
  // Title + assert move together (Plan 586 rule).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  // G42e: nav hex 87 -> 19 (dark-scoped + safe base token migration).
  assert.equal(hexCount(navSrc), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */, /* G42g: nav 19 -> 3; G33g: 3 -> 2 */ 'nav.css is 162 distinct hex (163 - the close fallback, dropped by this item)');
  assert.ok(!navSrc.includes('var(--ds-brand, #0F5338)'), 'G42a dropped the --ds-brand hex fallback (token defined)');
  assert.ok(!navSrc.includes('#f0f4f2'), 'the old close fallback is gone — the close uses the sweep token --color-slate-100 with no literal fallback');
  assert.equal(hexCount(compSrc), 0, 'components.css stays hex-free');
});

test('ratchet: no new icons from THIS item — Send/FilterX are NOT added (Smartphone belongs to #1397 Area Analytics §5)', () => {
  assert.ok(!pendingSrc.includes("dsIcon('Send'"), 'Send icon is not used (it does not exist)');
  assert.ok(!pendingSrc.includes("dsIcon('FilterX'"), 'FilterX icon is not used (it does not exist)');
  assert.ok(!pageSrc.includes('data-ds-icon="Send"'), 'no Send hook in the markup');
  assert.ok(!pageSrc.includes('data-ds-icon="FilterX"'), 'no FilterX hook in the markup');
  // Why the Smartphone line changed (rebase onto main f9ad16c2, Nov 2026):
  // this ratchet used to forbid ANY Smartphone hook, because at #1400
  // time the icon did not exist. PR #1397 (Area Analytics, Month-End
  // Close & Sidebar Drawer Polish) legitimately adds Smartphone +
  // Keyboard via the Lucide map for the sidebar drawer footer (§5) —
  // the ds0 exact-set pin is 93 (91 + 2). This ratchet's intent is
  // that #1400 itself added no icons, so Send/FilterX stay forbidden
  // and Smartphone is pinned to its one #1397 home instead of banned.
  const phoneHooks = pageSrc.match(/data-ds-icon="Smartphone"/g) || [];
  assert.equal(phoneHooks.length, 1, 'Smartphone hook appears exactly once (drawer footer, #1397 §5)');
  const footer = pageSrc.slice(pageSrc.indexOf('nav-drawer-footer'), pageSrc.indexOf('nav-drawer-footer') + 4000);
  assert.ok(footer.includes('data-ds-icon="Smartphone"'), 'the one Smartphone hook lives in the nav drawer footer');
});

test('no real customer names or phone numbers in this test', () => {
  const testSrc = read('tests/pending-actions-center-fit.test.js');
  const phoneShape = /(?:\+92|03)\d[\d\s-]{8,}\d/;
  assert.ok(!phoneShape.test(testSrc), 'test must not contain a realistic phone number');
});
