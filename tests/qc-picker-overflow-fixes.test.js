// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// QC picker overflow — user-told CSS bugfix, 2026-11-19.
//
// Five overflow/alignment defects on the Quick Collect Cash picker
// (the list view, NOT the success receipt screen):
//  1. Top buttons: the fixed 44px height clipped "Tag new customers"
//     to a 3rd line spilling below the border. The height is gone
//     (min-height 44px stays), the icon sits inline-left
//     (flex-wrap: nowrap + icon flex: none) and the text wraps to
//     at most 2 lines INSIDE the border. QC list polish (2026-12-05,
//     item 1, parent D1): the buttons are sleek single-line 12px at
//     36px now — a modal-local density exception to the 44px floor.
//     Single-line IS achievable at 12px (the 2026-11-19 "not
//     achievable" note was measured at 0.85rem; at 12px both labels
//     fit with 6-23px spare, EN + UR, probe-measured at 360px).
//  2. Filter dropdowns: native <select>s clip — the fix is label text
//     + font, not CSS. Sort labels shortened EN+UR, 13px scoped to
//     the filter row only; mohalla options are count-only and the
//     pending PKR moved to the summary line under the pills.
//  3. Filter pills: the row squeezed the chips instead of scrolling,
//     so the count badges sat ~0-2px from the pill borders.
//     flex-shrink: 0 + padding 5px 12px restores the designed
//     QC-7 scroll. Disclosed: "Paid 84" sits ~30-64px past the right
//     edge until the row is scrolled.
//  4. Search input: the 🔍 was the placeholder's first character, so
//     the caret overlapped it and widening the padding could never
//     clear it. A real ds-icon 'Search' element now sits at 12px and
//     the input clears it with scoped 38px; the 🔍 leaves the
//     placeholder (EN+UR values).
//  5. Summary banner: "Today: PKR 800 • Round: 0" + "Day Summary"
//     wrapped. The banner keeps flex-wrap (the long case would
//     overflow ~109px under nowrap) and gains justify-content:
//     space-between + a right-aligned button; the '•' separator is
//     deleted. One line holds for small figures only; long figures
//     wrap with the button right-aligned on its own row.
//
// This file pins NO parity total and asserts NO parity (602 pattern):
// it must contain neither the current- nor the previous-total bare
// digits (plan591 G5a sweep — see the self-guard, which builds them
// from split literals so this file never carries them).
// Generic fixtures only: Test Customer, pattern-fake 03012345678.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  quickCollectMohallaFilterSummaryText,
  quickCollectMohallaFilterCountOptionsHtml,
  quickCollectMohallaPendingCounts,
} from '../quick-collect-mohalla-filter.js';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const html = read('index.html');
const navLang = read('nav-language.js');
const mohallaFilterSrc = read('quick-collect-mohalla-filter.js');
const wiringSrc = read('nav-quick-collect.js');
const collectSetupSrc = read('collect-setup.js');
const { en, ur } = TRANSLATIONS;

// Same shape as the repo's own ruleBlock helpers: the first rule
// block for a selector.
function ruleBlock(css, selector) {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `missing ${selector} rule`);
  return css.slice(at, css.indexOf('}', at));
}

// Comment-stripped rule text — prose in comments must never satisfy
// a declaration check (the tightening test's false-green trap:
// 'height: 44px' matches 'min-height: 44px' and comment prose).
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
// A standalone `height:` declaration — never 'min-height:' (the char
// before `height` must be a start, ';' or newline, never '-').
const hasStandaloneHeight = (block) => /(^|[;\n])\s*height\s*:/.test(stripComments(block));

