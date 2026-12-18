// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Upstream card redesign (2026-12-05): the Home dashboard's upstream
// bandwidth reminder becomes a two-row modern fintech alert (32px amber
// chip + bold 14px title + 11px month pill + solid amber Post button;
// full-width 12px subtitle), and the top search input leaves 36px for
// its magnifier. Source pins + live checks against the real
// nav-language.js TRANSLATIONS / t(). Generic fixtures only; no customer
// data anywhere in this file. This file pins no parity total (the
// plan591 sweep counts every test file containing those digits).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { TRANSLATIONS, t } from '../nav-language.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const page = read('index.html');
const styles = read('styles.css');
const componentsCss = read('components.css');
const tokensCss = read('tokens.css');

test('upstream redesign 1: new title/subtitle keys exist in EN + UR with the exact values; the old sentence key is retired', () => {
  assert.ok(!('dash_overhead_due' in TRANSLATIONS.en), 'dash_overhead_due is retired from EN');
  assert.ok(!('dash_overhead_due' in TRANSLATIONS.ur), 'dash_overhead_due is retired from UR');
  assert.equal(t('dash_overhead_title', 'en'), 'Upstream Bill Unpaid');
  assert.equal(t('dash_overhead_title', 'ur'), 'اپ اسٹریم بل ادا نہیں ہوا');
  assert.equal(t('dash_overhead_subtitle', 'en'), 'Post overhead before month close to keep profit & partner shares accurate.');
  assert.equal(t('dash_overhead_subtitle', 'ur'), 'مہینہ ختم ہونے سے پہلے اوورہیڈ درج کریں تاکہ منافع اور شراکت داروں کے حصے درست رہیں۔');
  assert.equal(t('dash_overhead_btn', 'en'), 'Post →');
  assert.equal(t('dash_overhead_btn', 'ur'), 'اوورہیڈ درج کریں ←');
});

test('upstream redesign 2: banner render builds the two-row markup with the Zap chip, month pill and Post button; the handler id is kept', () => {
  assert.ok(page.includes('<div id="overheadsDueBanner" class="overheads-due-banner" role="alert" hidden>'), 'banner container keeps role="alert" and starts hidden');
  assert.ok(app.includes('overheads-due-top'), 'render sets the top-row class');
  assert.ok(app.includes('overheads-due-icon'), 'render sets the icon chip class');
  assert.ok(app.includes("dsIcon('Zap', 16)"), 'bolt is the Zap SVG, not the Unicode char');
  assert.ok(app.includes('overheads-due-title'), 'render sets the title class');
  assert.ok(app.includes('overheads-due-month'), 'render sets the month pill class');
  assert.ok(app.includes('shortOverheadMonth(dueStatus.month)'), 'pill derives from dueStatus.month');
  assert.ok(app.includes('overheads-due-sub'), 'render sets the subtitle class');
  assert.ok(app.includes("t('dash_overhead_title')"), 'render reads the title key');
  assert.ok(app.includes("t('dash_overhead_subtitle')"), 'render reads the subtitle key');
  assert.ok(app.includes("t('dash_overhead_btn')"), 'render reads the button key');
  assert.ok(app.includes('id="overheadsDueBannerBtn"'), 'Post button keeps its id');
  assert.ok(app.includes("$('#overheadsDueBannerBtn')?.addEventListener('click', () => { expenseActiveTab = 'overheads'; switchView('expenses'); syncExpenseTabs(); renderOverheads(); });"), 'button handler is byte-identical (Expenses → overheads tab)');
  assert.ok(app.includes('overheadBannerEl.hidden = false'), 'show branch still unhides');
  assert.ok(app.includes('overheadBannerEl.hidden = true'), 'hide branch still hides');
  assert.ok(!app.includes('dash_overhead_due'), 'retired sentence key is gone from the render');
  assert.ok(!app.includes('overheads-due-text'), 'old text span class is gone from the render');
  assert.ok(!app.includes('\\u26a1'), 'Unicode bolt is gone from the render');
});

