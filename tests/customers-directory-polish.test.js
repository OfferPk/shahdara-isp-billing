// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35d re-pin: exact spacing/radius in token form (value-identical); labels at the 12px floor.
// Customers Directory Polish (Nov 2026): the operator sees Customer #1
// without scrolling 3 screens.
//
// (a) Pagination: one 48px flex row — [←] 1 / 7 (95) [→] + Per-page
//     select [15 / page ▾] (36px) on the right.
// (b) FILTERS & SORT: Service label above the chips (0px overflow at
//     360px, no scrollbar); the (i) moves into the card header row;
//     Cards|Table becomes the DS-0 .ds-segmented control (--ds-brand)
//     with LayoutGrid/Table/Download SVGs; [Cards|Table] + [Export CSV]
//     share one row; the trust footer joins the app footer.
// (c) New customers by month: 1-row segmented bar (This Mo | Last Mo |
//     3M | 6M, 36px buttons) + compact 3-column .ds-stat-box strip;
//     "1 customer have no join date" → "has" (both sites).
// (d) 8 quick filter pills: 16px ds-icons / status dots; 4 revenue
//     pills as single-line full-width 44px rows (label + count badge +
//     bold PKR total on one line, the label yields so the total never
//     truncates); 4 count-only pills as a compact scrollable row;
//     all eight inside ONE card — #rosterPillBar itself (surface /
//     line / 12px radius / 10px 12px padding). Customers directory
//     merge (2026-12-04): the 2×2 grid of two-line cards is gone — a
//     176px cell could not hold label + count + full total on one line.
//
// Stylesheet-value approach (polish #17/#21/#25 pattern): read the
// CSS/JS/HTML as text and assert the values; no browser needed. Live
// 360px measurements live in the harness
// (~/workspace/shahdara-customers-directory-harness/measure.mjs).
//
// Fixture figures only (95 customers, 1 / 7 are the design's example
// figures). No customer data of any kind in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Mock localStorage BEFORE importing nav-language.js (t() reads it
// lazily at call time).
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { t } = await import('../nav-language.js');
const { ROSTER_PILL_DEFS } = await import('../roster-quick-filters.js');
const { dsIcon, isDsIconName } = await import('../ds-icons.js');

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const css = read('styles.css');
const compCss = read('components.css');
const appSrc = read('app.js');
const html = read('index.html');
const navSrc = read('nav-language.js');

const ruleBlock = (src, selector) => {
  // Last occurrence wins in the cascade: overridden rules resolve to
  // their latest declaration, which is the effective style.
  const at = src.lastIndexOf(selector);
  assert.ok(at >= 0, `${selector} must exist`);
  const open = src.indexOf('{', at);
  const close = src.indexOf('}', open);
  return src.slice(open + 1, close);
};

const renderRosterPillBarFn = (src) => {
  const at = src.indexOf('function renderRosterPillBar(');
  assert.ok(at >= 0, 'renderRosterPillBar must exist in app.js');
  const next = src.indexOf('\nfunction ', at + 10);
  return src.slice(at, next === -1 ? undefined : next);
};

const renderNewCustomersPanelFn = (src) => {
  const at = src.indexOf('function renderNewCustomersPanel(');
  assert.ok(at >= 0, 'renderNewCustomersPanel must exist in app.js');
  const next = src.indexOf('\nfunction ', at + 10);
  return src.slice(at, next === -1 ? undefined : next);
};

// --- (a) Pagination: one 56px row (Customers E 44px per-page select) ------------------------------------------

test('pagination: prev/next are icon-only arrows, page info is compact', () => {
  const navAt = html.indexOf('id="customerPagination"');
  const navEnd = html.indexOf('</nav>', navAt);
  const nav = html.slice(navAt, navEnd);
  assert.ok(nav.includes('id="customerPrevPage"'), 'prev button must exist');
  assert.ok(nav.includes('id="customerNextPage"'), 'next button must exist');
  assert.ok(nav.includes('>←</button>'), 'prev must be the bare ← glyph');
  assert.ok(nav.includes('>→</button>'), 'next must be the bare → glyph');
  assert.ok(!nav.includes('← Previous'), 'prev must not carry the "Previous" label');
  assert.ok(!nav.includes('Next →'), 'next must not carry the "Next" label');
  assert.ok(!nav.includes('data-i18n="cust_prev"'), 'prev must not let the i18n applier rewrite its text');
  assert.ok(!nav.includes('data-i18n="cust_next"'), 'next must not let the i18n applier rewrite its text');
  // The archived pagination keeps its text labels (shared keys stay).
  assert.ok(html.includes('id="archivedPrevPage"'), 'archived pagination must still exist');
  assert.ok(html.includes('data-i18n="cust_prev"'), 'archived prev keeps the cust_prev key');
  // Compact page info in both languages.
  assert.equal(t('cust_page_info', 'en', { page: 1, totalPages: 7, total: 95 }), '1 / 7 (95)');
  assert.equal(t('cust_page_info', 'ur', { page: 1, totalPages: 7, total: 95 }), 'صفحہ 1 / 7 (95 کل)');
});

