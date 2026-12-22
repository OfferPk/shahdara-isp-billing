// Due Add-amount + overdue WhatsApp reminder + header total on the
// Top Defaulters list. The card figure is the collectable total (bill
// dues + unpaid manual baqaya, the Additional Pending write path);
// the header shows the sum for every defaulter in the list. The
// reminder is the owner's short Urdu template with name + amount
// filled in, opened as a wa.me draft. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialState, addCustomer, saveBillMonth, setManualBaqayaOutstanding } from '../core.js';
import { calculateTopDefaulters, buildOverdueWhatsAppReminderMessage } from '../dashboard-top-defaulters.js';
import { TRANSLATIONS } from '../nav-language.js';

const refDate = new Date('2026-04-01T12:00:00Z');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

function fixture() {
  let state = createInitialState([]);
  state = addCustomer(state, 'Test Alpha', refDate, { phone: '03001234567', mohalla: 'Test Area' });
  const a = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, a.id, { month: '2026-03', dueAmount: 1500, status: 'pending' }, refDate);
  state = setManualBaqayaOutstanding(state, a.id, { amount: 1500, date: '2026-03-01', note: 'test' }, refDate);
  state = addCustomer(state, 'Test Beta', refDate, { phone: '', mohalla: 'Test Area' });
  const b = state.customers[state.customers.length - 1];
  state = saveBillMonth(state, b.id, { month: '2026-03', dueAmount: 1000, status: 'pending' }, refDate);
  // Baqaya-only customer: listed since the due manual-add rule
  // (2026-12-16, totalOutstanding>0) — the reh-gaya customer.
  state = addCustomer(state, 'Test Gamma', refDate, { phone: '03007654321', mohalla: 'Test Area' });
  const g = state.customers[state.customers.length - 1];
  state = setManualBaqayaOutstanding(state, g.id, { amount: 900, date: '2026-03-01', note: 'test' }, refDate);
  return state;
}

test('card total adds manual baqaya to bill dues; baqaya-only lists too', () => {
  const result = calculateTopDefaulters(fixture(), { referenceDate: refDate, limit: 0 });
  // Due manual-add rule: Gamma (baqaya-only 900) lists alongside.
  assert.equal(result.accounts.length, 3);
  const gamma = result.accounts.find((x) => x.name === 'Test Gamma');
  assert.equal(gamma.billOutstanding, 0);
  assert.equal(gamma.manualBaqaya, 900);
  assert.equal(gamma.totalOutstanding, 900);
  assert.deepEqual(gamma.unpaidMonths, []);
  const alpha = result.accounts.find((x) => x.name === 'Test Alpha');
  assert.equal(alpha.billOutstanding, 1500);
  assert.equal(alpha.manualBaqaya, 1500);
  assert.equal(alpha.totalOutstanding, 3000);
});

test('header total is the sum of every defaulter in the list', () => {
  const result = calculateTopDefaulters(fixture(), { referenceDate: refDate, limit: 1 });
  assert.equal(result.accounts.length, 1);
  // Header/receivables include the baqaya-only Gamma (900) since the
  // due manual-add rule: 3000 + 1000 + 900.
  assert.equal(result.metrics.headerTotalDues, 4900);
  assert.equal(result.metrics.listTotalDues, 4900);
  assert.equal(result.metrics.totalReceivablesDues, 4900);
});

test('add amount write path moves the card and header totals', () => {
  let state = fixture();
  const alpha = state.customers.find((c) => c.name === 'Test Alpha');
  state = setManualBaqayaOutstanding(state, alpha.id, { amount: 2500, date: '2026-04-01', note: 'test' }, refDate);
  const result = calculateTopDefaulters(state, { referenceDate: refDate, limit: 0 });
  assert.equal(result.accounts.find((x) => x.name === 'Test Alpha').totalOutstanding, 4000);
  // 4000 (Alpha after raise) + 1000 (Beta) + 900 (baqaya-only Gamma).
  assert.equal(result.metrics.headerTotalDues, 5900);
});

test('overdue reminder template fills name and amount verbatim', () => {
  assert.equal(
    buildOverdueWhatsAppReminderMessage({ name: 'Test Alpha', amount: 3000 }),
    'اسلام علیکم Test Alpha برائے مہربانی اپنا بقایا بل PKR 3,000 ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ'
  );
});

test('card carries Add Amount and Send WhatsApp Reminder; header total element exists', () => {
  const mod = read('../dashboard-top-defaulters.js');
  assert.ok(mod.includes('defaulter-add-amount-btn'));
  assert.ok(mod.includes("t('recovery_add_amount')"));
  // HD picture primary (2026-12-17): Name/Janab long-text buttons
  // retired; one HD Bill Reminder button, short text = copy fallback.
  assert.ok(mod.includes('billReminderButtonMarkup(acc'));
  assert.ok(mod.includes("'defaulter-reminder-btn defaulter-reminder-polite', 1"));
  assert.ok(mod.includes('topDefaultersHeaderTotal'));
  assert.ok(mod.includes('buildOverdueWhatsAppReminderMessage'));
  assert.ok(mod.includes('formatWhatsAppUrl(whatsappPhoneFor(customer), msg)'));
  const html = read('../index.html');
  assert.ok(html.includes('id="topDefaultersHeaderTotal"'));
  const app = read('../app.js');
  assert.equal((app.match(/onAddAmount: \(customerId\) => openAdditionalPendingDialog\(customerId\)/g) || []).length, 2);
  assert.ok(app.includes('topDefaultersModalController?.refresh()'));
  assert.equal(TRANSLATIONS.en.recovery_add_amount, '＋ Add amount');
  assert.equal(TRANSLATIONS.ur.recovery_add_amount, '＋ رقم شامل کریں');
  assert.ok(TRANSLATIONS.en.qp_total_outstanding && TRANSLATIONS.ur.qp_total_outstanding);
});
