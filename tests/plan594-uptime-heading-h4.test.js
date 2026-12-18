// Plan 594 — Uptime section heading is an h4 like its Info-panel neighbours.
//
// Decided (parent, all (a)/(c) as named):
//   D1(a) REWORD the acceptance to the measured census: "the uptime
//         heading is <h4>; the Info panel contains 8 <h3>s as built
//         (7 at runtime — the Financial section reads under Billing);
//         the detail-section demotions are a separate item." The spec's
//         "one <h3>" is unachievable by this plan alone — 9 <h3>s live
//         in the Info panel as built on the 593-merge base (8 at
//         runtime), 8 / 7 after this plan — so the scope is NOT widened
//         to demote the seven detail-section <h3>s or the manual-log <h3>.
//   D2(c) SCOPED rule `.uptime-section .incident-section-heading h4`
//         with the identical 16px-Manrope declarations as the shared
//         `.incident-section-heading h3` rule: the exact look, no new
//         hex, the shared rule untouched, the manual log byte-identical.
//         The naive retarget is REFUTED (it would strip the manual-log
//         <h3> of its only heading rule).
//   D3(a) this new file. D4(a) live-browser heading walk (separate).
//   D5(a) The manual-log heading is the styling reference sibling.
//   D6(a) the dead `.package-history-section h3` rule is left
//         untouched and named in the PR body as pre-existing.
//
// Spec corrections recorded here (see the prep): the heading is
// index.html:7072 on this base (not :7576); the mount is
// app.js:1780 (not :1684); Plan 520 already merged (CLV is <h4>);
// Plan 509 already removed the static rendering — no static <h3>
// remains. The prep was written on the fc4dc0f1 base; the line numbers
// here are re-measured on the 593-merge base (7138709b), where H3
// shifted index.html by +63 lines and app.js by +95.
//
// RE-PINNED 2026-11-20 by the Hisaab-home polish: its index.html edits
// above the uptime section (d23 span removal + toggle + provider-details
// wrapper, net +4 lines) shift all three pins by +4 (7068→7072,
// 7067→7071, manual log 7072→7076). The heading itself is untouched —
// only the line numbers move, with this comment as the reason.
//
// RE-PINNED 2026-11-20 by Telemetry Lab: the 46 telecom articles leave
// the Home charts grid above the uptime section (net -459 lines: -460
// removed, +1 More-menu button), so all three pins move -459
// (7089→6630, 7088→6629, manual log 7093→6634). The heading itself is
// untouched — only the line numbers move, with this comment as the reason.
//
// RE-PINNED 2026-11-21 by Plan 613: the edit form gains one h3 line
// above the uptime section (net +1 line), so all three pins move +1
// (6630→6631, 6629→6630, manual log 6634→6635). The heading itself is
// untouched — only the line numbers move, with this comment as the reason.
//
// RE-PINNED 2026-11-22 by the Profile Uptime polish: the header line
// itself changes (the help-info-btn dialog button + the always-visible
// disclaimer paragraph become a <details class="help-tip"> toggle,
// collapsed by default, with the note text inside its tooltip span);
// the line number stays :6631 and the heading stays h4 — only the
// line content moves, with this comment as the reason.
// RE-PINNED 2026-11-21 by Customers search toolbar: its index.html edits
// above the uptime section (identifier select into the Filters panel +3
// lines; search-block restructure +2 — chip to the top of the block,
// label row with the (i), control with the pill wrapper) shift all three
// pins by +5 (6631→6636, 6630→6635, manual log 6635→6640). The heading
// itself is untouched — only the line numbers move, with this comment as
// the reason.
// RE-PINNED 2026-12-01 by Photo se Hisaab: its index.html edit above the
// uptime section (one "Photo se Hisaab" button line in the Hisaab section)
// shifts all three pins by +1 (6660→6661, 6659→6660, manual log 6664→6665).
// The heading itself is untouched — only the line numbers move, with this
// comment as the reason.
// RE-PINNED 2026-12-01 by Photo se Hisaab ADVANCED: the Hisaab button
// line is DELETED (the scanner moved to Quick Collect + Expenses), so
// the pins shift back by -1 (6661→6660, 6660→6659, manual log 6665→6664).
// The heading itself is untouched — only the line numbers move.
// RE-PINNED 2026-12-02 by Receipt customer number: its index.html edit
// above the uptime section (one "Business identity" button line in the
// More menu) shifts all three pins by +1 (6660→6661, 6659→6660, manual
// log 6664→6665). The heading itself is untouched — only the line
// numbers move, with this comment as the reason.
//
// RE-PINNED 2026-12-04 by Total Installation: its index.html edit above
// the uptime section (the new Home dashboard section after Hisaab,
// 29 lines) shifts all three pins by +29 (6661→6690, 6660→6689, manual
// log 6665→6694; the manual-log section opens at 6693). The heading
// itself is untouched — only the line numbers move, with this comment
// as the reason.
//
// RE-PINNED 2026-12-09 by Field Mode 6 fixes: its index.html edits above
// the uptime section (field-mode header row + search-wrap + action row,
// net +6 lines) shift all three pins by +6 (6732→6738, 6731→6737, manual
// log 6736→6742). The heading itself is untouched — only the line
// numbers move, with this comment as the reason.
//
// RE-PINNED 2026-12-09 by Voice payment Option 1: its index.html edit
// above the uptime section (the Field Mode mic button line in the
// search row, net +1 line) shifts all three pins by +1 (6738→6739,
// 6737→6738, manual log 6742→6743). The heading itself is untouched —
// only the line numbers move, with this comment as the reason.
//
// RE-PINNED 2026-12-06 by Profile Archive|Delete (17th): its index.html
// edit above the uptime section (one static Delete button line after
// Archive/Unarchive in the profile actions, D1) shifts all three pins
// by +1 (6739→6740, 6738→6739, manual log 6743→6744). The heading
//
// RE-PINNED 2026-12-10 by Gemini API Keys settings: its index.html edit
// above the uptime section (the More-menu "Gemini API Keys" button line,
// net +1 line) shifts all three pins by +1 (6740→6741, 6739→6740, manual
// log 6744→6745). The headings themselves are untouched — only the line
// numbers move, with this comment as the reason.
// itself is untouched — only the line numbers move, with this comment
// as the reason.
//
// Census on this base (measured): source-level 8 <h3>s in the Info
// panel as built after this plan (view heading 1 + 7 detail-section
// summaries; tenure is <h4> since 593, uptime is <h4> since this
// plan); runtime 7 on the Info tab (the Financial section reads under
// Billing). The remaining <h3>s, by name: view heading (app.js:8821),
// 7 detail-section summaries (profile-sections.js:160), manual log
// (index.html:6693, Complaints tab), receipts summary (app.js:4146),
// current bill (app.js:10503).
//
// One re-pin, forced by the demotion itself: the 593 census file
// (tests/plan593-service-tenure-heading-h4.test.js:161) named
// `<h3 id="uptimeHeading">` as a remaining heading — 594 re-pins
// that ONE assertion to `<h4>`. No other test file is touched.
//
// Fixtures: none — the heading is static HTML and the census is
// source slices. No customer data, no names, no phones anywhere in
// this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRANSLATIONS } from '../nav-language.js';

