// Add Customer household/terms/consent re-audit 2 JS batch — 20 fixes.
// Pattern-fake data only; no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHouseholdLink, normalizeHouseholdLinkList, householdLinksForCustomer,
  householdLinkOtherId, removeHouseholdLink, householdLinkCandidates,
  householdLinkRows, householdLinkOptionsHtml, householdLinkSectionHtml,
  isStrictHouseholdLinkDate,
} from '../household-link.js';
import {
  validTermsAckDate, normalizeTermsAck, normalizeTermsAckList, upsertTermsAck,
  removeTermsAck, findTermsAck, filterTermsAcks, termsAckSummaryText,
  buildCustomerTermsRows, termsAckHtml, termsAckStatusHtml, termsAckCsv,
  termsAckFilename,
} from '../terms-ack.js';
import {
  isStrictDate, normalizeTestimonialConsent, normalizeTestimonialConsentList,
  findTestimonialConsent, upsertTestimonialConsent, removeTestimonialConsent,
  withdrawTestimonialConsent, testimonialForCustomer, usableTestimonials,
  customersWithConsent, testimonialConsentText, testimonialConsentHtml,
  testimonialConsentCsv,
} from '../testimonial-consent.js';

const link = (o = {}) => ({ id: 'HHL-1', customerA: 'CUST-A', customerB: 'CUST-B', relationship: 'father and son', dateNoted: '2026-12-01', ...o });
const ack = (o = {}) => ({ id: 'ACK-1', customer: 'CUST-A', customerName: 'Pattern Fake', termsVersion: 'v2', date: '2026-12-01', method: 'in-person', recordedBy: 'Fake Clerk', ...o });
const note = (o = {}) => ({ id: 'TC-1', customerId: 'CUST-A', agreed: true, form: 'name', agreementDate: '2026-12-01', words: 'Pattern Fake words', ...o });
const getter = (obj, prop) => { Object.defineProperty(obj, prop, { get() { throw new Error('x'); } }); return obj; };

