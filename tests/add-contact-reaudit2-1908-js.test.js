// Add Customer contact re-audit 2 pins (2026-12-21, slot4 19:08):
// business-contact + contact-preferences + customer-emergency-contact.
// Dummy/pattern-fake data only; stored ids/spelling never change.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBusinessContact, normalizeBusinessContactList, findBusinessContact,
  removeBusinessContact, businessContactsBySearch, businessContactCsv,
} from '../business-contact.js';
import {
  normalizeContactPreference, normalizeContactPreferences, findContactPreference,
  removeContactPreference, resolveContactRecipient, applyContactPreferencesToDrafts,
} from '../contact-preferences.js';
import {
  normalizeCustomerEmergencyContact, normalizeCustomerEmergencyContactList,
  loadCustomerEmergencyContactList,
} from '../customer-emergency-contact.js';

const biz = { id: 'b1', organisation: 'Dummy Co', contactName: 'Dummy Person' };
const emc = { id: 'e1', customerId: '7', name: 'Dummy Bhai', relationship: 'Brother', phone: '0300 1234567' };

test('1 business compound placeholder refused, optional blanked', () => {
  assert.equal(normalizeBusinessContact({ ...biz, organisation: 'unknown / n/a' }), null);
  const c = normalizeBusinessContact({ ...biz, role: 'none - unknown', note: 'n/a / nil' });
  assert.equal(c.role, ''); assert.equal(c.note, '');
});
test('2 business extended invisible marks cleaned', () => {
  const c = normalizeBusinessContact({ ...biz, organisation: 'Dummy\u034f Co\ufe0f', contactName: 'Dummy\u061d Person' });
  assert.equal(c.organisation, 'Dummy Co'); assert.equal(c.contactName, 'Dummy Person');
  assert.equal(normalizeBusinessContact({ ...biz, contactName: '\u034f\ufe0f\u061d' }), null);
});
test('3 business bracket paste unwrapped stored', () => {
  const c = normalizeBusinessContact({ ...biz, organisation: '[Dummy Co]', contactName: '(Dummy Person)' });
  assert.equal(c.organisation, 'Dummy Co'); assert.equal(c.contactName, 'Dummy Person');
});
test('4 business snake_case and US-spelling aliases load', () => {
  const c = normalizeBusinessContact({ id: 'b9', organization: 'Alias Co', contact_name: 'Alias Person', phone_or_address: '0300 1234567' });
  assert.equal(c.organisation, 'Alias Co'); assert.equal(c.contactName, 'Alias Person');
  assert.equal(c.phoneOrAddress, '0300 1234567');
});
test('5 business single-object list loads', () => {
  assert.equal(normalizeBusinessContactList(biz).length, 1);
});
test('6 business gone and zero/negative id refused, 007 kept', () => {
  assert.equal(normalizeBusinessContact({ ...biz, deleted: true }), null);
  assert.equal(normalizeBusinessContact({ ...biz, status: 'deleted' }), null);
  assert.equal(normalizeBusinessContact({ ...biz, id: '0' }), null);
  assert.equal(normalizeBusinessContact({ ...biz, id: -2 }), null);
  assert.equal(normalizeBusinessContact({ ...biz, id: '007' }).id, '007');
});
test('7 business accent-fold duplicate is one contact', () => {
  const list = normalizeBusinessContactList([
    { ...biz, organisation: 'Café Co', contactName: 'José Dummy', phoneOrAddress: '0300 1234567' },
    { ...biz, id: 'b2', organisation: 'Cafe Co', contactName: 'Jose Dummy', phoneOrAddress: '+92 300 1234567' },
  ]);
  assert.equal(list.length, 1);
});
test('8 business csv fullwidth and pipe formula cells guarded', () => {
  assert.ok(businessContactCsv([{ ...biz, note: '\uff1dcmd' }]).includes("'\uff1dcmd"));
  assert.ok(businessContactCsv([{ ...biz, note: '|cmd' }]).includes("'|cmd"));
  assert.notEqual(findBusinessContact([biz], '#b1'), null);
  assert.equal(removeBusinessContact([biz], '(b1)').length, 0);
});
test('9 business wa.me and tel paste reach dedupes and searches', () => {
  const list = normalizeBusinessContactList([
    { ...biz, phoneOrAddress: '0300 1234567' },
    { ...biz, id: 'b2', phoneOrAddress: 'https://wa.me/923001234567' },
  ]);
  assert.equal(list.length, 1);
  assert.equal(businessContactsBySearch([{ ...biz, phoneOrAddress: 'tel:+92-300-1234567' }], '03001234567').length, 1);
});
test('10 preference compound placeholder number falls back, reason blanked', () => {
  const r = resolveContactRecipient({
    customer: { id: '7', phone: '03009998888' },
    preference: { customerId: '7', whatsappNumber: 'unknown / n/a' },
  });
  assert.equal(r.whatsappNumber, '03009998888');
  const p = normalizeContactPreference({ customerId: '7', doNotMessage: true, doNotMessageReason: 'none / unknown' });
  assert.equal(p.doNotMessage, true); assert.equal(p.doNotMessageReason, '');
});
test('11 preference snake_case aliases load', () => {
  const p = normalizeContactPreference({
    customer_id: '7', customer_name: 'Dummy Seven', whatsapp_number: '03001234567',
    language: 'urdu', do_not_message: true, do_not_message_reason: 'Dummy reason',
  });
  assert.equal(p.customerId, '7'); assert.equal(p.customerName, 'Dummy Seven');
  assert.equal(p.whatsappNumber, '03001234567'); assert.equal(p.language, 'urdu');
  assert.equal(p.doNotMessage, true); assert.equal(p.doNotMessageReason, 'Dummy reason');
});
test('12 preference single-object list loads', () => {
  assert.equal(normalizeContactPreferences({ customerId: '7', language: 'roman' }).length, 1);
});
test('13 preference paste phone shapes canonical', () => {
  assert.equal(normalizeContactPreference({ customerId: '7', whatsappNumber: '[0300-1234567]' }).whatsappNumber, '03001234567');
  assert.equal(normalizeContactPreference({ customerId: '7', whatsappNumber: 'https://wa.me/923001234567' }).whatsappNumber, '923001234567');
  assert.equal(normalizeContactPreference({ customerId: '7', whatsappNumber: 'tel:+92 300 1234567' }).whatsappNumber, '+923001234567');
});
test('14 preference id punctuation spelling finds and removes', () => {
  const list = [{ customerId: '7', language: 'urdu' }];
  assert.notEqual(findContactPreference(list, '#7'), null);
  assert.equal(removeContactPreference(list, '7.').length, 0);
});
test('15 preference opt-out spellings honoured', () => {
  assert.equal(normalizeContactPreference({ customerId: '7', doNotMessage: 'opt out' }).doNotMessage, true);
  assert.equal(normalizeContactPreference({ customerId: '7', doNotMessage: 'Yes.' }).doNotMessage, true);
  assert.equal(normalizeContactPreference({ customerId: '7', doNotMessage: 'stop' }).doNotMessage, true);
});
test('16 preference throwing getter customer never crashes', () => {
  const customer = { id: '7', phone: '03009998888' };
  Object.defineProperty(customer, 'name', { get() { throw new Error('x'); } });
  const r = resolveContactRecipient({ customer, preference: { customerId: '7', customerName: 'Dummy Seven' } });
  assert.equal(r.whatsappNumber, '03009998888'); assert.equal(r.customerName, 'Dummy Seven');
  const item = { customerId: '7', phone: '03009998888' };
  Object.defineProperty(item, 'customerName', { get() { throw new Error('x'); } });
  const out = applyContactPreferencesToDrafts({
    items: [item], preferences: [{ customerId: '7', doNotMessage: true, customerName: 'Dummy Seven' }],
    buildDraft: () => 'hello',
  });
  assert.equal(out.skipped.length, 1); assert.equal(out.skipped[0].customerName, 'Dummy Seven');
});
test('17 emergency compound placeholder refused, relationship blanked', () => {
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, name: 'unknown / n/a' }), null);
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, relationship: 'none - nil' }).relationship, '');
});
test('18 emergency snake_case aliases load', () => {
  const c = normalizeCustomerEmergencyContact({
    id: 'e9', customer_id: '7', contact_name: 'Dummy Bhai', relation: 'Brother', phone_number: '0300 1234567',
  });
  assert.equal(c.customerId, '7'); assert.equal(c.name, 'Dummy Bhai');
  assert.equal(c.relationship, 'Brother'); assert.equal(c.phone, '0300 1234567');
});
test('19 emergency single-object and items-wrapper shapes load', () => {
  assert.equal(normalizeCustomerEmergencyContactList(emc).length, 1);
  const storage = { getItem: () => JSON.stringify({ items: [emc] }) };
  assert.equal(loadCustomerEmergencyContactList(storage).length, 1);
});
test('20 emergency bracket name and slash/tel phone paste canonical', () => {
  const c = normalizeCustomerEmergencyContact({ ...emc, name: '[Dummy Bhai]', phone: '0300/1234567' });
  assert.equal(c.name, 'Dummy Bhai'); assert.equal(c.phone, '0300/1234567');
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, phone: 'tel:+92-300-1234567' }).phone, '+92-300-1234567');
});
