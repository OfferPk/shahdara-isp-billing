import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPendingCollectionCustomers } from '../nav-quick-collect.js';
import { generateCustomerRosterCsv } from '../form-validation.js';
import { calculateHomeTodaySummary, renderHomeTodaySummary } from '../home-today.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const owner = read('owner-ui.js');
const index = read('index.html');
const lang = read('nav-language.js');
const homeToday = read('home-today.js');

// Chief 2026-12-26 batch 3: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

// 1. QC draft restore: full render set, empty values, carve-outs, banner text.
test('QC draft restore runs amount render set + chip sync, not words alone', () => {
  const block = qc.slice(qc.indexOf('const restoreQuickCollectDraft'));
  const body = block.slice(0, block.indexOf('paymentForm?.addEventListener'));
  for (const fn of ['renderAmountWordsLine()', 'syncDirectSaveButton()', 'renderSettlementPreview()',
    'renderOverpaymentChoice()', 'renderUnderpaymentWarning()', 'renderRemainingLine()',
    'renderOverpaymentWarningLine()', 'renderRemainderWaadaRow()', 'renderBillMonthLine()',
    'syncMethodChips(', 'syncDateChips()']) {
    assert.ok(body.includes(fn), fn);
  }
  // empty draft values restore as empty (no v !== '' skip on this path)
  assert.match(body, /const setVal = \(el, v\) => \{ if \(el && v !== undefined && v !== null\) el\.value = v; \};/);
  // emptyAmount / amountOverride opens skip the restore
  assert.match(body, /options\.emptyAmount === true/);
  assert.match(body, /options\.amountOverride !== undefined/);
  assert.match(qc, /restoreQuickCollectDraft\(customerId, options\)/);
  // banner says payment draft, en + ur keys exist
  assert.match(index, /id="quickCollectDraftBanner"[^>]*><span data-i18n="qc_draft_restored">Unsaved payment draft/);
  assert.equal((lang.match(/qc_draft_restored:/g) || []).length, 2);
  assert.equal((lang.match(/qc_draft_discard:/g) || []).length, 2);
});

// 2. QC Enter exact-match ranking (functional, pattern-fake).
test('QC ranking: exact #ID, exact phone, name-prefix first; dues inside group', () => {
  const bill = amount => [{ month: '2026-12', dueAmount: amount, payments: [] }];
  const state = { customers: [
    { id: 'f1', customerNumber: 7, name: 'Zafar Fake', phone: '03000000001', bills: bill(9000) },
    { id: 'f2', customerNumber: 70, name: 'Fake Seven', phone: '03000000007', bills: bill(8000) },
    { id: 'f3', customerNumber: 71, name: '7 Star Fake', phone: '03000000002', bills: bill(1000) },
    { id: 'f4', customerNumber: 72, name: 'Other 7 Fake', phone: '03000000003', bills: bill(9500) },
  ] };
  const ref = new Date('2026-12-26T10:00:00+05:00');
  const ranked = getPendingCollectionCustomers(state, '7', 'all-dues', ref).map(c => c.id);
  // #7 exact ID first despite lower dues than f4; name-prefix f3 next group
  assert.equal(ranked[0], 'f1');
  assert.ok(ranked.indexOf('f3') < ranked.indexOf('f4'), ranked.join(','));
  const byPhone = getPendingCollectionCustomers(state, '03000000007', 'all-dues', ref).map(c => c.id);
  assert.equal(byPhone[0], 'f2');
  // empty query keeps old dues order exactly
  const plain = getPendingCollectionCustomers(state, '', 'all-dues', ref).map(c => c.id);
  assert.deepEqual(plain, ['f4', 'f1', 'f2', 'f3']);
});

// 3. QC fresh open reset.
test('QC openModal picker path clears search + mohalla, sort untouched', () => {
  const block = qc.slice(qc.indexOf('function openModal'));
  const body = block.slice(0, block.indexOf('releaseFocusTrap'));
  assert.match(body, /searchInput\.value = ''/);
  assert.match(body, /searchClearBtn\.hidden = true/);
  assert.match(body, /activeMohallaFilter = ''/);
  assert.match(body, /mohallaFilterSelect\.value = ''/);
  assert.match(body, /setFilter\('all-dues'\)/);
  assert.ok(!body.includes('activeSortOrder ='), 'sort preserved on fresh open');
});

