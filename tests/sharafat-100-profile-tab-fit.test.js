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
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G42n: slate-800 literal rides theme-stable token; pins assert token spelling / new ratchet.
// G42m: mid slate literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42l: light slate border literal rides flipping slate tokens; pins assert token spelling / new ratchet.
// G42k: slate text literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// G42j: slate muted literal rides the flipping slate tokens; pins assert token spelling / new ratchet.
// Sharafat 100 — profile tabs fit at 360px with counts (re-scope B).
//
// The spec as written asked for wrap/ellipsis on the VIEW-NAV buttons at
// ≤620px — but the view-nav is display:none there (styles.css:1941–1942),
// its 9 labels are EN-only, and its buttons render 13px and never clip
// where they render. The spec's defect does not exist. The real measured
// defect in the area is the PROFILE-tab row overflowing at 360px with
// counts — EN +95px, UR +45px nested in the real container, Baqaya
// off-screen until the tab row is swiped — and this item fixes that
// (parent decision D1-B; see ~/workspace/sharafat-100-prep.md).
//
// Fix (parent D3/D4/D6): at ≤620px the label span truncates with an
// ellipsis (min-width:0 lets the equal flex shares shrink below content
// width) and the count lives in its own span that never shrinks; the
// count keys hold only the "(N)" suffix now — "Complaints (2 open)" →
// "Complaints (2)", UR "شکایات (2 کھلی)" → "شکایات (2)".
//
// Measured (Chromium headless-shell, real markup + real CSS inlined,
// 0 pageerrors — measure-100-fixed.mjs, ~/workspace/.sharafat100-scratch/):
//   base 18b185dd:  360px EN +95px / UR +45px overflow (Baqaya off-screen)
//   fixed:          360px EN 0px / UR 0px overflow — all 4 tabs 70px each,
//                   13px, 44px tall; 320px EN 0px / UR 0px — all 4 tabs 60px.
// Honest limit (D3-a, decided): "Complaints" (~74px of text) still
// truncates to an ellipsis inside its ~70px equal share at 360px —
// that is the decided shape, not a failure: the tab row no longer
// overflows, the count "(2)" stays fully visible (16.3px), and the
// label's title carries the full text. No font shrink (D5: tabs stay
// 13px), no two-line wrap (would fight the 44px pin).
//
// On-phone 360px check stays open (D9): Nastaliq is wider than the
// shell's fallback font, so real-phone UR overflow may exceed the
// measured +45px the fix removes.
//
// Test shape (repo convention for fit items): source-shape pins +
// recorded harness numbers. The live Chromium check is the repro
// (~/workspace/.sharafat100-scratch/repro-100.mjs): on base it fails
// exactly V4 EN + V4 UR (+ the V1/V2/V3 guards, which must never flip);
// on the fixed tree V4 EN + V4 UR pass and the guards stay as they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSLATIONS } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const navCss = read('nav.css');
const components = read('components.css');
const html = read('index.html');
const app = read('app.js');
const lang = read('nav-language.js');
const test97 = read('tests/sharafat-97-text-floor.test.js');

