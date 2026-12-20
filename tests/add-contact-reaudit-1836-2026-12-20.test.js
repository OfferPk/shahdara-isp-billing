// Add Customer contact re-audit pins (2026-12-20, slot4 18:36):
// customer-emergency-contact + business-contact + contact-preferences.
// Dummy/pattern-fake data only; stored customer ids never change.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCustomerEmergencyContact, loadCustomerEmergencyContactList,
} from '../customer-emergency-contact.js';
import {
  normalizeBusinessContact, normalizeBusinessContactList, findBusinessContact,
} from '../business-contact.js';
import {
  normalizeContactPreference, normalizeContactPreferences,
  findContactPreference, resolveContactRecipient,
} from '../contact-preferences.js';

const emc = { id: 'e1', customerId: '7', name: 'Dummy Bhai', relationship: 'Brother', phone: '0300 1234567' };
const biz = { id: 'b1', organisation: 'Dummy Co', contactName: 'Dummy Person' };

test('1 emergency fullwidth placeholder name refused', () => {
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, name: 'ｎ／ａ' }), null);
});
test('2 emergency tatweel placeholder relationship blanked', () => {
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, relationship: 'نامعلــوم' }).relationship, '');
});
test('3 emergency UNKNOWN! placeholder name refused', () => {
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, name: 'UNKNOWN!' }), null);
});
test('4 emergency fullwidth plus phone canonicalised', () => {
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, phone: '＋９２ ３００ １２３４５６７' }).phone, '+92 300 1234567');
});
test('5 emergency soft-hyphen placeholder name refused', () => {
  assert.equal(normalizeCustomerEmergencyContact({ ...emc, name: 'unk\u00adnown' }), null);
});
test('6 emergency throwing getter refused, never crashes', () => {
  const raw = { ...emc };
  Object.defineProperty(raw, 'name', { get() { throw new Error('x'); } });
  assert.equal(normalizeCustomerEmergencyContact(raw), null);
});
test('7 emergency contacts-string wrapper recovered', () => {
  const storage = { getItem: () => JSON.stringify({ contacts: JSON.stringify([emc]) }) };
  assert.equal(loadCustomerEmergencyContactList(storage).length, 1);
});
test('8 business placeholder organisation refused', () => {
  assert.equal(normalizeBusinessContact({ ...biz, organisation: 'unknown' }), null);
});
test('9 business placeholder role/note blanked, real contact kept', () => {
  const c = normalizeBusinessContact({ ...biz, role: 'N/A', note: 'نامعلــوم' });
  assert.equal(c.role, ''); assert.equal(c.note, ''); assert.equal(c.organisation, 'Dummy Co');
});
test('10 business fullwidth id finds the same contact', () => {
  assert.notEqual(findBusinessContact([biz], 'ｂ１'), null);
});
test('11 business leading-zero id is one contact, stored id kept', () => {
  const list = normalizeBusinessContactList([
    { id: '007', organisation: 'A Co', contactName: 'One' },
    { id: 7, organisation: 'B Co', contactName: 'Two' },
  ]);
  assert.equal(list.length, 1); assert.equal(list[0].id, '007');
});
test('12 business fullwidth phone dedupes with local spelling', () => {
  const list = normalizeBusinessContactList([
    { ...biz, phoneOrAddress: '0300 1234567' },
    { ...biz, id: 'b2', phoneOrAddress: '＋９２ ３００ １２３４５６７' },
  ]);
  assert.equal(list.length, 1);
});
test('13 business throwing getter refused, never crashes', () => {
  const raw = { id: 'b1', organisation: 'Dummy Co' };
  Object.defineProperty(raw, 'contactName', { get() { throw new Error('x'); } });
  assert.equal(normalizeBusinessContact(raw), null);
});
test('14 preference fullwidth customerId lookup finds preference', () => {
  assert.notEqual(findContactPreference([{ customerId: '123', language: 'urdu' }], '１２３'), null);
});
test('15 preference fullwidth WhatsApp digits folded to ASCII', () => {
  assert.equal(normalizeContactPreference({ customerId: '7', whatsappNumber: '０３００１２３４５６７' }).whatsappNumber, '03001234567');
});
test('16 preference placeholder WhatsApp falls back to billing number', () => {
  const r = resolveContactRecipient({
    customer: { id: '7', phone: '03009998888' },
    preference: { customerId: '7', whatsappNumber: 'unknown' },
  });
  assert.equal(r.whatsappNumber, '03009998888');
});
test('17 preference fullwidth placeholder name blanked', () => {
  assert.equal(normalizeContactPreference({ customerId: '7', customerName: 'ｕｎｋｎｏｗｎ' }).customerName, '');
});
test('18 preference fullwidth yes is do-not-message', () => {
  assert.equal(normalizeContactPreference({ customerId: '7', doNotMessage: 'ｙｅｓ' }).doNotMessage, true);
});
test('19 preference leading-zero duplicate is one preference', () => {
  const list = normalizeContactPreferences([
    { customerId: '007', language: 'roman' },
    { customerId: 7, language: 'urdu' },
  ]);
  assert.equal(list.length, 1); assert.equal(list[0].language, 'urdu');
});
test('20 preference throwing getter keeps row, language unset', () => {
  const raw = { customerId: '7' };
  Object.defineProperty(raw, 'language', { get() { throw new Error('x'); } });
  const p = normalizeContactPreference(raw);
  assert.equal(p.customerId, '7'); assert.equal(p.language, null);
});
