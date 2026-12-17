// Simple Janab WhatsApp reminder (owner request 2026-12-17): a second
// selectable template on the Top Defaulters card with no customer
// name — 'جناب' instead — amount still auto-filled. The named
// template stays the default. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildOverdueWhatsAppReminderMessage } from '../dashboard-top-defaulters.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('janab template has no name, amount auto-filled verbatim', () => {
  assert.equal(
    buildOverdueWhatsAppReminderMessage({ name: 'Test Alpha', amount: 3000, template: 'janab' }),
    'اسلام علیکم جناب، برائے مہربانی اپنا بقایا بل PKR 3,000 ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ'
  );
  assert.ok(!buildOverdueWhatsAppReminderMessage({ name: 'Test Alpha', amount: 3000, template: 'janab' }).includes('Test Alpha'));
});

test('named template remains the default', () => {
  assert.equal(
    buildOverdueWhatsAppReminderMessage({ name: 'Test Alpha', amount: 3000 }),
    'اسلام علیکم Test Alpha برائے مہربانی اپنا بقایا بل PKR 3,000 ادا کر دیں تاکہ انٹرنیٹ سروس بحال رہے۔ شکریہ'
  );
  assert.equal(
    buildOverdueWhatsAppReminderMessage({ name: 'Test Alpha', amount: 3000, template: 'named' }),
    buildOverdueWhatsAppReminderMessage({ name: 'Test Alpha', amount: 3000 })
  );
});

test('card carries HD reminder; Name/Janab text buttons retired (2026-12-17)', () => {
  // Owner voice note: long text gets ignored — one HD picture format,
  // short Janab text survives only as the modal copy fallback. The
  // template builder itself stays for that fallback/other surfaces.
  const mod = read('../dashboard-top-defaulters.js');
  assert.ok(mod.includes('billReminderButtonMarkup(acc'));
  assert.ok(!mod.includes('defaulter-whatsapp-reminder-simple-btn'));
  assert.ok(mod.includes("const openOverdueReminder = (custId, template = 'named')"));
});