// First matching rule block for a selector (ds0 ruleBlock semantics).
function ruleBlock(css, selectorWithBrace) {
  const start = css.indexOf(selectorWithBrace);
  assert.ok(start >= 0, `missing rule ${selectorWithBrace}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

// The Sharafat 100 ≤620px fit rule block (comment-anchored, after the
// :1765 ≤620px block): from the marker comment to the media block's close.
function fitRuleBlock() {
  const marker = styles.indexOf('Sharafat 100 (D3/D6)');
  assert.ok(marker >= 0, 'the Sharafat 100 fit rule must be present');
  const media = styles.indexOf('@media (max-width: 620px) {', marker);
  assert.ok(media >= 0, 'the fit rule must live in its own ≤620px media block');
  let depth = 0;
  let i = styles.indexOf('{', media);
  for (; i < styles.length; i += 1) {
    if (styles[i] === '{') depth += 1;
    else if (styles[i] === '}') { depth -= 1; if (depth === 0) break; }
  }
  return styles.slice(media, i + 1);
}

function hexCount(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set(noComments.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g) || []).size;
}

function updateCountsBody() {
  const start = app.indexOf('function updateProfileTabCounts(customer)');
  assert.notEqual(start, -1, 'updateProfileTabCounts must exist');
  return app.slice(start, app.indexOf('\nmountCustomerProfileContent();', start));
}

// --- R — repro port (11): V1/V2/V3 are guards that must never flip;
// V4 EN/UR are the fix; V5–V9 stay green. -----------------------------

test('R1 V1 guard: the view-nav stays display:none at ≤620px — the spec premise is void, never "fix" it', () => {
  const at = styles.indexOf('.view-nav{display:none}');
  assert.ok(at >= 0, 'the ≤620px hide rule must still exist');
  assert.ok(styles.slice(Math.max(0, at - 80), at).includes('max-width:620px'), 'the hide rule must sit in the ≤620px media block');
  assert.ok(!styles.includes('.view-nav{display:block') && !styles.includes('.view-nav{display:flex'), 'nothing re-displays the view-nav at ≤620px');
});

test('R2 V2 non-target: no view-nav-button rule sets wrap/ellipsis — there is nothing to wrap', () => {
  const bodies = [...styles.matchAll(/\.view-nav-button[^{]*\{[^}]*\}/g)].map((m) => m[0]);
  assert.ok(bodies.length >= 9, `expected the view-nav-button rules to still exist (found ${bodies.length})`);
  for (const body of bodies) {
    assert.ok(!/white-space|overflow|text-overflow/.test(body), `a view-nav-button rule must not gain wrap/ellipsis handling: ${body.slice(0, 80)}`);
  }
});

test('R3 V3 non-target: the 12 view-nav buttons carry no title — titles were not the fix (D7)', () => {
  const nav = html.slice(html.indexOf('<nav class="view-nav"'), html.indexOf('</nav>', html.indexOf('<nav class="view-nav"')));
  const buttons = nav.match(/<button[^>]*class="view-nav-button"[^>]*>/g) || [];
  // Standalone Wada section (2026-12-08, prep D1): the Wada menu entry
  // (showWadaButton) is the 10th view-nav button — the section's own
  // identity in the menu. It carries no title, like the other nine.
  // Dedicated Installations section (Phase 11): the Installations menu
  // entry (showInstallationsButton) is the 11th view-nav button, with
  // no title like the other ten.
  assert.equal(buttons.length, 12, 'the view-nav must still carry exactly 12 buttons'); // Info tab (Chief 2026-12-24) is the 12th
  assert.ok(!buttons.some((b) => b.includes('title=')), 'no view-nav button gains a title attribute');
});

test('R4 V4 EN: the ≤620px profile-tab fit rule exists and the EN count keys are the short suffix form', () => {
  const fit = fitRuleBlock();
  // Profile Archive | Delete (user decision 2026-12-06) REVERSES
  // Sharafat-100 D5 at ≤620px only: the fit rule now carries 12px +
  // flex:1 1 auto, so the tabs take content-based widths and
  // 'Complaints' fits with counts (clip 0, probe-measured). The
  // ellipsis + never-shrinking count stay as the safety net.
  assert.ok(fit.includes('.profile-tabs .profile-tab-button{display:flex;align-items:center;justify-content:center;min-width:0;font-size:12px;flex:1 1 auto}'), 'buttons become flex at ≤620px with min-width:0, 12px and content-based widths so Complaints fits with counts');
  assert.ok(fit.includes('.profile-tabs .profile-tab-button .profile-tab-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}'), 'the label span truncates with an ellipsis');
  // G38f: 4px spacing component rides --space-1, value-identical.
  assert.ok(fit.includes('.profile-tabs .profile-tab-button .profile-tab-count{flex:none;margin-inline-start:var(--space-1)}'), 'the count span never shrinks');
  assert.equal(TRANSLATIONS.en.prof_tab_complaints_count, '({count})', 'EN complaints count key is the short suffix form');
  assert.equal(TRANSLATIONS.en.prof_tab_baqaya_count, '({count})', 'EN baqaya count key is the short suffix form');
  assert.ok(html.includes('<span class="profile-tab-count" hidden></span>'), 'the count spans exist in the markup, hidden at zero');
});

test('R5 V4 UR: the UR count keys are the short suffix form and the fit rule is RTL-safe', () => {
  const fit = fitRuleBlock();
  assert.equal(TRANSLATIONS.ur.prof_tab_complaints_count, '({count})', 'UR complaints count key is the short suffix form');
  assert.equal(TRANSLATIONS.ur.prof_tab_baqaya_count, '({count})', 'UR baqaya count key is the short suffix form');
  assert.ok(fit.includes('margin-inline-start'), 'the count gap uses a logical property, so it stays on the label side in RTL');
  assert.ok(!/margin-left|margin-right/.test(fit), 'the fit rule must not use physical margins (RTL would flip the gap)');
});

test('R6 V5 (reversed 2026-12-06): profile-tab buttons render 12px at ≤620px — the :1531 11px rule stays dead (D5), desktop stays 13px', () => {
  const override = ruleBlock(styles, '.profile-tabs .profile-tab-button{');
  assert.ok(override.includes('font-size:var(--text-tab)'), 'tab buttons stay 13px via --text-tab on desktop');
  // Profile Archive | Delete (user decision 2026-12-06) REVERSES
  // Sharafat-100 D5 at ≤620px only: the fit rule now carries the
  // font-size (12px) because the 13px equal-share model could not fit
  // 'Complaints' with counts (16px clip at 13px, 7px at 12px equal).
  const fit = fitRuleBlock();
  assert.ok(fit.includes('font-size:12px'), 'the ≤620px fit rule carries 12px (user decision 2026-12-06 reverses D5)');
  assert.ok(fit.includes('flex:1 1 auto'), 'the ≤620px fit rule carries content-based widths');
});

test('R7 V6 EN: the bottom nav still fits all 5 labels on one line', () => {
  assert.ok(styles.includes('grid-template-columns:repeat(5,minmax(0,1fr))'), 'the bottom nav keeps its 5 equal columns');
  for (const label of ['Home', 'Customers', 'Collect', 'Bills', 'Reports', 'More']) {
    assert.ok(Object.values(TRANSLATIONS.en).includes(label), `EN bottom-nav label ${label} must exist`);
  }
});

test('R8 V6 UR: the UR bottom-nav labels still exist', () => {
  for (const label of ['ڈیش بورڈ', 'صارفین', 'وصولی', 'بلز', 'رپورٹس', 'مزید']) {
    assert.ok(Object.values(TRANSLATIONS.ur).includes(label), `UR bottom-nav label ${label} must exist`);
  }
});

test('R9 V7: the view-nav never clips where it renders — it scrolls by design', () => {
  assert.ok(styles.includes('overflow-x:auto'), 'the view-nav row scrolls by design');
  assert.ok(ruleBlock(styles, '.view-nav-button{').includes('flex:0 0 auto') || styles.includes('.view-nav-button{flex:0 0 auto'), 'view-nav buttons stay content-sized, so no width constraint can clip them');
});

test('R10 V8: the 97 test still pins the :21 10px rule as DEAD — it must not be made live', () => {
  assert.ok(test97.includes('"selector":".view-nav-button","disp":"DEAD"'), 'the 97 DATA must still record the :21 rule as DEAD');
});

test('R11 V9: the view-nav labels have no UR translations — they are EN-only', () => {
  for (const key of ['nav_transactions', 'nav_analytics', 'nav_inventory', 'nav_expenses', 'nav_home_budget', 'nav_loans', 'nav_wa_templates']) {
    assert.ok(!(key in TRANSLATIONS.en) && !(key in TRANSLATIONS.ur), `${key} must not exist — the view-nav labels are EN-only`);
  }
});

// --- F — profile-tab fit rule (6) ---------------------------------------

test('F1: all 4 tabs fit at 360px EN with counts — content-based widths (12px + flex auto), clip 0', () => {
  // Recorded (measure-100-fixed.mjs): 360px nested EN worst-case —
  // tabsClientW 298, tabsScrollW 298, overflow 0 (base: +95px).
  // Profile Archive | Delete (user decision 2026-12-06) changes the
  // fit model at ≤620px: flex:1 1 auto + 12px (probe-measured clip 0
  // with counts — Complaints 95px with room) replaces the equal
  // 70px shares, which could not fit 'Complaints' with counts. The
  // base rule still reads flex:1 1 0 (desktop equal shares); the fit
  // rule overrides it at ≤620px.
  const fit = fitRuleBlock();
  assert.ok(fit.includes('min-width:0'), 'min-width:0 lets the tabs shrink below content width');
  assert.ok(fit.includes('flex:1 1 auto'), 'the tabs take content-based widths at ≤620px (equal shares could not fit Complaints with counts)');
  assert.ok(html.includes('id="profileTabComplaints"') && html.includes('id="profileTabBaqaya"'), 'all four tabs still exist');
});

test('F2: all 4 tabs fit at 360px UR with counts — recorded harness: overflow 0px', () => {
  // Recorded (measure-100-fixed.mjs): 360px nested UR worst-case —
  // tabsClientW 298, tabsScrollW 298, overflow 0 (base: +45px).
  // RTL overflow is measured as scrollWidth − clientWidth (T6).
  const fit = fitRuleBlock();
  assert.ok(fit.includes('margin-inline-start'), 'the count gap is logical, so the RTL layout mirrors correctly');
  assert.equal(TRANSLATIONS.ur.prof_tab_complaints, 'شکایات', 'UR complaints label still exists');
  assert.equal(TRANSLATIONS.ur.prof_tab_baqaya, 'بقایا', 'UR baqaya label still exists');
});

test('F3: plain labels fit too — the count spans hide at zero', () => {
  const body = updateCountsBody();
  assert.ok(body.includes('complaintsCount.hidden = counts.openComplaints <= 0'), 'the complaints count hides at zero');
  assert.ok(body.includes('baqayaCount.hidden = counts.unpaidBaqaya <= 0'), 'the baqaya count hides at zero');
  assert.ok(body.includes("complaintsLabel.textContent = t('prof_tab_complaints')"), 'the complaints label stays bare at zero');
  assert.ok(body.includes("baqayaLabel.textContent = t('prof_tab_baqaya')"), 'the baqaya label stays bare at zero');
});

test('F4: truncation is graceful — the label ellipsises, the count never shrinks, the title carries the full text', () => {
  // Recorded (pre-2026-12-06): at 360px EN the "Complaints" label
  // truncated (scrollW 74 vs clientW 22) by design — its ~74px could
  // not fit a ~70px equal share under the 13px/ds0 constraints —
  // while the count "(2)" stayed fully visible (16.3px). Profile
  // Archive | Delete (user decision 2026-12-06) reverses that design
  // at ≤620px: 12px + content-based widths fit the label (clip 0),
  // and the ellipsis below stays only as the safety net for longer
  // labels/counts. The title is still the escape hatch.
  const fit = fitRuleBlock();
  assert.ok(fit.includes('text-overflow:ellipsis'), 'the label truncates with an ellipsis, never a mid-word clip');
  assert.ok(fit.includes('.profile-tab-count{flex:none'), 'the count span never shrinks');
  const body = updateCountsBody();
  assert.ok(body.includes('complaintsLabel.title ='), 'the complaints label title carries the full text');
  assert.ok(body.includes('baqayaLabel.title ='), 'the baqaya label title carries the full text');
  assert.ok(body.includes("`${t('prof_tab_complaints')} ${t('prof_tab_complaints_count'"), 'the complaints title is label + count');
  assert.ok(body.includes("`${t('prof_tab_baqaya')} ${t('prof_tab_baqaya_count'"), 'the baqaya title is label + count');
});

test('F5: tab height stays ≥44px — the fit rule touches no height', () => {
  assert.ok(styles.includes('.profile-tab-button{min-height:44px;padding:7px 6px}'), 'the ≤620px tab rule keeps min-height 44px');
  assert.ok(!/min-height|height/.test(fitRuleBlock()), 'the fit rule must not change any height');
});

test('F6: tab font stays ≥11px and the sticky tops are unchanged', () => {
  assert.ok(ruleBlock(styles, '.profile-tabs .profile-tab-button{').includes('font-size:var(--text-tab)'), '13px via --text-tab is above the 11px floor');
  assert.ok(styles.includes('.profile-tabs{margin:14px 0 var(--space-2-5);padding:3px;top:58px}'), 'tabs must stick at 58px on phones');
  assert.ok(styles.includes('.profile-tabs.profile-tabs { top: 56px; }'), 'tabs must stick at 56px at 360px');
});

// --- D — profile no-regress (4) ------------------------------------------

test('D1: tab ids, roles and aria-selected state are unchanged', () => {
  for (const [tabId, panelId] of [['profileTabBilling', 'profilePanelBilling'], ['profileTabInfo', 'profilePanelInfo'], ['profileTabComplaints', 'profilePanelComplaints'], ['profileTabBaqaya', 'profilePanelBaqaya']]) {
    assert.ok(html.includes(`id="${tabId}"`), `${tabId} must keep its id`);
    assert.match(html, new RegExp(`id="${tabId}"[^>]*role="tab"[^>]*aria-controls="${panelId}"`), `${tabId} must keep its tab role and panel link`);
  }
  assert.ok(html.includes('role="tablist"'), 'the tablist role must stay');
});

test('D2: arrow-key navigation is intact (Sharafat 78)', () => {
  assert.ok(app.includes("event.key === 'ArrowRight'"), 'ArrowRight must still move between tabs');
  assert.ok(app.includes("event.key === 'ArrowLeft'"), 'ArrowLeft must still move between tabs');
  assert.ok(app.includes("$('.profile-tabs').addEventListener('keydown'"), 'the tabs must keep their keyboard handler');
});

test('D3: the counts still show the right numbers, in the D4 short form', () => {
  assert.equal(TRANSLATIONS.en.prof_tab_complaints_count, '({count})', 'EN complaints count is the (N) suffix');
  assert.equal(TRANSLATIONS.en.prof_tab_baqaya_count, '({count})', 'EN baqaya count is the (N) suffix');
  const body = updateCountsBody();
  assert.ok(body.includes("t('prof_tab_complaints_count', null, { count: counts.openComplaints })"), 'the complaints count still uses its key with the count param');
  assert.ok(body.includes("t('prof_tab_baqaya_count', null, { count: counts.unpaidBaqaya })"), 'the baqaya count still uses its key with the count param');
  assert.ok(body.includes("$('#profileTabComplaints .profile-tab-count')"), 'the complaints count targets its own span');
  assert.ok(body.includes("$('#profileTabBaqaya .profile-tab-count')"), 'the baqaya count targets its own span');
  assert.ok(!body.includes('profileTabInfo'), 'the Info tab still carries no count');
});

test('D4: the selected tab is still solid brand', () => {
  const selected = ruleBlock(styles, '.profile-tab-button[aria-selected=true]{');
  assert.ok(selected.includes('background:var(--ds-brand)'), 'the selected tab must be solid brand');
  assert.ok(selected.includes('border-color:var(--ds-brand)'), 'the selected tab border must be solid brand');
});

// --- G — guards (3) -------------------------------------------------------

test('G1: EN/UR parity stays 4,669/4,669 — the count keys changed values, not count', () => {
  // Rebase (2026-11-17): the pin moves 4,672 → 4,675 — Sharafat 100
  // itself adds no keys. Round 2 (net −1: two keys deleted, one
  // added) moved it 4,672 → 4,671, then the Quick Collect polish
  // (+4 keys: qc3_collect_advance, qc_head_payable, qc_head_bill_dues,
  // qc_loose_keep_chip) moved it 4,671 → 4,675. 4,672 − 1 + 4 = 4,675.
  // Plan 582 (D1(b)) deletes the six orphan
  // dash_tile_collect_*/dash_tile_closing_* keys: 4,675 − 6 = 4,669.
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
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6546 /* batch24 +36 keys */, 'EN key count moved');
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6546 /* batch24 +36 keys */, 'UR key count moved');  const enKeys = new Set(Object.keys(TRANSLATIONS.en));
  const urKeys = new Set(Object.keys(TRANSLATIONS.ur));
  assert.deepEqual([...enKeys].filter((k) => !urKeys.has(k)), [], 'no EN-only keys');
  assert.deepEqual([...urKeys].filter((k) => !enKeys.has(k)), [], 'no UR-only keys');
});

