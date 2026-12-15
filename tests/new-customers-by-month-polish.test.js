// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
// New customers by month polish (2026-12-04): richer, modern analytics CSS
// for the panel + the native month <select> replaced by a bottom-sheet
// month picker (the select opened Android's dark OS radio popup).
//
// Stylesheet-value approach (polish #17/#21/#25 pattern): read the
// CSS/JS/HTML as text and assert the values; no browser needed. Live
// 360px measurements live in the PR body (strip 129px tall at 360px
// for the zero-amount shape — 145.5px with a non-trivial router amount,
// 145.5px at 320px — the design, not a regression).
//
// Fixture figures only. No customer data of any kind in this file, and
// no parity total is named here (the plan591 G5a sweep counts every
// test file containing the bare parity digits).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Mock localStorage BEFORE importing nav-language.js (t() reads it
// lazily at call time).
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

const { t } = await import('../nav-language.js');

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const css = read('styles.css');
const appSrc = read('app.js');
const html = read('index.html');

const ruleBlock = (src, selector) => {
  // Last occurrence wins in the cascade: overridden rules resolve to
  // their latest declaration, which is the effective style.
  const at = src.lastIndexOf(selector);
  assert.ok(at >= 0, `${selector} must exist`);
  const open = src.indexOf('{', at);
  const close = src.indexOf('}', open);
  return src.slice(open + 1, close);
};

const fnSlice = (src, name) => {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `${name} must exist in app.js`);
  const next = src.indexOf('\nfunction ', at + 10);
  return src.slice(at, next === -1 ? undefined : next);
};
const fn = fnSlice(appSrc, 'renderNewCustomersPanel');