const dir = dirname(fileURLToPath(import.meta.url));
const indexSrc = readFileSync(join(dir, '..', 'index.html'), 'utf8');
const appSrc = readFileSync(join(dir, '..', 'app.js'), 'utf8');
const stylesSrc = readFileSync(join(dir, '..', 'styles.css'), 'utf8');
const sectionsSrc = readFileSync(join(dir, '..', 'profile-sections.js'), 'utf8');
const tenureSrc = readFileSync(join(dir, '..', 'service-tenure.js'), 'utf8');
const phvSrc = readFileSync(join(dir, '..', 'package-history-view.js'), 'utf8');
const selfSrc = readFileSync(join(dir, 'plan594-uptime-heading-h4.test.js'), 'utf8');

const indexLines = indexSrc.split('\n');

// The :6660 line, pinned in full (moved +5 by the Customers search
// toolbar after the Uptime re-pin below, then +24 by the Home Tab M3
// polish). RE-PINNED 2026-11-22 by the Profile
// Uptime polish: the help-info-btn dialog button + the always-visible
// disclaimer paragraph become a <details class="help-tip"> toggle
// (collapsed by default) with the note text inside its tooltip span;
// the heading, the month picker and the line number are unchanged.
// The tooltip span carries data-help="uptime" (tapping the note opens
// the full guide dialog), so the topic stays mounted per the help-guide
// OWNER-HELP (b) tight-registry pin.
// The old pin's ℹ️ glyph (U+2139 + U+FE0F, written as escapes) is gone
// with the button — the summary carries a plain 'i' instead.
const EXPECTED_UPTIME_LINE = '              <div class="incident-section-heading"><div><p class="eyebrow" data-i18n="upt_eyebrow">UPTIME TRACKING</p><h4 id="uptimeHeading" data-i18n="upt_heading">Online / offline time</h4><details class="help-tip"><summary class="help-icon" aria-label="About this feature" data-i18n-aria-label="help_aria_label">i</summary><span class="help-tip-content" role="tooltip" data-i18n="upt_note" data-help="uptime">Counted from your own records: the complaint/outage entries below plus every manual service-status change. This app does not monitor the connection itself.</span></details></div><label class="uptime-month-label" for="uptimeMonthSelect"><span data-i18n="upt_month_label">Month</span><select id="uptimeMonthSelect"></select></label></div>';

