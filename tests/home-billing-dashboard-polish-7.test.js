// G49b re-pin: dashboard spacing in space-token form (value-identical).
// G42i: short white literal rides the neutral token; pins assert token spelling, same value.
// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Home 'Billing dashboard' polish (2026-12-05, 7 items): compact search
// card, slim red backup strip, single-row header (in-flow Back to top
// removed), slim upstream banner, 10px gaps, one-line KPI labels, 46px
// FAB. Source-based assertions only; no customer data anywhere in this
// file. This file must NOT pin the i18n parity total (the plan591 G5a
// sweep counts every test file containing those digits).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const dashboardCss = readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
const componentsCss = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const navCss = readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const navLang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

// --- Item 1: compact search card -------------------------------------------

test('dashboard polish 1: search label is sr-only (kept, not deleted) and the card is 10px 12px', () => {
  assert.ok(page.includes('class="global-search-label sr-only"'), 'search label keeps its element, hidden visually');
  assert.ok(page.includes('for="globalCustomerSearch"'), 'label still points at the input');
  assert.ok(page.includes('data-i18n="global_search_label"'), 'label keeps its i18n key');
  // Card padding 10px 12px in all three places: styles.css base +
  // @620px (G38c: 12px rides --space-3), and the dashboard.css @620px
  // override (G44c: flag dropped, dashboard.css loads after styles.css
  // so it wins at phone widths).
  assert.ok(styles.includes('.global-search-main{background:var(--color-neutral-0);border:1px solid var(--line);border-radius:13px;padding:var(--space-2-5) var(--space-3);'), 'base card padding is 10px 12px');
  assert.ok(styles.includes('.global-search-main{padding:var(--space-2-5) var(--space-3)}'), '@620px card padding is 10px 12px');
  assert.ok(dashboardCss.includes('padding: var(--space-2-5) var(--space-3);'), 'dashboard @620px card padding is 10px 12px');
  // The inline search icon lives inside the input (absolute SVG, not a
  // CSS background — the dark-mode input background carries !important
  // and would swallow a background icon).
  assert.ok(page.includes('class="global-search-icon"'), 'inline search icon exists inside the input');
  assert.ok(styles.includes('.global-search-icon{position:absolute;'), 'icon is absolutely positioned inside the control');
  assert.ok(styles.includes('padding:0 36px 0 11px'), 'input leaves 36px on the right for the icon (user 2026-12-15: icon right, icon ends 26px from right)');
});

test('dashboard polish 1: Clear shows only when the input has text (JS sync, no new listener)', () => {
  assert.ok(page.includes('id="clearGlobalSearch" class="secondary-button" type="button" hidden'), 'Clear starts hidden');
  assert.ok(styles.includes('#clearGlobalSearch[hidden]{display:none}'), 'hidden Clear stays hidden');
  assert.ok(app.includes('function syncGlobalSearchClearVisibility()'), 'sync function exists');
  assert.ok(app.includes("clearBtn.hidden = String($('#globalCustomerSearch')?.value ?? '').trim() === '';"), 'sync hides Clear on empty / whitespace-only input');
  // The sync runs first inside the existing input handler (before
  // the Sharafat 81 unchanged-query early return) and at the top of
  // renderGlobalSearch(), which every programmatic clear funnels
  // through. No new listener is added — the plan585 listener order
  // stays anchored. The handler INLINES the sync (it cannot call the
  // module-scope helper — the Sharafat 81 harness evals it in
  // isolation); the rule is the same two lines, first.
  const inputHandler = app.slice(app.indexOf("$('#globalCustomerSearch').addEventListener('input'"));
  const syncAt = inputHandler.indexOf("const clearBtn = $('#clearGlobalSearch');");
  const queryAt = inputHandler.indexOf('const effectiveGlobalQuery');
  assert.ok(syncAt !== -1 && syncAt < queryAt, 'input handler syncs first (inlined, before the early return)');
  const render = app.slice(app.indexOf('function renderGlobalSearch()'));
  assert.ok(render.startsWith('function renderGlobalSearch() {\n  syncGlobalSearchClearVisibility();'), 'renderGlobalSearch syncs first');
  assert.equal(app.split("$('#globalCustomerSearch').addEventListener('input'").length - 1, 1, 'exactly one input listener (no new listener added)');
});

// --- Item 2: slim red backup strip -----------------------------------------

