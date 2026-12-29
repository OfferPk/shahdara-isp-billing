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
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// Sharafat 95 — physical left/margin-left/border-left CSS does not mirror
// in Urdu mode. styles.css + nav.css convert in place to logical
// properties (margin-inline-start/end, padding-inline-start/end,
// border-inline-start/end, inset-inline-start/end, text-align:start,
// scroll-padding-inline-start); asymmetric 4-value shorthands rewrite to
// logical longhands; the redundant [dir=rtl] margin overrides are deleted.
//
// Port of the implementer's repro (~/workspace/.sharafat95-scratch/repro.mjs):
// the `ruleHas` any-occurrence matcher, not a first-occurrence extractor —
// some selectors appear in several rules (e.g. .customer-view-toggle),
// and the first occurrence is not always the one carrying the property.
// Fixture data: none — pure CSS-source assertions, no names or numbers.
//
// Disclosed follow-ups (not this item): 169 occurrences in 10 other CSS
// files stay physical; asymmetric border-radius stays un-mirrored; FABs
// mirror by judgement call (D6(a)); the sidebar-offset fix changes the
// desktop RTL layout (R11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const nav = read('nav.css');

// Does ANY rule whose selector list contains `selector` declare a property
// matching `propRe`? Scans every occurrence. Handles the minified
// styles.css:1 blob (`sel{...}`) and spaced rules alike.
function ruleHas(css, selector, propRe) {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(esc + '\\s*\\{[^}]*' + propRe);
  return re.test(css);
}
const L = (p) => `\\b${p}\\s*:`;
const hasLogical = (css, sel, prop) => ruleHas(css, sel, L(prop));
const hasPhysical = (css, sel, prop) => ruleHas(css, sel, `(?<![\\w-])${prop}\\s*:`);

function hexCount(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(noComments.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []).size;
}

// --- F1–F13: the bug's facets ---
test('F1 privacy pill mirrors (margin-inline-start:auto)', () => {
  assert.ok(hasLogical(styles, '.privacy-pill', 'margin-inline-start'),
    'styles.css .privacy-pill still margin-left:auto');
});

test('F2 month-card chevron mirrors (summary::after margin-inline-start:auto)', () => {
  assert.ok(hasLogical(styles, '.month-card summary::after', 'margin-inline-start'),
    'styles.css .month-card summary::after still margin-left:auto');
});

test('F3 no-record dot mirrors (margin-inline-start:auto)', () => {
  assert.ok(hasLogical(styles, '.no-record-dot', 'margin-inline-start'),
    'styles.css .no-record-dot still margin-left:auto');
});

test('F4 toast accent mirrors (border-inline-start)', () => {
  assert.ok(hasLogical(styles, '.toast:not([hidden])', 'border-inline-start'),
    'styles.css .toast:not([hidden]) still border-left:4px');
});

test('F5 payment-allocation accent mirrors (border-inline-start)', () => {
  assert.ok(hasLogical(styles, '.payment-allocation', 'border-inline-start'),
    'styles.css .payment-allocation still border-left:2px');
});

test('F6 receipt-reminder accent mirrors (border-inline-start)', () => {
  assert.ok(hasLogical(styles, '.receipt-reminder', 'border-inline-start'),
    'styles.css .receipt-reminder still border-left:3px');
});

test('F7 customer-select text mirrors (text-align:start)', () => {
  assert.ok(ruleHas(styles, '.customer-select', 'text-align\\s*:\\s*start'),
    'styles.css .customer-select still text-align:left');
});

test('F8 sidebar offset mirrors (margin-inline-start:250px / 72px)', () => {
  // Biggest defect: the content margin sat on the physical left while the
  // drawer sits on the right in RTL, leaving a 250px dead strip.
  assert.match(nav, /margin-inline-start\s*:\s*250px/,
    'nav.css content offset still margin-left:250px');
  assert.match(nav, /margin-inline-start\s*:\s*72px/,
    'nav.css collapsed-rail offset still margin-left:72px');
});

test('F9 border-color-only overrides mirror (border-inline-start-color)', () => {
  assert.ok(hasLogical(styles, '.statement-summary-card.balance-overdue', 'border-inline-start-color'),
    'statement-summary-card.balance-overdue still border-left-color');
  assert.ok(hasLogical(styles, '.business-health-positive', 'border-inline-start-color'),
    'business-health-positive still border-left-color');
  assert.ok(hasLogical(styles, '#fhlFullHistoryList .payment-row.hist-type-payment', 'border-inline-start-color'),
    'fhl hist-type-payment still border-left-color');
});

