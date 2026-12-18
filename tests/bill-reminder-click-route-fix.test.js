// Bill Reminder click-route fix (owner report 2026-12-17): the Top
// Defaulters / Quick Collect entry points live inside native
// <dialog> modals (top layer), so the reminder overlay must itself
// be a native dialog or it opens behind them and the click looks
// dead. Plus inline WhatsApp-number add/save when none is on file.
// Pattern-fake fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeBillReminderPhone, billReminderPhoneState,
  billReminderWhatsAppUrl, buildBillReminderModel
} from '../bill-reminder.js';

const cust = (extra = {}) => ({ id: 'c1', customerNumber: 7, name: 'Test Subscriber', area: 'Shahdara', phone: '', bills: [], ...extra });

test('phone normalizer mirrors form-validation acceptance rules', () => {
  // Expected values are normalizePakistaniWhatsAppPhone's documented
  // acceptance shapes (03xx/+923xx/00923xx/3xx + international);
  // importing that module here would pull the whole core graph.
  const valid = new Map([
    ['03001234567', '923001234567'], ['0300 1234567', '923001234567'],
    ['+92 300 1234567', '923001234567'], ['00923001234567', '923001234567'],
    ['3001234567', '923001234567'], ['+44 20 7946 0958', '442079460958']
  ]);
  for (const [value, digits] of valid) {
    const norm = normalizeBillReminderPhone(value);
    assert.equal(norm.valid, true, value);
    assert.equal(norm.intlDigits, digits, value);
  }
  for (const value of ['12345', '0300123', '', 'abcd', '02134567890', '920300123456']) {
    assert.equal(normalizeBillReminderPhone(value).valid, false, value);
  }
  assert.equal(normalizeBillReminderPhone('03001234567').formattedPhone, '+92 300 1234567');
});

test('phone state: whatsappPhone wins, primary fallback, none = add flow', () => {
  assert.equal(billReminderPhoneState(cust()).hasPhone, false);
  assert.equal(billReminderPhoneState(cust({ phone: 'junk' })).hasPhone, false);
  const primary = billReminderPhoneState(cust({ phone: '03001234567' }));
  assert.deepEqual([primary.hasPhone, primary.field, primary.formattedPhone], [true, 'phone', '+92 300 1234567']);
  const wa = billReminderPhoneState(cust({ phone: '03001234567', whatsappPhone: '03219876543' }));
  assert.deepEqual([wa.field, wa.formattedPhone], ['whatsappPhone', '+92 321 9876543']);
  const fallback = billReminderPhoneState(cust({ phone: '03001234567', whatsappPhone: 'junk' }));
  assert.equal(fallback.field, 'phone');
});

test('wa.me draft url only with a usable number, never auto-send', () => {
  assert.equal(billReminderWhatsAppUrl(cust(), 1000), '');
  const url = billReminderWhatsAppUrl(cust({ phone: '03001234567' }), 1000);
  assert.match(url, /^https:\/\/wa\.me\/923001234567\?text=/);
  assert.match(decodeURIComponent(url), /PKR 1,000/);
});

test('card model shows the resolved WhatsApp number', () => {
  const m = buildBillReminderModel(cust({ whatsappPhone: '03219876543' }), { month: '2026-12', stage: 1, amount: 1000 });
  assert.equal(m.phone, '+92 321 9876543');
});

test('wiring: native dialog overlay + inline save + share guard pinned', () => {
  const src = readFileSync(new URL('../bill-reminder.js', import.meta.url), 'utf8');
  // Top-layer root cause: overlay is a <dialog> opened with showModal.
  assert.match(src, /createElement\('dialog'\)/);
  assert.match(src, /overlay\.showModal\(\)/);
  assert.match(src, /dialog\.bill-reminder-overlay::backdrop/);
  // Inline add-number + permanent profile save via host write path.
  assert.match(src, /data-br-phone-input/);
  assert.match(src, /data-br-phone-save/);
  assert.match(src, /current\.customer = \{ \.\.\.current\.customer, phone: norm\.formattedPhone \};\s*\n\s*onPersist\?\.\(current\.customer\);/);
  // Invalid number: error shown, no save.
  assert.match(src, /if \(!norm\.valid\) \{/);
  // Share with no number routes to the add field, never counts.
  assert.match(src, /Pehle customer ka WhatsApp number save karein/);
  // WhatsApp chat route + count only on Share/Done (commitSend sites).
  assert.match(src, /data-br-whatsapp/);
  assert.equal((src.match(/commitSend\((?:snap)?\);/g) || []).length, 2);
  // Entry points share the one delegation.
  assert.match(src, /closest\?\.\('\[data-bill-reminder\]'\)/);
});
