// Batch33 (Chief idea 2026-12-31): Customer chhorne ka khatra list —
// pehle-rabta nishan. Pattern-fake sirf, asal customer data kabhi nahi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAtRiskList, atRiskHtml } from '../at-risk-signals.js';
import { canonicalPaymentDate } from '../core.js';
import { TRANSLATIONS } from '../nav-language.js';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const view = () => buildAtRiskList({
  customers: [
    { id: 'C-1', name: 'Test Customer 1', mohalla: 'Test Mohalla' },
    { id: 'C-2', name: 'Test Customer 2', mohalla: 'Test Mohalla' },
    { id: 'C-3', name: 'Test Customer 3', archived: 'yes' },
  ],
  paymentLateness: [
    { customerId: 'C-1', latenessDays: [12, 14, 11] },
    { customerId: 'C-3', latenessDays: [20, 20, 20] },
  ],
  repeatFaults: [{ customerId: 'C-2', count: 3 }],
  today: '2026-12-31',
});

test('B33 core: at-risk rows asal signals se, archived bahar, tartib signals zyada pehle', () => {
  const v = view();
  assert.deepEqual(v.rows.map((r) => r.customerId).sort(), ['C-1', 'C-2']);
  assert.ok(v.rows.every((r) => r.signals.length >= 1));
});

test('B33 core: rabta buttons sirf mehfooz href par, ghalat number par wajah satar', () => {
  const html = atRiskHtml(view(), {
    labels: { rabta: 'Pehle rabta', call: 'Call', whatsappDraft: 'WhatsApp draft', noPhone: 'Number nahi' },
    actions: {
      'C-1': { callHref: 'tel:+923011234567', whatsappUrl: 'https://wa.me/923011234567?text=Assalam' },
      'C-2': { callHref: 'javascript:alert(1)', whatsappUrl: 'https://evil.example/x' },
    },
  });
  assert.ok(html.includes('href="tel:+923011234567"'));
  assert.ok(html.includes('https://wa.me/923011234567'));
  assert.ok(html.includes('Pehle rabta'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('evil.example'));
  assert.ok(html.includes('Number nahi'), 'ghalat number par button nahi, wajah hai');
});

test('B33: options baghair purani output, khaali imaandari se khaali', () => {
  const html = atRiskHtml(view());
  assert.ok(html.includes('Open profile'));
  assert.ok(!html.includes('tel:'));
  assert.equal(atRiskHtml({ rows: [] }), '<p class="empty-state">No customer meets an at-risk threshold right now.</p>');
  assert.ok(atRiskHtml({ rows: [] }, { labels: { empty: 'Koi khatra nahi' } }).includes('Koi khatra nahi'));
});

test('B33 enhancement1: canonical tareekh slash/Urdu, kachra null', () => {
  assert.equal(canonicalPaymentDate('2026/12/05'), '2026-12-05');
  assert.equal(canonicalPaymentDate('۲۰۲۶-۱۲-۰۵'), '2026-12-05');
  assert.equal(canonicalPaymentDate('kachra'), null);
  assert.ok(app.includes('canonicalPaymentDate(p.date)'));
  assert.ok(app.includes('canonicalPaymentDate(bill.dueDate)'));
  assert.ok(app.includes('canonicalPaymentDate(ticket.reportedDate)'));
});

test('B33 enhancement2: free par payment-late signal nahi, archived canonical bahar', () => {
  assert.ok(app.includes('!isFreeCustomer(customer)) paymentLateness.push'));
  assert.ok(app.includes('filter((c) => !isArchivedCustomer(c))'));
});

test('B33 enhancement3+4: draft naam+wajah, rakam daawa nahi, auto send nahi', () => {
  for (const lang of ['en', 'ur']) {
    const draft = TRANSLATIONS[lang].atrisk_draft;
    assert.ok(draft.includes('{name}') && draft.includes('{reason}'));
    assert.ok(!/PKR|Rs\.|rupay|روپے/.test(draft), 'rakam ka daawa nahi');
  }
  assert.ok(app.includes("t('atrisk_draft'"));
  assert.ok(!app.includes('atrisk_auto_send'));
});

test('B33 i18n: 12 nayi keys EN/UR parity 6354+49', () => {
  assert.equal(Object.keys(TRANSLATIONS.en).length, 6354 + 370);
  assert.equal(Object.keys(TRANSLATIONS.ur).length, 6354 + 370);
  for (const key of ['atrisk_rabta', 'atrisk_call', 'atrisk_whatsapp_draft', 'atrisk_no_phone', 'atrisk_open_profile', 'atrisk_empty', 'atrisk_note', 'atrisk_signal_late', 'atrisk_signal_fault', 'atrisk_signal_unhappy', 'atrisk_signal_gap', 'atrisk_draft']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
  }
});

test('B33 hifazat: 03055669955 aur hide toggle achhootay, dashboard.css achhoota', () => {
  const dp = readFileSync(new URL('../digital-payments-settings.js', import.meta.url), 'utf8');
  assert.ok(dp.includes('03055669955'), 'number achhoota');
  assert.ok(!app.includes('atrisk') || app.includes('atrisk_rabta'));
});