// --- Item 1: top buttons ----------------------------------------------
test('C1 top buttons are sleek single-line 11.5px at 44px; no fixed height, nowrap icon inline-left', () => {
  // QC list polish (2026-12-05, item 1, parent D1): 12px single-line
  // buttons at 36px — a modal-local density exception to the 44px
  // floor (user-specified). Single-line IS achievable at 12px (the
  // 2026-11-19 "not achievable" note was measured at 0.85rem).
  // QC list view 3 glitches (2026-12-05, parent G4): 12px -> 11.5px,
  // gap 8px -> 5px, padding 10px -> 8px — at 12px the Tag label's
  // final 's' crowded the right edge (probe-measured at 360px);
  // at 11.5px the 's' sits 9.5px clear of the border, so the
  // CSS-only fix landed and the label stays 'Tag new customers'.
  // display: inline-flex is REQUIRED: gap is inert without a flex
  // container.
  const tiles = ruleBlock(styles, '#quickCollectModal .qc-top-actions .bc-open-btn,');
  assert.ok(tiles.includes('min-height: 44px !important'), 'the tiles must be 44px');
  assert.ok(!hasStandaloneHeight(tiles), 'the tiles must carry NO fixed height declaration — the button grows past 36px instead of clipping');
  assert.ok(tiles.includes('flex-wrap: nowrap'), 'the icon must sit inline-left, not on its own line');
  assert.ok(tiles.includes('white-space: nowrap'), 'the label must stay on one line');
  assert.ok(tiles.includes('font-size: 11.5px'), 'the labels must be 11.5px');
  assert.ok(tiles.includes('gap: 5px'), 'the icon-label gap must be 5px');
  assert.ok(tiles.includes('padding: 7px var(--space-2)'), 'the button padding must be 7px 8px');
  assert.ok(tiles.includes('display: inline-flex'), 'the buttons must be inline-flex — gap is inert without a flex container');
  assert.ok(tiles.includes('align-items: center'), 'the icon and label must centre vertically');
  const icon = ruleBlock(styles, '#quickCollectModal .qc-top-actions .bc-open-btn > span,');
  assert.ok(icon.includes('flex: none'), 'the icon span must not shrink');
  assert.ok(!styles.includes('Single-line is NOT achievable'), 'the stale 2026-11-19 comment must be gone');
});

test('C1 labels unchanged: Bulk Collect Cash + Tag new customers still render', () => {
  assert.ok(read('bulk-collect.js').includes('Bulk Collect Cash'), 'the Bulk title must stay');
  assert.ok(read('new-customer-tag-sheet.js').includes('Tag new customers'), 'the Tag title must stay');
});

// --- Item 2: filter dropdowns ------------------------------------------
test('C2 sort labels are shortened EN+UR and the selects run at scoped 16px', () => {
  assert.equal(en.qc2_sort_amount, 'Highest dues', 'EN sort must read Highest dues');
  assert.equal(en.qc2_sort_oldest, 'Oldest due', 'EN sort must read Oldest due');
  assert.equal(ur.qc2_sort_amount, 'زیادہ بقایا پہلے', 'UR sort must be shortened too');
  assert.equal(ur.qc2_sort_oldest, 'پرانا بقایا پہلے', 'UR sort must be shortened too');
  assert.ok(html.includes('>Highest dues</option>'), 'the markup fallback must be the short label');
  assert.ok(html.includes('>Oldest due</option>'), 'the markup fallback must be the short label');
  const scoped = ruleBlock(styles, '.qc-filter-row-2col .qc-input {');
  // Phase 4 G12 (4g-2): scoped size raised 13px -> 16px (iOS focus
  // zoom guard); the 36px height/line-height fit is unchanged.
  assert.ok(scoped.includes('font-size: 16px'), 'the filter-row selects must be 16px');
  // QC list view 3 glitches (2026-12-05, parent G3): the 10px
  // vertical padding left a 14px content box for a ~15.6px line
  // box, so the 'g' descender clipped. padding-block: 0 grows
  // the content box to 34px (probe-measured at 360px, visually
  // confirmed). The line-height is pinned as RULE TEXT, not
  // computed style: Blink reports computed line-height "normal"
  // for <select> even with an explicit value.
  assert.ok(scoped.includes('padding-block: 0'), 'the filter-row selects must have no vertical padding — the descender needs the full 34px content box');
  assert.ok(scoped.includes('line-height: 36px'), 'the filter-row selects must declare a 36px line-height');
  const base = ruleBlock(styles, '.qc-input {');
  assert.ok(base.includes('font-size: 1rem'), 'the shared .qc-input must stay 1rem — the scoped size is never global');
});

const MOHALLAS = ['BANII', 'GANGALL', 'KISHTII'];
function pickerEntries() {
  return [
    { id: 'CUST-1', name: 'Ali One', customerNumber: 1, mohalla: 'BANII', area: 'BANII', totalDues: 3000 },
    { id: 'CUST-2', name: 'Zara Nine', customerNumber: 2, mohalla: 'BANII', area: 'BANII', totalDues: 2000 },
    { id: 'CUST-3', name: 'Bilal Two', customerNumber: 3, mohalla: 'GANGALL', area: 'GANGALL', totalDues: 1500 },
  ];
}

