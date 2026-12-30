import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseQuickCollectDraft, QUICK_COLLECT_DRAFT_TTL_MS } from '../nav-quick-collect.js';
import { formatWhatsAppUrl } from '../form-validation.js';
import { whatsappPhoneFor } from '../core.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const app = read('app.js');
const qc = read('nav-quick-collect.js');
const owner = read('owner-ui.js');
const index = read('index.html');
const homeToday = read('home-today.js');
const core = read('core.js');

// Chief 2026-12-26 batch 2: Quick Collect, Due List, Customers, Dashboard.
// Pattern-fake data only.

test('QC draft: 24h expiry, future/garbage rejected', () => {
  const now = 1_800_000_000_000;
  const good = JSON.stringify({ customerId: 'fake1', savedAt: now - 1000, fields: { amount: '1500' } });
  assert.equal(parseQuickCollectDraft(good, now).fields.amount, '1500');
  const old = JSON.stringify({ customerId: 'fake1', savedAt: now - QUICK_COLLECT_DRAFT_TTL_MS - 1, fields: {} });
  assert.equal(parseQuickCollectDraft(old, now), null);
  assert.equal(parseQuickCollectDraft('{bad json', now), null);
  assert.equal(parseQuickCollectDraft(JSON.stringify({ savedAt: now }), now), null);
});

test('QC draft: persist fields, restore banner, discard, clear on save, not in backup', () => {
  for (const field of ['amount', 'method', 'date', 'note', 'transactionId', 'split', 'advance']) {
    assert.match(qc, new RegExp(field + ':'));
  }
  assert.match(index, /id="quickCollectDraftBanner"/);
  assert.match(index, /id="quickCollectDraftDiscardBtn"/);
  assert.match(qc, /restoreQuickCollectDraft\(customerId, options\)/); // batch3: options carve-out
  assert.ok((qc.match(/clearQuickCollectDraft\(activeCustomerId\)/g) || []).length >= 3); // Batch18 draft ownership
  assert.ok(!app.includes('shahdara_quick_collect_draft'), 'draft key never in app/backup code');
});

test('QC: Enter picks first visible result, empty/composing does nothing', () => {
  assert.match(qc, /event\.key !== 'Enter' \|\| event\.isComposing/);
  assert.match(qc, /querySelector\('\.qc-customer-card'\)/);
  assert.match(qc, /first\.click\(\)/);
});

test('Due: showing line, clear filters, sort inside group, last paid', () => {
  assert.match(index, /id="recoveryShowingLine"/);
  assert.match(index, /id="recoveryClearFilters"/);
  assert.match(index, /id="recoverySortSelect"/);
  assert.match(owner, /recoveryShownCount/);
  assert.match(owner, /sortRecoveryRows/);
  assert.match(owner, /due-desc/);
  assert.match(owner, /longestOverdueDays/);
  // Batch27 Due3: latest receipt profile-ui shared helper, voided canonical isVoidedPayment.
  assert.match(owner, /latestReceiptForCustomer/);
  assert.match(read('profile-ui.js'), /isVoidedPayment\(payment\)/);
  assert.match(owner, /due_last_payment/);
  assert.match(owner, /due_never_paid/);
});

test('Customers: export shares screen pipeline incl pill/search-field/area/relevance', () => {
  assert.match(app, /function filteredCustomerRoster\(healthAllocations\)/);
  assert.equal((app.match(/filteredCustomerRoster\(/g) || []).length, 3); // def + render + export
  assert.match(app, /applyRosterPillFilter\(active, rosterPillSummary, customerRosterPill\)/);
  assert.match(app, /rankCustomerSearchResults\(active, customerQuery\)/);
  const exportBlock = app.slice(app.indexOf('function exportCustomerRosterCsv')); // Batch8 shared helper
  assert.match(exportBlock.slice(0, 600), /filteredCustomerRoster\(allocations\)/);
});

test('Customers: collapsed filter summary only non-default, textContent', () => {
  assert.match(index, /id="customerFiltersActiveSummary"/);
  assert.match(app, /customerFiltersActiveSummaryParts/);
  assert.match(app, /filtersSummaryEl\.textContent/);
  assert.match(app, /filtersSummaryEl\.hidden = summaryParts\.length === 0/);
});

test('Customers card WhatsApp: dedicated first, landline invalid, no message text', () => {
  const fake = { phone: '03001234567', whatsappPhone: '03219876543' };
  assert.equal(whatsappPhoneFor(fake), '03219876543');
  const wa = formatWhatsAppUrl(whatsappPhoneFor(fake));
  assert.equal(wa.validPhone, true);
  assert.ok(!wa.url.includes('?text='), wa.url);
  assert.equal(formatWhatsAppUrl('04235781234').validPhone, false);
  assert.match(app, /data-card-whatsapp/);
  assert.match(app, /formatWhatsAppUrl\(whatsappPhoneFor\(customer\)\)/);
});

test('Dashboard: 5 KPI cards tappable to their surfaces', () => {
  for (const id of ['kpiCardToday', 'kpiCardMonth', 'kpiCardDues', 'kpiCardCash', 'kpiCardActive']) {
    assert.match(app, new RegExp(`wireKpiCard\\('${id}'`));
    assert.match(index, new RegExp(`id="${id}"`));
  }
  assert.match(app, /setAttribute\('role', 'button'\)/);
  assert.match(app, /topDefaultersModalController\?\.open/);
  assert.match(app, /dailyClosingModalController\?\.open/);
  assert.match(app, /selectedServiceFilter = 'active'/);
});

test('Dashboard: Today sub-line count + cash/digital from non-voided today payments', () => {
  assert.match(index, /id="kpiTodaySub"/);
  // Batch26: Today sub-line shared builder core.todayCollectionBreakdown.
  assert.match(app, /todayCollectionBreakdown\(state, todayKey\)/);
  assert.match(core, /isVoidedPayment\(payment\)/);
  assert.match(core, /isCashPaymentMethod\(payment\.method\)/);
  assert.match(app, /dash_today_cash_digital/);
});

test('Dashboard: Top-3 name tap opens profile', () => {
  assert.match(homeToday, /data-top-overdue-profile/);
  assert.match(homeToday, /onOpenCustomer\(btn\.getAttribute\('data-top-overdue-profile'\)\)/);
  assert.match(app, /onOpenCustomer: \(customerId\) => selectCustomer\(customerId\)/);
});