// 4. Due Waada chip.
test('Due card Waada chip inline with last-paid line, en+ur keys', () => {
  assert.match(owner, /due_waada_overdue/);
  assert.match(owner, /due_waada_today/);
  assert.match(owner, /due_waada_future/);
  assert.match(owner, /recovery-last-paid-line">\$\{escapeHtml\(lastPaidLine\)\}\$\{waadaChip\}/);
  assert.match(owner, /ds-chip--overdue/);
  for (const key of ['due_waada_overdue', 'due_waada_today', 'due_waada_future', 'due_showing_split']) {
    assert.equal((lang.match(new RegExp(key + ':', 'g')) || []).length, 2, key);
  }
});

// 5. Due followupFor voided bug.
test('Due followupFor excludes voided, String date sort', () => {
  // Batch5: latest-receipt hisaab moved to latestReceiptFor helper
  // just above followupFor; voided/String-sort literals live there.
  // Batch27 Due3: latest receipt profile-ui shared helper mein hai —
  // voided canonical (isVoidedPayment, 'yes' bhi), reversed katauti,
  // canonical tareekh muqabla.
  assert.match(owner, /const latestReceiptFor=customer=>latestReceiptForCustomer\(customer\);/);
  const profile = read('profile-ui.js');
  const block = profile.slice(profile.indexOf('export function latestReceiptFor'));
  const body = block.slice(0, block.indexOf('\nexport ', 10));
  assert.match(body, /isVoidedPayment\(payment\)/);
  assert.match(body, /validCalendarDate\(payment\.date\)/);
});

// 6. Due search parity + placeholder.
test('Due search father/guarantor/aliases, phone digits >=3, placeholder', () => {
  assert.match(owner, /fatherOrReferenceName/);
  assert.match(owner, /landlordOrGuarantorName/);
  assert.match(owner, /searchAliases/);
  assert.match(owner, /digits\.length>=3/);
  assert.match(index, /placeholder="Search name, #ID, phone, area or package"/);
});

// 7. Due showing split + pill badges.
test('Due showing arrears/current split + priority pill count badges', () => {
  assert.match(owner, /recoveryShownArrearsCents/);
  assert.match(owner, /recoveryShownCurrentCents/);
  assert.match(owner, /due_showing_split/);
  assert.match(owner, /data-recovery-priority/);
  assert.match(owner, /recovery_pill_all/); // Batch7 pill labels from i18n, no stale cache
  // summary grand total line untouched
  assert.match(owner, /due_formula_total/); // batch9: formula total is i18n-keyed
});

// 8. Customers page-reset parity (handler-internal lines).
test('Customers page reset: clear, chip clear, billing month, filter handlers', () => {
  const clear = app.slice(app.indexOf("$('#clearCustomerListSearch').addEventListener"));
  assert.match(clear.slice(0, 900), /customerCurrentPage = 1;/);
  const chip = app.slice(app.indexOf("$('#clearGlobalSearchChip')"));
  assert.match(chip.slice(0, 400), /customerCurrentPage = 1;/);
  const month = app.slice(app.indexOf('function setBillingMonth'));
  assert.match(month.slice(0, 400), /customerCurrentPage = 1;/);
  for (const marker of ["$('#customerFilterArea')", "$('#customerSortSelect')",
    '[data-customer-service-filter]', '[data-customer-billing-filter]']) {
    const at = app.indexOf(marker, app.indexOf("$('#clearCustomerListSearch').addEventListener"));
    assert.ok(at > 0, marker);
    assert.match(app.slice(at, at + 500), /archivedCurrentPage = 1;/, marker);
  }
});

// 9. CSV safety (functional, pattern-fake).
test('CSV formula guard, canonical area, not-set balance empty, CNIC untouched', () => {
  const csv = generateCustomerRosterCsv([
    { id: 'f1', customerNumber: 1, name: '=SUM(A1:A2)', phone: '+923000000001', cnic: '35202-0000000-1',
      mohalla: 'CHARYAA', bills: [] },
    { id: 'f2', customerNumber: 2, name: '@Fake Two', phone: '03000000002', cnic: '',
      mohalla: 'CHARYAA', bills: [{ month: '2026-12', dueAmount: 1500, payments: [] }] },
  ], { billingMonth: '2026-12' });
  assert.ok(csv.includes(`"'=SUM(A1:A2)"`), csv);
  assert.ok(csv.includes(`"'+923000000001"`), csv);
  assert.ok(csv.includes(`"'@Fake Two"`), csv);
  assert.ok(csv.includes('"35202-0000000-1"'), 'CNIC column untouched');
  assert.ok(!csv.includes('"CHARYAA"'), 'area canonical label, not raw caps');
  const rows = csv.split('\r\n');
  // f1 not-set: Balance Due cell (12th) empty
  assert.ok(rows[1].includes('"Not set","",'), rows[1]);
  assert.ok(rows[2].includes('"1500"'), rows[2]);
});

// 10. Customers Enter first visible.
test('Customers Enter: composing guard, debounce flush, active list only', () => {
  const at = app.indexOf("$('#customerListSearch').addEventListener('keydown'");
  assert.ok(at > 0);
  // after the two existing input listeners
  const inputs = [...app.matchAll(/\$\('#customerListSearch'\)\.addEventListener\('input'/g)].map(m => m.index);
  assert.ok(inputs.length >= 2 && at > inputs[1]);
  const body = app.slice(at, at + 1200);
  assert.match(body, /event\.isComposing/);
  assert.match(body, /clearTimeout\(listSearchDebounceTimer\)/);
  assert.match(body, /renderCustomers\(\)/);
  assert.match(body, /#customerList \[data-customer-id\], #customerRosterTableBody \[data-customer-id\]/);
  assert.ok(!body.includes('archivedCustomerList'), 'archived-only opens nothing');
});

// 11. Dashboard Today KPI tap.
test('Dashboard Today KPI reuses applyTransactionQuickPill today, fresh date', () => {
  const block = app.slice(app.indexOf("wireKpiCard('kpiCardToday'"));
  const body = block.slice(0, 900); // Batch11: clean-landing clears before the pill
  assert.match(body, /applyTransactionQuickPill\('today'\)/);
  assert.ok(!body.includes('totals.today'), 'no stale closure date');
});

// 12. Top-3 WhatsApp dedicated number, escape, canonical mohalla (functional).
test('Top-3 uses whatsappPhoneFor, canonical mohalla, escaped render', () => {
  const state = { customers: [
    { id: 'f<1', customerNumber: 3, name: '<Fake> Three', phone: '03000000003',
      whatsappPhone: '03000000099', mohalla: 'CHARYAA',
      bills: [{ month: '2026-12', dueAmount: 2000, payments: [] }] },
  ] };
  const summary = calculateHomeTodaySummary(state, new Date('2026-12-26T10:00:00+05:00'));
  assert.equal(summary.topOverdue[0].phone, '03000000099');
  assert.notEqual(summary.topOverdue[0].mohalla, 'CHARYAA');
  const els = {};
  const doc = { getElementById: id => (els[id] ??= { textContent: '', innerHTML: '' }) };
  renderHomeTodaySummary(doc, summary);
  const html = els.homeTopOverdueList.innerHTML;
  assert.ok(html.includes('wa.me/923000000099'), html);
  assert.ok(!html.includes('<Fake>'), html);
  assert.ok(html.includes('&lt;Fake&gt;'), html);
  assert.ok(!html.includes('data-customer-id="f<1"'), html);
  assert.match(homeToday, /whatsappPhoneFor\(c\)/);
  assert.match(homeToday, /canonicalMohalla\(c\.mohalla/);
});

// 13. Dashboard date rollover on existing interval/visibility.
test('Dashboard rollover: lastDashboardPktDate, existing 60s + visibility, one render', () => {
  assert.match(app, /let lastDashboardPktDate = null;/);
  assert.match(app, /function checkDashboardDateRollover\(\)/);
  assert.match(app, /today !== lastDashboardPktDate/);
  assert.match(app, /window\.setInterval\(\(\) => \{ checkMonthlyBilling\(\); checkDashboardDateRollover\(\); \}, 60_000\)/);
  assert.match(app, /visibilitychange.*checkDashboardDateRollover\(\)/);
});

// 14. Recent Payments All resets filters first.
test('Recent Payments All: resetTransactionFilterState before switch+render', () => {
  assert.match(app, /recentAllBtn\.addEventListener\('click', \(\) => \{ resetTransactionFilterState\(\); switchView\('transactions'\); renderTransactions\(\); \}\)/);
});