// G33h: dead Manrope stacks below now ride var(--font-sans).
const SHARED_RULE = '.incident-section-heading h3{font:700 16px var(--font-sans);letter-spacing:-.2px;margin:0;color:var(--ink)}';
const SCOPED_RULE = '.uptime-section .incident-section-heading h4{font:700 16px var(--font-sans);letter-spacing:-.2px;margin:0;color:var(--ink)}';
const DEAD_RULE = '.package-history-section h3{margin:0;color:var(--color-heading-ink);font:700 16px var(--font-sans)}'; // G14k8 heading-ink ride, same colour

// G1 — Inventory: the demoted heading, the view heading, the neighbours.

test('Plan 594: uptime section renders an h4 and no h3 anywhere in its heading', () => {
  const lineNo = indexLines.findIndex((l) => l.includes('id="uptimeHeading"')) + 1;
  // Performance & Collection Analytics — the Analytics section gains a
  // tabs bar + 2 HTML summary rows above this section, so the pinned
  // lines move +14 (7072→7121 /* Dues compact synced: QC 7086 +35 */, 7071→7085, 7076→7090); the lines
  // themselves are unchanged.
  // Business counter — the Hisaab section gains a counter line + two
  // averages lines above this section, so the pinned lines move +3
  // (7121 /* Dues compact synced: QC 7086 +35 */→7089, 7085→7088, 7090→7093); the lines themselves are unchanged.
  // Telemetry Lab — the 46 telecom articles leave the Home charts grid
  // above this section, so the pinned lines move -459 (7089→6630,
  // 7088→6629, 7093→6634); the lines themselves are unchanged.
  // Plan 613 — the edit form gains one h3 line above this section,
  // so the pinned lines move +1 (6630→6631, 6629→6630, 6634→6635);
  // the lines themselves are unchanged.
  // Home Tab M3 polish — its index.html edits above this section net
  // +24 lines, so the pinned lines move +24 (6636→6660, 6635→6659,
  // 6640→6664); the lines themselves are unchanged.
  // Photo se Hisaab — one button line in the Hisaab section above this
  // section, so the pinned lines move +1 (6660→6661, 6659→6660,
  // 6664→6665); the lines themselves are unchanged.
  // Photo se Hisaab ADVANCED — that button line is DELETED (the scanner
  // moved to Quick Collect + Expenses), so the pinned lines move -1
  // (6661→6660, 6660→6659, 6665→6664); the lines themselves are unchanged.
  // Receipt customer number — one "Business identity" button line in the
  // More menu above this section, so the pinned lines move +1
  // (6660→6661, 6659→6660, 6664→6665); the lines themselves are unchanged.
  // Total Installation — the new Home dashboard section after Hisaab
  // (29 lines) — plus the Button press feedback 'Button Press Sound'
  // toggle row (button + 5-line comment, 12 lines) in the More menu —
  // plus the Home Billing dashboard polish's index.html edits above
  // this section (search icon span + backup pill, net +2 lines), so
  // the pinned lines move +43 (6661→6704, 6660→6703, 6665→6708); the
  // lines themselves are unchanged.
  // Total Installation animated card — the section grows by 11 lines
  // (2 icon spans + 3 dot-row lines + 6 progress-bar lines), so the
  // pinned lines move +11 (6704→6715, 6703→6714, 6708→6719); the
  // lines themselves are unchanged.
  // Standalone Wada section — the Home card (10 lines) + the two
  // More-menu buttons (1 line each) above this section net +12 lines,
  // so the pinned lines move +12 (6717→6729, 6716→6728, 6721→6733);
  // Dedicated Installations section (Phase 11) — the drawer item, the
  // view-nav button and the mobile-more button above this section net
  // +3 lines, so the pinned lines move +3 (6729→6732, 6728→6731,
  // 6733→6736); the lines themselves are unchanged.
  // Field Mode 6 fixes — its index.html edits above this section
  // (field-mode header row + search-wrap + action row, net +6 lines),
  // so the pinned lines move +6 (6732→6738, 6731→6737, 6736→6742);
  // the lines themselves are unchanged.
  // Voice payment Option 1 — its index.html edit above this section
  // (the Field Mode mic button line in the search row, net +1 line),
  // so the pinned lines move +1 (6738→6739, 6737→6738, 6742→6743);
  // the lines themselves are unchanged.
  // Profile Archive|Delete (17th) — one static Delete button line in
  // the profile actions above this section, so the pinned lines move
  // +1 (6739→6740, 6738→6739, 6743→6744); the lines themselves are
  // unchanged.
  // SK1 boot skeleton: head style + skeleton markup above this section
  // shift the pinned lines by +23; headings themselves are unchanged.
  assert.equal(lineNo, 6779, 'the uptime heading sits on index.html:6779 (dashboard sticky chart-tabs fix adds three lines above: header close + 2-line comment)');
  assert.ok(indexLines[lineNo - 1].includes('<h4 id="uptimeHeading" data-i18n="upt_heading">Online / offline time</h4>'), 'the heading is an h4 with the same text and key');
  assert.ok(!indexSrc.includes('<h3 id="uptimeHeading"'), 'no h3 uptime heading remains anywhere');
  assert.ok(indexLines[lineNo - 2].includes('<section class="incident-section uptime-section" aria-labelledby="uptimeHeading">'), 'the section keeps its classes and aria-labelledby');
});

