import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  normalizeEducationNote, normalizeEducationNoteList, findEducationNote,
  normalizeEducationShare, recordEducationShare, educationNoteCsv, educationShareCsv,
} from '../education-note.js';
import {
  normalizeEmergencyContact, normalizeEmergencyContacts, findEmergencyContact,
  normalizeEmergencyRole, normalizeEscalationOrder, contactsForSituation,
  emergencyContactsCsv, emergencyCardFilename,
} from '../emergency-card.js';
import {
  buildInfoCard, normalizeInfoCardVariant, validInfoCardDate, normalizeInfoCardDueDay,
  logInfoCardSent, findInfoCardSends, infoCardSummaryText,
} from '../info-card.js';

const note = (o = {}) => ({ id: 'EDU-1', title: 'Restart ONU', steps: ['Switch off', 'Switch on'], appliesWhen: 'Net stops', ...o });
const share = (o = {}) => ({ id: 'SH-1', noteId: 'EDU-1', customerId: 'CUST-1', sharedDate: '2026-12-10', ...o });
const contact = (o = {}) => ({ id: 'EC-1', name: 'Pattern Fake', role: 'owner', phone: '0300 0000000', situations: ['Power cut'], note: 'Call first', ...o });
const card = (o = {}) => ({
  customerId: 'CUST-1', customerName: 'Pattern Fake', package: '20 Mbps', monthlyPrice: 1500,
  cycleDueDay: 5, nextDueDate: '2026-12-15', connectionStatus: 'Active', expiryDate: '2027-01-01',
  supportContact: 'Shop counter', variant: 'roman', ...o,
});
const evil = (o, k) => Object.defineProperty({ ...o }, k, { enumerable: true, get() { throw new Error('boom'); } });