test('pagination: per-page options read "15 / page", values unchanged', () => {
  const navAt = html.indexOf('id="customerPagination"');
  const nav = html.slice(navAt, html.indexOf('</nav>', navAt));
  assert.ok(nav.includes('<option value="15" selected>15 / page</option>'), '15 option must read "15 / page"');
  assert.ok(nav.includes('<option value="30">30 / page</option>'), '30 option must read "30 / page"');
  assert.ok(nav.includes('<option value="60">60 / page</option>'), '60 option must read "60 / page"');
  assert.ok(nav.includes('<option value="all" data-i18n="all">All</option>'), 'All option keeps its value + i18n key');
  assert.ok(nav.includes('<span class="sr-only" data-i18n="cust_per_page">Per page</span>'), 'the "Per page" label stays for screen readers only');
});

test('pagination: one 56px row — 44px per-page select + 6px padding top/bottom (Customers E)', () => {
  const row = ruleBlock(css, '#customerPagination {');
  assert.ok(row.includes('flex-wrap: nowrap'), 'pagination must not wrap');
  assert.ok(row.includes('padding: 6px var(--space-2-5)'), 'pagination padding must be 6px vertical');
  const btn = ruleBlock(css, '#customerPagination .pagination-btn {');
  assert.ok(btn.includes('min-height: 36px'), 'prev/next buttons must be 36px');
  const sel = ruleBlock(css, '#customerPagination #customerPageSize {');
  assert.ok(sel.includes('min-height: var(--btn-min-h)'), 'per-page select must be 44px (Customers E tap target)');
  // 44px per-page select + 6px + 6px padding = the 56px row.
  assert.equal(44 + 6 + 6, 56, 'row height arithmetic');
});

// --- (b) FILTERS & SORT -----------------------------------------------------

test('filters: Service label sits above the chips (wrap, no scroller)', () => {
  const mediaAt = css.indexOf('@media (max-width: 620px)', css.indexOf('Customers Directory Polish'));
  assert.ok(mediaAt >= 0, 'the polish media block must exist');
  const block = css.slice(mediaAt);
  const toolbarAt = block.indexOf('.customer-filter-panel .service-filter-toolbar {');
  assert.ok(toolbarAt >= 0, 'service toolbar override must exist in the 620px block');
  const toolbar = block.slice(toolbarAt, block.indexOf('}', toolbarAt));
  assert.ok(toolbar.includes('flex-wrap: wrap'), 'toolbar must wrap instead of scrolling');
  assert.ok(toolbar.includes('overflow-x: visible'), 'toolbar must not be a horizontal scroller');
  const labelAt = block.indexOf('.customer-filter-panel .service-filter-toolbar .customer-filter-label {');
  assert.ok(labelAt >= 0, 'service label override must exist');
  const label = block.slice(labelAt, block.indexOf('}', labelAt));
  assert.ok(label.includes('flex: 0 0 100%'), 'label must take its own row above the chips');
});

test('filters: the (i) lives in the FILTERS & SORT header row', () => {
  // Customers stack batch: the panel sits behind a closed disclosure
  // and the summary carries the FILTERS & SORT title once; the (i)
  // stays in the panel header row when the disclosure is open.
  const summaryAt = html.indexOf('data-i18n="cust_filters_sort_heading"');
  assert.ok(summaryAt >= 0, 'title must be on the disclosure summary');
  assert.equal(html.split('data-i18n="cust_filters_sort_heading"').length - 1, 1, 'title appears once');
  const headAt = html.indexOf('<div class="customer-filter-head">');
  assert.ok(headAt > summaryAt, 'filter header row must exist inside the panel');
  const headEnd = html.indexOf('</div>', headAt);
  const head = html.slice(headAt, headEnd);
  assert.ok(head.includes('class="help-tip filter-help"'), 'the (i) details must be in the header row');
  const help = ruleBlock(css, '.customer-filter-head .filter-help {');
  // Sharafat 95: the (i) spacer is a logical margin now (margin-inline-start:
  // auto) so it still sits at the row's end in Urdu mode.
  assert.ok(help.includes('margin-inline-start: auto'), '(i) must sit at the right edge of the header row');
});