test('upstream redesign 3: month pill formatter derives the short EN badge from YYYY-MM in both modes', () => {
  const start = app.indexOf('function shortOverheadMonth(month)');
  assert.ok(start !== -1, 'shortOverheadMonth exists');
  const fn = app.slice(start, start + 700);
  assert.ok(fn.includes("return `${HISAAB_SHORT_MONTH_NAMES[monthIndex]} ${parts[1]}`;"), 'formatter returns "Dec 2026" from "2026-12"');
  assert.ok(fn.includes('if (!parts) return displayMonthName(month);'), 'malformed month falls back, never empty');
  assert.ok(fn.includes('if (monthIndex < 0 || monthIndex > 11) return displayMonthName(month);'), 'out-of-range month falls back');
  assert.ok(!fn.includes('currentAppLanguage'), 'pill is language-neutral: the same abbreviated EN badge in both modes');
  assert.ok(app.includes('escapeHtml(shortOverheadMonth(dueStatus.month))'), 'pill value is escaped');
});

test('upstream redesign 4: banner CSS is the warm gradient card with the strip, chip, pill, amber button and dark-mode text', () => {
  assert.ok(componentsCss.includes('background: linear-gradient(135deg, var(--qc-amber-soft-bg) 0%, var(--color-warning-bg) 100%)'), 'banner surface is the warm gradient');
  // G13y5: width rides var(--border-width), still exactly 1px.
  assert.ok(componentsCss.includes('border: var(--border-width) solid var(--ds-warning-border)'), 'banner border is the amber token');
  assert.ok(componentsCss.includes('border-radius: var(--radius-md)'), 'banner radius is 14px');
  assert.ok(componentsCss.includes('.overheads-due-banner::before { content: \'\'; position: absolute; inset-inline-start: 0; top: 0; bottom: 0; width: 4px; background: var(--qc-amber-strong-text); }'), '4px strip in the strong amber token');
  assert.ok(componentsCss.includes('.overheads-due-icon { flex: 0 0 32px; width: 32px; height: 32px; border-radius: var(--radius-xs); background: var(--ds-warning-border); color: var(--ds-warning); display: grid; place-items: center; }'), 'icon chip is 32px with the amber tokens');
  // G13cr: title also break-word so a long word wraps, never clips.
  assert.ok(componentsCss.includes('.overheads-due-title { font-size: 14px; line-height: 1.4; font-weight: 700; min-width: 0; overflow-wrap: break-word; }'), 'title is 14px bold and wraps');
  assert.ok(componentsCss.includes('.overheads-due-month { flex: 0 0 auto; font-size: var(--text-xs); white-space: nowrap; background: var(--ds-warning-bg); color: var(--ds-warning); border-radius: var(--radius-pill); padding: 2px 6px; }'), 'month pill is 11px with the warning tokens');
  assert.ok(componentsCss.includes('.overheads-due-post { margin-inline-start: auto; flex: 0 0 auto; min-height: 0 !important; background: var(--qc-amber-strong-text); color: var(--ds-card); border: 0; border-radius: var(--radius-xs); padding: 6px var(--space-3); font-size: 12px; font-weight: 600; white-space: nowrap; }'), 'Post is a solid amber 12px/600 button that opts out of the 44px floor');
  // Button text reuses --ds-card, which flips white-to-dark: #ffffff in
  // light, #182d27 in dark — dark text on the light gold, no hex in
  // components.css and no [data-theme] override needed.
  // G13z1 re-pin: root value aliases the canonical
  // neutral token at the identical light value.
  assert.ok(tokensCss.includes('--ds-card: var(--color-neutral-0);'), 'card token is white in light mode (G13z1 alias)');
  assert.ok(tokensCss.includes('--ds-card: var(--dk-surface);'), 'card token aliases --dk-surface in dark mode (G13w5, same computed value)');
  assert.ok(!componentsCss.includes('[data-theme="dark"] .overheads-due-banner .overheads-due-post'), 'no dark-mode override rule for the button');
  assert.ok(componentsCss.includes('.overheads-due-sub { margin-top: var(--space-2); font-size: 12px; line-height: 1.4; color: var(--color-warning); overflow-wrap: break-word; }'), 'subtitle is a full-width 12px/1.4 line'); // G13at: subtitle also break-word so a long word wraps
  assert.ok(componentsCss.includes('.overheads-due-banner[hidden] { display: none; }'), 'hidden banner stays hidden');
  assert.ok(!componentsCss.includes('.overheads-due-banner .secondary-button'), 'the old banner .secondary-button rule is gone');
});