test('F10 sticky first column mirrors (inset-inline-start:0)', () => {
  assert.ok(hasLogical(styles, '.table-scroll th:first-child, .table-scroll td:first-child', 'inset-inline-start'),
    'styles.css sticky first column still left:0');
});

test('F11 floating panels mirror (inset-inline-end:0)', () => {
  assert.ok(hasLogical(styles, '.help-tip-content', 'inset-inline-end'),
    'help-tip still right:0');
  assert.ok(hasLogical(styles, '.tx-export-options', 'inset-inline-end'),
    'export dropdown still right:0');
});

test('F12 list indents mirror (padding-inline-start)', () => {
  assert.ok(hasLogical(styles, '.bill-audit ol', 'padding-inline-start'),
    'bill-audit list still padding-left');
  assert.ok(hasLogical(styles, '.incident-audit ol', 'padding-inline-start'),
    'incident-audit list still padding-left');
});

test('F13 all flex spacers mirror (margin-inline-start:auto)', () => {
  const spacers = [
    '.online-snapshot-values strong', '.service-state-counts', '.pagination-size-label',
    '.customer-view-toggle', '.qc-receipt-ref', '.customer-filter-head .filter-help',
    '.dc-attainment-wrap', '.oqs-mark', '.profile-detail-section summary::after',
    '.profile-accordion summary::after', '.drawer-technical-summary::after',
  ];
  for (const s of spacers) {
    assert.ok(hasLogical(styles + '\n' + nav, s, 'margin-inline-start'),
      `${s} still margin-left:auto`);
  }
});

// --- F14–F18: asymmetric padding/margin SHORTHANDS ---
// The prep called the other shorthands symmetric — wrong: 14 asymmetric
// 4-value shorthands hide physical left/right values. 6 are COUPLED to
// conversions in this item (converting the button without the input
// padding would create a new RTL bug); 8 are the same bug class in the
// same two files. All rewrite to logical longhands, LTR-identical.
test('F14 customer-card-controls shorthand mirrors (padding-inline-start:50px)', () => {
  assert.ok(ruleHas(styles, '.customer-card-controls', 'padding-inline-start\\s*:\\s*50px'),
    'the base shorthand padding:0 var(--space-2-5) 2px 50px still pins 50px to the physical left');
});

test('F15 search-input paddings mirror (padding-inline-end:36px)', () => {
  assert.ok(ruleHas(styles, '.qc-search-input', 'padding-inline-end\\s*:\\s*36px'),
    'qc-search-input still reserves 36px on the physical right');
  assert.ok(ruleHas(styles, '.fcs-search-input', 'padding-inline-end\\s*:\\s*36px'),
    'fcs-search-input still reserves 36px on the physical right');
});

test('F16 dismiss/chevron paddings mirror (44px / 26px)', () => {
  assert.ok(ruleHas(styles, '.eds-summary-panel', 'padding-inline-end\\s*:\\s*44px'),
    'eds panel still reserves 44px on the physical right');
  assert.ok(ruleHas(styles, '#quickCollectModal.qc-success-open .qc-receipt-card .qc-area-select', 'padding-inline-end\\s*:\\s*26px'),
    'qc area-select still reserves 26px on the physical right');
});

test('F17 service-state-counts shorthand mirrors (padding-inline-start:var(--space-2-5))', () => {
  assert.ok(ruleHas(styles, '.service-state-counts', 'padding-inline-start\\s*:\\s*var\\(--space-2-5\\)'),
    'service-state-counts shorthand padding:0 5px 0 var(--space-2-5) still pins var(--space-2-5) to the physical left');
});

