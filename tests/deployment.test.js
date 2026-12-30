// G38d re-pin: 10px padding/margin in space-token form (value-identical).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const version = JSON.parse(read('package.json')).version;
const index = read('index.html');
const app = read('app.js');
const core = read('core.js');
const phase3 = read('phase3.js');
const profileUi = read('profile-ui.js');
const receipt = read('receipt.js');
const navLanguage = read('nav-language.js');
const packages = read('package-catalog.js');
const styles = read('styles.css');
const worker = read('sw.js');
const ownerInsights = read('owner-insights.js');
const ownerUi = read('owner-ui.js');

test('web shell assets share the package version and worker updates before app startup', () => {
  assert.match(index, new RegExp(`href="\\./styles\\.css\\?v=${version.replaceAll('.', '\\.') }"`));
  assert.match(index, new RegExp(`href="\\./dashboard\\.css\\?v=${version.replaceAll('.', '\\.') }"`));
  assert.match(index, new RegExp(`href="\\./nav\\.css\\?v=${version.replaceAll('.', '\\.') }"`));
  assert.match(index, new RegExp(`src="\\./app\\.js\\?v=${version.replaceAll('.', '\\.') }"`));
  assert.match(app, new RegExp(`from '\\./core\\.js\\?v=${version.replaceAll('.', '\\.') }'`));
  assert.match(app, new RegExp(`from '\\./phase3\\.js\\?v=${version.replaceAll('.', '\\.') }'`));
  assert.match(app, new RegExp(`from '\\./profile-labels\\.js\\?v=${version.replaceAll('.', '\\.') }'`));
  assert.match(app, new RegExp(`from '\\./profile-ui\\.js\\?v=${version.replaceAll('.', '\\.') }'`));
  assert.match(app, new RegExp(`from '\\./receipt\\.js\\?v=${version.replaceAll('.', '\\.') }'`));
  assert.match(app, new RegExp(`from '\\./package-catalog\\.js\\?v=${version.replaceAll('.', '\\.') }'`));
  assert.ok(app.includes(`from './owner-insights.js?v=${version}'`));
  assert.ok(app.includes(`from './owner-ui.js?v=${version}'`));
  assert.ok(app.includes(`from './backup-store.js?v=${version}'`));
  assert.ok(app.includes(`from './duplicate-detection.js?v=${version}'`));
  assert.ok(app.includes(`from './dashboard.js?v=${version}'`));
  assert.ok(app.includes(`from './nav.js?v=${version}'`));
  assert.ok(app.includes(`from './form-validation.js?v=${version}'`));
  const register = index.indexOf(`navigator.serviceWorker.register('./sw.js?v=${version}'`);
  const appModule = index.indexOf(`type="module" src="./app.js?v=${version}"`);
  assert.ok(register >= 0 && register < index.indexOf('<body>'), 'service worker registration belongs in the HTML head');
  assert.ok(appModule > index.indexOf('<body>'), 'app module loads after worker registration markup');
  assert.match(worker, /CACHE_NAME\s*=\s*'shahdara-isp-billing-v37'/);
  assert.match(index, /id="backupFrequencySelect"/);
  assert.match(index, /id="backupNowButton"[^>]*>Backup Now/);
  assert.match(index, /id="restoreLocalBackupButton"[^>]*>Review &amp; Restore Backup/);
  assert.match(index, /id="newCustomerPhone"/);
  assert.match(index, /id="newCustomerAddress"/);
  assert.match(index, /id="duplicateCustomerReview"[^>]*role="alert"/);
  assert.match(index, /id="continueNewCustomerAnyway"[^>]*>Continue and create a separate customer/);
  assert.match(app, /findPossibleDuplicateCustomers\(state\.customers, details\)/);
  assert.match(app, /data-open-duplicate-customer/);
  assert.match(app, /allowDuplicateName/);
  const duplicateMatcher = read('duplicate-detection.js');
  assert.match(duplicateMatcher, /does not mutate customer records/);
  assert.doesNotMatch(duplicateMatcher, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
  assert.equal((app.match(/max="\$\{localDate\(\)\}"/g) ?? []).length, 2, 'new receipts and corrections use the current Pakistan-local date as their maximum');
  assert.match(index, /Search customers and ledger by name, phone, ID, status, amount, date or method/);
  assert.match(index, /placeholder="Name, ID, status, amount or method"/);
  assert.match(app, /buildGlobalLedgerSearch\(state, query, selectedBillingMonth\)/);
  assert.match(app, /resolveReceiptWhatsAppAction\(customer, receipt\)/);
  assert.match(app, /class="receipt-network-note">Internet required to open WhatsApp\./);
  assert.match(app, /an internet connection is required to open WhatsApp/);
  assert.match(profileUi, /export function resolveReceiptWhatsAppAction/);
  assert.match(core, /export function nextCycleDueDateFromBillMonth/);
  assert.match(profileUi, /nextCycleDueDateFromBillMonth\(month\)/);
  assert.match(app, /billStatus:receiptData\.status === 'PAID'/);
  assert.match(app, /balanceDueCents:receiptData\.balanceDueCents/);
  assert.match(profileUi, /Received date:/);
  assert.match(profileUi, /receiptMonthDate\(month, 1\)/);
  assert.match(profileUi, /Package date: \$\{packageDate\} \(renewal day: 1st of every month\)/);
  assert.match(profileUi, /Next Bill Due: \$\{nextBillDue\}/);
  assert.match(profileUi, /⚠️ Please pay by the 5th to avoid service interruption\. thanks 🥰/);
  assert.doesNotMatch(profileUi, /possible after|after.*12/i);
  assert.match(profileUi, /Current Bill Due: \$\{currentBillDue\}/);
  assert.doesNotMatch(profileUi, /automatically.{0,40}(?:renew|package)|scheduled.{0,40}(?:renew|package)/i);
  assert.match(profileUi, /Status: PARTIAL/);
  assert.match(core, /Cash at Waseem Abbasi shop/);
  assert.match(core, /Cash at Hassan shop/);
  assert.match(app, /t\('prof_paid_by_label'\)/); // phase 3: payer label renders via t()
  assert.doesNotMatch(index, /name=["']packageRenewalDate["']/i, 'admins are not prompted to enter a package date');
  assert.doesNotMatch(profileUi, /fetch\s*\(|\b(?:RouterOS|RADIUS|OLT)\b/i);
  assert.doesNotMatch(app, /\b(?:suspendService|restoreService|RouterOS|RADIUS|OLT)\b/i);
  assert.match(index, /id="transactionRecencyFilter"[^>]*aria-describedby="transactionFilterHelp"/);
  for (const option of ['All history','Last 7 days','Last 30 days','Last 90 days']) assert.ok(index.includes(`>${option}</option>`), `${option} recency option exists`);
  // Plan 584: the recency first option now carries
  // data-i18n="ledger_filter_recency_all" (its text is unchanged).
  assert.match(index, /<option value="all" selected(?: data-i18n="ledger_filter_recency_all")?>All history<\/option>/);
  // Plan 453: the help text now also names the amount range, which
  // combines with the other ledger filters — the wording moved, not
  // the meaning, so the pinned sentence is updated to match.
  assert.match(index, /Customer search, recency, exact payment date, and the amount range combine/);
  assert.match(core, /recencyDays = null/);
  assert.match(app, /customerQuery:searchQuery\(\), date, recencyDays/);
  assert.match(app, /transactionRecencyFilter'\)\.value = 'all'/);
  assert.match(styles, /\.transaction-filters select/);
  assert.match(styles, /\.transaction-filters select,\s*\.transaction-filters input\s*\{[^}]*min-height:\s*44px;[^}]*font-size:\s*16px/);
  assert.match(index, /No country code is guessed/);
  assert.match(styles, /font-variant-numeric:\s*tabular-nums/);
  assert.match(styles, /text-align:\s*right/);
  assert.ok(worker.includes('ignoreSearch: /\\.(?:js|css)$/i.test'), 'ignoreSearch only js/css; versioned icon fetches new logo');
  for (const asset of ['./','./index.html','./styles.css','./app.js','./profile-labels.js','./profile-ui.js','./receipt.js','./package-catalog.js','./core.js','./phase3.js','./owner-insights.js','./owner-ui.js','./backup-store.js','./duplicate-detection.js','./manifest.webmanifest','./icon-192.png']) assert.ok(worker.includes(`'${asset}'`), `offline cache includes ${asset}`);
  assert.match(app, /data-print-receipt/);
  assert.match(app, /Balance due after this payment/);
  assert.match(styles, /@media print/);
  assert.match(receipt, /calculatePaymentAllocations/);
  assert.match(app, /name="packageId"/);
  assert.match(app, /t\('prof_hist_pkg_help'\)/); // phase 3: package selector help renders via t()
  assert.match(app, /Nominal package price/);
  assert.match(core, /packageSnapshot:selectedPackage/);
  assert.match(packages, /price:3000/);
  assert.match(receipt, /export const PACKAGE_TERMS_NOTE/);
});

test('customer-list search controls and combines with billing status filtering', () => {
  assert.match(index, /id="customerListSearch"[^>]*type="search"/);
  assert.match(index, /id="clearCustomerListSearch"/);
  assert.match(index, /Matches customer name, phone, customer number or record ID/);
  assert.match(app, /customerQuery\s*\}\s*\)\s*;/);
  assert.match(app, /filterCustomersByStatus\(state,\s*\{[^}]*customerQuery/);
  assert.match(app, /function customerListQuery\(\) \{ return \$\('#customerListSearch'\)\.value\.trim\(\) \|\| searchQuery\(\); \}/);
  assert.match(app, /renderGlobalSearch\(\); renderCustomers\(\); renderTransactions\(\)/);
  for (const status of ['paid','partial','pending','not-set']) assert.ok(index.includes(`data-customer-billing-filter="${status}"`));
  assert.match(core, /customer\.id/);
});

test('JSON backup controls sit at the bottom behind an accessible eye toggle and restore remains preview-before-merge', () => {
  assert.ok(index.indexOf('id="backupControlsToggle"') > index.indexOf('</main>'), 'backup toggle is in the footer after the main app');
  assert.ok(index.indexOf('id="downloadJsonBackupButton"') > index.indexOf('</main>'), 'JSON backup action is no longer in the top warning');
  assert.match(index, /id="backupControlsToggle"[^>]*aria-label="Show backup and restore controls"[^>]*aria-controls="backupControls"[^>]*aria-expanded="false"/);
  assert.match(index, /id="backupControls" class="backup-controls-panel" hidden/);
  assert.match(app, /\$\('#backupControlsToggle'\)\.addEventListener\('click'/);
  assert.match(app, /controls\.hidden\s*=\s*!opening/);
  assert.match(index, /id="jsonBackupDialog" class="modal backup-modal"/);
  assert.match(index, /id="applyJsonBackupButton"[^>]*disabled/);
  assert.match(app, /previewJsonBackupMerge\(state/);
  assert.match(app, /if \(!pendingBackupPreview\?\.canApply\) return;/);
});

test('narrow mobile header and global search can flex and wrap instead of clipping', () => {
  assert.match(styles, /@media\s*\(max-width:\s*380px\)[^{]*\{[\s\S]*?\.privacy-pill\s*\{[^}]*min-width:\s*0;[^}]*white-space:\s*normal;/);
  assert.match(styles, /\.global-search-control input\s*\{[^}]*flex:\s*1 1 0;[^}]*min-width:\s*0;/);
  // Phase 4 G12 (4g-2): placeholder matches the 16px input size so the
  // narrow-mobile search text does not shrink below the input itself.
  assert.match(styles, /\.global-search-control input::placeholder\s*\{[^}]*font-size:\s*16px/);
  assert.doesNotMatch(styles, /@media\s*\(max-width:\s*340px\)[^{]*\{[^}]*font-size:\s*13px/);
  assert.ok(styles.includes('@media(max-width:620px){.global-result-option{gap:7px;padding:var(--space-2-5)}'), 'mobile search results keep compact spacing');
  assert.ok(styles.includes('.payment-row{align-items:flex-start;flex-wrap:wrap}.payment-main{flex:1 1 100%}.payment-actions,.transaction-actions{width:100%;justify-content:flex-start}'), 'mobile receipt and transaction actions wrap beneath their details');
});

test('customer-list empty-state renderer tolerates mismatched cached markup without aborting the app', () => {
  assert.match(app, /const emptySearch\s*=\s*\$\('#noSearchResults'\);\s*if \(emptySearch\) \{[\s\S]*?emptySearch\.hidden\s*=/);
});

test('money is formatted and labeled in PKR throughout the live billing UI and exports', () => {
  assert.match(core, /Intl\.NumberFormat\('en-PK'/);
  assert.match(app, /const formatAmount = formatPKR/);
  assert.match(core, /Monthly provider purchase cost: \$\{formatPKR/);
  assert.match(core, /Amount: \$\{formatPKR\(payment\.amount\)\}/);
  assert.match(index, /All money shown in PKR · no conversion/);
  assert.match(index, /Monthly provider purchase cost \(PKR\)/);
  assert.match(index, /Monthly selling amount \(PKR\)/);
  assert.match(app, /t\('prof_hist_bill_amount_label'\)/); // phase 3: bill amount label renders via t()
  assert.match(app, /Amount received \(PKR\)/);
  assert.match(app, /t\('bill_row_monthly_sale'\)/); // phase 4: monthly sale label renders via t()
  assert.match(navLanguage, /bill_row_monthly_sale: 'Monthly sale \(PKR\)'/); // phase 4: PKR label lives in the dictionary
  assert.match(index, /Not set — excluded from dues/);
});

test('phone-first dashboard prioritizes current due, total due and today collection with easy search/payment access', () => {
  assert.match(styles, /\.summary-current-due\{order:1\}/);
  assert.match(styles, /\.summary-total-due\{order:2\}/);
  assert.match(styles, /\.summary-today-collection\{order:3\}/);
  assert.match(index, /id="quickAddPaymentButton"/);
  assert.match(app, /\$\('#quickAddPaymentButton'\)\.addEventListener/);
  assert.match(styles, /\.quick-payment-button\{min-height:48px/);
  assert.match(styles, /\.global-search-control input\{height:44px\}/);
  assert.match(styles, /\.global-search-control>button\{min-height:44px\}/);
  assert.match(index, /Stored on this device only/);
});

test('Phase 2 profile and backup controls are present and wired without fake defaults', () => {
  assert.match(index, /id="serviceStatusInput"/);
  assert.match(index, /value="active">Active/);
  assert.match(index, /value="offline">Offline/);
  assert.match(index, /id="ispProviderOptions"><option value="Nayatel"/);
  for (const speed of ['5 Mbps','10 Mbps','15 Mbps','30 Mbps']) assert.ok(index.includes(`value="${speed}"`));
  assert.match(index, /id="monthlyPurchaseCostInput"/);
  assert.match(index, /id="downloadJsonBackupButton"/);
  assert.match(index, /id="restoreJsonBackupButton"/);
  assert.match(index, /id="jsonBackupPreviewSummary"/);
  assert.match(app, /\$\('#saveMohallaButton'\)\.addEventListener/);
  assert.match(app, /\$\('#archiveCustomerButton'\)\.addEventListener/);
  assert.match(app, /\$\('#unarchiveCustomerButton'\)\.addEventListener/);
  assert.match(app, /\$\('#applyJsonBackupButton'\)\.addEventListener/);
  assert.match(app, /previewJsonBackupMerge\(state/);
  assert.match(app, /pendingBackupPreview\?\.canApply/);
});

test('v1.2.1 status controls use explicit manual service and derived billing states with shared month filters', () => {
  assert.match(index, /id="customerFilterMonth"/);
  for (const status of ['active','offline','not-set']) assert.ok(index.includes(`data-customer-service-filter="${status}"`));
  for (const status of ['paid','pending','partial','not-set']) assert.ok(index.includes(`data-customer-billing-filter="${status}"`));
  for (const status of ['paid','pending','partial','not-set']) assert.ok(index.includes(`data-report-filter="${status}"`));
  assert.match(index, /All \(incl\. Not set\)/);
  assert.match(app, /filterCustomersByStatus\(state/);
  assert.match(app, /data-set-service/);
  assert.match(app, /Nothing is saved by opening this form/);
  assert.match(app, /name="date" type="date" max="\$\{localDate\(\)\}" required/);
  assert.doesNotMatch(app, /name="date" type="date" value="\$\{localDate\(\)\}"/);
  assert.match(styles, /\.service-choice\.is-selected::before\{content:'✓'/);
  assert.match(styles, /\.service-choice\{[^}]*min-height:34px/);
  assert.match(styles, /\.service-choice\{min-height:44px/);
  assert.match(core, /export function derivedBillStatus/);
  assert.match(core, /export function filterCustomersByStatus/);
});

test('service-state counts are calculated from saved profiles and stay inside the corresponding buttons on one scrollable toolbar row', () => {
  assert.match(index, /class="customer-filter-group service-filter-toolbar"[\s\S]*?data-customer-service-filter="active"[\s\S]*?id="serviceCountActive"[\s\S]*?data-customer-service-filter="offline"[\s\S]*?id="serviceCountOffline"[\s\S]*?data-customer-service-filter="not-set"[\s\S]*?id="serviceCountNotSet"/);
  assert.match(index, /id="serviceStateCountsAnnouncement" class="sr-only" role="status" aria-live="polite"/);
  assert.doesNotMatch(index, /dashboardServiceStatusSummary/);
  assert.match(app, /\$\('#serviceCountActive'\)\.textContent\s*=\s*totals\.activeServiceCount/);
  assert.match(app, /\$\('#serviceCountOffline'\)\.textContent\s*=\s*totals\.offlineServiceCount/);
  assert.match(app, /\$\('#serviceCountNotSet'\)\.textContent\s*=\s*totals\.unsetServiceCount/);
  assert.match(app, /\$\('#serviceStateCountsAnnouncement'\)\.textContent\s*=/);
  assert.match(styles, /\.service-filter-toolbar\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/);
  assert.doesNotMatch(index, /Active 73 · Offline 5 · Not set 0/);
});

test('Phase 3 sections are local-only, unseeded, mobile-rendered and use explicit no-entry labels', () => {
  for (const id of ['analyticsView','inventoryView','expensesView','loanView','inventoryItemForm','inventoryMovementForm','expenseForm','loanForm','serviceCountActive','serviceCountOffline','serviceCountNotSet']) assert.ok(index.includes(`id="${id}"`), `${id} exists`);
  assert.match(index, /No bill entries/);
  assert.match(index, /No payment entries/);
  assert.match(index, /Not set/);
  assert.match(index, /No stock movements have been entered/);
  assert.match(index, /No expense entries recorded/);
  assert.match(phase3, /export const EXPENSE_CATEGORIES/);
  assert.match(phase3, /export function validatePhase3State/);
  assert.match(phase3, /export function buildPhase3Analytics/);
  assert.match(app, /function renderPhase3\(\)/);
});

test('location and package summaries expose the nested hierarchy, canonical grouping and snapshot-based ARPU definition', () => {
  assert.match(app, /t\('prof_view_help'\)/); // phase 3: profile help text renders via t()
  assert.match(index, /Area \/ mohalla rows are parent roll-ups/);
  assert.match(index, /Profiles with no area \/ mohalla are excluded from named-area rows and counted below/);
  assert.match(index, /ARPU = current PKT service-month bill snapshots ÷ active configured subscriptions/);
  for (const id of ['analyticsArpu','analyticsArpuDetail','areaSummaryUnassigned','areaSummaryTable','packageSummaryTable']) assert.ok(index.includes(`id="${id}"`), `${id} exists`);
  assert.match(phase3, /normalize\('NFKC'\)/);
  assert.match(phase3, /export function canonicalPackage/);
  assert.match(app, /data\.currentServiceMonthArpu/);
  assert.match(app, /row\.excludedSubscriptions/);
  assert.match(styles, /\.location-summary-label/);
  assert.match(styles, /\.summary-row-area/);
});

test('payroll follow-up remains local-only, owner-entered, selected-month, and has no prefilled dates', () => {
  assert.match(index, /id="dashboardGuidance" class="help-tip-content" role="tooltip"/);
  assert.match(index, /New monthly bills default to the 5th/);
  assert.match(index, /id="payrollMonth"/);
  assert.match(index, /id="saadMonthlySalary"/);
  assert.match(index, /id="saadAttendanceCount"/);
  assert.match(index, /id="umairWorkdayExpense"/);
  assert.match(index, /id="saadAttendanceDate" name="date" type="date" required/);
  assert.match(index, /id="umairWorkdayDate" name="date" type="date" required/);
  assert.doesNotMatch(index, /id="saadAttendanceDate"[^>]*value=/);
  assert.doesNotMatch(index, /id="umairWorkdayDate"[^>]*value=/);
  assert.match(app, /buildPayrollSummary\(state,selectedPayrollMonth\)/);
  assert.match(app, /addSaadAttendanceDay\(state,date\)/);
  assert.match(app, /addUmairWorkday\(state,date\)/);
  assert.match(app, /addedSaadAttendanceDays \?\? 0/);
  assert.match(app, /addedUmairWorkdays \?\? 0/);
  assert.match(core, /derivedBillStatus\(customer, bill, allocations\) === 'paid'/);
  assert.match(phase3, /export function addSaadAttendanceDay/);
  assert.match(phase3, /export function addUmairWorkday/);
  assert.match(styles, /\.payroll-metric-grid/);
  assert.match(styles, /@media\(max-width:620px\)\s*\{[^}]*\.payroll-summary/);
  assert.match(worker, /CACHE_NAME\s*=\s*'shahdara-isp-billing-v37'/);
});

test('production build includes required imported feature modules and the package catalog', () => {
  const build = read('build.mjs');
  for (const asset of ['phase3.js','package-catalog.js','owner-insights.js','owner-ui.js','backup-store.js','duplicate-detection.js','form-validation.js']) assert.ok(build.includes(`'${asset}'`), `production build copies ${asset}`);
});

test('customer cards and profile summaries expose cumulative actual receipts and date-based tenure', () => {
  assert.match(core, /export function summarizeCustomerReceipts/);
  assert.match(core, /export function summarizeCustomerTenure/);
  assert.match(app, /customerReceiptSummary/); // Batch28 lifetime ek universe
  assert.match(app, /summarizeCustomerTenure/);
  assert.match(app, /t\('prof_receipts_total'\)/); // phase 3: receipts total label renders via t()
  assert.match(app, /const shellTop = appShell\.getBoundingClientRect\(\)\.top \+ window\.scrollY/);
  assert.match(app, /window\.scrollTo\(\{ top:Math\.max\(0, shellTop - topbarHeight - 8\), behavior:'smooth' \}\)/);
  assert.match(styles, /\.customer-list,\s*\.archived-customer-list\s*\{[^}]*grid-auto-rows:\s*max-content[^}]*align-content:\s*start/);
  assert.match(app, /t\('prof_receipts_by_month'\)/); // phase 3: receipts-by-month heading renders via t()
  assert.match(index, /id="customerReceiptSummary"/);
  assert.match(styles, /@media\s*\(max-width:\s*620px\)\s*\{\s*\.detail-title-row\s*\{\s*display:\s*grid/);
  // Customers Cards Compact replaced the stat boxes with condensed
  // pills in one row — Lifetime + tenure — so the stats rule is gone
  // and the pill rules carry the same figures.
  assert.ok(!styles.includes('.customer-card-stats'), 'stat-boxes rule is gone with the boxes');
  assert.match(styles, /\.customer-card-pill-row/);
  assert.match(styles, /\.customer-card-lifetime-pill/);
  assert.match(styles, /\.customer-card-tenure-pill/);
  assert.match(styles, /\.receipt-month-list/);
});

test('Business Health Score uses local saved metrics, reports unavailable inputs, and is responsive', () => {
  assert.match(ownerInsights, /export function buildBusinessHealthScore/);
  assert.match(ownerUi, /buildBusinessHealthScore\(getState\(\),new Date\(\)\)/);
  assert.match(ownerUi, /Positive factors/);
  assert.match(ownerUi, /Factors needing attention/);
  assert.match(ownerUi, /Not available · excluded from score/);
  assert.match(ownerUi, /not a financial guarantee/);
  assert.match(ownerUi, /renormalized to 100%/);
  assert.match(index, /<section id="businessHealthScore"/);
  assert.match(styles, /\.business-health-factor-grid/);
  assert.match(styles, /@media\(max-width:620px\)\{\.business-health-panel/);
});