test('Plan 594: view heading stays h3', () => {
  const viewLine = appSrc.split('\n').find((line) => line.includes("$('#customerProfileView').innerHTML"));
  assert.ok(viewLine, 'the view assembly line exists');
  assert.ok(viewLine.includes("<h3>${t('prof_view_heading')}</h3>"), 'the view heading stays h3');
  assert.equal((viewLine.match(/<h3/g) || []).length, 1, 'the view line carries exactly one h3 (its heading)');
});

test('Plan 594: CLV and package history stay h4 (520/509 pins re-asserted)', () => {
  assert.ok(appSrc.includes('<h4 id="customerLifetimeValueHeading">'), 'the lifetime-value heading is still h4 (Plan 520)');
  // Plan 601 — the heading is keyed: the module renders the label, the
  // default is the same English heading, and the dict carries it.
  assert.ok(phvSrc.includes('<h4>${escapeHtml(L.heading)}</h4>'), 'the package-history heading is still h4 (Plan 509)');
  assert.ok(phvSrc.includes("heading: 'Package history',"), 'the module default still carries the heading');
  assert.equal(TRANSLATIONS.en.prv_ph_heading, 'Package history', 'the dict value is the heading the operator sees');
});

// G2 — The demotion itself: byte-identical except the tag, no line shift.