test('dashboard polish 2: backup chip is a slim red alert strip with a Backup now pill', () => {
  const chip = styles.slice(styles.indexOf('.home-backup-chip{'), styles.indexOf('.home-backup-chip{') + 300 /* G14j3: danger-border-soft var spelling is longer */);
  assert.ok(chip.includes('padding:var(--space-2) var(--space-3)'), 'strip padding is 8px 12px');
  assert.ok(chip.includes('background:#fef2f2'), 'strip background is the spec red tint');
  assert.ok(chip.includes('border:1px solid var(--color-danger-border-soft)'), 'strip border is the spec red');
  assert.ok(chip.includes('color:var(--color-danger-ink-deep)'), 'strip text is the spec dark red'); // G14j2 danger-ink-deep ride
  assert.ok(chip.includes('margin:0 0 var(--space-2-5)'), 'strip margin is the 10px gap');
  // The 44px button floor forced the old chip to 62px — the chip's own
  // buttons opt out of it.
  assert.ok(styles.includes('.home-backup-chip-action{flex:1 1 auto;min-width:0;min-height:0 !important;'), 'action opts out of the 44px floor');
  assert.ok(styles.includes('.home-backup-chip-now{flex:0 0 auto;min-height:0 !important;'), 'pill opts out of the 44px floor');
  assert.ok(styles.includes('.home-backup-chip-dismiss{flex:0 0 auto;min-height:0 !important;'), 'dismiss opts out of the 44px floor');
  assert.ok(page.includes('class="home-backup-chip-icon"'), 'compact warning icon sits left');
  assert.ok(page.includes('id="homeBackupCriticalChipNow"'), 'Backup now pill exists');
  assert.ok(page.includes('data-i18n="dash_backup_now"'), 'pill carries its i18n key');
  assert.ok(navLang.includes("dash_backup_now: 'Backup now'"), 'pill key exists in EN');
  assert.ok(navLang.includes("dash_backup_now: 'ابھی بیک اپ لیں'"), 'pill key exists in UR');
});

test('dashboard polish 2: pill reuses the download handler, dismiss is untouched', () => {
  assert.ok(app.includes("$('#homeBackupCriticalChipNow')?.addEventListener('click'"), 'pill is wired');
  const pill = app.slice(app.indexOf("$('#homeBackupCriticalChipNow')?.addEventListener('click'"));
  assert.ok(pill.startsWith("$('#homeBackupCriticalChipNow')?.addEventListener('click', () => {\n  $('#downloadJsonBackupButton')?.click();"), 'pill reuses the chip download handler (no new backup path)');
  assert.ok(app.includes("sessionStorage.setItem('shahdara_backup_chip_dismissed', '1')"), 'dismiss still records the session dismissal');
  assert.ok(app.includes("sessionStorage.getItem('shahdara_backup_chip_dismissed') === '1'"), 'dismiss still reads the session dismissal');
});

// --- Item 3: single-row header, no in-flow Back to top ---------------------

test('dashboard polish 3: in-flow Back to top is gone; floating scroll-top is the way back', () => {
  assert.ok(!page.includes('id="dplBackToTop"'), 'no in-flow Back to top button in the markup');
  assert.ok(!app.includes("$('#dplBackToTop')"), 'no wiring for the removed button remains');
  assert.ok(page.includes('id="scrollTopButton"'), 'floating scroll-top button remains');
  // The key stays in both dictionaries (dead-key precedent: keys are
  // never dropped, only uncalled).
  assert.ok(navLang.includes("dash_place_top: 'Back to top'"), 'EN key kept');
  assert.ok(navLang.includes("dash_place_top: 'اوپر جائیں'"), 'UR key kept');
});

test('dashboard polish 3: header actions are one row (Add payment + Urdu toggle + (i)); units note sits below', () => {
  const actions = page.slice(page.indexOf('class="dashboard-actions"'), page.indexOf('</div>', page.indexOf('class="dashboard-actions"')) + 6);
  assert.ok(actions.includes('id="quickAddPaymentButton"'), 'row keeps Add payment');
  assert.ok(actions.includes('id="dulLabelsToggle"'), 'row keeps the Urdu toggle');
  assert.ok(actions.includes('class="help-tip"'), 'row keeps the (i) guidance');
  assert.ok(!actions.includes('id="dashboardAmountUnits"'), 'units note is out of the row');
  assert.ok(!actions.includes('id="dplBackToTop"'), 'Back to top is out of the row');
  // The units note moved below the heading as its own muted line.
  assert.ok(page.indexOf('id="dashboardAmountUnits"') > page.indexOf('class="dashboard-heading"'), 'units note follows the heading');
  assert.ok(page.indexOf('id="dashboardAmountUnits"') < page.indexOf('id="overheadsDueBanner"'), 'units note sits before the upstream banner');
  assert.ok(dashboardCss.includes('#billingDashboard > .dashboard-units {'), 'units note has its own margin rule');
});

