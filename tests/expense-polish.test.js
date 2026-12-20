// G42ae: muted dead fallbacks dropped; pins re-pinned.
// G42z: dead fallback septet dropped; ratchet re-pinned.
// G42s: danger-light/deep-green literals ride tokens; ratchet re-pinned.
// G42r: dues-zero pair literals ride phs-dues-zero tokens; ratchet re-pinned.
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  filterExpenseRows,
  sortExpenseRows,
  generateExpensesCsv
} from '../form-validation.js';

const mockExpenses = [
  { id: 'exp-1', date: '2026-10-05', category: 'Electricity', amount: 8500, area: 'Bara Dari Road', notes: 'Main hub meter bill' },
  { id: 'exp-2', date: '2026-10-12', category: 'Repairs', amount: 1200, area: 'Saeed Park', notes: 'Fiber cut near pole 14' },
  { id: 'exp-3', date: '2026-09-28', category: 'Nayatel bill', amount: 45000, area: '', notes: 'Upstream transit monthly' },
  { id: 'exp-4', date: '2026-10-15', category: 'Salary — Saad', amount: 15400, area: 'Shahdara Town', notes: 'Base salary plus active customers' },
  { id: 'exp-5', date: '2026-10-02', category: 'Tools', amount: 3500, area: 'Chowk Shahdara', notes: 'Visual fault locator pen' }
];

test('filterExpenseRows: filters by month accurately', () => {
  const oct = filterExpenseRows(mockExpenses, { month: '2026-10' });
  assert.equal(oct.length, 4);
  assert.ok(oct.every(e => e.date.startsWith('2026-10')));

  const sep = filterExpenseRows(mockExpenses, { month: '2026-09' });
  assert.equal(sep.length, 1);
  assert.equal(sep[0].id, 'exp-3');

  const all = filterExpenseRows(mockExpenses, { month: 'all' });
  assert.equal(all.length, 5);
});

test('filterExpenseRows: filters by category accurately', () => {
  const repairs = filterExpenseRows(mockExpenses, { category: 'Repairs' });
  assert.equal(repairs.length, 1);
  assert.equal(repairs[0].id, 'exp-2');

  const salary = filterExpenseRows(mockExpenses, { category: 'Salary — Saad' });
  assert.equal(salary.length, 1);
  assert.equal(salary[0].id, 'exp-4');

  const nonExistent = filterExpenseRows(mockExpenses, { category: 'ONU' });
  assert.equal(nonExistent.length, 0);
});

test('filterExpenseRows: searches query across notes, category, and area', () => {
  // Query matching notes
  const notesMatch = filterExpenseRows(mockExpenses, { query: 'pole 14' });
  assert.equal(notesMatch.length, 1);
  assert.equal(notesMatch[0].id, 'exp-2');

  // Query matching area
  const areaMatch = filterExpenseRows(mockExpenses, { query: 'Bara Dari' });
  assert.equal(areaMatch.length, 1);
  assert.equal(areaMatch[0].id, 'exp-1');

  // Query matching category
  const catMatch = filterExpenseRows(mockExpenses, { query: 'electric' });
  assert.equal(catMatch.length, 1);
  assert.equal(catMatch[0].id, 'exp-1');

  // Combined filters: month + query
  const combined = filterExpenseRows(mockExpenses, { month: '2026-10', query: 'transit' });
  assert.equal(combined.length, 0, 'Transit was in Sep, so Oct filter should yield 0');

  const combinedSep = filterExpenseRows(mockExpenses, { month: '2026-09', query: 'transit' });
  assert.equal(combinedSep.length, 1);
});

test('sortExpenseRows: sorts by date asc and desc', () => {
  const asc = sortExpenseRows(mockExpenses, 'date', true);
  assert.equal(asc[0].date, '2026-09-28');
  assert.equal(asc[asc.length - 1].date, '2026-10-15');

  const desc = sortExpenseRows(mockExpenses, 'date', false);
  assert.equal(desc[0].date, '2026-10-15');
  assert.equal(desc[desc.length - 1].date, '2026-09-28');
});