test('fix 1: punctuated placeholders are not an identity in any of the three', () => {
  assert.equal(normalizeHouseholdLink(link({ customerB: '(none)' })), null);
  assert.equal(normalizeHouseholdLink(link({ relationship: 'unknown!' })), null);
  assert.equal(normalizeTermsAck(ack({ customer: 'unknown!' })), null);
  assert.equal(normalizeTermsAck(ack({ termsVersion: 'tbd:' })), null);
  assert.equal(normalizeTestimonialConsent(note({ customerId: '(none)' })), null);
  assert.equal(normalizeTestimonialConsent(note({ id: 'tbd:' })), null);
});
test('fix 2: tatweel and soft-hyphen forge no second identity or display', () => {
  assert.equal(normalizeHouseholdLink(link({ relationship: 'father\u0640 and son' })).relationship, 'father and son');
  assert.equal(normalizeHouseholdLinkList([link({ customerB: 'CUST\u00ad-B' }), link({ id: 'HHL-2' })]).length, 1);
  assert.equal(normalizeTermsAck(ack({ customerName: 'Pattern\u0640 Fake' })).customerName, 'Pattern Fake');
  assert.equal(normalizeTermsAck(ack({ recordedBy: 'Fake\u00ad Clerk' })).recordedBy, 'Fake Clerk');
  assert.equal(normalizeTestimonialConsent(note({ words: 'Pattern\u0640 Fake' })).words, 'Pattern Fake');
  assert.equal(normalizeTestimonialConsentList([note({ customerId: 'CUST\u00ad-A' }), note({ id: 'TC-2' })]).length, 1);
});
test('fix 3: household canonical id/customer/pair matching, stored spelling kept', () => {
  assert.equal(normalizeHouseholdLink(link({ customerA: 'CUST-01', customerB: 'cust 01' })), null);
  assert.equal(normalizeHouseholdLink(link({ customerA: 'CUST-001', customerB: 'cust 1' })), null);
  assert.equal(normalizeHouseholdLinkList([link({ id: 'HHL-01' }), link({ id: 'hhl 01', customerB: 'CUST-C' })]).length, 1);
  assert.equal(householdLinksForCustomer([link({ customerA: 'CUST-01' })], 'cust 01').length, 1);
  assert.equal(householdLinkOtherId(link({ customerA: 'CUST-01' }), 'cust 01'), 'CUST-B');
  assert.equal(removeHouseholdLink([link({ id: 'HHL-01' })], 'hhl 01').length, 0);
  assert.equal(householdLinkCandidates([{ id: 'CUST-01', name: 'A' }, { id: 'cust 01', name: 'B' }], 'CUST-Z').length, 1);
  assert.equal(householdLinkRows([link({ customerA: 'CUST-01' })], 'cust 01', [{ id: 'cust b', name: 'Bee Fake', mohalla: 'M1' }])[0].otherFound, true);
  assert.equal((householdLinkOptionsHtml([{ id: 'CUST-01', name: 'A' }, { id: 'cust 01', name: 'B' }]).match(/<option value="CUST/g) || []).length, 1);
});
test('fix 4: gone/archived punctuated shapes leave, inactive/closed stay', () => {
  assert.deepEqual(householdLinkCandidates([
    { id: 'C1', name: 'A' }, { id: 'C2', name: 'B', status: '(gone)' },
    { id: 'C3', name: 'C', archived: 'archived:' }, { id: 'C4', name: 'D', deleted: '(deleted)' },
    { id: 'C5', name: 'E', status: 'inactive' },
  ], 'C1').map((c) => c.id), ['C5']);
  assert.deepEqual(buildCustomerTermsRows([], [
    { id: 'C1', name: 'A', status: 'gone.' }, { id: 'C2', name: 'B', archived: '(archived)' },
    { id: 'C3', name: 'C', status: 'closed' },
  ], 'v2').map((r) => r.customer), ['C3']);
});
test('fix 5: household slash/dot date folds at normalize, absurd year refused, strict stays ISO', () => {
  assert.equal(normalizeHouseholdLink(link({ dateNoted: '2026/12/01' })).dateNoted, '2026-12-01');
  assert.equal(normalizeHouseholdLink(link({ dateNoted: '2026.12.01' })).dateNoted, '2026-12-01');
  assert.equal(normalizeHouseholdLink(link({ dateNoted: '9999-12-31' })), null);
  assert.equal(isStrictHouseholdLinkDate('2026/12/01'), false);
  assert.equal(isStrictHouseholdLinkDate('9999-12-31'), false);
});
test('fix 6: household getter-throw records never crash normalize/candidates/rows/options/section', () => {
  assert.equal(normalizeHouseholdLink(getter(link(), 'relationship')), null);
  assert.ok(householdLinkCandidates([getter({ id: 'C2', mohalla: 'M' }, 'name'), getter({ id: 'C3', name: 'C' }, 'archived'), { id: 'C4', name: 'D' }], 'C1').length >= 1);
  assert.equal(householdLinkRows([link()], 'CUST-A', [getter({ id: 'CUST-B' }, 'name')]).length, 1);
  assert.equal(typeof householdLinkOptionsHtml([getter({ id: 'C9' }, 'name')]), 'string');
  assert.equal(typeof householdLinkSectionHtml(getter({}, 'id'), [link()], [{ id: 'CUST-B', name: 'B' }]), 'string');
});
test('fix 7: terms fullwidth id/customer/version/method fold to the same record', () => {
  const r = normalizeTermsAck(ack({ id: 'ＡＣＫ-1', customer: 'ＣＵＳＴ-Ａ', termsVersion: 'ｖ2', method: 'ｉｎ-ｐｅｒｓｏｎ' }));
  assert.deepEqual([r.id, r.customer, r.termsVersion, r.method], ['ACK-1', 'CUST-A', 'v2', 'in-person']);
  assert.equal(findTermsAck([r], 'ＣＵＳＴ-Ａ', 'ｖ2').id, 'ACK-1');
});
test('fix 8: terms canonical customer/version/id matching everywhere', () => {
  assert.equal(normalizeTermsAckList([ack({ customer: 'CUST-01', termsVersion: 'v02' }), ack({ id: 'ACK-2', customer: 'cust 01', termsVersion: 'v 2' })]).length, 1);
  assert.equal(findTermsAck([ack({ customer: 'CUST-01', termsVersion: 'v02' })], 'cust 01', 'V2').id, 'ACK-1');
  assert.equal(upsertTermsAck([ack({ customer: 'CUST-01' })], ack({ id: 'ACK-2', customer: 'cust 01' })).length, 1);
  assert.equal(removeTermsAck([ack({ id: 'ACK-01' })], 'ack 01').length, 0);
  assert.equal(filterTermsAcks([ack({ customer: 'CUST-01' })], { customer: 'cust 01' }).length, 1);
  assert.ok(termsAckSummaryText([ack({ customer: 'CUST-01' }), ack({ id: 'ACK-2', customer: 'cust 01', termsVersion: 'v3' })]).includes('1 customer'));
  assert.equal(buildCustomerTermsRows([ack({ customer: 'CUST-01' })], [{ id: 'cust 01', name: 'A' }], 'v2')[0].acknowledged, true);
});
test('fix 9: terms method punctuated aliases canonical', () => {
  assert.equal(normalizeTermsAck(ack({ method: 'in person.' })).method, 'in-person');
  assert.equal(normalizeTermsAck(ack({ method: 'by-message!' })).method, 'message');
  assert.equal(normalizeTermsAck(ack({ method: 'paper:' })).method, 'paper');
  assert.equal(normalizeTermsAck(ack({ method: '(message)' })).method, 'message');
});
test('fix 10: terms placeholder customerName/recordedBy cleared from HTML and CSV', () => {
  const r = normalizeTermsAck(ack({ customerName: 'unknown.', recordedBy: '(none)' }));
  assert.equal(r.customerName, ''); assert.equal(r.recordedBy, '');
  assert.ok(!termsAckHtml([r]).includes('unknown'));
  assert.ok(!termsAckCsv([r]).includes('(none)'));
});
test('fix 11: terms slash/dot date folds, absurd year refused, validator stays ISO, filename folds', () => {
  assert.equal(normalizeTermsAck(ack({ date: '2026/12/01' })).date, '2026-12-01');
  assert.equal(normalizeTermsAck(ack({ date: '2026.12.01' })).date, '2026-12-01');
  assert.equal(normalizeTermsAck(ack({ date: '9999-12-31' })), null);
  assert.equal(validTermsAckDate('2026/12/01'), null);
  assert.equal(validTermsAckDate('9999-12-31'), null);
  assert.equal(termsAckFilename('2026/12/01'), 'terms-ack-2026-12-01.csv');
});
test('fix 12: terms status HTML escapes once, never double-escapes', () => {
  const h = termsAckStatusHtml({ status: 'acknowledged', acknowledged: true, currentVersion: 'v2', record: { date: '2026-12-01', method: 'paper', recordedBy: 'A & B <Fake>' } });
  assert.ok(h.includes('A &amp; B &lt;Fake&gt;'));
  assert.ok(!h.includes('&amp;amp;') && !h.includes('&amp;lt;'));
});
test('fix 13: consent fullwidth id/customer fold, one note per customer holds', () => {
  const r = normalizeTestimonialConsent(note({ id: 'ＴＣ-1', customerId: 'ＣＵＳＴ-Ａ' }));
  assert.deepEqual([r.id, r.customerId], ['TC-1', 'CUST-A']);
  assert.equal(normalizeTestimonialConsentList([r, note({ id: 'TC-2' })]).length, 1);
  assert.equal(testimonialForCustomer([r], 'ＣＵＳＴ-Ａ').id, 'TC-1');
});
test('fix 14: consent canonical id/customer matching everywhere', () => {
  assert.equal(normalizeTestimonialConsentList([note({ id: 'TC-01', customerId: 'CUST-01' }), note({ id: 'tc 01', customerId: 'CUST-Z' })]).length, 1);
  assert.equal(normalizeTestimonialConsentList([note({ customerId: 'CUST-01' }), note({ id: 'TC-2', customerId: 'cust 01' })]).length, 1);
  assert.equal(findTestimonialConsent([note({ id: 'TC-01' })], 'tc 01').id, 'TC-01');
  assert.equal(removeTestimonialConsent([note({ id: 'TC-01' })], 'tc 01').length, 0);
  assert.equal(withdrawTestimonialConsent([note({ id: 'TC-01' })], 'tc 01')[0].agreed, false);
  assert.equal(testimonialForCustomer([note({ customerId: 'CUST-01' })], 'cust 01').id, 'TC-1');
  assert.equal(customersWithConsent([note({ customerId: 'CUST-01' }), note({ id: 'TC-2', customerId: 'cust 01', agreed: false, form: '', agreementDate: '' })]).length, 1);
});
test('fix 15: consent form punctuated spellings canonical, unknown stays anonymous', () => {
  assert.equal(normalizeTestimonialConsent(note({ form: 'name.' })).form, 'name');
  assert.equal(normalizeTestimonialConsent(note({ form: '(mohalla)' })).form, 'mohalla');
  assert.equal(normalizeTestimonialConsent(note({ form: 'anonymous!' })).form, 'anonymous');
  assert.equal(normalizeTestimonialConsent(note({ form: 'everywhere.' })).form, 'anonymous');
});
test('fix 16: consent slash/dot date folds, absurd year refused, strict stays ISO', () => {
  assert.equal(normalizeTestimonialConsent(note({ agreementDate: '2026/12/01' })).agreementDate, '2026-12-01');
  assert.equal(normalizeTestimonialConsent(note({ agreementDate: '2026.12.01' })).agreementDate, '2026-12-01');
  assert.equal(normalizeTestimonialConsent(note({ agreementDate: '9999-12-31' })), null);
  assert.equal(isStrictDate('2026/12/01'), false);
  assert.equal(isStrictDate('9999-12-31'), false);
});
test('fix 17: CSV pipe/percent/space-leading formula shapes guarded in terms and consent', () => {
  assert.ok(termsAckCsv([ack({ customerName: '|cmd' })]).includes("'|cmd"));
  assert.ok(termsAckCsv([ack({ customerName: '%cmd' })]).includes("'%cmd"));
  assert.ok(termsAckCsv([ack({ customerName: ' =cmd' })]).includes("'=cmd"));
  assert.ok(testimonialConsentCsv([note({ words: '|cmd' })]).includes(`"'|cmd"`));
  assert.ok(testimonialConsentCsv([note({ words: '%cmd' })]).includes(`"'%cmd"`));
  assert.ok(testimonialConsentCsv([note({ words: ' =cmd' })]).includes(`"'=cmd"`));
});
test('fix 18: terms getter-throw record/customer/labels/filters/status never crash', () => {
  assert.equal(normalizeTermsAck(getter(ack(), 'method')), null);
  assert.ok(buildCustomerTermsRows([], [getter({ id: 'C1' }, 'name'), { id: 'C2', name: 'B' }], 'v2').length >= 1);
  assert.equal(typeof termsAckStatusHtml({ status: 'acknowledged', acknowledged: true, currentVersion: 'v2', record: { date: '2026-12-01', method: 'paper', recordedBy: 'X' } }, getter({}, 'version')), 'string');
  assert.ok(Array.isArray(filterTermsAcks([ack()], getter({}, 'version'))));
  assert.equal(typeof termsAckStatusHtml(getter({ status: 'acknowledged', acknowledged: true, currentVersion: 'v2' }, 'record')), 'string');
});
test('fix 19: consent getter/cyclic records never crash; agreed string never becomes consent', () => {
  assert.equal(normalizeTestimonialConsent(getter(note(), 'words')), null);
  assert.equal(normalizeTestimonialConsent(getter(note(), 'agreed')), null);
  const cyc = note(); cyc.self = cyc;
  assert.equal(upsertTestimonialConsent([note()], cyc).length, 1);
  assert.ok(Array.isArray(usableTestimonials([getter(note({ id: 'TC-9' }), 'customerId'), note()])));
  assert.equal(typeof testimonialConsentHtml(getter(note(), 'words')), 'string');
  // Safety pin: only boolean true is consent, never a guessed string.
  assert.equal(normalizeTestimonialConsent(note({ agreed: 'yes' })).agreed, false);
  assert.equal(normalizeTestimonialConsent(note({ agreed: 1 })).agreed, false);
});
test('fix 20: consent placeholder words cleared, consent itself kept', () => {
  const r = normalizeTestimonialConsent(note({ words: 'unknown.' }));
  const r2 = normalizeTestimonialConsent(note({ words: '(none)' }));
  assert.equal(r.words, ''); assert.equal(r2.words, '');
  assert.equal(r.agreed, true);
  assert.ok(!testimonialConsentText(r).includes('unknown'));
  assert.ok(!testimonialConsentHtml(r2).includes('(none)'));
});