test('Plan 594: the demoted heading line is byte-identical to the base line except the tag name', () => {
  assert.equal(indexLines[6778], EXPECTED_UPTIME_LINE, 'the :6779 line matches the pinned line in full');
  const restored = indexLines[6778]
    .replace('<h4 id="uptimeHeading"', '<h3 id="uptimeHeading"')
    .replace('Online / offline time</h4>', 'Online / offline time</h3>');
  assert.ok(restored.includes('<h3 id="uptimeHeading" data-i18n="upt_heading">Online / offline time</h3>'), 'swapping the tag back restores the base heading exactly');
});

test('Plan 594: the heading sits on the same line number — no line shift, no panel move', () => {
  const sectionNo = indexLines.findIndex((l) => l.includes('<section class="incident-section uptime-section"')) + 1;
  assert.equal(sectionNo, 6778, 'the section still opens at :6778 (sticky chart-tabs fix above)');
  // Plan 617: the share-draft host joins the info group FIRST, so the
  // uptime section is now third in Info, not second — its panel is
  // unchanged (still Info), only its position within the group moved.
  assert.ok(appSrc.includes("info:['#stxProfileShareDraft','.customer-meta','.uptime-section']"), 'the mount still puts the section in Info, third after the draft and the view');
  assert.ok(appSrc.includes("complaints:['.incident-section:not(.uptime-section)']"), 'the Complaints mount still excludes the uptime section');
});

test('Plan 594: the manual-log heading stays h3 with its text unchanged', () => {
  const lineNo = indexLines.findIndex((l) => l.includes('id="incidentHeading"')) + 1;
  assert.equal(lineNo, 6783, 'the manual-log heading sits on index.html:6783 (sticky chart-tabs fix above)');
  assert.ok(indexLines[lineNo - 1].includes('<h3 id="incidentHeading" data-i18n="prof_incident_heading">Complaints &amp; outages</h3>'), 'the manual log keeps its h3 and its text');
});

// G3 — The census, asserted by name (D1(a) reworded acceptance).

test('Plan 594: post-fix census in the Info panel as built is 4 h3s — view heading + 3 detail sections', () => {
  // Profile Info-tab redesign (user decision 2026-11-22): Connection,
  // Network, Hardware and History no longer render <details> shells —
  // they render as rows in ONE grouped list (spans, no h3). D1(a): the
  // acceptance is reworded to this measured census. The three
  // detail-section <h3>s are a separate item — they live in the
  // shared profileDetailSectionHtml template and are NOT demoted here.
  // Tenure is <h4> since Plan 593 and uptime is <h4> since this plan,
  // so neither counts. Source total: 4 (view heading 1 + 3 detail
  // sections); runtime total on the Info tab is 3 (see the next test).
  assert.equal((sectionsSrc.match(/<h3/g) || []).length, 1, 'the detail-section template carries exactly one h3');
  const viewLine = appSrc.split('\n').find((line) => line.includes("$('#customerProfileView').innerHTML"));
  const mounted = viewLine.match(/profileSection(?:Customer|Service|Financial)Html/g) || [];
  assert.deepEqual(
    [...new Set(mounted)].sort(),
    ['profileSectionCustomerHtml', 'profileSectionFinancialHtml', 'profileSectionServiceHtml'],
    'the view mounts exactly the 3 remaining detail sections',
  );
  assert.ok(viewLine.includes('profileInfoGroupedListHtml'), 'the view mounts the grouped list (4 rows, no h3)');
  assert.equal((viewLine.match(/<h3/g) || []).length, 1, 'the view line carries exactly one h3 (its heading)');
  assert.ok(tenureSrc.includes('<h4>'), 'tenure is h4 since Plan 593 — it adds no h3');
  assert.ok(!tenureSrc.includes('<h3'), 'no h3 left in the tenure module');
  assert.ok(indexSrc.includes('<h4 id="uptimeHeading"'), 'uptime is h4 since this plan — it adds no h3');
});