test('F18 remaining asymmetric shorthands mirror', () => {
  const shorthands = [
    [styles, '.archived-unarchive-button', 'margin-inline-start\\s*:\\s*49px'],
    [styles, '.table-filter-count', 'margin-inline-start\\s*:\\s*auto'],
    [styles, '.owner-command-toggle .local-only-badge', 'margin-inline-start\\s*:\\s*auto'],
    [styles, '.scc-record-button', 'margin-inline-end\\s*:\\s*var\\(--space-2\\)'],
    [styles, '.customer-technical-grid .secondary-button', 'padding-inline-end\\s*:\\s*30px'],
    [styles, '.global-result-actions', 'padding-inline-start\\s*:\\s*var\\(--space-3\\)'],
    [nav, '.nav-drawer-group-title', 'margin-inline-start\\s*:\\s*var\\(--space-2-5\\)'], // G39a: 10px spacing token
    [nav, '.speed-dial-action', 'padding-inline-end\\s*:\\s*var\\(--space-4\\)'], // G39a: 16px spacing token
  ];
  for (const [css, sel, prop] of shorthands) {
    assert.ok(ruleHas(css, sel, prop), `${sel} shorthand still pins a physical left/right value`);
  }
});

// --- F19: redundant [dir=rtl] margin overrides are removed (D5(a)) ---
test('F19 redundant [dir=rtl] margin overrides are gone', () => {
  assert.ok(!nav.includes('[dir="rtl"] .topbar-actions,'),
    'redundant [dir=rtl] .topbar-actions margin override survives');
  assert.ok(!nav.includes('[dir="rtl"] .nav-drawer-badge,'),
    'redundant [dir=rtl] .nav-drawer-badge margin override survives');
  assert.ok(!nav.includes('[dir="rtl"] .more-menu-badge,'),
    'redundant [dir=rtl] .more-menu-badge margin override survives');
  assert.ok(!nav.includes('[dir="rtl"] .qc-search-clear,'),
    'redundant [dir=rtl] qc-search-clear / fcs-search-clear rule survives');
});

// --- F20: the margin-left:0 breakpoint overrides convert ---
// Converting the base (margin-inline-start:auto) without the breakpoint
// override (margin-left:0) would leave the override zeroing the wrong
// side in RTL only — LTR tests stay green, the RTL layout breaks.
test('F20 margin-left:0 breakpoint overrides convert', () => {
  const overrides = [
    '.pagination-size-label', '.customer-view-toggle',
    '.customer-view-row .customer-view-toggle', '.online-snapshot-values strong',
  ];
  for (const s of overrides) {
    assert.ok(!hasPhysical(styles, s, 'margin-left'),
      `${s} still carries a physical margin-left`);
    assert.ok(ruleHas(styles, s, 'margin-inline-start\\s*:\\s*0'),
      `${s} has no margin-inline-start:0 override`);
  }
});

// --- C/S: guards and controls ---
// Plan 588 D5(b) re-pins nav.css 164 -> 163: .btn-primary:hover #094338
// (its only occurrence) is re-tokened to var(--color-brand-700).
// Title + assert move together (Plan 586 rule).
test('C1 hex pins hold (styles.css 557 / nav.css 162, no new hex)', () => {  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
  // baselines' #16745a/#0b624b deleted, #6caa91/#97d7bd/#1a5845
  // re-tokened to var(--green). Five distinct hex leave, none added.
  // 608 → 610 with the Customers List Cards polish (D2): exactly the
  // two spec-literal name colours #1E3A5F (navy) + #9f1239 (rose-800).
  // Re-pin (Monthly staff salary cards 2026-12-08): styles hex 610 → 611 — the item adds exactly one user-specified hex, the indigo #4f46e5 card top-border accent; all other colours enter through tokens.
  // Re-pin (G42f styles hex): styles distinct hex 611 -> 603 — the
  // brand/emerald/status literals ride non-flipping tokens.
  // Re-pin (G42h styles hex2): styles distinct hex 603 -> 601 — the
  // long-form white/neutral literals ride non-flipping tokens.
  assert.equal(hexCount(styles), 324 /* QC payable CSS batch distinct -1 */ /* Customers C3 row-sub rides muted-ink token */ /* G14k16 Naming-B willow/laurel/ashfern/celadon/amberwood/stonefern/meadow/acacia hues ride */ /* G14k15 Naming-B pewter/harbor/chiffon/ochre/evergreen/jade hues ride */ /* G14k14 Naming-B myrtle/lichen/eucalyptus/seafoam/graphite hues ride */ /* G14k13 Naming-B sky/juniper/spruce/cedar/frost hues ride */ /* G14k12 Naming-B mint/forest/fern/moss/peach hues ride */ /* G14k11 Naming-B pine/rose/mint/cream/archive hues ride */ /* G14k10 Naming-B danger/slate/dim/mist hues ride */ /* G14k9 Naming-B rust/mist/slate hues ride */ /* G14k8 Naming-B heading/amber/mist hues ride */ /* G14k7 Naming-B paid/offline hues ride */ /* G14k6 Naming-B four-site hues ride */ /* G14k5 Naming-B mist/slate/sage hues ride */ /* G14k4 Naming-B five-site hues ride */ /* G14k3 Naming-B five-site hues ride */ /* G14k2 Naming-B five-site hues ride */ /* G14k1 Naming-B next ride */ /* G14k0 Naming-B next ride */ /* G14j9 Naming-B next ride */ /* G14j8 Naming-B next hues ride */ /* G14j7 Naming-B first hues ride */ /* G14j6 warning-border+success-ink ride */ /* G14j5 pending ink+border ride */ /* G14j4 success-border-soft fully ridden; G14j3 danger-border-soft fully ridden */, /* G14j2 danger-ink-deep fully ridden */ `styles.css hex count moved (${hexCount(styles)})`);
  // Pending Actions modal layout 2026-12-06 re-pins nav.css 163 -> 162: the close adopts the sweep token --color-slate-100 and the old #f0f4f2 fallback is dropped (its only occurrence).
  // G42a: nav hex 162 -> 87 (exact/near token migration + defined-token fallback drop).
  // G42e: nav hex 87 -> 19 (dark-scoped + safe base token migration).
  assert.equal(hexCount(nav), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */, `nav.css hex count moved (${hexCount(nav)})`);});

