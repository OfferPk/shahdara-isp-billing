// Add Customer enquiry/guarantor/deposit re-audit 2 JS batch pins
// (pattern-fake data only). 20 verified fixes across
// enquiry-log.js, occupancy-guarantor.js and deposit-register.js:
// punctuated placeholders, tatweel/soft-hyphen, canonical ids,
// slash/dot entry dates (strict validators stay ISO), punctuated
// keys, mohalla punctuation, CSV pipe/percent formula, getter
// guards, timezone-offset bound, amount shapes and channel
// aliases. Stored id spelling, schema and counters untouched.
// No CSS, no i18n, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validEnquiryDate, normalizeEnquiry, normalizeEnquiryList, findEnquiry,
  removeEnquiry, upsertEnquiry, markEnquiryAnswered, referEnquiry,
  reopenEnquiry, pendingEnquiries, enquiryMohallaKey, enquiryCsv,
  enquirySummaryText,
} from '../enquiry-log.js';
import {
  validDepositDate, normalizeDeposit, normalizeDepositList, findDeposit,
  removeDeposit, upsertDeposit, markDepositRefunded, markDepositApplied,
  reopenDeposit, depositsFiltered, depositMohallaKey, depositCsv,
  depositSummaryText,
} from '../deposit-register.js';
import {
  sanitizeLandlordOrGuarantorName, sanitizeLandlordPhone,
  hasOccupancyRecord, tenantDepositRisk,
} from '../occupancy-guarantor.js';

const eq = (o = {}) => ({
  id: 'EQ-FAKE-1', customerId: 'CUST-FAKE-1', customerName: 'Pattern Fake',
  type: 'package_info', status: 'pending', date: '2026-01-05',
  channel: 'whatsapp', question: 'Fake sawal', mohalla: 'Bani', ...o,
});
const dep = (o = {}) => ({
  id: 'DEP-FAKE-1', customerId: 'CUST-FAKE-1', customerName: 'Pattern Fake',
  deviceType: 'onu', serial: 'SN-FAKE-1', amount: 3000,
  dateTaken: '2026-01-05', status: 'held', mohalla: 'Bani', ...o,
});
const getter = (obj, prop) => {
  Object.defineProperty(obj, prop, { get() { throw new Error('fake getter'); } });
  return obj;
};

test('1 enquiry punctuated placeholder refused, real fallback wins', () => {
  assert.equal(normalizeEnquiry(eq({ id: '(none)' })), null);
  assert.equal(normalizeEnquiry(eq({ customerId: 'unknown!' })), null);
  assert.equal(normalizeEnquiry(eq({ status: 'referred_ticket', linkedId: 'tbd:' })), null);
  const row = normalizeEnquiry(eq({ customerName: '(unknown)', mohalla: 'tbd:' }));
  assert.equal(row.customerName, '');
  assert.equal(row.mohalla, '');
  assert.equal(
    normalizeEnquiry(eq({ status: 'referred_ticket', linkedId: '(none)', ticketId: 'TKT-FAKE-9' })).linkedId,
    'TKT-FAKE-9',
  );
});

test('2 tatweel/soft-hyphen stripped in all three modules', () => {
  assert.equal(normalizeEnquiry(eq({ customerName: 'Pattern\u0640 Fake' })).customerName, 'Pattern Fake');
  assert.equal(normalizeEnquiry(eq({ id: 'EQ\u00ad-FAKE-1' })).id, 'EQ-FAKE-1');
  assert.equal(normalizeDeposit(dep({ customerName: 'Pattern\u00ad Fake' })).customerName, 'Pattern Fake');
  assert.equal(normalizeDeposit(dep({ serial: 'SN\u0640-FAKE-1' })).serial, 'SN-FAKE-1');
  assert.equal(sanitizeLandlordOrGuarantorName('Pattern\u0640 Fake'), 'Pattern Fake');
  assert.equal(sanitizeLandlordPhone('0300\u00ad-1234567'), '0300-1234567');
});

test('3 enquiry canonical id is one record across spellings', () => {
  assert.equal(normalizeEnquiryList([eq({ id: 'EQ-01' }), eq({ id: 'eq 01', question: 'Doosra' })]).length, 1);
  assert.equal(normalizeEnquiryList([eq({ id: 'EQ-001' }), eq({ id: 'eq_1', question: 'Doosra' })]).length, 1);
  assert.ok(findEnquiry([eq({ id: 'EQ-01' })], 'eq 01'));
  assert.equal(removeEnquiry([eq({ id: 'EQ-01' })], 'EQ_01').length, 0);
  assert.equal(upsertEnquiry([eq({ id: 'EQ-01' })], eq({ id: 'eq 01', question: 'Naya' })).length, 1);
  assert.equal(markEnquiryAnswered([eq({ id: 'EQ-01' })], 'eq 01', 'none')[0].status, 'answered');
  assert.equal(referEnquiry([eq({ id: 'EQ-01' })], 'eq_01', 'referred_ticket', 'TKT-1')[0].status, 'referred_ticket');
  assert.equal(reopenEnquiry([eq({ id: 'EQ-01', status: 'answered' })], 'eq 01')[0].status, 'pending');
});