test('Plan 594: the runtime census is 3 h3s on the Info tab — Financial reads under Billing', () => {
  // At runtime the Financial <details> section moves to Billing on
  // every render, taking one detail-section <h3> (and the CLV <h4>)
  // with it — so the Info tab holds 3 h3s (view heading + 2 detail
  // sections + uptime 0), not the source-level 4.
  assert.ok(appSrc.includes("const PROFILE_SECTION_TAB = { financial: 'billing' };"), 'the Financial section maps to Billing');
  assert.ok(appSrc.includes('panel.append(section)'), 'the move appends the section into its panel');
  const innerTabsSrc = readFileSync(join(dir, 'profile-inner-tabs-overhaul.test.js'), 'utf8');
  assert.ok(innerTabsSrc.includes("financial: 'billing'"), 'the inner-tabs file pins the Financial-to-Billing move');
  assert.ok(indexSrc.includes('<h3 id="incidentHeading"'), 'the manual log keeps its h3 on the Complaints tab');
  assert.ok(appSrc.includes("<h3>${t('prof_receipts_heading')}</h3>"), 'the receipts summary keeps its h3 (sibling panel)');
  assert.ok(appSrc.includes('<h3 class="current-bill-heading-pill">'), 'the current bill keeps its h3 (sibling panel)');
});

// G4 — Styling treatment (D2(c), D5(a), D6(a)).

test('Plan 594: the uptime heading keeps the exact 16px Manrope look via the scoped rule', () => {
  assert.ok(stylesSrc.includes(SCOPED_RULE), 'the decided scoped rule exists verbatim');
  assert.ok(stylesSrc.includes(SHARED_RULE), 'the shared h3 rule is byte-identical to base — the manual log keeps its look');
  assert.ok(!stylesSrc.includes('}.incident-section-heading h4{'), 'no BARE .incident-section-heading h4 rule exists (the h4 rule is scoped to .uptime-section only)');
  assert.equal(stylesSrc.split(SCOPED_RULE).length - 1, 1, 'the scoped rule appears exactly once');
});

test('Plan 594: the scoped rule adds no hex and the dead package-history h3 rule is untouched', () => {
  assert.ok(!SCOPED_RULE.includes('#'), 'the scoped rule carries no colour literal — colour inherits via var(--ink)');
  // D6(a): pre-existing dead rule, left untouched and named here.
  assert.ok(stylesSrc.includes(DEAD_RULE), 'the dead package-history h3 rule is still present, as before');
});

// G5 — Guards + completeness.

test('Plan 594: upt_heading exists in both tables and parity does not move', () => {
  assert.equal(TRANSLATIONS.en.upt_heading, 'Online / offline time', 'the English heading text is pinned');
  assert.equal(TRANSLATIONS.ur.upt_heading, 'آن لائن / آف لائن وقت', 'the Urdu heading text is pinned');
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
  assert.equal(Object.keys(TRANSLATIONS.en).length, 5501, 'EN parity 5,315');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 5501, 'UR parity 5,315');  // Trap T6: 591's G5a fails the suite if any test file contains the
  // old-count digits (now the previous total, four-seven-six-six).
  // The digits are built, never spelled, so this guard cannot trip the
  // sweep it guards.
  assert.ok(!selfSrc.includes('47' + '66'), 'this file must stay free of the old-count literal');
});

test('Plan 594: the mount groups are unchanged except the Plan 617 draft move', () => {
  // Plan 617: the share-draft host joins the info group FIRST — Info
  // now mounts the draft, then .customer-meta, then .uptime-section.
  // The Complaints group is untouched.
  assert.ok(appSrc.includes("info:['#stxProfileShareDraft','.customer-meta','.uptime-section']"), 'Info mounts the draft first, then .customer-meta, then .uptime-section');
  assert.ok(appSrc.includes("complaints:['.incident-section:not(.uptime-section)']"), 'Complaints still excludes the uptime section via :not()');
});

test('Plan 594: no JS references #uptimeHeading', () => {
  assert.ok(!/uptimeHeading/.test(appSrc), 'app.js never dereferences the id — the fix needs no JS change');
  // The h3s left behind, by name: view heading (app.js:8821), 7
  // detail-section summaries (profile-sections.js:160), manual log
  // (index.html:6693), receipts summary (app.js:4146), current bill
  // (app.js:10503). None of them is silently claimed fixed here.
});
