// Chief hukm 2027-01-01 01:14 PKT: customer profile Manual Baqaya
// (Loan) section top par Kist/Baqi Kist ke paas, Add Baqaya wazeh
// ek-dabao khulay, scroll na karna paray, data/logic achhoota,
// purana Baqaya tab raasta kaam karay. Pattern-fake sirf.
// CI note: splice re-audit file ek dafa CI mein flaky fail, local 20/20.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { manualBaqayaTopMarkup, manualBaqayaSectionMarkup } from '../manual-baqaya.js';
import { TRANSLATIONS } from '../nav-language.js';

const customer = (extra = {}) => ({
  id: 'test-c1', name: 'Test Customer', bills: [],
  manualBaqaya: [
    { id: 'MBQ-1', amount: 1500, date: '2026-12-01', note: 'test' },
    { id: 'MBQ-2', amount: 500, date: '2026-12-15', note: '' },
  ],
  ...extra,
});

test('top: kul unpaid + gintee section wali sachai, Add + entries button', () => {
  const html = manualBaqayaTopMarkup(customer());
  assert.match(html, /Manual Baqaya \(Loan\)/);
  assert.match(html, /2,000/);
  assert.match(html, /2 unpaid entries/);
  assert.match(html, /data-add-baqaya-top/);
  assert.match(html, /primary-button manual-baqaya-top-add/);
  assert.match(html, /data-baqaya-open-tab/);
  // section kul wohi rakam — ek sach, dugna nahi
  assert.match(manualBaqayaSectionMarkup(customer()), /2,000/);
});

test('top khaali: pehla baqaya bhi top se, entries button nahi', () => {
  const html = manualBaqayaTopMarkup(customer({ manualBaqaya: [] }));
  assert.match(html, /data-add-baqaya-top/);
  assert.doesNotMatch(html, /data-baqaya-open-tab/);
  assert.match(html, /no scrolling needed/);
});

test('top archived/free: Add nahi, wajah satar, entries phir bhi', () => {
  for (const c of [customer({ archived: true }), customer({ isFreeConnection: true })]) {
    const html = manualBaqayaTopMarkup(c, { archived: c.archived === true });
    assert.doesNotMatch(html, /data-add-baqaya-top/);
    assert.match(html, /baqaya cannot be added/);
    assert.match(html, /data-baqaya-open-tab/);
  }
  assert.equal(manualBaqayaTopMarkup(null), '');
  assert.equal(manualBaqayaTopMarkup(customer({ deleted: true })), '');
});

test('wiring: host current-bill (Baqi Kist) ke foran baad, ek-dabao dialog, purana tab', () => {
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const billAt = index.indexOf('id="customerCurrentBillSummary"');
  const topAt = index.indexOf('id="manualBaqayaTop"');
  const actionsAt = index.indexOf('profile-action-group');
  assert.ok(billAt > 0 && topAt > billAt && actionsAt > topAt, 'top card bill summary ke baad, actions se pehle');
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /manualBaqayaTopMarkup\(customer/);
  assert.match(app, /data-add-baqaya-top[\s\S]{0,300}openManualBaqayaDialog\(customer\.id\)/);
  assert.match(app, /data-baqaya-open-tab[\s\S]{0,200}activateProfileTab\('baqaya'\)/);
  // purana raasta barqarar: section + tab mount achhoota
  assert.match(app, /baqaya:\['#manualBaqayaSection'\]/);
  assert.match(app, /manualBaqayaSectionMarkup\(customer/);
});

test('i18n: 4 nayi keys EN+UR, Urdu salees', () => {
  for (const key of ['baqaya_top_count', 'baqaya_top_empty', 'baqaya_top_view', 'baqaya_top_locked']) {
    assert.ok(TRANSLATIONS.en[key], `en ${key}`);
    assert.ok(TRANSLATIONS.ur[key], `ur ${key}`);
    assert.match(TRANSLATIONS.ur[key], /[؀-ۿ]/);
  }
  assert.equal(Object.keys(TRANSLATIONS.en).length, Object.keys(TRANSLATIONS.ur).length);
});