test('C2 numeric columns stay right-aligned (text-align:right untouched)', () => {
  assert.ok(ruleHas(styles, '.transaction-amount', 'text-align\\s*:\\s*right'),
    '.transaction-amount lost its right alignment');
  assert.ok(ruleHas(styles, '.payment-amount', 'text-align\\s*:\\s*right'),
    '.payment-amount lost its right alignment');
  assert.ok(ruleHas(styles, '.statement-table .col-num', 'text-align\\s*:\\s*right'),
    '.statement-table .col-num lost its right alignment');
});

test('C3 RTL override block untouched (drawer/nav already mirrored there)', () => {
  assert.ok(nav.includes('[dir="rtl"] .nav-drawer,'), 'the [dir=rtl] drawer override is gone');
  assert.ok(nav.includes('transform: translateX(100%)'), 'the drawer RTL transform is gone');
});

test('C4 centring rules untouched (left:50% + translateX(-50%) is direction-neutral)', () => {
  assert.ok(ruleHas(styles, '.toast', 'left\\s*:\\s*50%'), 'a centring rule was converted');
  assert.match(styles, /transform:\s*translateX\(-50%\)/, 'the centring transform is gone');
});

test('C5 symmetric rules untouched (left+right pairs are direction-neutral)', () => {
  // G13y4 re-pin: the symmetric pair now rides the inset-inline
  // shorthand at the same 24px value — still direction-neutral,
  // one declaration instead of two.
  assert.ok(ruleHas(styles, '.global-customer-results', 'inset-inline\\s*:\\s*24px'),
    'a symmetric left/right pair was touched for no gain');
});

test('C6 print rules untouched (left:0 !important full-bleed)', () => {
  assert.ok(styles.includes('body.printing-batch #batchReceiptModal'),
    'a print rule was touched');
});

test('C7 braces balanced in styles.css + nav.css', () => {
  assert.equal((styles.match(/\{/g) || []).length, (styles.match(/\}/g) || []).length,
    'styles.css brace mismatch');
  assert.equal((nav.match(/\{/g) || []).length, (nav.match(/\}/g) || []).length,
    'nav.css brace mismatch');
});

