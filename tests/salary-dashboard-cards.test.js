/**
 * salary-dashboard-cards.test.js — Monthly Staff Salary Dashboard Cards
 * (Payroll tab, user-told task 2026-12-08).
 *
 * One compact card per staff member found in Salary — <Name> expense
 * categories: staff name + current-month pill, This Month total with the
 * installment breakdown, All-Time total with entry count. Tapping a card
 * opens that staff member's entries for the current month in the Expense
 * Ledger. Generic — no staff name is hardcoded anywhere in the new code.
 *
 * Helper unit tests live in tests/expense-category-totals.test.js.
 * Render/tap wiring is pinned here with static source-string checks (the
 * same pattern as tests/expenses-payroll-partners-polish.test.js — no DOM
 * harness for this view). Synthetic data only; no real figures.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const formValidation = readFileSync(new URL('../form-validation.js', import.meta.url), 'utf8');
const navLanguage = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

test('payroll: salary cards section sits inside #payrollPanel, after the payroll summary, before the attendance sections', () => {
  const panel = indexHtml.indexOf('id="payrollPanel"');
  assert.ok(panel > 0, 'payrollPanel exists');
  const order = ['id="payrollPanel"', 'id="payrollSummaryHeading"', 'id="staffSalaryCardsSection"',
    'id="staffSalaryCardsHeading"', 'id="staffSalaryCardsList"', 'id="saadAttendanceHeading"',
    'id="umairWorkdayHeading"', 'id="partnersPanel"'];
  let last = -1;
  for (const id of order) {
    const at = indexHtml.indexOf(id);
    assert.ok(at > last, `${id} follows the previous panel/section`);
    last = at;
  }
});

test('payroll: salary cards heading is a keyed string, not hardcoded copy', () => {
  assert.ok(indexHtml.includes('data-i18n="payroll_salary_cards_heading"'), 'heading uses the payroll_salary_cards_heading key');
  for (const key of ['payroll_salary_cards_heading', 'payroll_salary_this_month',
    'payroll_salary_all_time', 'payroll_salary_no_payments']) {
    const hits = navLanguage.split(key).length - 1;
    assert.equal(hits, 2, `${key} exists in both en and ur`);
  }
});

test('payroll: renderExpenses builds the cards from the helper and hides the section when there are no salary entries', () => {
  assert.ok(app.includes("buildStaffSalarySummaries,"), 'helper is imported from form-validation.js');
  assert.ok(app.includes('buildStaffSalarySummaries(allRows,current)'), 'cards are built from all ledger rows for the current PKT month');
  assert.ok(app.includes('staffSalarySection.hidden=staffSalarySummaries.length===0'), 'section hides when no staff member has a salary entry');
  assert.ok(app.includes("t('payroll_salary_this_month')"), 'This Month label is keyed');
  assert.ok(app.includes("t('payroll_salary_all_time')"), 'All-Time label is keyed');
  assert.ok(app.includes("t('payroll_salary_no_payments')"), 'no-payments-this-month text is keyed');
  assert.ok(app.includes("t('omr_entry_plur',null,{count:summary.allTimeCount})"), 'entry count reuses the existing plural key');
});

test('payroll: card tap opens the Ledger with this month + that staff category, other filters cleared', () => {
  assert.ok(app.includes('const staffCategory=`Salary — ${button.dataset.salaryStaff}`'), 'tap derives the category from the tapped card, not a hardcoded name');
  assert.ok(app.includes('expenseMonthFilter=current;'), 'tap sets the month filter to the current month');
  assert.ok(app.includes('expenseCategoryFilter=staffCategory;'), 'tap sets the category filter to the tapped staff member');
  assert.ok(app.includes("expenseSearchQuery='';"), 'tap clears the search query');
  assert.ok(app.includes("expenseSourceFilter='all';"), 'tap clears the source filter');
  assert.ok(app.includes("expenseRoznamchaCategoryFilter='all';"), 'tap clears the roznamcha-category filter');
  assert.ok(app.includes("monthSelect.value=current;"), 'tap sets the month select DOM value');
  assert.ok(app.includes('categorySelect.value=staffCategory;'), 'tap sets the category select DOM value (renderExpenses never does)');
  assert.ok(app.includes("expenseActiveTab='ledger';syncExpenseTabs();renderExpenses();"), 'tap switches to the Ledger tab and re-renders');
});

test('payroll: no staff name is hardcoded in the new salary-card code', () => {
  const helperStart = formValidation.indexOf('export function buildStaffSalarySummaries');
  assert.ok(helperStart > 0, 'helper exists');
  const helperEnd = formValidation.indexOf('}', formValidation.indexOf('return summaries.sort', helperStart));
  const helper = formValidation.slice(helperStart, helperEnd);
  assert.ok(helper.includes("startsWith(SALARY_CATEGORY_PREFIX)"), 'helper matches the generic Salary prefix');
  assert.ok(!helper.includes('Saad'), 'helper never names Saad');
  assert.ok(!helper.includes('Umair'), 'helper never names Umair');
  const tapStart = app.indexOf('const staffCategory=`Salary — ${button.dataset.salaryStaff}`');
  assert.ok(tapStart > 0, 'tap handler exists');
  assert.ok(!app.slice(tapStart, tapStart + 400).includes('Saad'), 'tap handler never names Saad');
});

test('payroll: staff salary card styles — indigo top accent, tabular amounts, tokens not literals', () => {
  assert.ok(styles.includes('.staff-salary-card'), 'staff salary card rules exist');
  assert.ok(styles.includes('border-top:3px solid #4f46e5'), 'user-specified indigo top-border accent only');
  assert.ok(styles.includes('background:var(--color-slate-50)'), 'card tint uses the slate token, not a literal hex');
  assert.ok(styles.includes('font-variant-numeric:tabular-nums'), 'amounts render in tabular numbers');
  assert.ok(styles.includes('.staff-salary-kpis { display:grid; grid-template-columns:1fr 1fr;'), 'two-column KPI layout inside the card');
  // The new rules only (comments stripped): the spec hexes enter through
  // their tokens — the only literal hex in the new rules is the indigo.
  const rulesStart = styles.indexOf('.staff-salary-list {');
  const rulesEnd = styles.indexOf('}', styles.indexOf('.staff-salary-empty {')) + 1;
  const rules = styles.slice(rulesStart, rulesEnd).replace(/\/\*[\s\S]*?\*\//g, '');
  const hexes = rules.match(/#[0-9a-fA-F]{3,8}/g) || [];
  assert.deepEqual(hexes, ['#4f46e5']);
});
