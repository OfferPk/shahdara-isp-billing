// Add Customer household/terms/consent re-audit JS batch — 20 fixes.
// Pattern-fake data only; no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHouseholdLink, normalizeHouseholdLinkList, householdLinkCandidates,
  householdLinkRowText, householdLinkOptionsHtml,
} from '../household-link.js';
import {
  validTermsAckDate, normalizeTermsAck, normalizeTermsAckList,
  buildCustomerTermsRows, termsAckStatusHtml,
} from '../terms-ack.js';
import {
  isStrictDate, normalizeTestimonialConsent,
} from '../testimonial-consent.js';

const link = (o = {}) => ({ id: 'HHL-FAKE-1', customerA: 'CUST-FAKE-1', customerB: 'CUST-FAKE-2', relationship: 'father and son', dateNoted: '2026-12-01', ...o });
const ack = (o = {}) => ({ id: 'ACK-FAKE-1', customer: 'CUST-FAKE-1', customerName: 'Fake One', termsVersion: 'v2', date: '2026-12-01', method: 'in-person', recordedBy: 'Fake Clerk', ...o });
const note = (o = {}) => ({ id: 'TC-FAKE-1', customerId: 'CUST-FAKE-1', agreed: true, form: 'name', agreementDate: '2026-12-01', words: 'Fake words', ...o });

test('fix 1: household pair key separator inside an id forges no other pair', () => {
  assert.equal(normalizeHouseholdLinkList([
    link({ id: 'L1', customerA: 'a|b', customerB: 'c' }),
    link({ id: 'L2', customerA: 'a', customerB: 'b|c' }),
  ]).length, 2);
});
test('fix 2: household fullwidth id is the same customer, self-link refused', () => {
  assert.equal(normalizeHouseholdLink(link({ customerA: 'CUST1', customerB: 'ＣＵＳＴ１' })), null);
});
test('fix 3: household archived punctuation spellings leave candidates', () => {
  assert.equal(householdLinkCandidates([
    { id: 'C1', name: 'A' }, { id: 'C2', name: 'B', status: 'archived.' },
    { id: 'C3', name: 'C', archived: 'yes.' },
  ], 'C1').length, 0);
});
test('fix 4: household getter-throw customer does not crash candidates', () => {
  const bad = {}; Object.defineProperty(bad, 'id', { get() { throw new Error('x'); } });
  assert.equal(householdLinkCandidates([bad, { id: 'C2', name: 'B' }], 'C1').length, 1);
});
test('fix 5: household row text forged found/date/relationship sanitised', () => {
  const t = householdLinkRowText({ otherFound: 'false', otherName: 'Fake', relationship: 'unknown', dateNoted: '2026-13-99' });
  assert.ok(!t.includes('Fake') && !t.includes('2026-13-99') && !t.includes('unknown'));
});
test('fix 6: household placeholder id excluded from options and candidates', () => {
  assert.ok(!householdLinkOptionsHtml([{ id: 'unknown', name: 'X', mohalla: 'Y' }]).includes('value="unknown"'));
  assert.equal(householdLinkCandidates([{ id: 'C1', name: 'A' }, { id: 'unknown', name: 'X' }], 'C1').length, 0);
});
test('fix 7: terms pre-2000 date refused, fullwidth date folded', () => {
  assert.equal(validTermsAckDate('1999-01-01'), null);
  assert.equal(validTermsAckDate('２０２６-０１-０２'), '2026-01-02');
});
test('fix 8: terms bidi/control marks stripped from id identity', () => {
  const r = normalizeTermsAck(ack({ id: 'A\u202e1', customer: 'C\n1' }));
  assert.equal(r.id, 'A1'); assert.equal(r.customer, 'C1');
});
test('fix 9: terms numeric id/customer/version kept as strings', () => {
  const r = normalizeTermsAck(ack({ id: 7, customer: 42, termsVersion: 2 }));
  assert.deepEqual([r.id, r.customer, r.termsVersion], ['7', '42', '2']);
});
test('fix 10: terms placeholder id/customer/version refused', () => {
  assert.equal(normalizeTermsAck(ack({ id: 'unknown' })), null);
  assert.equal(normalizeTermsAck(ack({ customer: 'null' })), null);
  assert.equal(normalizeTermsAck(ack({ termsVersion: 'tbd' })), null);
});
test('fix 11: terms method zero-width and camel spellings canonical', () => {
  assert.equal(normalizeTermsAck(ack({ method: 'mes\u200bsage' })).method, 'message');
  assert.equal(normalizeTermsAck(ack({ method: 'inPerson' })).method, 'in-person');
});
test('fix 12: terms name/recordedBy bidi-newline cleaned', () => {
  const r = normalizeTermsAck(ack({ customerName: 'Fake\u202e\nName', recordedBy: 'Op\u200berator' }));
  assert.equal(r.customerName, 'Fake Name');
  assert.ok(!r.recordedBy.includes('\u200b'));
});
test('fix 13: terms archived spellings leave customer rows', () => {
  assert.equal(buildCustomerTermsRows([], [
    { id: 'C1', name: 'A', archived: 'yes' }, { id: 'C2', name: 'B', status: 'archived' },
    { id: 'C3', name: 'C', deleted: true }, { id: 'C4', name: 'D' },
  ], 'v1').length, 1);
});
test('fix 14: terms placeholder name alias falls back to real name', () => {
  assert.equal(buildCustomerTermsRows([], [{ id: 'C1', name: 'unknown', customerName: 'Real Fake' }], 'v1')[0].customerName, 'Real Fake');
});
test('fix 15: terms status template value is never refilled', () => {
  const h = termsAckStatusHtml({ status: 'acknowledged', acknowledged: true, currentVersion: 'v1', record: { date: '{method}', method: 'paper', recordedBy: '' } });
  assert.ok(h.includes('{method}') && h.split('On paper').length===2);
});
test('fix 16: consent pre-2000 date refused, fullwidth date accepted', () => {
  assert.equal(isStrictDate('1999-01-01'), false);
  assert.equal(isStrictDate('２０２６-０１-０２'), true);
});
test('fix 17: consent placeholder id/customer refused', () => {
  assert.equal(normalizeTestimonialConsent(note({ id: 'unknown' })), null);
  assert.equal(normalizeTestimonialConsent(note({ customerId: 'null' })), null);
});
test('fix 18: consent numeric id/customer kept as strings', () => {
  const r = normalizeTestimonialConsent(note({ id: 7, customerId: 42 }));
  assert.deepEqual([r.id, r.customerId], ['7', '42']);
});
test('fix 19: consent bidi/control id identity and words cleaned', () => {
  const r = normalizeTestimonialConsent(note({ id: 'N\u202e1', customerId: 'C\n1', words: 'Good\u202e\nservice' }));
  assert.equal(r.id, 'N1'); assert.equal(r.customerId, 'C1'); assert.equal(r.words, 'Good service');
});
test('fix 20: consent form spellings canonical, unknown stays anonymous', () => {
  assert.equal(normalizeTestimonialConsent(note({ form: 'With Name' })).form, 'name');
  assert.equal(normalizeTestimonialConsent(note({ form: 'mohalla_only' })).form, 'mohalla');
  assert.equal(normalizeTestimonialConsent(note({ form: 'everywhere' })).form, 'anonymous');
});
