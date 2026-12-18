// Add Customer household/terms/consent JS batch — 20 verified fixes.
// Pattern-fake data only; no real customer data anywhere in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHouseholdLink, recordHouseholdLink, householdLinkCandidates,
  householdLinkRows, householdLinkOptionsHtml,
} from '../household-link.js';
import {
  normalizeTermsAck, normalizeTermsAckList, findTermsAck, upsertTermsAck, removeTermsAck,
  buildCustomerTermsRows, filterTermsAcks, termsAckCsv, termsAckStatusHtml,
} from '../terms-ack.js';
import {
  normalizeTestimonialConsent, normalizeTestimonialConsentList,
  findTestimonialConsent, removeTestimonialConsent,
  withdrawTestimonialConsent, upsertTestimonialConsent,
  testimonialConsentCsv, testimonialConsentHtml, testimonialConsentSummaryText,
} from '../testimonial-consent.js';

const link = (o = {}) => ({ id: 'HHL-FAKE-1', customerA: 'CUST-FAKE-1', customerB: 'CUST-FAKE-2', relationship: 'father and son', dateNoted: '2026-12-01', ...o });
const ack = (o = {}) => ({ id: 'ACK-FAKE-1', customer: 'CUST-FAKE-1', customerName: 'Fake One', termsVersion: 'v2', date: '2026-12-01', method: 'in-person', recordedBy: 'Fake Clerk', ...o });
const note = (o = {}) => ({ id: 'TC-FAKE-1', customerId: 'CUST-FAKE-1', agreed: true, form: 'name', agreementDate: '2026-12-01', words: 'Fake words', ...o });