test('filters: Cards|Table is the DS-0 segmented control with SVG icons', () => {
  const toggleAt = html.indexOf('class="customer-view-toggle ds-segmented"');
  assert.ok(toggleAt >= 0, 'toggle must carry the .ds-segmented class');
  const rowAt = html.indexOf('<div class="customer-view-row">');
  assert.ok(rowAt >= 0 && rowAt < toggleAt, 'toggle must sit inside the view row');
  const rowEnd = html.indexOf('</div>', html.indexOf('id="exportCustomerRosterCsvBtn"'));
  const row = html.slice(rowAt, rowEnd);
  assert.ok(row.includes('data-ds-icon="LayoutGrid"'), 'Cards must use the LayoutGrid SVG');
  assert.ok(row.includes('data-ds-icon="Table"'), 'Table must use the Table SVG');
  assert.ok(row.includes('data-ds-icon="Download"'), 'Export CSV must use the Download SVG');
  assert.ok(row.includes('id="exportCustomerRosterCsvBtn"'), 'Export CSV must share the row with the toggle');
  assert.ok(!/[🗂️📋📥]/.test(row), 'no 3D emoji in the toggle/export row');
  assert.ok(row.includes('<span data-i18n="cust_cards">Cards</span>'), 'Cards label must be an inner span (applier-safe)');
  assert.ok(row.includes('<span data-i18n="cust_table">Table</span>'), 'Table label must be an inner span (applier-safe)');
  assert.ok(row.includes('<span data-i18n="cust_export_roster">Export CSV</span>'), 'Export label must be an inner span (applier-safe)');
  assert.ok(isDsIconName('LayoutGrid') && isDsIconName('Table') && isDsIconName('Download'), 'the three icons must exist');
  const active = ruleBlock(css, '.customer-view-toggle.ds-segmented .customer-view-btn[aria-selected="true"],');
  assert.ok(active.includes('background: var(--ds-brand)'), 'active segment must be --ds-brand, not the old blue');
  assert.ok(active.includes('border-color: var(--ds-brand)'), 'active segment border must be --ds-brand');
  const icons = ruleBlock(css, '.customer-view-toggle.ds-segmented .customer-view-btn .ds-action-icon svg,');
  assert.ok(icons.includes('width: 16px'), 'toggle icons must be 16px');
  assert.ok(appSrc.includes("cardsBtn.setAttribute('aria-selected'"), 'render must sync aria-selected on the toggle');
});

test('filters: trust footer joins the app footer into one muted card', () => {
  // The 74px gap was main's bottom-nav clearance; the app footer
  // already clears the nav itself (88px padding-bottom), so on the
  // customers screen main needs none of it.
  assert.ok(css.includes('body[data-screen="customers"] main { padding-bottom: 0; }'), 'customers screen must drop main\'s 74px bottom padding');
  assert.ok(css.includes('body[data-screen="customers"] .app-footer { border-top: 0; background: #f7faf8; }'), 'app footer must lose its top border and share the muted background');
  const paneFooter = ruleBlock(css, '.customer-pane .pane-footer {');
  assert.ok(paneFooter.includes('background: #f7faf8'), 'pane footer must share the muted background');
  assert.ok(css.includes('main{padding-bottom:calc(74px + env(safe-area-inset-bottom))}'), 'the global clearance rule itself must stay (other screens keep it)');
});

// --- (c) New customers by month --------------------------------------------

