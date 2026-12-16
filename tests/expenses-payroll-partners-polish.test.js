// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
// G38b re-pin: exact radius/large-spacing in token form (value-identical).
// G35e: exact gap pins follow the space-token form (same values).
/**
 * expenses-payroll-partners-polish.test.js — Expenses, Payroll & Partner
 * Settlement 3-tab polish (user-told task, 2026-11-20).
 *
 * Six tabs became five (Ledger | Payroll | Partners | Fixed overheads |
 * Upstream); the per-partner tabs are gone and the Partners tab carries
 * one shared detail for both partners from the settlement month. Saad's
 * three tall cards became one compact card with an (i) tooltip; the
 * Umair Record button hides at 0 workdays; category totals became a
 * compact list with unit labels; the KPI grid holds 2 balanced cards;
 * the drawing form collapses behind a + Add button; the reserve input
 * gets the standard token border; Re-open hides when no slip is saved.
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
const navCss = readFileSync(new URL('../nav.css', import.meta.url), 'utf8');
const navLang = readFileSync(new URL('../nav-language.js', import.meta.url), 'utf8');

test('tabs: five in order Ledger | Payroll | Partners | Fixed overheads | Upstream', () => {
  const tabIds = [...new Set(indexHtml.match(/id="expenseTab[A-Z][a-z]+"/g) || [])];
  assert.deepEqual(tabIds, [
    'id="expenseTabLedger"',
    'id="expenseTabPayroll"',
    'id="expenseTabPartners"',
    'id="expenseTabOverheads"',
    'id="expenseTabUpstream"',
  ]);
  for (const dead of ['expenseTabNasir', 'expenseTabAqib', 'expenseTabSettlement',
    'nasirSharePanel', 'aqibSharePanel', 'nasirShareMonth', 'aqibShareMonth',
    'nasirShareContent', 'aqibShareContent', 'partnerSettlementPanel']) {
    assert.ok(!indexHtml.includes(dead), `${dead} is gone`);
  }
  assert.ok(!app.includes('renderPartnerShare('), 'no renderPartnerShare caller left');
  assert.ok(!app.includes("function renderPartnerShare("), 'renderPartnerShare is gone');
  assert.ok(app.includes("key==='partners'?'partner-settlement':null"), 'Partners tab gates on partner-settlement only');
});

test('payroll: summary + attendance + workdays live inside #payrollPanel', () => {
  const panel = indexHtml.indexOf('id="payrollPanel"');
  assert.ok(panel > 0, 'payrollPanel exists');
  const order = ['id="payrollPanel"', 'id="payrollSummaryHeading"', 'id="saadAttendanceHeading"',
    'id="umairWorkdayHeading"', 'id="partnersPanel"'];
  let last = -1;
  for (const id of order) {
    const at = indexHtml.indexOf(id);
    assert.ok(at > last, `${id} follows the previous panel/section`);
    last = at;
  }
  const ledgerSlice = indexHtml.slice(indexHtml.indexOf('id="expensesLedgerPanel"'), panel);
  for (const id of ['payrollSummaryHeading', 'saadAttendanceHeading', 'umairWorkdayHeading']) {
    assert.ok(!ledgerSlice.includes(id), `${id} moved out of the Ledger panel`);
  }
});

test('Saad: one compact card with an (i) tooltip; the three tall cards are gone', () => {
  assert.ok(indexHtml.includes('saad-payroll-card'), 'Saad single card exists');
  const at = indexHtml.indexOf('saad-payroll-card');
  const card = indexHtml.slice(at, at + 2200);
  assert.ok(card.includes('Saad · payroll'), 'card title');
  assert.ok(card.includes('id="saadMonthlySalary"'), 'salary id survives');
  assert.ok(card.includes('class="help-tip"'), 'tooltip present');
  assert.ok(card.includes('id="saadSalaryDetail"'), 'dynamic salary detail survives inside the tooltip');
  assert.ok(card.includes('id="saadEligibleCustomerCount"'), 'eligible-customers id survives');
  assert.ok(card.includes('id="saadAttendanceCount"'), 'attendance id survives');
  assert.ok(card.includes('id="recordSaadSalaryExpenseBtn"'), 'Record button survives');
  assert.ok(!indexHtml.includes('Saad · eligible customers'), 'separate eligible-customers card is gone');
  assert.ok(!indexHtml.includes('Saad · attendance (informational)'), 'separate attendance card is gone');
  assert.ok(styles.includes('.saad-payroll-card .help-icon{width:28px;height:28px;min-height:28px;font-size:11px}'),
    'scoped 28px (i) rule for the compact card (matched to the Month-end 28px standard after #1553 merged)');
  assert.ok(styles.includes('.saad-payroll-card .saad-payroll-counts strong{font-size:12px}'),
    'counts line does not inherit the 19px metric-amount size');
});

test('Umair: Record button hides at 0 logged workdays', () => {
  assert.ok(app.includes("$('#recordUmairSalaryExpenseBtn').hidden = payroll.umairWorkdayCount === 0;"),
    'renderExpenses hides the button at 0 workdays');
});

test('record buttons: both prefill handlers switch to the Ledger tab before scrolling', () => {
  assert.equal(app.split("expenseActiveTab='ledger'; syncExpenseTabs();").length - 1, 2,
    'Saad + Umair handlers both switch to Ledger first (the form lives there)');
});

test('category totals: a compact list with unit labels, not a bare-count table', () => {
  assert.ok(indexHtml.includes('id="expenseCategoryTotalsList"'), 'list exists');
  assert.ok(!indexHtml.includes('expenseCategoryTotalsBody'), 'table body is gone');
  assert.ok(app.includes("$('#expenseCategoryTotalsList')"), 'render targets the list');
  assert.ok(app.includes('<li class="partner-share-row expense-category-row">'), 'category rows reuse the partner-share row + bar class');
  assert.ok(app.includes('<li class="partner-share-row partner-share-row--total">'), 'Total row reuses the partner-share row + strip class');
  // Expenses 6-screens polish (2026-12-06, D2): the bare
  // '<li class="partner-share-row">' is gone — category rows gain the
  // expense-category-row class (share bar) and the Total row gains
  // partner-share-row--total (bold tinted strip).
  assert.ok(app.includes("entr${entry.count === 1 ? 'y' : 'ies'}"), 'rows carry "N entry/entries"');
  assert.ok(app.includes("'<li class=\"empty-state\">No expenses match the current filters.</li>'"),
    'empty state is a list item, no amount');
});

test('KPI grid: exactly 2 balanced cards; the dropped count survives in the filter help', () => {
  assert.ok(indexHtml.includes('expense-kpi-grid'), 'scoped KPI grid class exists');
  assert.ok(!indexHtml.includes('id="expenseEntryCount"'), 'Recorded-expenses card is gone');
  assert.ok(!app.includes("$('#expenseEntryCount')"), 'no unguarded write to the deleted card');
  assert.ok(styles.includes('.expense-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}'),
    'scoped 2-col rule (placed after every .phase3-metric-grid rule, so it wins at 360px too)');
  assert.ok(styles.includes('@media(max-width:380px) { .payroll-metric-grid { grid-template-columns:1fr; } }'),
    'payroll grid goes 1-col at 380px (G13v8) (Saad card above Umair card)');
});

test('drawing form: collapsed behind + Add Drawing / Outlay; edit opens it, submit/cancel close it', () => {
  const at = indexHtml.indexOf('id="partnerLedgerCreateDetails"');
  assert.ok(at > 0, 'create details exists');
  const block = indexHtml.slice(at, at + 1200);
  assert.ok(block.includes('<summary class="primary-button">+ Add Drawing / Outlay</summary>'),
    'summary button');
  assert.ok(block.includes('id="partnerLedgerForm"'), 'form sits inside the details');
  assert.equal(app.split('partnerLedgerDetails.open = true').length - 1, 1,
    'edit handler opens the details before scrolling');
  assert.equal(app.split('partnerLedgerDetails.open = false').length - 1, 2,
    'submit + cancel both close the details');
});

test('reserve input: standard token border; the full-width Save rule is gone', () => {
  const at = components.indexOf('.charity-reserve-label input');
  assert.ok(at > 0, 'reserve input rule exists');
  const rule = components.slice(at, components.indexOf('}', at));
  // G13y5: width rides var(--border-width), still exactly 1px.
  assert.ok(rule.includes('border: var(--border-width) solid var(--line);'), 'token border, no raw black border');
  assert.ok(rule.includes('border-radius: var(--radius-9);'), 'standard radius'); // G14c9: exact 9px token ride
  assert.ok(!components.includes('.charity-reserve-control .secondary-button { width: 100%'),
    'the <=480px full-width Save rule is deleted');
});

test('partners detail + re-open: one shared detail from the settlement month; Re-open hides with no slip', () => {
  assert.ok(indexHtml.includes('id="partnerShareDetail"'), 'detail host exists');
  assert.ok(indexHtml.indexOf('id="partnerShareDetail"') > indexHtml.indexOf('id="partnerSettlementContent"'),
    'detail sits after the settlement content');
  assert.ok(app.includes('function renderPartnerShareDetail(month)'), 'detail renderer exists');
  assert.ok(app.includes('renderPartnerShareDetail(report.month);'), 'settlement render drives the detail');
  assert.ok(indexHtml.includes('id="partnerSettlementReopenBtn"'), 'Re-open button exists');
  assert.ok(app.includes('if (reopenBtn) reopenBtn.hidden = !slip;'), 'Re-open hides when no slip is saved');
});

test('payroll tab polish: Paid This Month strip containers + header row + condensed disclaimer (2026-12-08)', () => {
  // Fix 1 — one strip container per staff card, after the headline <strong>.
  assert.ok(indexHtml.includes('<div id="saadPaidStrip" class="payroll-paid-strip" hidden></div>'),
    'Saad strip container exists, hidden until renderExpenses fills it');
  assert.ok(indexHtml.includes('<div id="umairPaidStrip" class="payroll-paid-strip" hidden></div>'),
    'Umair strip container exists, hidden until renderExpenses fills it');
  const saad = indexHtml.indexOf('saad-payroll-card');
  assert.ok(saad > 0, 'Saad card exists');
  assert.ok(indexHtml.indexOf('id="saadPaidStrip"') > indexHtml.indexOf('id="saadMonthlySalary"'),
    'Saad strip sits after the headline estimate');
  assert.ok(indexHtml.indexOf('id="umairPaidStrip"') > indexHtml.indexOf('id="umairWorkdayExpense"'),
    'Umair strip sits after the headline workday amount');
  // Fix 2 — title + (i) wrapped in a header row; the tooltip itself is untouched.
  assert.ok(indexHtml.includes('<div class="payroll-card-head"><span>Saad · payroll</span><details class="help-tip">'),
    '(i) sits inline beside the Saad title in a header row');
  assert.ok(indexHtml.includes('<span id="saadSalaryDetail">'), 'tooltip detail text host is untouched');
  assert.ok(styles.includes('.payroll-card-head{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2)}'),
    'header-row rule');
  // Fix 3 — disclaimer is the condensed 2-line strip, scoped class only.
  // Trimmed 2026-12-08 after the rendered check measured the D3 draft at
  // 4 lines: same three warnings (estimates ≠ cash, record only when paid,
  // never double-count), 90 chars so it holds 2 lines at 360px.
  assert.ok(indexHtml.includes('<p class="phase3-note payroll-summary-note">Estimates, not cash totals. Record salary only when actually paid — never count it twice.</p>'),
    'condensed disclaimer text with the scoped class');
  assert.ok(!indexHtml.includes('These calculated amounts are separate from actual cash expense totals'),
    'old 6-line disclaimer text is gone');
  assert.ok(styles.includes('.payroll-summary-note{font-size: var(--text-xs);'),
    'scoped disclaimer rule (shared .phase3-note is never restyled)');
});

test('payroll tab polish: strip wiring, badge logic, date pre-fill, Log buttons (2026-12-08)', () => {
  // Fix 1 — renderExpenses sums by entry date via filterExpenseRows directly
  // (the salary-card helper is not on the remote yet; no second helper here).
  assert.ok(app.includes("filterExpenseRows(state.expenses, { month: selectedPayrollMonth, category })"),
    'Paid sums slice by the selected payroll month + Salary category');
  assert.ok(app.includes("paidStripHtml('Salary — Saad', payroll.saadMonthlySalary"),
    'Saad strip reuses the headline estimate value');
  assert.ok(app.includes("paidStripHtml('Salary — Umair', payroll.umairMonthlyExpense"),
    'Umair strip reuses the headline workday amount');
  // Badge logic (D1): overpayment is Paid, never a negative remaining.
  assert.ok(app.includes('paid > 0 && paid >= estimated'), 'Paid badge condition');
  assert.ok(app.includes('<span class="report-status report-status-paid">✓ '), '✓ Paid reuses .report-status + .report-status-paid (base + modifier)');
  assert.ok(app.includes('<span class="report-status report-status-partial">'), 'Remaining reuses .report-status + .report-status-partial (base carries the pill + nowrap)');
  // Umair strip renders only with workdays or paid rows (D2).
  assert.ok(app.includes('payroll.umairWorkdayCount > 0 || umairPaidRows.length > 0'),
    'Umair strip gate');
  // Fix 4 — date inputs pre-fill with today PKT only if empty.
  assert.ok(app.includes("if (saadAttendanceInput && !saadAttendanceInput.value) saadAttendanceInput.value = localDate();"),
    'Saad attendance date pre-fills only when empty');
  assert.ok(app.includes("if (umairWorkdayInput && !umairWorkdayInput.value) umairWorkdayInput.value = localDate();"),
    'Umair workday date pre-fills only when empty');
  // Fix 4 — Log buttons are full-width 42px via the scoped class (D4).
  assert.ok(indexHtml.includes('<button class="primary-button payroll-log-btn" type="submit">Log attendance date</button>'),
    'Log attendance date is a payroll-log-btn');
  assert.ok(indexHtml.includes('<button class="primary-button payroll-log-btn" type="submit">Log workday</button>'),
    'Log workday is a payroll-log-btn');
  assert.ok(!indexHtml.includes('height: 38px;">Log attendance date'), 'inline 38px Log style is gone');
  assert.ok(styles.includes('button:not([hidden]).payroll-log-btn{width:100%;min-height:42px !important;'),
    '42px scoped override of the 44px floor (deliberate exception, D4)');
  // Fix 5 (D5) — NO FAB code in this PR: the hide is owned by the
  // expense-form-polish item (JS suppression in syncMobileBottomNav).
  assert.ok(!navCss.includes('#payrollPanel:not([hidden])'),
    'no second :has() FAB rule here — one mechanism only');
  assert.ok(!app.includes('payrollPanel') || !/is-suppressed[^]*payroll/i.test(app),
    'no JS payroll suppression here either');
  // Strip CSS: 2-col grid, slate token bg, explicit [hidden] guard.
  assert.ok(styles.includes('.payroll-paid-strip{display:grid;grid-template-columns:1fr 1fr;gap:var(--space-2-5);background:var(--color-slate-50);border-radius:var(--radius-sm);padding:var(--space-2-5) var(--space-3)}'),
    'strip grid rule (token bg, no new hex)');
  assert.ok(styles.includes('.payroll-paid-strip[hidden]{display:none}'),
    'explicit [hidden] guard — author display:grid would beat the UA rule');
  // Strip amounts deliberately inherit the card's .phase3-metric strong
  // (18px green, right-aligned per the app's summary-value convention);
  // the strip only adds tabular-nums. The dead .payroll-paid-amount-paid
  // class is gone — no second green rule.
  assert.ok(styles.includes('.payroll-paid-strip .payroll-paid-amount{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}'),
    'strip amounts inherit the card strong, strip adds tabular-nums');
  assert.ok(!app.includes('payroll-paid-amount-paid') && !styles.includes('.payroll-paid-amount-paid'),
    'dead payroll-paid-amount-paid class is gone from code + styles');
  // Strip label is scoped under the strip so it beats .phase3-metric span
  // (13px) and holds 11px — the Sharafat-97 content-text floor; 10px
  // tripped the floor sweep. The label uses the short month so it fits
  // one line at 360px.
  assert.ok(styles.includes('.payroll-paid-strip .payroll-paid-label{font-size: var(--text-xs);'),
    'scoped label rule beats .phase3-metric span');
  assert.ok(app.includes("shortMonth(selectedPayrollMonth)"), 'strip label uses the short month');
  // i18n (D6): six payroll_* keys, each in EN + UR.
  for (const key of ['payroll_estimated', 'payroll_paid', 'payroll_remaining',
    'payroll_no_payments_yet', 'payroll_payment_one', 'payroll_payment_many']) {
    assert.equal(navLang.split(`${key}:`).length - 1, 2, `${key} exists in EN + UR`);
  }
});