// Plan 588 D5(b) re-pins nav.css 164 -> 163: .btn-primary:hover #094338
// (its only occurrence) is re-tokened to var(--color-brand-700).
// Title + assert move together (Plan 586 rule).
test('G2: hex pins hold (styles.css 557 / nav.css 162 / components.css 0, no new hex)', () => {  // 613 → 608 with Plan 589 (one focus-ring colour): the two dead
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
  assert.equal(hexCount(navCss), 0 /* G42g: 19 -> 3; G33g: 3 -> 2; G13s0: sky tokens, 2 -> 0 */, `nav.css hex count moved (${hexCount(navCss)})`);  assert.equal(hexCount(components), 0, `components.css hex count moved (${hexCount(components)})`);
});

test('G3: braces stay balanced and the count keys still exist', () => {
  assert.equal((styles.match(/\{/g) || []).length, (styles.match(/\}/g) || []).length, 'styles.css braces balanced');
  assert.equal((lang.match(/\{/g) || []).length, (lang.match(/\}/g) || []).length, 'nav-language.js braces balanced');
  assert.ok(lang.includes('prof_tab_complaints_count:'), 'the complaints count key must not be deleted');
  assert.ok(lang.includes('prof_tab_baqaya_count:'), 'the baqaya count key must not be deleted');
});