test('S1 EN/UR parity holds (4,669 / 4,669 — Round 2 D9 net −1, Quick Collect polish +4 keys, Plan 582 −6 orphan keys)', () => {
  // The prep hardcoded 4,574 — stale on this base; this base was
  // 4,672/4,672 (verified by import), unchanged by this CSS-only
  // item. Round 2 (D9) moves it to 4,671/4,671: two keys deleted,
  // one added. Quick Collect polish (2026-11-17) adds 4 keys
  // (EN + UR), so the count moves to 4,675/4,675. Plan 582 (D1(b))
  // deletes the six orphan dash_tile_collect_*/dash_tile_closing_*
  // keys, so the count moves to 4,669/4,669.
  // Plan 584: +38 ledger_filter_* keys — parity 4,669 → 4,707/4,707.
  // Plan 585: +16 global_search_* keys — parity 4,707 → 4,723/4,723.
  // Plan 586: drawer_settings deleted (dead key) — parity 4,723 → 4,722/4,722.
  // Re-pin (Reports Closing polish): parity 5,223 → 5,229 — the item adds exactly one i18n key, dash_khata_open ('Open Khata Closing ›'), EN + UR. The Reports Register polish (+5 keys) merged first, so this re-pin lands at 5,231 (was 5,229 via Reports Closing).
  // Re-pin (Voice payment mic permission flow 2026-12-10): parity 5,411 → 5,415 — the item adds exactly four i18n keys, voice_mic_busy + voice_mic_guide_steps + voice_mic_guide_title + voice_mic_recheck, EN + UR.
  // Re-pin (Bill card rebase 2026-11-23): parity 5,229 → 5,231 — L adds 2 keys, prof_hist_snapshot_footnote + prof_hist_due_on, EN + UR.
  // Re-pin (Billing history rebase 2026-11-23): parity 5,231 → 5,234 — M adds 3 keys, prof_hist_empty_months + prof_hist_mark_paid + prof_hist_empty_custom, EN + UR.
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,271 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
  // Re-pin (Receipt screenshot history 2026-12-01): parity 5,271 → 5,290 — the item adds 19 i18n keys, receipt_img_* (filter/search/badge/refresh/delete/toasts/device-note/stale/empty/dialog/note/evicted), EN + UR.
  // Re-pin (Monthly staff salary cards 2026-12-08): parity 5,317 → 5,321 — the item adds four i18n keys, payroll_salary_*, EN + UR.
  // Re-pin (Payroll tab polish 2026-12-08): parity 5,321 → 5,327 — the item adds six i18n keys, payroll_estimated + payroll_paid + payroll_remaining + payroll_no_payments_yet + payroll_payment_one + payroll_payment_many, EN + UR.
// Re-pin (Standalone Wada section 2026-12-08): parity 5,327 → 5,347 — the item adds twenty i18n keys, wada_*, EN + UR.
// Re-pin (Installations section 2026-12-09): parity 5,347 → 5,360 — the item adds thirteen i18n keys, inst_*, EN + UR.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): parity 5,360 → 5,365 — the item adds five i18n keys, visitwin_*_short, EN + UR.
// Re-pin (Pending Actions modal layout 2026-12-06): parity 5,365 → 5,364 — removes exactly one i18n key, pending_copy_list, EN + UR.
// Re-pin (Bottom-sheet picker 2026-12-06): parity 5,410 → 5,411 — the item adds exactly one i18n key, picker_select_mohalla, EN + UR.
// Re-pin (Gemini API Keys settings 2026-12-10): parity 5,415 → 5,449 — the item adds 34 i18n keys, gemini_keys_*, EN + UR.
// Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,482 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6113 /* batch23 +13 keys */, 'EN key count moved');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6113 /* batch23 +13 keys */, 'UR key count moved');});

test('S2 logical-property precedent already exists (conversion follows it)', () => {
  assert.match(styles, /margin-inline-start/, 'no margin-inline-start precedent in styles.css');
  assert.match(nav, /margin-inline-start/, 'no margin-inline-start precedent in nav.css');
});

// --- 360px-RTL source pin (R6): arithmetic, not pixels —
// no layout engine runs in Node. The sidebar-offset conversion removes
// the 250px dead strip in RTL, and Sharafat 90's dot-only pill keeps the
// phone topbar inside 360px. On-phone check stays the user's.
test('360px RTL: no physical sidebar offset remains, dot-only pill intact', () => {
  assert.ok(!/margin-left\s*:\s*250px/.test(nav), 'a 250px physical content offset survives in nav.css');
  assert.ok(!/margin-left\s*:\s*72px/.test(nav), 'a 72px physical collapsed-rail offset survives in nav.css');
  assert.ok(styles.includes('#networkStatusPill{width:32px;height:32px;padding:0;justify-content:center}'),
    'Sharafat 90 dot-only pill rule is gone (the 360px topbar budget breaks)');
});