test('C2 mohalla options are count-only; the pending PKR rides the summary line', () => {
  const counts = quickCollectMohallaPendingCounts(pickerEntries(), MOHALLAS);
  const options = quickCollectMohallaFilterCountOptionsHtml(counts, '');
  assert.ok(options.includes('<option value="">All (3)</option>'), 'the All option must be count-only');
  assert.ok(options.includes('BANII (2)</option>'), 'row options must be count-only');
  assert.ok(!options.includes('PKR'), 'no PKR may remain in any option label');
  assert.equal(
    quickCollectMohallaFilterSummaryText(pickerEntries(), '', counts.totalPendingPkr),
    '3 customers · <strong>PKR 6,500</strong>',
    'no filter: the summary line reads the pool total',
  );
  assert.equal(
    quickCollectMohallaFilterSummaryText(pickerEntries(), 'BANII', 5000),
    '3 customers in BANII · <strong>PKR 5,000</strong>',
    'filtered: the summary line reads that mohalla total',
  );
  assert.equal(
    quickCollectMohallaFilterSummaryText(pickerEntries(), 'BANII'),
    '3 customers in BANII',
    'no PKR passed: the old callers strings are unchanged',
  );
  assert.ok(
    /quickCollectMohallaFilterSummaryText\(\s*picked\.customers, '', counts\.totalPendingPkr, qcLookupLabels\(\),?\s*\)/.test(wiringSrc),
    'the picker caller must pass the pool PKR with no filter',
  );
  assert.ok(
    /quickCollectMohallaFilterSummaryText\(\s*picked\.customers, activeMohallaFilter, row \? row\.pendingPkr : 0, qcLookupLabels\(\),?\s*\)/.test(wiringSrc),
    'the picker caller must pass the row PKR when filtered',
  );
});

// --- Item 3: filter pills ------------------------------------------------
test('C3 filter chips do not shrink and carry 5px 12px', () => {
  const chip = ruleBlock(styles, '.quick-collect-filter-chip {');
  assert.ok(chip.includes('flex-shrink: 0'), 'the chips must not shrink — the row scrolls instead');
  assert.ok(chip.includes('padding: 5px var(--space-3)'), 'the chips must carry the px-3 breathing room');
  assert.ok(chip.includes('min-height: 44px'), 'the 44px tap target stays');
  const row = ruleBlock(styles, '.qc-filter-pills {');
  assert.ok(row.includes('overflow-x: auto'), 'the pill row must still scroll horizontally');
});

// --- Item 4: search input -------------------------------------------------
test('C4 the magnifier is a separate icon; the placeholder carries no 🔍; the input clears it', () => {
  assert.ok(html.includes('<span class="qc-search-icon" data-ds-icon="Search" aria-hidden="true">'), 'the search box must carry a real icon element');
  assert.ok(!en.qc_search_placeholder.includes('🔍'), 'the EN placeholder must drop the emoji');
  assert.ok(!ur.qc_search_placeholder.includes('🔍'), 'the UR placeholder must drop the emoji');
  assert.equal(en.qc_search_placeholder, 'Search #ID, name, or phone', 'the EN placeholder keeps its words');
  assert.ok(!html.includes('placeholder="🔍'), 'the markup placeholder must drop the emoji too');
  const icon = ruleBlock(styles, '.qc-search-icon {');
  assert.ok(icon.includes('position: absolute'), 'the icon must be positioned over the input');
  assert.ok(icon.includes('inset-inline-start: 12px'), 'the icon must sit at 12px');
  assert.ok(icon.includes('pointer-events: none'), 'the icon must never eat clicks');
  const iconSvg = ruleBlock(styles, '.qc-search-icon svg {');
  assert.ok(iconSvg.includes('width: 18px'), 'the icon must be 18px');
  const scoped = ruleBlock(styles, '#quickCollectModal .qc-search-input {');
  assert.ok(scoped.includes('padding-inline-start: 38px'), 'the Quick Collect search must clear the icon with 38px');
  assert.ok(!collectSetupSrc.includes('qc-search-icon'), 'the shared collect-setup search keeps no icon');
  const baseInput = ruleBlock(styles, '.qc-search-input {');
  assert.ok(baseInput.includes('padding-inline-start: var(--space-3)'), 'the shared input keeps 12px — the 38px is scoped, never global');
});