test('sortExpenseRows: sorts by amount asc and desc', () => {
  const asc = sortExpenseRows(mockExpenses, 'amount', true);
  assert.equal(asc[0].amount, 1200);
  assert.equal(asc[asc.length - 1].amount, 45000);

  const desc = sortExpenseRows(mockExpenses, 'amount', false);
  assert.equal(desc[0].amount, 45000);
  assert.equal(desc[desc.length - 1].amount, 1200);
});

test('sortExpenseRows: sorts by category asc and desc', () => {
  const asc = sortExpenseRows(mockExpenses, 'category', true);
  assert.equal(asc[0].category, 'Electricity');
  assert.equal(asc[asc.length - 1].category, 'Tools');

  const desc = sortExpenseRows(mockExpenses, 'category', false);
  assert.equal(desc[0].category, 'Tools');
  assert.equal(desc[desc.length - 1].category, 'Electricity');
});

test('sortExpenseRows: sorts by area asc and desc with fallback', () => {
  const asc = sortExpenseRows(mockExpenses, 'area', true);
  // Unallocated empty string comes first in asc
  assert.equal(asc[0].area, '');
  assert.equal(asc[1].area, 'Bara Dari Road');

  const desc = sortExpenseRows(mockExpenses, 'area', false);
  assert.equal(desc[0].area, 'Shahdara Town');
});

test('generateExpensesCsv: produces RFC-4180 CSV with BOM, area, and quotes', () => {
  const csv = generateExpensesCsv(mockExpenses);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV must start with UTF-8 BOM');
  
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'Date,Category,Amount (PKR),Area / Mohalla,Notes');
  
  // Verify row 1 (Electricity)
  assert.ok(lines.some(l => l.includes('Electricity') && l.includes('Bara Dari Road') && l.includes('Main hub meter bill')));

  // Verify unallocated area fallback
  assert.ok(lines.some(l => l.includes('Nayatel bill') && l.includes('Unallocated')));
});