// --- Item 4: upstream card redesign (2026-12-05) ---------------------------
// Two rows (chip + title + month pill + solid amber Post button; full-width
// subtitle), warm gradient, 4px strong-amber strip. The old
// .overheads-due-text span and .secondary-button rule are gone.

test('dashboard polish 4: upstream card is a two-row fintech alert with a ::before strip and a solid amber Post button', () => {
  const banner = componentsCss.slice(componentsCss.indexOf('.overheads-due-banner {'), componentsCss.indexOf('.overheads-due-banner {') + 700);
  assert.ok(banner.includes('position: relative'), 'banner positions the strip');
  assert.ok(banner.includes('overflow: hidden'), 'banner clips the strip to its radius');
  assert.ok(banner.includes('flex-direction: column'), 'banner stacks its two rows');
  assert.ok(banner.includes('background: linear-gradient(135deg, var(--qc-amber-soft-bg) 0%, var(--color-warning-bg) 100%)'), 'banner surface is the warm gradient');
  // G13y5: width rides var(--border-width), still exactly 1px.
  assert.ok(banner.includes('border: var(--border-width) solid var(--ds-warning-border)'), 'banner border is the amber token');
  assert.ok(banner.includes('border-radius: var(--radius-md)'), 'banner radius is 14px');
  // G14d9: shadow rides the frozen --qc-amber-shadow-2-8 token (exact geometry/hue/alpha).
  assert.ok(banner.includes('box-shadow: var(--qc-amber-shadow-2-8)'), 'banner shadow rides the frozen amber token');
  assert.ok(banner.includes('margin: 0 0 var(--space-2-5)'), 'banner margin is the 10px gap');
  assert.ok(!banner.includes('border-left'), 'border-left is replaced by the ::before strip');
  assert.ok(componentsCss.includes('.overheads-due-banner::before { content: \'\'; position: absolute; inset-inline-start: 0; top: 0; bottom: 0; width: 4px; background: var(--qc-amber-strong-text); }'), '4px ::before strip in the strong amber token');
  // G13i2: clip50 adds overflow-wrap anywhere to the top row; gap/layout pin unchanged.
  assert.ok(componentsCss.includes('.overheads-due-top { display: flex; align-items: center; gap: var(--space-2-5); min-width: 0; overflow-wrap: anywhere; }'), 'top row is a 10px-gap flex row');
  assert.ok(componentsCss.includes('.overheads-due-icon { flex: 0 0 32px; width: 32px; height: 32px; border-radius: var(--radius-xs); background: var(--ds-warning-border); color: var(--ds-warning); display: grid; place-items: center; }'), 'icon chip is 32px with the amber tokens');
  // G13cr: title also break-word so a long word wraps, never clips.
  assert.ok(componentsCss.includes('.overheads-due-title { font-size: 14px; line-height: 1.4; font-weight: 700; min-width: 0; overflow-wrap: break-word; }'), 'title is 14px bold and wraps (never clipped)');
  assert.ok(componentsCss.includes('.overheads-due-month { flex: 0 0 auto; font-size: var(--text-xs); white-space: nowrap; background: var(--ds-warning-bg); color: var(--ds-warning); border-radius: var(--radius-pill); padding: 2px 6px; }'), 'month pill is 11px with the warning tokens');
  assert.ok(componentsCss.includes('.overheads-due-post { margin-inline-start: auto; flex: 0 0 auto; min-height: 0 !important; background: var(--qc-amber-strong-text); color: var(--ds-card); border: 0; border-radius: var(--radius-xs); padding: 6px var(--space-3); font-size: 12px; font-weight: 600; white-space: nowrap; }'), 'Post is a solid amber 12px/600 button that opts out of the 44px floor');
  // Button text reuses --ds-card: #ffffff in light, #182d27 in dark — the
  // only existing token that flips white-to-dark, so no hex enters
  // components.css and no [data-theme] override is needed.
  assert.ok(!componentsCss.includes('[data-theme="dark"] .overheads-due-banner .overheads-due-post'), 'no dark-mode override rule for the button');
  assert.ok(componentsCss.includes('.overheads-due-sub { margin-top: var(--space-2); font-size: 12px; line-height: 1.4; color: var(--color-warning); overflow-wrap: break-word; }'), 'subtitle is a full-width 12px/1.4 line'); // G13at: subtitle also break-word so a long word wraps
  assert.ok(componentsCss.includes('.overheads-due-banner[hidden] { display: none; }'), 'hidden banner stays hidden');
  assert.ok(!componentsCss.includes('.overheads-due-banner .secondary-button'), 'the old banner .secondary-button rule is gone');
  assert.ok(!componentsCss.includes('overheads-due-text'), 'the old .overheads-due-text class is gone');
  assert.ok(!componentsCss.includes('.overheads-due-banner .secondary-button { width: 100%'), 'the full-width @480px banner-button rule is gone');
  assert.ok(app.includes('overheads-due-top'), 'banner render sets the top-row class');
  assert.ok(app.includes('overheads-due-post'), 'banner render sets the Post button class');
  assert.ok(app.includes('id="overheadsDueBannerBtn"'), 'banner button keeps its id');
  assert.ok(app.includes("dsIcon('Zap', 16)"), 'bolt is the Zap SVG, not the Unicode char');
  assert.ok(!app.includes('dash_overhead_due'), 'the retired sentence key is gone from the render');
});