// --- Item 5: summary banner ----------------------------------------------
test('C5 the banner is a grid: Today over Round on the left, Day Summary spanning both rows on the right', () => {
  // QC list view 3 glitches (2026-12-05, parent G2): the flex +
  // wrap layout wrapped the button onto a second row once Today
  // grew — the grid stacks Today (row 1) + Round (row 2) on the
  // left and spans the Day Summary button across both rows on
  // the right, vertically centred. The banner is 46px by design
  // (probe-measured at 360px), not the 38px one-line row.
  const banner = ruleBlock(styles, '.qc-round-banner {');
  assert.ok(banner.includes('display: grid'), 'the banner must be a grid');
  assert.ok(banner.includes('grid-template-columns: minmax(0, 1fr) auto'), 'the banner must be one flexible column + the button column');
  assert.ok(!banner.includes('flex-wrap'), 'the banner must carry no flex-wrap — the wrap valve is gone with the flex layout');
  assert.ok(!styles.includes('.qc-round-banner .rtt-round-totals::before {'), 'the • separator rule must be gone');
  const line = ruleBlock(styles, '.qc-round-banner .dtp-line {');
  assert.ok(line.includes('grid-row: 1'), 'Today must sit on grid row 1');
  const round = ruleBlock(styles, '.qc-round-banner .rtt-round-totals {');
  assert.ok(round.includes('grid-row: 2'), 'Round must sit on grid row 2');
  assert.ok(round.includes('font-size: 0.7rem'), 'Round must be the smaller subtext');
  const button = ruleBlock(styles, '.qc-round-banner .eds-summary-button {');
  assert.ok(button.includes('grid-row: 1 / span 2'), 'the button must span both rows');
  assert.ok(button.includes('align-self: center'), 'the button must centre vertically against the two lines');
  assert.ok(button.includes('padding: 0 var(--space-2)'), 'the button padding must be tightened to 0 8px');
  assert.ok(button.includes('min-height: 44px !important'), 'the button must reach 44px');
  assert.ok(html.includes('Day Summary'), 'the Day Summary label must stay');
});

// --- G1: hidden help popover stays hidden on the PICK step -----------
test('G1 the hidden help popover is display:none on the pick step too (6-fixes guard dependency)', () => {
  // QC list view 3 glitches (2026-12-05, parent G1): the blob under
  // the X on the list view is the SAME single shared
  // #qcSuccessHelpPopover — the 6-fixes guard kills it on every
  // step, so this PR makes NO blob change. This test pins that the
  // guard exists and is step-agnostic: it must NOT be qualified by
  // .qc-success-open (that would leave the blob live on the pick
  // step). DEPENDENCY: the guard lands with the 6-fixes PR
  // (#1657) — this test FAILS until this branch is rebased onto
  // that merge; that failure is expected, not a defect in this PR.
  const guard = styles.match(/\.qc-help-popover\[hidden\]\s*\{[^}]*\}/);
  assert.ok(guard, 'a [hidden] guard for the help popover must exist (6-fixes dependency — fails until rebased onto the #1657 merge)');
  assert.ok(guard[0].includes('display: none !important'), 'the hidden popover must be display:none');
  assert.ok(!guard[0].includes('.qc-success-open'), 'the guard must not be success-step-only — the pick step needs it too');
});

// --- Steady state ---------------------------------------------------------
test('S1 the three changed keys exist in EN and UR, key count unchanged', () => {
  for (const key of ['qc2_sort_amount', 'qc2_sort_oldest', 'qc_search_placeholder']) {
    assert.ok(typeof en[key] === 'string' && en[key].length > 0, `missing EN value for ${key}`);
    assert.ok(typeof ur[key] === 'string' && ur[key].length > 0, `missing UR value for ${key}`);
  }
  assert.equal(Object.keys(en).length, Object.keys(ur).length, 'EN and UR dicts must stay equal in size');
});

test('S2 no Rs. token anywhere in nav-language.js (Sharafat 85)', () => {
  assert.ok(!navLang.includes('Rs.'), 'no Rs. token may appear');
  assert.ok(!/\bRs\s/.test(navLang), 'no Rs-space token may appear');
});

