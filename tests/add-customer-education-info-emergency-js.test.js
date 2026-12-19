import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEducationNote, normalizeEducationShare, educationNoteCsv, educationShareCsv,
} from '../education-note.js';
import {
  buildInfoCard, validInfoCardDate, normalizeInfoCardDueDay, logInfoCardSent,
} from '../info-card.js';
import {
  normalizeEmergencyContact, normalizeEmergencyContacts, normalizeEmergencyPhone,
  normalizeEmergencyRole, upsertEmergencyContact, emergencyContactsCsv, emergencyCardFilename,
  normalizeEmergencyCard,
} from '../emergency-card.js';

const note = (o = {}) => ({ id: 'EDU-1', title: 'Restart ONU', steps: ['Switch off.', 'Switch on.'], appliesWhen: 'Net stops.', ...o });
const share = (o = {}) => ({ id: 'S-1', noteId: 'EDU-1', customerId: 'Cust A', sharedDate: '2026-12-10', ...o });
const card = (o = {}) => ({
  customerId: 'cust-1', customerName: 'Ahmed Test', package: '20 Mbps', monthlyPrice: 1500,
  cycleDueDay: 15, nextDueDate: '2026-12-15', connectionStatus: 'Active',
  expiryDate: '2026-12-31', supportContact: '0300-1234567', ...o,
});
const contact = (o = {}) => ({
  id: 'c1', name: 'Rashid Test', role: 'electrician', phone: '0300-1234567',
  situations: ['power cut'], note: '', ...o,
});