test('4 enquiry slash/dot entry date folds, strict validator stays ISO', () => {
  assert.equal(normalizeEnquiry(eq({ date: '2026/01/05' })).date, '2026-01-05');
  assert.equal(normalizeEnquiry(eq({ date: '2026.01.05' })).date, '2026-01-05');
  assert.equal(validEnquiryDate('2026/01/05'), null);
  assert.equal(normalizeEnquiry(eq({ date: '2026/02/30' })).date, null);
});

test('5 enquiry type/status/draft/channel punctuated spellings canonical', () => {
  const row = normalizeEnquiry(eq({
    type: 'package_info.', status: '(pending)',
    replyDraft: 'balance_reply!', channel: 'whatsapp:',
  }));
  assert.equal(row.type, 'package_info');
  assert.equal(row.status, 'pending');
  assert.equal(row.replyDraft, 'balance_reply');
  assert.equal(row.channel, 'whatsapp');
});

test('6 enquiry question hygiene and placeholder question cleared', () => {
  assert.equal(normalizeEnquiry(eq({ question: 'unknown.' })).question, '');
  assert.equal(normalizeEnquiry(eq({ question: '(none)' })).question, '');
  assert.equal(normalizeEnquiry(eq({ question: 'Fake\u202e sawal\u200b hai' })).question, 'Fake sawal hai');
  assert.equal(normalizeEnquiry(eq({ question: 'unknown!', note: 'Asal sawal' })).question, 'Asal sawal');
});

test('7 mohalla punctuated alias matches in enquiry and deposit', () => {
  assert.equal(enquiryMohallaKey('Mohalla: Bani'), 'BANII');
  assert.equal(enquiryMohallaKey('(kishti)'), 'KISHTII');
  assert.equal(pendingEnquiries([eq()], { mohalla: 'bani.' }).length, 1);
  assert.equal(depositMohallaKey('Mohalla: Bani'), 'BANII');
  assert.equal(depositMohallaKey('chamyaa!'), 'CHAMYAAA');
  assert.equal(depositsFiltered([dep()], { mohalla: '(bani)' }).length, 1);
});

test('8 CSV pipe/percent formula guard in enquiry and deposit', () => {
  assert.ok(enquiryCsv([eq({ question: '|cmd' })]).includes("'|cmd"));
  assert.ok(enquiryCsv([eq({ question: '%cmd' })]).includes("'%cmd"));
  assert.ok(depositCsv([dep({ customerName: '|cmd' })]).includes("'|cmd"));
  assert.ok(depositCsv([dep({ customerName: '%cmd' })]).includes("'%cmd"));
});

test('9 enquiry getter-throw filters and summary degrade, never crash', () => {
  assert.equal(pendingEnquiries([eq()], getter({}, 'type')).length, 1);
  assert.equal(pendingEnquiries([eq()], getter({}, 'mohalla')).length, 1);
  assert.equal(typeof enquirySummaryText(getter({ pending: 1 }, 'total')), 'string');
});

test('10 timezone offset beyond real range refused in both dates', () => {
  assert.equal(validEnquiryDate('2026-01-05T10:00+99:99'), null);
  assert.equal(validEnquiryDate('2026-01-05T10:00+05:00'), '2026-01-05');
  assert.equal(validDepositDate('2026-01-05T10:00-99:00'), null);
  assert.equal(validDepositDate('2026-01-05T10:00+05:00'), '2026-01-05');
});

test('11 deposit punctuated placeholder refused everywhere', () => {
  assert.equal(normalizeDeposit(dep({ id: '(none)' })), null);
  assert.equal(normalizeDeposit(dep({ customerId: 'unknown!' })), null);
  assert.equal(normalizeDeposit(dep({ serial: 'tbd:' })), null);
  assert.equal(normalizeDeposit(dep({ status: 'refunded', linkedId: '(none)' })), null);
  assert.equal(normalizeDeposit(dep({ status: 'applied', reason: 'unknown!' })), null);
  const row = normalizeDeposit(dep({ customerName: '(unknown)', mohalla: 'tbd:', connectionId: '(none)' }));
  assert.equal(row.customerName, '');
  assert.equal(row.connectionId, '');
});