test('S3 the summary helper keeps its old shape when no PKR is passed', () => {
  // QC list polish (2026-12-05, item 6): the trailing period is gone
  // (the PKR, when present, rides bold in a <strong> — see C2).
  assert.equal(quickCollectMohallaFilterSummaryText([], ''), 'No customers', 'zero customers reads the same');
  assert.equal(quickCollectMohallaFilterSummaryText([{ id: 'x' }], ''), '1 customer', 'one customer reads the same');
  assert.ok(mohallaFilterSrc.includes('function quickCollectMohallaCountLabel'), 'the count-label helper stays — its shape is the summary line shape');
});

// --- Self-guard: this file pins no parity total ---------------------------
test('G self-guard — this file carries none of the parity bare digits', () => {
  // The digits are built from split literals so this file itself never
  // contains them (plan591 G5a sweeps the whole tests/ tree for the bare
  // digits of the current total, pnl G4 counts the files containing
  // them). This file asserts no parity total — 0 new keys.
  // Re-pin (Reports Closing polish, rebased onto the Reports Register merge): current 5,228 → 5,229, previous 5,223 → 5,228.
  // Re-pin (Billing history rebase 2026-11-23): current 5,231 → 5,234, previous 5,229 → 5,231.
  const selfSrc = read('tests/qc-picker-overflow-fixes.test.js');
  // Re-pin (Recovery Pipeline redesign 2026-11-24): parity 5,234 → 5,235 — the item adds exactly one i18n key, dash_pending_manual_empty, EN + UR.
// Re-pin (Receipt screenshot history 2026-12-01): parity 5,235 → 5,254 — the item adds 19 i18n keys, receipt_img_*, EN + UR.
  // Re-pin (Home Billing dashboard polish 2026-12-05): current 5,313 → 5,314, previous 5,311 → 5,313, older 5,309 → 5,311.
  // Re-pin (Upstream card redesign 2026-12-05): current 5,314 → 5,315, previous 5,313 → 5,314, older 5,311 → 5,313.
  // Re-pin (Area / Mohalla Analytics 6 upgrades 2026-12-05): current 5,315 → 5,317, previous 5,314 → 5,315.
  // Re-pin (Monthly staff salary cards 2026-12-08): current 5,317 → 5,321, previous 5,315 → 5,317.
  // Re-pin (Payroll tab polish 2026-12-08): current 5,321 → 5,327, previous 5,317 → 5,321.
// Re-pin (Standalone Wada section 2026-12-08): current 5,327 → 5,347, previous 5,321 → 5,327.
// Re-pin (Installations section 2026-12-09): current 5,347 → 5,360, previous 5,327 → 5,347.
// Re-pin (Field Mode lower half + card middle 7 fixes 2026-12-09): current 5,360 → 5,365, previous 5,347 → 5,360.
// Re-pin (Pending Actions modal layout 2026-12-06): current 5,365 → 5,364, previous 5,360 → 5,365.
  // Re-pin (Bottom-sheet picker 2026-12-06): current 5,410 → 5,411, previous 5,364 → 5,410.
  // Re-pin (Voice payment mic permission flow 2026-12-10): current 5,411 → 5,415, previous 5,410 → 5,411.
  // Re-pin (Gemini API Keys settings 2026-12-10): current 5,415 → 5,449, previous 5,411 → 5,415.
  // Re-pin (CSS Phase 4 G15b thead i18n 2026-12-11): parity 5,449 → 5,464 — the item adds fifteen i18n keys, mcr_*, EN + UR.
  // Re-pin (CSS Phase 4 G22a content-words 2026-12-12): parity 5,464 → 5,467 — the item adds three i18n keys, tx_summary_total_short + tx_summary_avg_short + exp_recorded_heading, EN + UR.
  // Re-pin (CSS Phase 4 G22f content-words tail 2026-12-12): parity 5,467 → 5,473 — the item adds six i18n keys, tx_summary_total_full + tx_summary_avg_full + tx_export_summary + tx_export_csv_title + tx_export_all_txt + tx_export_all_txt_title, EN + UR.
  // Re-pin (Due-list block menu 2026-12-15): parity 5,473 → 5,482 — the item adds nine i18n keys, due_block_*, EN + UR.
  // Re-pin (G15b scope/caption): three mcr_caption_* keys added EN + UR, parity moves by three.
  assert.ok(!selfSrc.includes('59' + '07'), 'this file must not carry the current parity bare digits');
  assert.ok(!selfSrc.includes('54' + '64'), 'this file must not carry the previous parity bare digits');  assert.ok(!selfSrc.includes('53' + '11'), 'this file must not carry the older parity bare digits');
});