test('UI integrity: recorded-expense card polish — 5 fixes (2026-12-08)', () => {
  const css = fs.readFileSync('styles.css', 'utf8');
  const app = fs.readFileSync('app.js', 'utf8');

  // Fix 1 — Edit/Delete matched at the user-spec'd 32px (deliberate
  // exception to the 44px floor, disclosed in the PR body). The scoped
  // !important beats the global button floor (higher specificity).
  assert.match(css, /\.expense-actions \.edit-payment,\s*\.expense-actions \.delete-incident \{\s*min-height: 32px !important;\s*height: 32px;\s*border-radius: var\(--radius-xs\);\s*padding: 0 var\(--space-3\);\s*font-size: 12\.5px;\s*font-weight: 600;/s, 'matched 32px/8px button rule');
  assert.match(css, /\.expense-actions \.edit-payment \{\s*background: var\(--color-slate-50\);\s*border: 1px solid var\(--ds-line\);/s, 'Edit soft slate');
  assert.match(css, /\.expense-actions \.delete-incident \{\s*background: var\(--ds-footer-bad\);\s*color: var\(--ds-danger-strong\);\s*border: 1px solid var\(--color-danger-border-soft\);/s, 'Delete soft red');
  assert.match(css, /#expensesView \.table-scroll tbody td\.expense-actions button \{\s*min-height: 32px;\s*padding: 0 var\(--space-3\);\s*font-size: 12\.5px;/s, 'mobile action buttons match too');
  // Delete on the expense row (global delete-icon sweep, 2026-12-10:
  // the button carries the 🗑️ del-emoji span like every Delete button;
  // the old "text-only" premise is superseded).
  const expenseRow = app.match(/return `<tr><td>\$\{phase3Cell\(formatDisplayDate\(row\.date\)\)\}[\s\S]*?`;/);
  assert.ok(expenseRow, 'expense row renders with formatDisplayDate');
  // The buttons live in actionsCell, not in the return line — pin the
  // expense Delete button itself. (Global delete-icon sweep, 2026-12-10:
  // the button now carries the 🗑️ del-emoji span like every Delete
  // button — the old "text-only" premise is superseded; the span is the
  // icon, the label stays plain "Delete".)
  const expenseDeleteBtn = app.match(/<button type="button" class="delete-incident" data-delete-expense="\$\{phase3Cell\(row\.id\)\}">[\s\S]*?<\/button>/);
  assert.ok(expenseDeleteBtn, 'expense Delete button exists');
  assert.match(expenseDeleteBtn[0], /<span class="del-emoji" aria-hidden="true">🗑️<\/span>Delete<\/button>/, 'expense Delete carries the 🗑️ span + label');

  // Fix 2 — rose outflow colour (light + dark) + 3px left accent strip.
  assert.match(css, /#expensesView \.table-scroll tbody td:nth-child\(3\) \{\s*grid-area: amount;\s*font-size: 15px;\s*font-weight: 800;\s*color: var\(--qc-rose-text\);/s, 'mobile amount rose (light)');
  assert.match(css, /\[data-theme="dark"\] #expensesView \.table-scroll tbody td:nth-child\(3\) \{\s*color: var\(--qc-rose-text\);/s, 'mobile amount rose (dark)');
  assert.doesNotMatch(css, /#expensesView \.table-scroll tbody td:nth-child\(3\) \{[^}]*var\(--primary, #0e5b4d\)/s, 'green amount gone (light)');
  assert.doesNotMatch(css, /\[data-theme="dark"\] #expensesView \.table-scroll tbody td:nth-child\(3\) \{[^}]*#34d399/s, 'green amount gone (dark)');
  assert.match(css, /#expensesView \.table-scroll tbody tr \{[^}]*position: relative;[^}]*overflow: hidden;/s, 'card row positioned + clipped for the strip');
  // G13w8: strip anchored to the logical inline-start edge so Urdu/RTL mirrors it.
  assert.match(css, /#expensesView \.table-scroll tbody tr::before \{\s*content: "";\s*position: absolute;\s*inset-inline-start: 0;\s*top: 0;\s*bottom: 0;\s*width: 3px;\s*background: var\(--qc-rose-text\);/s, '3px rose accent strip');

  // Fix 3 — double dividers gone; note rides in a subtle strip; empty
  // note is a minimal muted "(No note)" (same literal #1679 uses).
  // G42z: dead muted fallback dropped; pin updated.
  assert.match(css, /#expensesView \.table-scroll tbody td:nth-child\(5\) \{\s*grid-area: notes;\s*white-space: normal;\s*overflow-wrap: anywhere;\s*min-width: 0;\s*font-size: 12px;\s*color: var\(--muted\);\s*text-align: start;\s*\}/s, 'notes cell has no divider');
  assert.doesNotMatch(css, /#expensesView \.table-scroll tbody td\.expense-actions \{[^}]*border-top:/s, 'actions cell has no divider');
  assert.match(css, /td:nth-child\(5\) \.expense-note-text \{\s*display: inline-block;\s*max-width: 100%;\s*background: var\(--color-slate-50\);\s*border-radius: var\(--radius-xs\);\s*padding: 6px var\(--space-2-5\);\s*font-size: 12\.5px;/s, 'note strip');
  assert.match(css, /\[data-theme="dark"\] #expensesView \.table-scroll tbody td:nth-child\(5\) \.expense-note-text \{\s*background: var\(--color-slate-100\);/s, 'note strip dark');
  assert.match(css, /\.expense-note-empty \{\s*color: var\(--muted\);\s*\}/s, 'empty-note style'); // G42ae: dead muted fallback dropped; G33h: dead italic deleted (no italic face, rendered upright)
  assert.match(app, /<span class="expense-note-text">/, 'note text wrapped in strip span');
  assert.match(app, /<span class="expense-note-empty">\(No note\)<\/span>/, 'empty note span');
  assert.doesNotMatch(app, /phase3Cell\(row\.notes \|\| 'Not recorded'\)/, '"Not recorded" literal gone from expense row');

  // Fix 4 — readable date + pill badges.
  assert.match(app, /phase3Cell\(formatDisplayDate\(row\.date\)\)/, 'row date via formatDisplayDate');
  assert.doesNotMatch(app, /<td>\$\{phase3Cell\(row\.date\)\}<\/td><th scope="row">\$\{phase3Cell\(row\.category\)\}/, 'raw ISO date gone from expense row');
  const badgeBlock = css.match(/\.expense-area-badge \{[^}]*\}/s);
  assert.ok(badgeBlock, 'area badge rule exists');
  assert.match(badgeBlock[0], /border-radius: var\(--radius-pill\);/, 'area badge is a pill');
  assert.match(css, /\.expense-area-unallocated \{\s*display: inline-block;\s*background: var\(--color-slate-100\);[^}]*border-radius: var\(--radius-pill\);/s, 'Unallocated is a muted slate pill');
  assert.match(css, /\[data-theme="dark"\] \.expense-area-unallocated \{\s*background: var\(--color-slate-100\);[^}]*color: var\(--color-slate-500\);/s, 'Unallocated pill dark rides slate token (G42m, same dark value)');

  // Fix 5 — active sort highlight (desktop + mobile), scoped so the
  // shared .sortable-th class on other tables is untouched.
  assert.match(css, /th\[data-sort-expense\]\[aria-sort="ascending"\],\s*th\[data-sort-expense\]\[aria-sort="descending"\] \{\s*background: var\(--phs-dues-zero-bg\);\s*border-color: var\(--dash-accent-installation-dark\);\s*color: var\(--roster-all-active\);\s*font-weight: 700;/s, 'active sort emerald (desktop)');
  assert.match(css, /\[data-theme="dark"\] th\[data-sort-expense\]\[aria-sort="ascending"\],\s*\[data-theme="dark"\] th\[data-sort-expense\]\[aria-sort="descending"\] \{\s*background: rgb\(6 78 59\);\s*border-color: var\(--roster-all-active\);[^}]*color: var\(--phs-dues-zero-bg\) !important;/s, 'active sort emerald (desktop dark — color !important beats the giant dark label rule)');
  assert.match(css, /#expensesView \.table-scroll thead th\.sortable-th\[aria-sort="ascending"\],\s*#expensesView \.table-scroll thead th\.sortable-th\[aria-sort="descending"\] \{\s*background: var\(--phs-dues-zero-bg\);/s, 'active sort emerald (mobile)');
  assert.match(css, /\[data-theme="dark"\] #expensesView \.table-scroll thead th\.sortable-th\[aria-sort="ascending"\],\s*\[data-theme="dark"\] #expensesView \.table-scroll thead th\.sortable-th\[aria-sort="descending"\] \{\s*background: rgb\(6 78 59\);[^}]*color: var\(--phs-dues-zero-bg\) !important;/s, 'active sort emerald (mobile dark — color !important beats the giant dark label rule)');
  assert.doesNotMatch(css, /^\.sortable-th\[aria-sort/m, 'no generic .sortable-th aria-sort rule');
});

test('UI integrity: expense table headers, empty state clear button, and styles exist', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const css = fs.readFileSync('styles.css', 'utf8');
  const app = fs.readFileSync('app.js', 'utf8');

  // HTML elements
  assert.match(html, /id="resetExpenseFiltersInlineBtn"/, 'resetExpenseFiltersInlineBtn exists in index.html');
  assert.match(html, /id="dismissExpensePayrollNoticeBtn"/, 'dismissExpensePayrollNoticeBtn exists in index.html');
  assert.match(html, /data-sort-expense="date"/, 'data-sort-expense="date" exists');
  assert.match(html, /data-sort-expense="area"/, 'data-sort-expense="area" exists');

  // CSS styles
  assert.match(css, /th\[data-sort-expense\]/, 'th[data-sort-expense] styled in CSS');
  assert.match(css, /#expenseTableCount/, '#expenseTableCount styled in CSS');
  assert.match(css, /#resetExpenseFiltersInlineBtn/, '#resetExpenseFiltersInlineBtn styled in CSS');

  // app.js wiring
  assert.match(app, /filterExpenseRows/, 'filterExpenseRows used in app.js');
  assert.match(app, /sortExpenseRows/, 'sortExpenseRows used in app.js');
  assert.match(app, /generateExpensesCsv/, 'generateExpensesCsv used in app.js');
  assert.match(app, /dismissExpensePayrollNoticeBtn/, 'dismissExpensePayrollNoticeBtn wired in app.js');
  assert.match(app, /resetExpenseFiltersInlineBtn/, 'resetExpenseFiltersInlineBtn wired in app.js');
});