test('1 education-note: punctuated/fullwidth placeholder title, applies-when and steps refused', () => {
  assert.equal(normalizeEducationNote(note({ title: '(none)' })), null);
  assert.equal(normalizeEducationNote(note({ title: 'ｎｏｎｅ' })), null);
  assert.equal(normalizeEducationNote(note({ appliesWhen: 'N/A.' })), null);
  assert.deepEqual(normalizeEducationNote(note({ steps: ['(tbd)', 'Switch off'] })).steps, ['Switch off']);
});
test('2 education-note: control, soft-hyphen, tatweel and ALM characters stripped', () => {
  assert.equal(normalizeEducationNote(note({ title: 'Restart\u0001 ONU' })).title, 'Restart ONU');
  assert.equal(normalizeEducationNote(note({ title: 'Restart\u00ad ONU\u0640\u061c' })).title, 'Restart ONU');
});
test('3 education-note: throwing getter row skipped, list survives', () => {
  assert.equal(normalizeEducationNoteList([evil(note(), 'title'), note({ id: 'EDU-2' })]).length, 1);
});
test('4 education-note: slash/dot share date normalised, absurd year refused', () => {
  assert.equal(normalizeEducationShare(share({ sharedDate: '2026/12/10' })).sharedDate, '2026-12-10');
  assert.equal(normalizeEducationShare(share({ sharedDate: '2026.12.10' })).sharedDate, '2026-12-10');
  assert.equal(normalizeEducationShare(share({ sharedDate: '9999-12-10' })), null);
  assert.equal(normalizeEducationShare(share({ sharedDate: '1800-12-10' })), null);
});
test('5 education-note: deleted/archived note and share rows dropped', () => {
  assert.equal(normalizeEducationNoteList([note({ deleted: true })]).length, 0);
  assert.equal(normalizeEducationNoteList([note({ status: '(archived)' })]).length, 0);
});
test('6 education-note: canonical id duplicate collapsed, old id kept, find/share match', () => {
  const list = normalizeEducationNoteList([note(), note({ id: 'edu-01', title: 'Forged' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'EDU-1');
  assert.equal(findEducationNote([note()], 'edu-01').id, 'EDU-1');
  assert.equal(recordEducationShare([note()], [], share({ noteId: 'edu-01' })).length, 1);
});
test('7 education-note: CSV pipe/percent formula cells guarded', () => {
  assert.ok(educationNoteCsv([note({ title: '|cmd', appliesWhen: '%cmd' })]).includes('"\'|cmd"'));
  assert.ok(educationNoteCsv([note({ title: '|cmd', appliesWhen: '%cmd' })]).includes('"\'%cmd"'));
  assert.ok(educationShareCsv([share({ customerId: '|cmd' })]).includes('"\'|cmd"'));
});
test('8 emergency-card: punctuated/fullwidth placeholder name, note and situation refused', () => {
  assert.equal(normalizeEmergencyContact(contact({ name: '(none)' })), null);
  assert.equal(normalizeEmergencyContact(contact({ name: 'ｎｏｎｅ' })), null);
  assert.equal(normalizeEmergencyContact(contact({ note: '(tbd)' })).note, '');
  assert.equal(normalizeEmergencyContact(contact({ situations: ['(none)'] })), null);
});
test('9 emergency-card: control characters stripped, fullwidth role folded', () => {
  assert.equal(normalizeEmergencyContact(contact({ name: 'Pattern\u0001 Fake' })).name, 'Pattern Fake');
  assert.equal(normalizeEmergencyRole('ｏｗｎｅｒ'), 'owner');
});
test('10 emergency-card: punctuated All situation covers every situation', () => {
  assert.equal(contactsForSituation([contact({ situations: ['All.'] })], 'Power cut').length, 1);
});
test('11 emergency-card: throwing getter row skipped, list survives', () => {
  assert.equal(normalizeEmergencyContacts([evil(contact(), 'name'), contact({ id: 'EC-2', phone: '0300 1111111' })]).length, 1);
});
test('12 emergency-card: deleted/archived contact rows dropped', () => {
  assert.equal(normalizeEmergencyContacts([contact({ deleted: true })]).length, 0);
  assert.equal(normalizeEmergencyContacts([contact({ status: 'archived' })]).length, 0);
});
test('13 emergency-card: canonical id duplicate collapsed, old id kept, find/order match', () => {
  const list = normalizeEmergencyContacts([contact(), contact({ id: 'ec-01', phone: '0300 1111111' })]);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'EC-1');
  assert.equal(findEmergencyContact([contact()], 'ec-01').id, 'EC-1');
  assert.deepEqual(normalizeEscalationOrder([contact()], ['ec-01']), ['EC-1']);
});
test('14 emergency-card: CSV pipe/percent guarded, filename slash date and absurd year', () => {
  const csv = emergencyContactsCsv({ contacts: [contact({ name: '|cmd', note: '%cmd' })] });
  assert.ok(csv.includes("'|cmd"));
  assert.ok(csv.includes("'%cmd"));
  assert.equal(emergencyCardFilename('2026/12/10'), 'emergency-contacts-2026-12-10.csv');
  assert.equal(emergencyCardFilename('9999-12-10'), 'emergency-contacts-undated.csv');
});
test('15 info-card: punctuated/fullwidth placeholder package refused, name/status blank', () => {
  assert.equal(buildInfoCard(card({ package: '(none)' })), null);
  assert.equal(buildInfoCard(card({ customerName: 'ｎｏｎｅ' })).customerName, '');
  assert.equal(buildInfoCard(card({ connectionStatus: '(tbd)' })).connectionStatus, '');
});
test('16 info-card: control characters stripped, variant folded', () => {
  assert.equal(buildInfoCard(card({ customerName: 'Pattern\u0001 Fake' })).customerName, 'Pattern Fake');
  assert.equal(normalizeInfoCardVariant('Urdu.'), 'urdu');
  assert.equal(normalizeInfoCardVariant('ｕｒｄｕ'), 'urdu');
});
test('17 info-card: slash/dot date normalised, absurd year refused', () => {
  assert.equal(validInfoCardDate('2026/12/15'), '2026-12-15');
  assert.equal(validInfoCardDate('2026.12.15'), '2026-12-15');
  assert.equal(validInfoCardDate('9999-12-15'), null);
  assert.equal(validInfoCardDate('1800-12-15'), null);
});
test('18 info-card: plus-sign due day and monthly price folded', () => {
  assert.equal(normalizeInfoCardDueDay('05.'), 5);
  assert.equal(normalizeInfoCardDueDay('+5'), 5);
  assert.equal(buildInfoCard(card({ monthlyPrice: '+1,500' })).monthlyPrice, 1500);
});
test('19 info-card: throwing getter refused safely, labels getter falls back', () => {
  assert.equal(buildInfoCard(evil(card(), 'customerName')), null);
  assert.ok(infoCardSummaryText(buildInfoCard(card()), evil({}, 'summary')).includes('20 Mbps'));
});
test('20 info-card: same-package pending folded, send-log channel/date/customer guards', () => {
  assert.equal(buildInfoCard(card({ pendingChange: { proposedPackage: '20 mbps' } })).pendingChange, null);
  const log = logInfoCardSent([], { customerId: 'CUST-1', sentAt: '2026/12/10', channel: '(none)' });
  assert.equal(log.length, 1);
  assert.equal(log[0].sentAt, '2026-12-10');
  assert.equal(log[0].channel, 'whatsapp');
  assert.equal(findInfoCardSends(log, 'cust-01').length, 1);
});