test('mini-cards: 3 elevated white cards with 3px top accent bars, 10px labels, 1.25rem values', () => {
  const totalsAt = fn.indexOf('<div class="new-customers-totals"');
  const totals = fn.slice(totalsAt, fn.indexOf('</div>`', totalsAt));
  assert.equal((totals.match(/<div class="ds-stat-box/g) || []).length, 3, 'strip must have exactly 3 stat boxes');
  assert.ok(totals.includes('new-customers-stat--customers'), 'box 1 must carry the customers accent class');
  assert.ok(totals.includes('new-customers-stat--fees'), 'box 2 must carry the fees accent class');
  assert.ok(totals.includes('new-customers-stat--routers'), 'box 3 must carry the routers accent class');
  const box = ruleBlock(css, '.new-customers-totals .ds-stat-box {');
  assert.ok(box.includes('position: relative'), 'strip boxes must be positioned for the accent bar');
  assert.ok(box.includes('padding: var(--space-3) var(--space-2-5)'), 'strip boxes must be 12px 10px mini-cards');
  assert.ok(box.includes('border: 1px solid var(--ds-line)'), 'strip boxes must carry the #e2e8f0 border');
  assert.ok(box.includes('border-radius: var(--ds-radius)'), 'strip boxes must be 12px radius');
  assert.ok(box.includes('background: var(--white)'), 'strip boxes must be white');
  assert.ok(box.includes('box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04)'), 'strip boxes must carry the mini-card shadow');
  assert.ok(box.includes('overflow: hidden'), 'accent bar must clip to the card radius');
  const bar = ruleBlock(css, '.new-customers-totals .ds-stat-box::before {');
  assert.ok(bar.includes('height: 3px'), 'accent bar must be 3px tall');
  for (const [cls, token] of [['.new-customers-stat--customers::before', 'var(--color-emerald)'], ['.new-customers-stat--fees::before', 'var(--qc-indigo-text)'], ['.new-customers-stat--routers::before', 'var(--qc-amber-strong-border)']]) {
    assert.ok(ruleBlock(css, `${cls} {`).includes(`background: ${token}`), `${cls} must use ${token}`);
  }
  const label = ruleBlock(css, '.new-customers-totals .ds-stat-box__label {');
  assert.ok(label.includes('font-size: var(--text-xs)'), 'strip labels at the 12px label floor uppercase (G35e)');
  const value = ruleBlock(css, '.new-customers-totals .ds-stat-box__value {');
  assert.ok(value.includes('font-size: 1.25rem'), 'strip values must be bold 1.25rem');
});

test('routers card: count-only big value, unit+amount and fiber as label-step sub-lines', () => {
  // Customers screens micro-fixes (2026-12-05): the routers value broke
  // into 3 big lines and made all three cards tall empty boxes. Only
  // the count stays in the 1.25rem value; the unit + amount and the
  // fiber length drop to compact muted sub-lines (G35f: 12px label step). Probe-measured:
  // strip 129px at 360px for the zero-amount shape (was 167px).
  const totalsAt = fn.indexOf('<div class="new-customers-totals"');
  const totals = fn.slice(totalsAt, fn.indexOf('</div>`', totalsAt));
  const routersAt = totals.indexOf('new-customers-stat--routers');
  const routers = totals.slice(routersAt);
  assert.ok(routers.includes('<span class="ds-stat-box__value">${totals.routersIssued}</span>'), 'routers value must be the bare count (no unit, no amount)');
  assert.equal((routers.match(/<span class="new-customers-stat-sub"/g) || []).length, 2, 'routers box must carry exactly two sub-lines');
  assert.ok(routers.includes("totals.routersIssued === 1 ? t('cust_newcust_router_one') : t('cust_newcust_routers')"), 'first sub-line must reuse the singular/plural unit');
  assert.ok(routers.includes('formatAmount(totals.routerTotal)'), 'first sub-line must carry the router amount');
  assert.ok(routers.includes("t('cust_newcust_fiber_meters'"), 'second sub-line must carry the fiber length');
  const sub = ruleBlock(css, '.new-customers-stat-sub {');
  assert.ok(sub.includes('font-size: var(--text-xs)'), 'sub-lines must be compact label step'); // G35f floor
  assert.ok(sub.includes('font-weight: 600'), 'sub-lines must be semibold');
  assert.ok(sub.includes('color: var(--muted)'), 'sub-lines must be muted');
});

test('recorded cards: emerald strip + tinted chips; unrecorded cards: muted badge', () => {
  assert.ok(fn.includes("onboarding.length ? ' new-customer-row--recorded' : ''"), 'recorded cards must carry the modifier class');
  assert.ok(fn.includes('new-customer-chips'), 'recorded cards must render a chips container');
  assert.ok(fn.includes('new-customer-chip--${item.tone}'), 'each chip must carry its tone class');
  assert.ok(fn.includes('new-customer-onb-badge'), 'unrecorded cards must render the badge');
  assert.ok(fn.includes("t('cust_newcust_onboarding_none')"), 'badge must use the existing string');
  // "Recorded" is exactly onboarding.length > 0 — the 'unknown' install
  // status (cost known, fee missing) counts as recorded; it must NOT be
  // re-derived from connectionFee alone.
  assert.ok(fn.includes("installCost.status === 'unknown'"), 'unknown-status cards must push an onboarding item');
  const strip = ruleBlock(css, '.new-customer-row--recorded::before{');
  assert.ok(strip.includes('width:3px'), 'strip must be 3px wide');
  assert.ok(strip.includes('background:var(--color-emerald)'), 'strip must be emerald');
  const chips = ruleBlock(css, '.new-customer-chips{');
  assert.ok(chips.includes('flex-wrap:wrap'), 'chips must wrap (3 chips are wider than the card)');
  assert.ok(chips.includes('gap:6px'), 'chip gap must be 6px');
  const chip = ruleBlock(css, '.new-customer-chip{');
  assert.ok(chip.includes('background:var(--ds-footer-good)'), 'chips must be emerald-tinted');
  assert.ok(chip.includes('border-radius:6px'), 'chips must be 6px radius');
  assert.ok(chip.includes('padding:3px var(--space-2)'), 'chips must be 3px 8px');
  assert.ok(chip.includes('font-size:11px'), 'chips must be 11px');
  const amber = ruleBlock(css, '.new-customer-chip--amber{');
  assert.ok(amber.includes('background:var(--qc-amber-soft-bg)'), 'subsidy/break-even/unknown chips must be amber-tinted');
  const badge = ruleBlock(css, '.new-customer-onb-badge{');
  assert.ok(badge.includes('background:var(--qc-amber-soft-bg)'), 'unrecorded badge must be soft amber');
  assert.ok(badge.includes('color:var(--color-slate-500)'), 'unrecorded badge text must be muted slate');
});

test('card header: monospace ID pill + bold name + area tag + right-aligned short date', () => {
  assert.ok(fn.includes('new-customer-id'), 'ID must be its own pill element');
  assert.ok(fn.includes('new-customer-name'), 'name must be its own element');
  assert.ok(fn.includes('new-customer-date'), 'date must be its own right-aligned element');
  assert.ok(fn.includes('new-customer-area'), 'area must be its own tag');
  assert.ok(fn.includes('shortMonthLabel(entry.month)'), 'EN date must be the short form ("Dec 2026")');
  assert.ok(fn.includes('displayMonthName(entry.month)'), 'UR date must be the full month name');
  const id = ruleBlock(css, '.new-customer-id{');
  assert.ok(id.includes('font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'), 'ID pill must be monospace');
  assert.ok(id.includes('border-radius:var(--radius-pill)'), 'ID pill must be a pill');
  const name = ruleBlock(css, '.new-customer-name{');
  assert.ok(name.includes('flex:1'), 'name must take the free space');
  assert.ok(name.includes('min-width:0'), 'name must be allowed to shrink');
  assert.ok(name.includes('text-overflow:ellipsis'), 'long names must ellipsis, never push the date off');
  const date = ruleBlock(css, '.new-customer-date{flex-shrink:0;');
  assert.ok(date.includes('font-variant-numeric:tabular-nums'), 'date must use tabular numbers');
  const head = ruleBlock(css, '.new-customer-head-row{');
  assert.ok(head.includes('display:flex'), 'header must be a flex row');
  assert.ok(head.includes('align-items:center'), 'header items must be centred');
  assert.ok(head.includes('gap:var(--space-2)'), 'header gap must be 8px');
});

test('heading pill + panel top padding and scroll margin', () => {
  assert.ok(css.includes('.new-customers-panel{margin:0 var(--space-2-5) 14px;padding:var(--space-4) 15px 14px 15px;'), 'panel must have 16px top padding');
  assert.ok(css.includes('scroll-margin-top:66px'), 'panel must clear the sticky topbar on programmatic scroll');
  const heading = ruleBlock(css, '.new-customers-heading{');
  assert.ok(heading.includes('background:var(--qc-mint-bg)'), 'period heading must be the emerald-tinted pill');
  assert.ok(heading.includes('border:1px solid var(--qc-mint-border)'), 'pill must carry the mint border');
  assert.ok(heading.includes('border-radius:var(--radius-pill)'), 'pill must be fully rounded');
  assert.ok(heading.includes('padding:2px var(--space-2)'), 'pill padding must be 2px 8px');
  assert.ok(heading.includes('font-weight:600'), 'pill text must be semibold');
});

test('segmented track: recessed 4px track with elevated active shadow', () => {
  const track = ruleBlock(css, '.new-customers-controls.ds-segmented {');
  // G38f: 4px spacing component rides --space-1, value-identical.
  assert.ok(track.includes('padding: var(--space-1)'), 'track padding must be 4px');
  assert.ok(track.includes('background: var(--ds-divider)'), 'track must be the recessed #f1f5f9');
  assert.ok(track.includes('border-radius: var(--ds-radius)'), 'track radius must be 12px');
  const active = ruleBlock(css, '.new-customers-controls.ds-segmented .ds-segmented__button[aria-selected="true"] {');
  assert.ok(active.includes('box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04)'), 'active button must carry the mini-card shadow');
});

test('list: 4px scrollbar and 48px bottom clearance', () => {
  const list = ruleBlock(css, '.new-customers-list {');
  assert.ok(list.includes('padding-bottom: 48px'), 'list must reserve 48px at the bottom');
  assert.ok(list.includes('scrollbar-width: thin'), 'list must use a thin scrollbar');
  assert.ok(css.includes('.new-customers-list::-webkit-scrollbar { width: 4px; }'), 'webkit scrollbar must be 4px wide');
  // Grid blowout (measured 2026-12-04): the list is display:grid with an
  // implicit auto column, which sizes to the widest row's max-content —
  // a long name blew the row to 462px at 360px and pushed the date
  // off-screen, so the spec's ellipsis never engaged at the right
  // width. minmax(0, 1fr) pins the column to the container; the name
  // ellipsises inside the real 301px row instead.
  assert.ok(list.includes('grid-template-columns: minmax(0, 1fr)'), 'list column must be pinned so long names ellipsis at the real row width');
});

test('disclaimer note: soft info callout box with an inline info icon', () => {
  assert.ok(fn.includes('new-customers-note-box'), 'note must live in a callout box');
  assert.ok(fn.includes('new-customers-note-icon'), 'callout must carry an info icon');
  assert.ok(fn.includes("t('cust_newcust_note')"), 'note text must be unchanged');
  const box = ruleBlock(css, '.new-customers-note-box{');
  assert.ok(box.includes('background:var(--ds-nested)'), 'callout must be the soft #f8fafc');
  assert.ok(box.includes('border:1px solid var(--ds-line)'), 'callout must carry the #e2e8f0 border');
  assert.ok(box.includes('border-radius:var(--radius-sm)'), 'callout radius must be 10px');
  assert.ok(box.includes('padding:var(--space-2-5) var(--space-3)'), 'callout padding must be 10px 12px');
  assert.ok(box.includes('display:flex'), 'icon must sit left of the text in a flex row');
  // Customers screens micro-fixes (2026-12-05): 20px breathing room
  // under the callout. Honest note: the margin sits between the note
  // and the pill bar below it — it does not move the note relative to
  // the fixed bottom nav (the note is not the screen's last element,
  // and this screen zeroes main's bottom padding); the probe verified
  // the note already scrolls fully clear of the nav at full scroll.
  assert.ok(box.includes('margin:var(--space-2-5) 0 var(--space-5)'), 'callout must carry 20px breathing room below');
});

test('month picker sheet: static light sheet, sticky header, rows with count pills, active check', () => {
  // Static elements (never inside the panel's innerHTML — the panel
  // re-renders on every selection and would destroy an open sheet).
  assert.ok(html.includes('id="newCustomersMonthSheetBackdrop"'), 'sheet backdrop must be static in index.html');
  assert.ok(html.includes('id="newCustomersMonthSheet"'), 'sheet must be static in index.html');
  assert.ok(html.includes('id="newCustomersMonthSheetList"'), 'sheet list must be static in index.html');
  assert.ok(html.includes('newcust-month-sheet-header'), 'sheet must have a sticky header');
  assert.ok(html.includes('data-i18n="cust_newcust_select_month"'), 'sheet title must be the Select Month key');
  assert.ok(html.includes('id="newCustomersMonthSheetClose"'), 'sheet must have a close button');
  // The render drives the sheet: rows from report.months, never the
  // placeholder as a row.
  assert.ok(fn.includes('report.months.map(entry =>'), 'rows must come from report.months');
  assert.ok(fn.includes('newcust-month-row'), 'rows must use the sheet row class');
  assert.ok(fn.includes('newcust-month-row-count'), 'rows must carry a count pill');
  assert.ok(fn.includes('newcust-month-row-check'), 'rows must carry a checkmark');
  assert.ok(fn.includes('displayMonthName(entry.month)'), 'rows must show the full month name');
  assert.ok(!fn.includes('<select'), 'no native select may remain in the panel');
  assert.ok(!fn.includes('newCustomersMonthSelect'), 'no select id may remain');
  // Open/close wiring mirrors the profile section sheet.
  const wire = fnSlice(appSrc, 'wireNewCustMonthSheetOnce');
  assert.ok(wire.includes("event.key === 'Escape'"), 'Escape must close the sheet');
  assert.ok(wire.includes("backdrop.addEventListener('click'"), 'backdrop tap must close the sheet');
  assert.ok(wire.includes('> 75'), 'swipe-down past 75px must close the sheet');
  assert.ok(appSrc.includes('function openNewCustMonthSheet('), 'open function must exist');
  assert.ok(appSrc.includes('function closeNewCustMonthSheet('), 'close function must exist');
  assert.ok(fn.includes('openNewCustMonthSheet()'), 'trigger must open the sheet');
  // Sheet CSS: light sheet over a blurred dark backdrop, lifted above the
  // bottom nav so the picker is truly blocking.
  const backdrop = ruleBlock(css, '.mobile-action-sheet-backdrop.newcust-month-sheet-backdrop {');
  assert.ok(backdrop.includes('z-index: 1060'), 'backdrop must sit above the bottom nav (1050)');
  assert.ok(backdrop.includes('background: rgba(15, 23, 42, 0.5)'), 'backdrop must be the dark scrim');
  assert.ok(backdrop.includes('backdrop-filter: blur(4px)'), 'backdrop must blur');
  const sheet = ruleBlock(css, '.mobile-action-sheet.newcust-month-sheet {');
  assert.ok(sheet.includes('z-index: 1070'), 'sheet must sit above its backdrop');
  assert.ok(sheet.includes('border-radius: var(--radius-lg) var(--radius-lg) 0 0'), 'sheet radius must be 18px top-only');
  assert.ok(sheet.includes('max-height: 70dvh'), 'sheet must cap at 70dvh');
  assert.ok(sheet.includes('max-height: 70vh'), 'sheet must fall back to 70vh');
  assert.ok(sheet.includes('transition: transform 0.2s ease'), 'sheet must slide up in 0.2s');
  assert.ok(sheet.includes('padding-bottom: max(16px, env(safe-area-inset-bottom))'), 'sheet must clear the OS safe area');
  const header = ruleBlock(css, '.newcust-month-sheet .sheet-header {');
  assert.ok(header.includes('position: sticky'), 'sheet header must be sticky');
  const row = ruleBlock(css, '.newcust-month-row {');
  assert.ok(row.includes('padding: 13px var(--space-4)'), 'rows must be 13px 16px');
  assert.ok(row.includes('border-bottom: 1px solid var(--ds-divider)'), 'rows must be divided by #f1f5f9');
  const active = ruleBlock(css, '.newcust-month-row--active {');
  assert.ok(active.includes('background: var(--qc-mint-bg)'), 'active row must be soft emerald');
  assert.ok(active.includes('color: var(--qc-mint-strong-text)'), 'active row text must be emerald-dark');
  assert.ok(active.includes('font-weight: 600'), 'active row must be semibold');
  const check = ruleBlock(css, '.newcust-month-row--active .newcust-month-row-check {');
  assert.ok(check.includes('visibility: visible'), 'active row must show the checkmark');
});

test('trigger: placeholder before selection, selected month after; new keys ship EN+UR', () => {
  assert.ok(fn.includes('aria-haspopup="dialog"'), 'trigger must declare the dialog');
  assert.ok(fn.includes('aria-controls="newCustomersMonthSheet"'), 'trigger must point at the sheet');
  assert.ok(fn.includes("t('cust_newcust_choose_month')"), 'trigger must show the placeholder before any selection');
  assert.ok(fn.includes('displayMonthName(newCustomersMonth)'), 'trigger must show the selected month name after');
  assert.equal(t('cust_newcust_select_month', 'en'), 'Select Month');
  assert.equal(t('cust_newcust_select_month', 'ur'), 'مہینہ منتخب کریں');
  assert.equal(t('cust_newcust_router_one', 'en'), 'router');
  assert.equal(t('cust_newcust_router_one', 'ur'), 'روٹر');
  assert.ok(fn.includes("t('cust_newcust_router_one')"), 'totals must use the singular router key for exactly 1 router');
});

test('dark mode: the white surfaces get dark overrides; tints adapt via tokens', () => {
  assert.ok(css.includes('[data-theme="dark"] .new-customers-totals .ds-stat-box{background:rgb(32 57 50);border-color:rgb(40 68 59)}'), 'mini-cards must be dark in dark mode');
  assert.ok(css.includes('[data-theme="dark"] .new-customers-month-trigger{background:rgb(32 57 50);border-color:rgb(40 68 59);color:rgb(154 180 170)}'), 'trigger // G42al dark5 respelling must be dark in dark mode');
  assert.ok(css.includes('[data-theme="dark"] .new-customer-date'), 'date must stay readable in dark mode');
  // Chips, pills and sheet rows keep their tints by design — the tokens
  // carry dark values, so they stay readable on dark surfaces.
  assert.ok(css.includes('background:var(--ds-footer-good)'), 'emerald chips must use the token (dark-adaptive)');
  assert.ok(css.includes('background: var(--qc-mint-bg)'), 'active sheet row must use the token (dark-adaptive)');
});
