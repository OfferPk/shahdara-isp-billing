// G42ae: muted dead fallbacks dropped; pins re-pinned.
// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
/**
 * expenses-6-screens-polish.test.js — Expenses Ledger 6-screens polish
 * (user-told task, 2026-12-06, BIG WHALE).
 *
 * Five upgrades: (1) badge + Photo se Hisaab on one row with a Camera
 * SVG; tab strip without a scrollbar + right-edge fade; KPI numbers
 * left-aligned + rose with rose/amber 3px top bars. (2) Per-category
 * share bar + the Total row as a bold tinted strip. (3) Filter panel
 * compact: 3 equal pills, month + category side-by-side, Clear only
 * when a filter is active, Export / Voucher / Letterhead in a clean
 * grid with SVG icons and no printer emoji. (4) Cards: rose amounts,
 * soft-red Delete, "5 Dec 2026" dates, muted italic "(No note)".
 * (5) Form: full-width Record (46px), date pre-filled with today,
 * emerald focus ring untouched.
 * Static markup + source-string checks (no DOM harness for this view).
 * Synthetic data only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const components = readFileSync(new URL('../components.css', import.meta.url), 'utf8');
const navLang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');
const dsIcons = readFileSync(new URL('../ds-icons.js', import.meta.url), 'utf8');

test('D1 header: badge + scan button share one .expense-heading-actions row', () => {
  assert.ok(indexHtml.includes('<div class="expense-heading-actions">'), 'actions wrapper exists');
  const wrapAt = indexHtml.indexOf('<div class="expense-heading-actions">');
  const badgeAt = indexHtml.indexOf('class="local-only-badge"', wrapAt);
  const scanAt = indexHtml.indexOf('id="expenseScanBillBtn"', wrapAt);
  assert.ok(badgeAt !== -1 && scanAt !== -1, 'badge and scan button live inside the wrapper');
  assert.ok(badgeAt < scanAt, 'badge comes first, button second');
  // The badge text is hardcoded markup, not an i18n value — kept as-is.
  assert.ok(indexHtml.includes('<p class="local-only-badge">PKR · local only</p>'), 'badge text unchanged');
});

test('D1 header: scan button carries a Camera SVG + an inner label span', () => {
  assert.ok(indexHtml.includes('<span class="ds-action-icon" data-ds-icon="Camera" aria-hidden="true"></span><span data-i18n="photo_hisaab_scan">Photo se Hisaab</span>'),
    'Camera icon + inner label span (data-i18n on the button would wipe the icon)');
  assert.ok(dsIcons.includes('Camera:'), 'Camera exists in ds-icons.js');
});

test('D1 tabs: no scrollbar + 96% right-edge fade', () => {
  assert.ok(styles.includes('scrollbar-width:none'), 'tab strip hides its scrollbar');
  assert.ok(styles.includes('mask-image:linear-gradient(to right,#000 96%,transparent)'), '96% mask fades the right edge');
  assert.ok(styles.includes('.expense-tabs::-webkit-scrollbar{display:none}'), 'WebKit scrollbar hidden too');
});

test('D1 KPI: numbers left-aligned + rose, with rose/amber 3px top bars', () => {
  assert.ok(styles.includes('.expense-kpi-grid .phase3-metric strong{text-align:start;color:var(--qc-rose-text)}'),
    'KPI numbers start-aligned (G13x7 logical) and rose (green would contradict rose=expense)');
  assert.ok(styles.includes('.expense-kpi-grid .phase3-metric:first-child{border-top:3px solid var(--qc-rose-text)}'),
    'This-month bar is rose');
  assert.ok(styles.includes('.expense-kpi-grid .phase3-metric:nth-child(2){border-top:3px solid var(--qc-amber-strong-text)}'),
    'Filtered bar is amber');
});

test('D2 totals: per-category share bar + Total row as a bold tinted strip', () => {
  assert.ok(app.includes('expense-category-bar'), 'bar markup exists in renderExpenses');
  assert.ok(app.includes('filteredTotal > 0 ? (entry.total / filteredTotal) * 100 : 0'),
    'share is computed from the same totals, 0-guarded');
  assert.ok(app.includes('<li class="partner-share-row partner-share-row--total">'), 'Total row carries the strip class');
  assert.ok(styles.includes('.expense-category-bar{flex:0 0 100%;height:4px;background:var(--color-slate-100);border-radius:2px;overflow:hidden}'),
    'bar is 4px, slate-100 track');
  assert.ok(styles.includes('.expense-category-bar>span{display:block;height:100%;background:var(--qc-rose-text)}'),
    'bar fill is rose');
  assert.ok(styles.includes('.partner-share-row--total{background:var(--color-slate-50);border-radius:var(--radius-sm);padding:var(--space-2) var(--space-2-5);font-weight:800}'),
    'Total strip is slate-50, radius 10px, weight 800');
});

test('D3 filters: 3 equal pills with short labels', () => {
  assert.ok(components.includes('.table-filter-group.expense-source-chips { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))'),
    'chips share one 3-col grid row');
  assert.ok(navLang.includes("exp_source_all: 'All',"), 'EN chip is All');
  assert.ok(navLang.includes("exp_source_manual: 'Manual',"), 'EN chip is Manual');
  assert.ok(navLang.includes("exp_source_roznamcha: 'Roznamcha',"), 'EN chip is Roznamcha');
  assert.ok(navLang.includes("exp_source_all: 'تمام',"), 'UR chip is the short form');
  assert.ok(navLang.includes("exp_source_manual: 'دستی',"), 'UR chip is the short form');
  assert.ok(navLang.includes("exp_source_roznamcha: 'روزنامچہ',"), 'UR chip is the short form');
});

test('D3 filters: month + category in a 2-col grid; actions in a 3-col grid with SVGs', () => {
  assert.ok(indexHtml.includes('<div class="expense-filter-selects">'), 'selects grid wrapper exists');
  assert.ok(indexHtml.includes('<div class="expense-filter-actions">'), 'action grid wrapper exists');
  assert.ok(indexHtml.includes('data-ds-icon="Download"'), 'Export CSV gets a Download SVG');
  assert.ok(indexHtml.includes('data-ds-icon="Printer"'), 'Voucher Book gets a Printer SVG');
  assert.ok(indexHtml.includes('data-ds-icon="FileText"'), 'Letterhead gets a FileText SVG');
  assert.ok(navLang.includes("evouch_open_btn: 'Voucher Book',"), 'printer emoji out of the Voucher value');
  assert.ok(navLang.includes("lh_open_btn: 'Letterhead Statement',"), 'printer emoji out of the Letterhead value');
  assert.ok(navLang.includes("evouch_open_btn: 'واؤچر بک',"), 'UR Voucher value has no printer emoji');
  assert.ok(navLang.includes("lh_open_btn: 'لیٹر ہیڈ گوشوارہ',"), 'UR Letterhead value has no printer emoji');
  assert.ok(styles.includes('.expense-filter-selects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'),
    'selects grid is 2-col');
  assert.ok(styles.includes('.expense-filter-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))'),
    'action grid is 3-col');
});

test('D3 filters: Clear only shows when a filter is active', () => {
  assert.ok(app.includes('clearExpenseFiltersBtn.hidden = !hasFilter'), 'Clear visibility follows hasFilter');
  // The search group now holds only the search input + Clear — the three
  // action buttons moved to the action grid. Scope to the EXPENSE search
  // group (the first match in the file is the inventory toolbar's).
  const inputAt = indexHtml.indexOf('id="expenseSearchInput"');
  const searchGroup = indexHtml.lastIndexOf('class="table-filter-group search-group"', inputAt);
  const searchClose = indexHtml.indexOf('</div>', inputAt);
  const searchBlock = indexHtml.slice(searchGroup, searchClose);
  assert.ok(searchBlock.includes('id="expenseSearchInput"'), 'search input stays in the search group');
  assert.ok(searchBlock.includes('id="clearExpenseFilters"'), 'Clear stays in the search group');
  assert.ok(!searchBlock.includes('exportExpensesCsvBtn'), 'Export moved out of the search group');
  assert.ok(!searchBlock.includes('expenseVoucherOpenBtn'), 'Voucher moved out of the search group');
  assert.ok(!searchBlock.includes('letterheadOpenBtn'), 'Letterhead moved out of the search group');
});

test('D4 cards: amounts rose, not income green', () => {
  const amountRule = styles.match(/#expensesView \.table-scroll tbody td:nth-child\(3\) \{[^}]*\}/);
  assert.ok(amountRule, 'card amount rule exists');
  assert.ok(amountRule[0].includes('color: var(--qc-rose-text);'), 'card amount is rose');
  assert.ok(!amountRule[0].includes('#0e5b4d'), 'income green is gone from the amount rule');
  const darkAmount = styles.match(/\[data-theme="dark"\] #expensesView \.table-scroll tbody td:nth-child\(3\) \{[^}]*\}/);
  assert.ok(darkAmount, 'dark amount rule exists');
  assert.ok(darkAmount[0].includes('color: var(--qc-rose-text);'), 'dark amount is rose');
  assert.ok(!darkAmount[0].includes('#34d399'), 'dark green is gone');
});

test('D4 cards: dates read "5 Dec 2026", notes read muted italic "(No note)"', () => {
  assert.ok(app.includes('phase3Cell(formatDisplayDate(row.date))'), 'expense date uses formatDisplayDate');
  assert.ok(app.includes(`'<span class="expense-note-empty">(No note)</span>'`), 'missing note is the muted span');
  // Rebase (2026-12-10): the Dec-6 PR's single-line note-empty rule is a
  // duplicate of main's multi-line rule (Recorded-expenses card polish,
  // 2026-12-08) and drops at rebase — pin main's form, and that exactly
  // one note-empty rule survives.
  assert.match(styles, /\.expense-note-empty \{\n  color: var\(--muted\);\n\}/, // G42ae: dead muted fallback dropped; G33h: dead italic deleted (no italic face, rendered upright)
    'note-empty is muted (main multi-line form)');
  assert.equal((styles.match(/\.expense-note-empty/g) || []).length, 1, 'exactly one note-empty rule');
});

test('D4 cards: Delete is soft-red via a scoped rule, not a class swap', () => {
  assert.ok(styles.includes('.expense-actions .delete-incident{background:var(--ds-footer-bad);color:var(--ds-danger-strong);border:1px solid var(--color-danger-border-soft)}'),
    'scoped soft-red Delete colours (user exact: #fef2f2 / #dc2626 / #fecaca via tokens)');
  assert.ok(app.includes('class="delete-incident" data-delete-expense'), 'Delete keeps its class (no profile-delete-btn swap)');
  assert.ok(!app.includes('profile-delete-btn" data-delete-expense'), 'no profile-delete-btn on the expense Delete');
  // Rebase (2026-12-10): item 21's del-emoji span survives the rebase —
  // the expense Delete keeps its icon.
  assert.ok(app.includes('<span class="del-emoji" aria-hidden="true">🗑️</span>Delete</button>'), 'expense Delete keeps the item-21 del-emoji span');
});

test('D5 form: Record + Cancel full-width; date pre-filled with today', () => {
  assert.ok(styles.includes('#expenseSubmit{width:100%;min-height:46px !important}'), 'Record is full-width, 46px (beats the 44px !important floor; G42d0 probe confirmed load-bearing)');
  assert.ok(styles.includes('#expenseCancel{width:100%}'), 'Cancel is full-width when visible');
  // Rebase (2026-12-10): main's prefill is the minified conditional in
  // BOTH places — the Dec-6 PR's spaced forms dropped as duplicates of
  // the Expense form polish (2026-12-08) versions. Pin main's exact
  // strings, scoped so the two sites stay distinct.
  const resetStart = app.indexOf('function resetExpenseForm() {');
  const resetEnd = app.indexOf('\n}', resetStart);
  assert.ok(resetStart >= 0 && resetEnd > resetStart, 'resetExpenseForm found');
  assert.match(app.slice(resetStart, resetEnd), /if\(expenseDateInput&&!expenseDateInput\.value\)expenseDateInput\.value=getPakistanLocalDate\(\);/,
    'resetExpenseForm defaults the date to today (PKT), guarded');
  const cancelAt = app.indexOf("$('#expenseCancel').addEventListener('click',resetExpenseForm);");
  const initAt = app.indexOf('if(expenseDateInput&&!expenseDateInput.value)expenseDateInput.value=getPakistanLocalDate();', cancelAt);
  assert.ok(cancelAt > 0 && initAt > cancelAt, 'fresh open is prefilled once at load, guarded');
});

test('D3 mobile (2026-12-17): action buttons stack icon over label, Roznamcha chip fits its pill', () => {
  // At 360px each action button's content box is ~61px: icon + label
  // cannot share a line and the label broke mid-word. The <=480px
  // override lives in components.css (loads after styles.css, wins
  // at equal specificity) and leaves the 3-col grid untouched.
  const mediaAt = components.indexOf('@media (max-width: 480px)');
  const actionsAt = components.indexOf('.expense-filter-actions .secondary-button {');
  assert.ok(actionsAt > -1, 'mobile action-button rule exists in components.css');
  const actionsRule = components.slice(actionsAt, components.indexOf('}', actionsAt));
  assert.ok(actionsRule.includes('flex-direction: column'), 'icon stacks over label');
  assert.ok(actionsRule.includes('padding-inline: var(--space-1-5)'), 'inline padding trimmed to 6px');
  assert.ok(actionsRule.includes('overflow-wrap: normal'), 'label no longer breaks mid-word');
  // "Roznamcha" at 14px/600 (~78px) overflowed the ~63px chip
  // content box; 12px + 6px inline padding fits it whole.
  const chipAt = components.indexOf('.expense-source-chip {', actionsAt);
  assert.ok(chipAt > actionsAt, 'mobile source-chip rule follows the action rule');
  const chipRule = components.slice(chipAt, components.indexOf('}', chipAt));
  assert.ok(chipRule.includes('font-size: var(--text-xs)'), 'chip label drops to 12px on mobile');
  assert.ok(chipRule.includes('padding-inline: var(--space-1-5)'), 'chip inline padding trimmed to 6px');
  assert.ok(mediaAt > -1 && mediaAt < actionsAt, 'both rules sit inside the <=480px block');
  // Desktop/base rules are unmoved.
  assert.ok(components.includes('.expense-source-chip {\n  font-family: var(--font-sans);\n  font-size: var(--text-sm);'),
    'base chip stays 14px above 480px');
});