test('fix 1: household Urdu/Arabic-digit date folds to ASCII', () => {
  assert.equal(normalizeHouseholdLink(link({ dateNoted: '۲۰۲۶-۱۲-۰۱' })).dateNoted, '2026-12-01');
  assert.equal(normalizeHouseholdLink(link({ dateNoted: '٢٠٢٦-١٢-٠١' })).dateNoted, '2026-12-01');
});
test('fix 2: household record refuses a duplicate link id on a new pair', () => {
  assert.equal(recordHouseholdLink([link()], link({ customerB: 'CUST-FAKE-3' })).length, 1);
  assert.equal(recordHouseholdLink([link()], link({ id: 'hhl-fake-1', customerB: 'CUST-FAKE-3' })).length, 1);
});
test('fix 3: household candidates dedupe a case-variant duplicate id', () => {
  const out = householdLinkCandidates([
    { id: 'CUST-FAKE-2', name: 'Fake Two' }, { id: 'cust-fake-2', name: 'Fake Again' },
  ], 'CUST-FAKE-1');
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'Fake Two');
});
test('fix 4: household candidate numeric name/mohalla fall back to customerName/area', () => {
  const out = householdLinkCandidates([
    { id: 'CUST-FAKE-2', name: 123, customerName: 'Fake Two', mohalla: 456, area: 'Fake Area' },
  ], 'CUST-FAKE-1');
  assert.deepEqual(out, [{ id: 'CUST-FAKE-2', name: 'Fake Two', mohalla: 'Fake Area' }]);
});
test('fix 5: household options skip malformed/duplicate candidates, mohalla defaults', () => {
  const html = householdLinkOptionsHtml([null, 'x', { id: 'CUST-FAKE-2', name: 'Fake Two' }, { id: 'cust-fake-2', name: 'Dup' }]);
  assert.ok(html.includes('Fake Two — Unassigned'));
  assert.ok(!html.includes('undefined'));
  assert.equal((html.match(/<option value="CUST/g) || []).length, 1);
});
test('fix 6: household zero-width mark cannot forge a self-link or second id', () => {
  assert.equal(normalizeHouseholdLink(link({ customerB: 'CUST-FAKE-​1' })), null);
  assert.equal(normalizeHouseholdLink(link({ id: 'HHL-​FAKE-1' })).id, 'HHL-FAKE-1');
});
test('fix 7: household rows keep the first duplicate customer record', () => {
  const rows = householdLinkRows([link()], 'CUST-FAKE-1', [
    { id: 'CUST-FAKE-2', name: 'First Fake' }, { id: 'cust-fake-2', name: 'Second Fake' },
  ]);
  assert.equal(rows[0].otherName, 'First Fake');
});
test('fix 8: household archived only when truly archived, not the string false', () => {
  assert.equal(householdLinkCandidates([{ id: 'CUST-FAKE-2', name: 'Fake Two', archived: 'false' }], 'CUST-FAKE-1').length, 1);
  assert.equal(householdLinkCandidates([{ id: 'CUST-FAKE-2', name: 'Fake Two', archived: 'true' }], 'CUST-FAKE-1').length, 0);
});
test('fix 9: household relationship cap never splits a surrogate pair', () => {
  const rel = normalizeHouseholdLink(link({ relationship: 'x'.repeat(79) + '😀y' })).relationship;
  assert.equal([...rel].length, 80);
  assert.ok(rel.endsWith('😀'));
});
test('fix 10: terms Urdu-digit and whitespace-padded date normalize', () => {
  assert.equal(normalizeTermsAck(ack({ date: '۲۰۲۶-۱۲-۰۱' })).date, '2026-12-01');
  assert.equal(normalizeTermsAck(ack({ date: ' 2026-12-01 ' })).date, '2026-12-01');
});
test('fix 11: terms customer/version match case- and Urdu-digit-folded', () => {
  assert.equal(normalizeTermsAckList([ack(), ack({ id: 'ACK-FAKE-2', customer: 'cust-fake-1' })]).length, 1);
  assert.ok(findTermsAck([ack()], 'cust-fake-1', 'V۲'));
});
test('fix 12: terms upsert/remove fold id case and zero-width marks', () => {
  const out = upsertTermsAck([ack()], ack({ id: 'ack-fake-1', customer: 'CUST-FAKE-2', termsVersion: 'v3' }));
  assert.equal(out.length, 1);
  assert.equal(out[0].customer, 'CUST-FAKE-2');
  assert.equal(removeTermsAck([ack()], 'ACK-​FAKE-1').length, 0);
});
test('fix 13: terms method case/underscore/space variants normalize', () => {
  assert.equal(normalizeTermsAck(ack({ method: 'In_Person' })).method, 'in-person');
  assert.equal(normalizeTermsAck(ack({ method: 'by message' })).method, 'message');
  assert.equal(normalizeTermsAck(ack({ method: 'ON PAPER' })).method, 'paper');
  assert.equal(normalizeTermsAck(ack({ method: 'carrier-pigeon' })), null);
});
test('fix 14: terms rows skip archived and duplicate customers, numeric name falls back', () => {
  const rows = buildCustomerTermsRows([ack()], [
    { id: 'CUST-FAKE-9', name: 'Gone Fake', archived: true },
    { id: 'CUST-FAKE-1', name: 123, customerName: 'Fake One' },
    { id: 'cust-fake-1', name: 'Dup Fake' },
  ], 'v2');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customerName, 'Fake One');
  assert.equal(rows[0].acknowledged, true);
});
test('fix 15: terms filter tolerates null filters and folds case/method', () => {
  assert.equal(filterTermsAcks([ack()], null).length, 1);
  assert.equal(filterTermsAcks([ack()], { customer: 'cust-fake-1', method: 'In Person', version: 'V2' }).length, 1);
  assert.equal(filterTermsAcks([ack()], { method: 'bogus' }).length, 0);
});
test('fix 16: terms CSV guards spreadsheet formulas and quotes carriage returns', () => {
  const csv = termsAckCsv([ack({ customerName: '=2+2', recordedBy: 'Fake\rClerk' })]);
  assert.ok(csv.includes("'=2+2"));
  assert.ok(csv.includes('"Fake\rClerk"'));
});
test('fix 17: terms status html escapes caller labels', () => {
  const html = termsAckStatusHtml(
    { status: 'not-yet-acknowledged', acknowledged: false, currentVersion: 'v2', record: null },
    { notAcknowledged: '<script>fake</script>', neverAssumed: '<i>fake</i>' },
  );
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
test('fix 18: consent list dedupes duplicate id and duplicate customer, first wins', () => {
  const out = normalizeTestimonialConsentList([
    note(), note({ customerId: 'CUST-FAKE-2' }), note({ id: 'TC-FAKE-2', customerId: 'cust-fake-1' }),
  ]);
  assert.equal(out.length, 1);
  assert.equal(testimonialConsentSummaryText([note(), note()]), '1 consent notes, 1 usable, 0 not usable');
});
test('fix 19: consent Urdu-digit agreement date folds; CSV formula guarded; quote escaped', () => {
  assert.equal(normalizeTestimonialConsent(note({ agreementDate: '۲۰۲۶-۱۲-۰۱' })).agreementDate, '2026-12-01');
  assert.ok(testimonialConsentCsv([note({ words: '=2+2' })]).includes('"\'=2+2"'));
  assert.ok(testimonialConsentHtml(note({ words: "it's fake" })).includes('it&#39;s'));
});
test('fix 20: consent id lookups fold case and zero-width marks', () => {
  assert.ok(findTestimonialConsent([note()], 'tc-fake-1'));
  assert.equal(removeTestimonialConsent([note()], 'TC-​FAKE-1').length, 0);
  assert.equal(withdrawTestimonialConsent([note()], 'tc-fake-1')[0].agreed, false);
  assert.equal(upsertTestimonialConsent([note()], note({ id: 'TC-FAKE-2', customerId: 'CUST-FAKE-​1' })).length, 1);
});