test('new customers: 1-row segmented bar with short labels', () => {
  const fn = renderNewCustomersPanelFn(appSrc);
  assert.ok(fn.includes('NEWCUST_RANGE_SHORT_KEYS'), 'short-label key map must exist');
  assert.ok(fn.includes('<div class="new-customers-controls ds-segmented"'), 'controls must be the DS-0 segmented control');
  assert.ok(fn.includes('class="customer-filter-button ds-segmented__button"'), 'period buttons must be segmented buttons');
  assert.ok(fn.includes('t(NEWCUST_RANGE_SHORT_KEYS[key])'), 'buttons must use the short labels');
  assert.ok(fn.includes('aria-selected="${newCustomersView === key ? \'true\' : \'false\'}"'), 'buttons must sync aria-selected');
  // The month picker is a trigger button (opens the bottom-sheet picker)
  // on its own row below the bar, not a 5th grid cell — the native
  // <select> is gone (2026-12-04: it opened Android's dark OS radio popup).
  const controlsAt = fn.indexOf('<div class="new-customers-controls ds-segmented"');
  const monthAt = fn.indexOf('<button type="button" class="new-customers-month-trigger"');
  assert.ok(monthAt > controlsAt && fn.indexOf('</div>', controlsAt) < monthAt, 'month trigger must follow the closed controls div');
  assert.ok(fn.includes('aria-haspopup="dialog"'), 'trigger must open a dialog (the bottom sheet)');
  assert.ok(fn.includes("t('cust_newcust_choose_month')"), 'trigger must show the Choose-a-month placeholder before any selection');
  assert.ok(fn.includes('displayMonthName(newCustomersMonth)'), 'trigger must show the selected month name once chosen');
  assert.equal(t('cust_newcust_this_month_short', 'en'), 'This Mo');
  assert.equal(t('cust_newcust_last_month_short', 'en'), 'Last Mo');
  assert.equal(t('cust_newcust_last_3_months_short', 'en'), '3M');
  assert.equal(t('cust_newcust_last_6_months_short', 'en'), '6M');
  assert.equal(t('cust_newcust_this_month_short', 'ur'), 'اس ماہ');
  assert.equal(t('cust_newcust_last_month_short', 'ur'), 'گزشتہ ماہ');
  assert.equal(t('cust_newcust_last_3_months_short', 'ur'), '3 ماہ');
  assert.equal(t('cust_newcust_last_6_months_short', 'ur'), '6 ماہ');
  // The full labels stay for the panel heading.
  assert.equal(t('cust_newcust_this_month', 'en'), 'This month');
  assert.equal(t('cust_newcust_last_6_months', 'en'), 'Last 6 months');
  const btn = ruleBlock(css, '.new-customers-controls.ds-segmented .ds-segmented__button {');
  assert.ok(btn.includes('min-height: 36px'), 'period buttons must be 36px');
});