test('education-note: placeholder title/applies-when/steps refused', () => {
  assert.equal(normalizeEducationNote(note({ title: 'not set' })), null);
  assert.equal(normalizeEducationNote(note({ appliesWhen: 'N/A' })), null);
  assert.equal(normalizeEducationNote(note({ steps: ['not set', '-'] })), null);
});
test('education-note: bidi-only title refused, newline forge collapsed', () => {
  assert.equal(normalizeEducationNote(note({ title: '\u200b\u202e' })), null);
  assert.ok(!normalizeEducationNote(note({ title: 'Guide\nFake: call 999' })).title.includes('\n'));
});
test('education-note: share year 0000 refused, Urdu-digit date folds', () => {
  assert.equal(normalizeEducationShare(share({ sharedDate: '0000-02-29' })), null);
  assert.equal(normalizeEducationShare(share({ sharedDate: '۲۰۲۶-۱۲-۱۰' })).sharedDate, '2026-12-10');
});
test('education-note: placeholder share customer/note refused', () => {
  assert.equal(normalizeEducationShare(share({ customerId: 'not set' })), null);
  assert.equal(normalizeEducationShare(share({ noteId: '-' })), null);
});
test('education-note: duplicate steps deduped', () => {
  assert.deepEqual(
    normalizeEducationNote(note({ steps: ['Switch off.', 'switch off.', 'Switch on.'] })).steps,
    ['Switch off.', 'Switch on.'],
  );
});
test('education-note: CSV formula cells guarded', () => {
  assert.ok(educationNoteCsv([note({ title: '=2+2' })]).includes("'=2+2"));
  assert.ok(educationShareCsv([share({ customerId: '=2+2' })]).includes("'=2+2"));
});
test('info-card: placeholder package/customer refused, pending dropped', () => {
  assert.equal(buildInfoCard(card({ package: 'not set' })), null);
  assert.equal(buildInfoCard(card({ customerId: 'N/A' })), null);
  assert.equal(buildInfoCard(card({ pendingChange: { proposedPackage: 'not set' } })).pendingChange, null);
});
test('info-card: placeholder name/status/support blank, said not recorded', () => {
  const c = buildInfoCard(card({ customerName: 'not set', connectionStatus: 'unknown', supportContact: '-' }));
  assert.equal(c.customerName, '');
  assert.equal(c.connectionStatus, '');
  assert.equal(c.supportContact, '');
  assert.ok(c.text.includes('not recorded'));
});
test('info-card: Urdu/fullwidth/comma price folds', () => {
  assert.equal(buildInfoCard(card({ monthlyPrice: '۱۵۰۰' })).monthlyPrice, 1500);
  assert.equal(buildInfoCard(card({ monthlyPrice: '１,５００' })).monthlyPrice, 1500);
});
test('info-card: hex/exponent/unsafe/sub-paisa price refused', () => {
  assert.equal(buildInfoCard(card({ monthlyPrice: '0x10' })), null);
  assert.equal(buildInfoCard(card({ monthlyPrice: '1e3' })), null);
  assert.equal(buildInfoCard(card({ monthlyPrice: 1e21 })), null);
  assert.equal(buildInfoCard(card({ monthlyPrice: 1500.555 })), null);
});
test('info-card: Urdu-digit date and due day fold, hex due day refused', () => {
  assert.equal(validInfoCardDate('۲۰۲۶-۱۲-۱۵'), '2026-12-15');
  assert.equal(normalizeInfoCardDueDay('۱۵'), 15);
  assert.equal(normalizeInfoCardDueDay('0x5'), null);
});
test('info-card: newline/bidi forge collapsed, send log guarded and folds', () => {
  const c = buildInfoCard(card({ customerName: 'Ahmed\nMonthly price: Rs. 0', supportContact: '0300\u202e-1234567' }));
  assert.ok(!c.customerName.includes('\n'));
  assert.ok(!c.supportContact.includes('\u202e'));
  assert.equal(logInfoCardSent([], { customerId: 'not set', sentAt: '2026-12-10T10:00:00Z' }).length, 0);
  assert.equal(logInfoCardSent([], { customerId: 'cust-1', sentAt: '0000-01-01T10:00:00Z' }).length, 0);
  assert.equal(
    logInfoCardSent([], { customerId: 'cust-1', sentAt: '۲۰۲۶-۱۲-۱۰T۱۰:۰۰:۰۰Z' })[0].sentAt,
    '2026-12-10T10:00:00Z',
  );
});
test('emergency-card: placeholder name/situations refused, note blank', () => {
  assert.equal(normalizeEmergencyContact(contact({ name: 'not set' })), null);
  assert.equal(normalizeEmergencyContact(contact({ situations: ['not set', '-'] })), null);
  assert.equal(normalizeEmergencyContact(contact({ note: 'N/A' })).note, '');
});
test('emergency-card: Urdu-only situation kept, Urdu-digit phone folds', () => {
  assert.deepEqual(normalizeEmergencyContact(contact({ situations: ['بجلی بند'] })).situations, ['بجلی بند']);
  assert.equal(normalizeEmergencyPhone('۰۳۰۰-۱۲۳۴۵۶۷'), '0300-1234567');
});
test('emergency-card: prototype role refused', () => {
  assert.equal(normalizeEmergencyRole('constructor'), null);
  assert.equal(normalizeEmergencyContact(contact({ role: 'constructor' })), null);
});
test('emergency-card: phone plus forge and overlong refused', () => {
  assert.equal(normalizeEmergencyPhone('0300+1234567'), null);
  assert.equal(normalizeEmergencyPhone('++92 300 1234567'), null);
  assert.equal(normalizeEmergencyPhone('03001234567890123'), null);
});
test('emergency-card: duplicate role+phone deduped in normalize and upsert', () => {
  assert.equal(normalizeEmergencyContacts([contact(), contact({ id: 'c2', name: 'Other Test' })]).length, 1);
  assert.equal(upsertEmergencyContact([contact()], contact({ id: 'c2', name: 'Other Test' })).length, 1);
});
test('emergency-card: CSV formula guarded, filename date strict, bidi refused', () => {
  assert.ok(emergencyContactsCsv({ contacts: [contact({ name: '=2+2' })] }).includes("'=2+2"));
  assert.equal(emergencyCardFilename('2026-02-30'), 'emergency-contacts-undated.csv');
  assert.equal(emergencyCardFilename('۲۰۲۶-۱۲-۱۰'), 'emergency-contacts-2026-12-10.csv');
  assert.equal(normalizeEmergencyContact(contact({ name: '\u200b\u202e' })), null);
  assert.equal(normalizeEmergencyCard({ contacts: [contact()], escalationNote: 'not set' }).escalationNote, '');
});