// --- Item 5: gaps ------------------------------------------------------------

test('dashboard polish 5: inter-block gaps are 10px (chip + banner)', () => {
  assert.ok(styles.includes('.home-backup-chip{display:flex;align-items:center;gap:var(--space-2);margin:0 0 var(--space-2-5);'), 'chip gap is 10px');
  assert.ok(componentsCss.includes('margin: 0 0 var(--space-2-5); color: var(--ink); overflow: hidden;'), 'banner margin is the 10px gap');
  assert.ok(componentsCss.includes('.overheads-due-top { display: flex; align-items: center; gap: var(--space-2-5); min-width: 0; overflow-wrap: anywhere; }'), 'top-row gap is 10px');
});

// --- Item 6: one-line KPI labels --------------------------------------------

test('dashboard polish 6: Month label is shortened so both labels fit one line at 11px', () => {
  // The spec sizes (28px tile, 11px label) were already in place and
  // Month still wrapped to 3 lines — a width problem, not a size
  // problem (label column ~111.5px vs ~150px needed). Shortening the
  // value is the fix; no size or floor change.
  assert.ok(navLang.includes("dash_kpi_month: 'Month Collected'"), 'EN Month label is shortened');
  assert.ok(navLang.includes("dash_kpi_month: 'ماہانہ وصولی'"), 'UR Month label is shortened');
  assert.ok(dashboardCss.includes('.home-kpi-card .ds-icon-tile {\n  width: var(--space-7);\n  height: var(--space-7);'), 'KPI icon tile is 28px'); // G13bm: 28px rides --space-7, same computed size
  assert.ok(dashboardCss.includes('.home-kpi-label {\n    font-size: var(--text-xs);'), 'KPI label at 12px label floor at phone widths (G35c raised 11px)');
  assert.ok(dashboardCss.includes('letter-spacing: var(--tracking-0-5);'), 'KPI label keeps its uppercase tracking'); // G14h8: tracking rides --tracking-0-5
});

// --- Item 7: 46px FAB + 84px dashboard padding -------------------------------

test('dashboard polish 7: FAB is 46px and the scroll-top slot math follows it', () => {
  assert.ok(navCss.includes('.speed-dial-trigger {\n  width: 46px;\n  height: 46px;'), 'speed-dial trigger is 46px');
  assert.ok(navCss.includes('bottom: calc(var(--bottom-nav-height, 60px) + var(--space-4) + 46px + var(--space-3))'), 'scroll-top slot is 46px (60px nav)');
  assert.ok(navCss.includes('bottom: calc(var(--bottom-nav-height, 64px) + var(--space-4) + 46px + var(--space-3))'), 'scroll-top slot is 46px (64px nav)');
  assert.ok(!navCss.includes('50px dial trigger'), 'no 50px dial reference remains');
  assert.ok(dashboardCss.includes('#billingDashboard {\n  padding-bottom: calc(var(--space-8) + var(--space-8) + var(--space-5));'), 'dashboard bottom padding is 84px');
});