test('12 deposit canonical id is one held-money record across spellings', () => {
  assert.equal(normalizeDepositList([dep({ id: 'DEP-01' }), dep({ id: 'dep 01', serial: 'SN-2' })]).length, 1);
  assert.equal(normalizeDepositList([dep({ id: 'DEP-001' }), dep({ id: 'dep_1', serial: 'SN-2' })]).length, 1);
  assert.ok(findDeposit([dep({ id: 'DEP-01' })], 'dep 01'));
  assert.equal(removeDeposit([dep({ id: 'DEP-01' })], 'DEP_01').length, 0);
  assert.equal(upsertDeposit([dep({ id: 'DEP-01' })], dep({ id: 'dep 01', serial: 'SN-9' })).length, 1);
  assert.equal(markDepositRefunded([dep({ id: 'DEP-01' })], 'dep 01', 'PAY-1')[0].status, 'refunded');
  assert.equal(markDepositApplied([dep({ id: 'DEP-01' })], 'dep_01', 'bill mein laga')[0].status, 'applied');
  assert.equal(reopenDeposit([dep({ id: 'DEP-01', status: 'refunded', linkedId: 'PAY-1' })], 'dep 01')[0].status, 'held');
});

test('13 deposit slash/dot entry date folds, strict validator stays ISO', () => {
  assert.equal(normalizeDeposit(dep({ dateTaken: '2026/01/05' })).dateTaken, '2026-01-05');
  assert.equal(normalizeDeposit(dep({ dateTaken: '2026.01.05' })).dateTaken, '2026-01-05');
  assert.equal(validDepositDate('2026/01/05'), null);
  assert.equal(normalizeDeposit(dep({ dateTaken: '2026/02/30' })), null);
});

test('14 deposit device/status punctuated spellings canonical', () => {
  const row = normalizeDeposit(dep({ deviceType: 'onu.', status: '(held)' }));
  assert.equal(row.deviceType, 'onu');
  assert.equal(row.status, 'held');
  assert.equal(depositsFiltered([dep()], { status: 'held.', deviceType: '(onu)' }).length, 1);
});

test('15 deposit amount typed shapes read as the same figure', () => {
  assert.equal(normalizeDeposit(dep({ amount: 'Rs. 3,000' })).amountCents, 300000);
  assert.equal(normalizeDeposit(dep({ amount: '3000/-' })).amountCents, 300000);
  assert.equal(normalizeDeposit(dep({ amount: '+3000' })).amountCents, 300000);
  assert.equal(normalizeDeposit(dep({ amount: '3000.' })).amountCents, 300000);
  assert.equal(normalizeDeposit(dep({ amount: 'Rs 3,000.50' })).amountCents, 300050);
});

test('16 deposit getter-throw filters and summary degrade, never crash', () => {
  assert.equal(depositsFiltered([dep()], getter({}, 'status')).length, 1);
  assert.equal(depositsFiltered([dep()], getter({}, 'mohalla')).length, 1);
  assert.equal(typeof depositSummaryText(getter({ held: 1 }, 'total')), 'string');
});

test('17 guarantor punctuated placeholder reads as not recorded', () => {
  assert.equal(sanitizeLandlordOrGuarantorName('(unknown)'), '');
  assert.equal(sanitizeLandlordOrGuarantorName('tbd:'), '');
  assert.equal(sanitizeLandlordPhone('(none)'), '');
  assert.equal(hasOccupancyRecord({ landlordOrGuarantorName: 'unknown!', landlordPhone: '(null)' }), false);
});

test('18 guarantor phone fullwidth punctuation folds to ASCII', () => {
  assert.equal(sanitizeLandlordPhone('０３００－１２３４５６７'), '0300-1234567');
  assert.equal(sanitizeLandlordPhone('＋９２（３００）１２３４５６７'), '+92(300)1234567');
});

test('19 tenant recorded deposit typed shapes clear the risk', () => {
  const base = { residenceType: 'tenant', routerOwnership: 'isp-owned' };
  assert.equal(tenantDepositRisk({ ...base, securityDeposit: 'Rs. 3,000' }), false);
  assert.equal(tenantDepositRisk({ ...base, securityDeposit: '3000/-' }), false);
  assert.equal(tenantDepositRisk({ ...base, securityDeposit: '+3000' }), false);
  assert.equal(tenantDepositRisk({ ...base, securityDeposit: '3000.' }), false);
  assert.equal(tenantDepositRisk({ ...base, securityDeposit: 'Rs. 0' }), true);
});

test('20 enquiry channel aliases canonical', () => {
  assert.equal(normalizeEnquiry(eq({ channel: 'wa' })).channel, 'whatsapp');
  assert.equal(normalizeEnquiry(eq({ channel: 'call' })).channel, 'phone');
  assert.equal(normalizeEnquiry(eq({ channel: 'mobile' })).channel, 'phone');
  assert.equal(normalizeEnquiry(eq({ channel: 'telephone' })).channel, 'phone');
});