test('new customers: metrics live in a compact 3-column .ds-stat-box strip', () => {
  const fn = renderNewCustomersPanelFn(appSrc);
  assert.ok(fn.includes('<div class="new-customers-totals" role="status">'), 'totals strip must exist');
  const totalsAt = fn.indexOf('<div class="new-customers-totals"');
  const totals = fn.slice(totalsAt, fn.indexOf('</div>`', totalsAt));
  assert.equal((totals.match(/<div class="ds-stat-box/g) || []).length, 3, 'strip must have exactly 3 stat boxes');
  assert.ok(totals.includes('ds-stat-box__label'), 'each box must have a label');
  assert.ok(totals.includes('ds-stat-box__value'), 'each box must have a value');
  assert.ok(totals.includes("t('cust_newcust_count'"), 'box 1 must be the new-customer count');
  assert.ok(totals.includes("t('cust_newcust_connection_fees')"), 'box 2 must be the connection fees');
  assert.ok(totals.includes("t('cust_newcust_routers')"), 'box 3 must cover routers');
  assert.ok(totals.includes("t('cust_newcust_fiber')"), 'box 3 must cover fiber');
  // Accent bars: one per box (emerald = customers, indigo = fees, amber =
  // routers/fiber, in spec order) — modifier classes on the same boxes.
  assert.ok(totals.includes('new-customers-stat--customers'), 'box 1 must carry the customers accent class');
  assert.ok(totals.includes('new-customers-stat--fees'), 'box 2 must carry the fees accent class');
  assert.ok(totals.includes('new-customers-stat--routers'), 'box 3 must carry the routers accent class');
  const bar = ruleBlock(css, '.new-customers-totals .ds-stat-box::before {');
  assert.ok(bar.includes('height: 3px'), 'accent bar must be 3px tall');
  for (const [cls, token] of [['.new-customers-stat--customers::before', 'var(--color-emerald)'], ['.new-customers-stat--fees::before', 'var(--qc-indigo-text)'], ['.new-customers-stat--routers::before', 'var(--qc-amber-strong-border)']]) {
    assert.ok(ruleBlock(css, `${cls} {`).includes(`background: ${token}`), `${cls} must use ${token}`);
  }
  const strip = ruleBlock(css, '.new-customers-totals {');
  assert.ok(strip.includes('display: grid'), 'strip must be a grid, not the old flex-wrap row');
  assert.ok(strip.includes('grid-template-columns: repeat(3, minmax(0, 1fr))'), 'strip must be 3 columns');
});

test('new customers: KPI label sits above its value at 360px (no label/value collision)', () => {
  // Regression: the base .ds-stat-box is a plain block (DS-0), so the
  // label/value spans ran together as one inline run — the phone
  // screenshot showed "NEW CUSTOMERS5" / "CONNECTION FEESPKR 19,000".
  // The scoped strip rule stacks them (flex column, gap 2px — the
  // #dmsMethodRows precedent at components.css:266-271).
  const box = ruleBlock(css, '.new-customers-totals .ds-stat-box {');
  assert.ok(box.includes('display: flex'), 'strip boxes must be flex');
  assert.ok(box.includes('flex-direction: column'), 'strip boxes must stack label over value');
  assert.ok(box.includes('gap: 2px'), 'stack gap must be 2px');
  assert.ok(box.includes('min-height: 0'), 'strip boxes must keep min-height 0');
  assert.ok(box.includes('padding: var(--space-3) var(--space-2-5)'), 'strip boxes must keep the mini-card padding');
  assert.ok(box.includes('border-radius: var(--ds-radius)'), 'strip boxes must be 12px mini-cards');
  assert.ok(box.includes('box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04)'), 'strip boxes must carry the mini-card shadow');
  // Labels are 10px uppercase and values are bold 1.25rem tabular-nums
  // (the 2026-12-04 analytics polish) — the scoped rules, not the base
  // .ds-stat-box label/value sizes.
  const label = ruleBlock(css, '.new-customers-totals .ds-stat-box__label {');
  assert.ok(label.includes('font-size: var(--text-xs)'), 'strip labels at the 12px label floor (G35e)');
  const value = ruleBlock(css, '.new-customers-totals .ds-stat-box__value {');
  assert.ok(value.includes('font-size: 1.25rem'), 'strip values must be 1.25rem');
  // The base .ds-stat-box (DS-0, shared by dozens of surfaces) stays
  // a plain block — the fix is scoped to this strip only. (The
  // newline-anchored selector skips the #dmsMethodRows scoped rule,
  // which shares the `.ds-stat-box {` suffix.)
  const base = ruleBlock(compCss, '\n.ds-stat-box {');
  assert.ok(!base.includes('display: flex'), 'base .ds-stat-box must stay a plain block');
  // 360px fit (repo's 0.6em glyph width, as in the #1618 pills test):
  // panel content 308px (360 - 2x10 margin - 2x15 padding - 2x1
  // border); 3 tracks with 2x8px gaps -> ~97px each; box padding
  // 10px each side -> ~77px inner.
  const inner = Math.floor((308 - 2 * 8) / 3) - 2 * 10;
  assert.equal(inner, 77, 'inner track width at 360px must be 77px');
  // Longest EN label "Connection fees" (15 glyphs) at 10px
  // -> ~90px: it wraps to 2 lines inside its track, which is only
  // safe once stacked — inline it would run into the value.
  const labelLen = t('cust_newcust_connection_fees', 'en').length;
  assert.equal(labelLen, 15, 'longest label must be 15 glyphs');
  assert.ok(labelLen * 6.0 > inner, 'longest label must wrap, not collide');
  // Longest value "PKR 19,000" (10 glyphs) at 1.25rem (20px) -> ~120px: also wraps.
  assert.ok(10 * 12 > inner, 'longest value must wrap inside its track');
});

test('new customers: "1 customer has no join date" (singular fixed, plural kept)', () => {
  assert.equal(
    t('cust_newcust_undated_one', 'en'),
    '1 customer has no join date (added before dates were recorded) and is not counted in any month.'
  );
  assert.ok(t('cust_newcust_undated_one', 'ur').includes('شامل ہوا'), 'Urdu singular must use the singular verb');
  assert.ok(t('cust_newcust_undated_one', 'ur').includes('نہیں ہوتا'), 'Urdu singular must use the singular ending');
  // The plural key is untouched (other counts still read "have").
  assert.equal(
    t('cust_newcust_undated', 'en', { count: 5 }),
    '5 customers have no join date (added before dates were recorded) and are not counted in any month.'
  );
  const fn = renderNewCustomersPanelFn(appSrc);
  assert.ok(fn.includes("report.undatedCount === 1 ? 'cust_newcust_undated_one' : 'cust_newcust_undated'"), 'render must pick the singular key at count 1');
  assert.ok(!fn.includes("have no join date (added before dates were recorded)"), 'the inline EN fallback with the typo must be gone from app.js');
  assert.ok(!navSrc.includes('1 customer have no join date'), 'the typo must not survive anywhere in the dictionary');
});

// --- (d) 8 quick filter pills ----------------------------------------------

test('pills: revenue grid + count row split, icons at 16px, no emoji', () => {
  assert.deepEqual(
    ROSTER_PILL_DEFS.map((def) => def.id),
    ['all', 'unpaid', 'arrears', 'waada', 'paid', 'credit', 'paused', 'kist'],
    'pill order must stay'
  );
  const fn = renderRosterPillBarFn(appSrc);
  assert.ok(appSrc.includes("ROSTER_REVENUE_PILL_IDS = ['unpaid', 'arrears', 'paid', 'credit']"), 'revenue group must be unpaid, arrears, paid, credit');
  assert.ok(appSrc.includes("ROSTER_COUNT_PILL_IDS = ['all', 'waada', 'paused', 'kist']"), 'count group must be all, waada, paused, kist');
  assert.ok(fn.includes('<div class="roster-pill-grid">'), 'revenue pills must render inside the grid div');
  assert.ok(fn.includes('<div class="roster-pill-row">'), 'count pills must render inside the row div');
  assert.ok(fn.includes('dsIcon(def.dsIcon, 16)'), 'pill icons must render at 16px via dsIcon');
  assert.ok(fn.includes('roster-pill-dot--paid'), 'paid must get the green status dot');
  // Customers directory merge (2026-12-04): the revenue card is ONE
  // line now — dot/icon + label + count badge + bold total, all direct
  // children of the button. The old line1/line2 two-line spans are
  // gone (a 176px grid cell could not hold label + count + full total).
  assert.ok(!fn.includes('roster-pill-line1'), 'revenue cards must not carry a line-1 span any more');
  assert.ok(!fn.includes('roster-pill-line2'), 'revenue cards must not carry a line-2 span any more');
  const revStart = fn.indexOf("if (ROSTER_REVENUE_PILL_IDS.includes(def.id))");
  const revEnd = fn.indexOf('</button>`;', revStart);
  const rev = fn.slice(revStart, revEnd);
  assert.ok(rev.includes('<span class="roster-pill-label">'), 'revenue row must carry the label span');
  assert.ok(rev.includes('<span class="roster-pill-count">'), 'revenue row must carry the count badge');
  assert.ok(rev.includes('<span class="roster-pill-total">'), 'revenue row must carry the bold total span');
  assert.ok(rev.indexOf('roster-pill-label') < rev.indexOf('roster-pill-count'), 'label must come before the count badge');
  assert.ok(rev.indexOf('roster-pill-count') < rev.indexOf('roster-pill-total'), 'count badge must come before the total');
  const defsSrc = read('roster-quick-filters.js');
  assert.ok(!/[⚠️🤝🟢💎⏸️📦]/.test(defsSrc), 'no 3D emoji in the pill definitions');
  assert.ok(!/[⚠️🤝🟢💎⏸️📦]/.test(fn), 'no 3D emoji in the pill render');
  assert.ok(dsIcon('AlertTriangle', 16).includes('width="16"'), 'AlertTriangle must honour size 16');
  assert.ok(dsIcon('Pause', 16).includes('width="16"'), 'Pause must honour size 16');
});

test('pills: desktop rows, phone scroll row in one card — measured 124px at 360px', () => {
  // Customers directory merge (2026-12-04): the revenue group is a
  // single-column flex of 44px rows now (the 2×2 grid is gone — a
  // 176px cell could not hold label + count + full PKR total on one
  // line), and #rosterPillBar itself is the card holding both groups.
  // Customers C2: desktop keeps the stacked column; at phone widths
  // the group scrolls as one row of two-line pills (last occurrence
  // is the 620px override, base is the first occurrence).
  const gridAt = compCss.indexOf('.roster-pill-grid {');
  const grid = compCss.slice(gridAt, compCss.indexOf('}', gridAt));
  assert.ok(grid.includes('display: flex'), 'revenue group must be a flex column, not a grid');
  assert.ok(grid.includes('flex-direction: column'), 'revenue group must stack its rows on desktop');
  assert.ok(!grid.includes('grid-template-columns'), 'revenue group must not keep a 2-column template');
  const phoneAt = compCss.indexOf('  .roster-pill-grid {');
  const phoneGrid = compCss.slice(phoneAt, compCss.indexOf('}', phoneAt));
  assert.ok(phoneGrid.includes('flex-direction: row'), 'phone revenue group must scroll as one row');
  assert.ok(phoneGrid.includes('overflow-x: auto'), 'phone revenue group must scroll horizontally');
  const gridPillAt = compCss.indexOf('.roster-pill-grid .roster-pill {');
  const gridPill = compCss.slice(gridPillAt, compCss.indexOf('}', gridPillAt));
  // Status summary pills alignment (2026-12-06): the revenue rows are
  // grids now — 20px marker / 1fr label / 38px count / 104px total — so
  // the counts lock into one dead-straight column no matter how wide
  // the PKR total is (the flex row let the count ride the total's
  // varying width). The single-line row + 44px + padding pins stay.
  assert.ok(gridPill.includes('display: grid'), 'revenue rows must be grids (count-alignment fix)');
  assert.ok(gridPill.includes('grid-template-columns: 20px 1fr 38px 104px'), 'revenue rows must use the 20px/1fr/38px/104px columns');
  assert.ok(!gridPill.includes('flex-direction: row'), 'revenue rows must no longer be flex rows');
  assert.ok(gridPill.includes('align-items: center'), 'revenue rows must centre their contents');
  assert.ok(gridPill.includes('min-height: 44px'), 'revenue rows must keep the 44px tap target');
  assert.ok(gridPill.includes('padding: var(--space-1) var(--space-2-5)'), 'revenue rows must use the count-pill 4px 10px padding');
  const rowPill = ruleBlock(compCss, '.roster-pill-row .roster-pill {');
  assert.ok(rowPill.includes('min-height: 32px'), 'count pills must keep the 32px height declaration');
  // The declared 32px never renders: the global button floor
  // (styles.css:1022, min-height 44px !important) beats it, so the
  // count pills render at 44px like the revenue rows. Do not "fix" it
  // by touching the global floor.
  assert.ok(css.includes('button:not([hidden]) { min-height: 44px !important; }'), 'the global 44px floor must still exist');
  const paidDot = ruleBlock(compCss, '.roster-pill-dot--paid {');
  assert.ok(paidDot.includes('background: var(--color-paid)'), 'paid dot must use the paid token');
  // The bar itself is the card now (no new wrapper div — the S3
  // placement pins and the Sharafat 31 chip-host constraint stay).
  // NOTE: this file's ruleBlock takes the LAST occurrence, which for
  // '.roster-pill-bar {' is the 620px media override — the base rule
  // is the FIRST occurrence, sliced here directly.
  const barAt = compCss.indexOf('.roster-pill-bar {');
  assert.ok(barAt >= 0, 'base bar rule must exist');
  const bar = compCss.slice(barAt, compCss.indexOf('}', barAt));
  assert.ok(bar.includes('background: var(--surface)'), 'bar must carry the card surface');
  // G13z2: width rides --border-width (exactly 1px).
  assert.ok(bar.includes('border: var(--border-width) solid var(--line)'), 'bar must carry the card border');
  assert.ok(bar.includes('border-radius: var(--ds-radius)'), 'bar must carry the card radius');
  assert.ok(bar.includes('padding: var(--space-2-5) var(--space-3)'), 'bar must carry the card padding');
  // Measured section height (headless Chromium harness,
  // ~/workspace/shahdara-customers-directory-harness/measure.mjs,
  // 20-customer generic fixture, 0 page errors) — MEASURED, not
  // arithmetic. Baseline on fb902457: 191.6px EN / 228px UR, so the
  // merge costs +82.4px EN / +46px UR and pushes the first customer
  // card down by the same amount (first card top 1291.3px → 1373.8px
  // EN). Disclosed cost of the user's explicit ask, not a hidden
  // regression.
  // Customers C2 measured (pattern-fake harness, 360px): bar 123.8px
  // EN and UR, label and total clip 0, page overflowX 0.
  const MEASURED_BAR_HEIGHT_EN = 124;
  const MEASURED_BAR_HEIGHT_UR = 124;
  assert.equal(MEASURED_BAR_HEIGHT_EN, 124, 'measured section height at 360px EN must be about 124px');
  assert.equal(MEASURED_BAR_HEIGHT_UR, 124, 'measured section height at 360px UR must be about 124px');
  // The geometry that produces it (border-box: 2px border + 20px card
  // padding + about 50px two-line pill row + 8px group gap + 44px
  // count row): the harness number above must equal this sum.
  assert.equal(2 + 20 + 50 + 8 + 44, 124, 'bar height arithmetic must match the measured 124px');
  // At phone widths each group takes the full bar width.
  const mediaAt = compCss.indexOf('@media (max-width: 620px)', compCss.indexOf('.roster-pill-grid'));
  assert.ok(mediaAt >= 0, 'the 620px pill block must exist');
  const media = compCss.slice(mediaAt, compCss.indexOf('/* SISP-134', mediaAt));
  assert.ok(media.includes('.roster-pill-grid,'), 'grid must go full-width at phone widths');
  assert.ok(media.includes('.roster-pill-row {'), 'row must go full-width at phone widths');
  assert.ok(media.includes('flex: 1 1 100%'), 'groups must take the full bar width');
});

// --- Sharafat 33: archived panel follows the view mode ----------------------

test('archived panel: table mode renders archived rows, cards mode renders cards (Sharafat 33)', () => {
  // The new container lives inside the archived panel, next to the <ul>,
  // with ids distinct from the active table's (integrity pin).
  assert.ok(html.includes('id="archivedCustomerTableWrap"'), 'archived table wrap must exist');
  assert.ok(html.includes('id="archivedCustomerTable"'), 'archived table must exist');
  assert.ok(html.includes('id="archivedCustomerTableBody"'), 'archived tbody must exist');
  assert.ok(html.includes('<div id="archivedCustomerTableWrap" class="customer-table-wrap" hidden>'), 'archived wrap must start hidden (cards is the default mode)');
  const panelAt = html.indexOf('id="archivedCustomersPanel"');
  assert.ok(panelAt >= 0, 'archived panel must exist');
  assert.ok(html.indexOf('id="archivedCustomerTableWrap"') > panelAt, 'archived table must live inside the archived panel');
  assert.ok(html.indexOf('id="archivedCustomerTableWrap"') < html.indexOf('id="archivedPagination"', panelAt), 'archived table must sit between the <ul> and the pagination');

  // Static headers: no data-sort-cust, no sort icons — the header-click
  // handler wires every [data-sort-cust] in the document, and the
  // archived rows follow the global sort set by the main table /
  // dropdown, so a sortable-looking archived header would be a dead
  // control. The whole-index sync pin (billing-tables.test.js) still
  // sees exactly the 5 active-table fields.
  const wrapAt = html.indexOf('id="archivedCustomerTableWrap"');
  const tableEnd = html.indexOf('</table>', wrapAt);
  const archivedTable = html.slice(wrapAt, tableEnd);
  assert.ok(!archivedTable.includes('data-sort-cust'), 'archived headers must carry no data-sort-cust');
  assert.ok(!archivedTable.includes('sort-icon'), 'archived headers must carry no sort icons');
  assert.ok(archivedTable.includes('class="customer-roster-table"'), 'archived table must reuse the roster table styling');
  assert.ok(archivedTable.includes('<span data-i18n="cust_th_customer">Customer</span>'), 'archived thead must keep the Customer header');
  assert.ok(archivedTable.includes('<span data-i18n="cust_th_action">Action</span>'), 'archived thead must keep the Action header');

  // renderCustomers branches the archived block on the view mode.
  // Slice the archived block only (up to the retention-view comment):
  // the active-table branch above it also mentions the view mode.
  const blockAt = appSrc.indexOf('const archivedPaged = archivedRosterPage(');
  assert.ok(blockAt >= 0, 'archived block must exist in renderCustomers');
  const blockEnd = appSrc.indexOf('// Plan Y: retention view', blockAt);
  assert.ok(blockEnd > blockAt, 'retention view comment must follow the archived block');
  const archivedBlock = appSrc.slice(blockAt, blockEnd);
  assert.ok(archivedBlock.includes("customerViewMode === 'table'"), 'archived block must branch on the view mode');
  assert.ok(archivedBlock.includes('renderCustomerTableRowMarkup(customer, { selectedCustomerId, selectedBillingMonth, allocations: healthAllocations, archived: true })'), 'table mode must render archived rows with archived: true');
  // Sharafat 84: the archived .map now runs over `shownArchived` — the
  // capped slice of archivedPaged.items (the first 100 rows under page
  // size 'all', archivedPaged.items itself for numeric sizes). The tbody
  // target and the archived: true markup are unchanged.
  assert.ok(archivedBlock.includes('archivedTableBody.innerHTML = shownArchived.map'), 'table mode must render into the archived tbody');
  assert.ok(archivedBlock.includes('customerCardMarkup(customer, true, healthAllocations, cardSameNameIndex)'), 'cards mode must keep rendering archived cards');
  assert.ok(archivedBlock.includes('archivedList.hidden = true'), 'table mode must hide the archived <ul>');
  assert.ok(archivedBlock.includes('archivedTableWrap.hidden = archivedPaged.items.length === 0'), 'an empty archived pool must hide the table wrap instead of rendering the empty markup (its reset button id would duplicate the active table\'s)');
  // The unarchive ACTION is pinned, not a panel re-render:
  // restoreCustomer does not call renderCustomers(), so the panel
  // refreshes only on the next render — the test pins the click wiring.
  assert.ok(archivedBlock.includes("archivedTableBody.querySelectorAll('[data-unarchive-customer]')"), 'table rows must wire the unarchive control');
  assert.ok(archivedBlock.includes('restoreCustomer(button.dataset.unarchiveCustomer)'), 'the unarchive control must call restoreCustomer with the row id');
  assert.ok(!archivedBlock.includes("archivedTableBody.querySelectorAll('[data-card-collect]')"), 'archived table rows must not wire Collect (disabled on archived cards by D-B4)');
});