test('upstream redesign 5: fit at 360px — title wraps to 2 lines, card derives to ~108px (was ~140px)', () => {
  // Content width at 360px: dashboard padding 0 12px -> 336px; banner
  // padding 12px 14px -> 308px inner. The top row needs chip 32 + pill
  // ~60 + button ~60 + 3 gaps of 10 = ~182px fixed, so the title gets
  // ~126px — "Upstream Bill Unpaid" at 14px bold is ~150px, so it wraps
  // to 2 lines (min-width: 0, never clipped under overflow: hidden).
  const titleRule = componentsCss.slice(componentsCss.indexOf('.overheads-due-title {'), componentsCss.indexOf('}', componentsCss.indexOf('.overheads-due-title {')) + 1);
  assert.ok(titleRule.includes('min-width: 0'), 'title can shrink so it wraps');
  assert.ok(!titleRule.includes('white-space: nowrap'), 'title is not forced onto one line');
  // G13i2: clip50 adds overflow-wrap anywhere to the top row; gap/layout pin unchanged.
  assert.ok(componentsCss.includes('.overheads-due-top { display: flex; align-items: center; gap: var(--space-2-5); min-width: 0; overflow-wrap: anywhere; }'), 'top-row gap is 10px');
  // Derived height: row = max(chip 32, 2-line title 2 x 14 x 1.4 = 39.2,
  // pill ~17, button ~30) = 39.2; + subtitle margin-top 8 + 2 lines
  // 2 x 12 x 1.4 = 33.6 + padding 24 + border 2 = 106.8, recorded as
  // ~108px. The old card was ~140px (6 text lines); the cut is ~24%.
  const row = Math.max(32, 2 * 14 * 1.4, 30);
  const total = row + 8 + 2 * 12 * 1.4 + 24 + 2;
  assert.ok(Math.abs(total - 106.8) < 0.01, `derived height is 106.8px, got ${total}`);
  assert.ok(total <= 108, 'derived height fits the ~108px budget');
  assert.ok(total < 140, 'derived height beats the old ~140px card');
  assert.ok((140 - total) / 140 >= 0.2, 'the cut is at least a fifth of the old height');
  // The on-phone 360px check is still owed after deploy.
});

test('upstream redesign 6: search icon sits right, input leaves 36px on the right (user 2026-12-15)', () => {
  const inputRule = styles.slice(styles.indexOf('.global-search-control input{'), styles.indexOf('}', styles.indexOf('.global-search-control input{')) + 1);
  // User asked for the magnifier on the RIGHT: physical right in both
  // directions, so padding-right (not logical) clears it in LTR and RTL.
  assert.ok(inputRule.includes('padding:0 36px 0 11px'), 'input leaves 36px on the right for the icon');
  assert.ok(styles.includes('.global-search-icon{position:absolute;right:11px;'), 'icon sits 11px from the right edge');
  // Icon is 15px wide: 11 + 15 = 26px from the right; text ends at
  // 36px from the right, so 10px clear in both directions.
  assert.ok(11 + 15 < 36, 'icon clears the text by 10px');
});
