// Add Customer intake JS batch: enquiry-log, occupancy-guarantor and
// deposit-register guards. Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validEnquiryDate, normalizeEnquiry, normalizeEnquiryList,
  pendingEnquiries, enquirySummaryText, enquiryCsv, enquiryHtml,
  enquiryMohallaKey,
} from '../enquiry-log.js';
import {
  validDepositDate, normalizeDeposit, depositsFiltered,
  depositSummaryText, depositCsv, depositHtml, formatDepositAmount,
  depositMohallaKey,
} from '../deposit-register.js';
import {
  sanitizeLandlordOrGuarantorName, sanitizeLandlordPhone,
  tenantDepositRisk,
} from '../occupancy-guarantor.js';

const eq = {
  id: 'EQ-FAKE-1', customerId: 'CUST-FAKE-1', type: 'package_info',
  status: 'pending', date: '2026-01-05', question: 'Fake sawal',
};
const dep = {
  id: 'DEP-FAKE-1', customerId: 'CUST-FAKE-1', deviceType: 'onu',
  serial: 'SN-FAKE-1', amount: 3000, dateTaken: '2026-01-05', status: 'held',
};

test('1 enquiry date folds Urdu digits', () => {
  assert.equal(validEnquiryDate('۲۰۲۶-۰۱-۰۵'), '2026-01-05');
});

test('2 enquiry date refuses trailing junk, keeps a real ISO datetime date part', () => {
  assert.equal(validEnquiryDate('2026-01-05junk'), null);
  assert.equal(validEnquiryDate('2026-01-05T25:00:00'), null);
  assert.equal(validEnquiryDate('2026-01-05T10:30:00'), '2026-01-05');
});

test('3 duplicate enquiry ids keep one record, last copy wins', () => {
  const rows = normalizeEnquiryList([eq, { ...eq, question: 'Doosra fake sawal' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].question, 'Doosra fake sawal');
});

test('4 empty-string fields fall through to their fallback fields', () => {
  const referred = normalizeEnquiry({ ...eq, status: 'referred_ticket', linkedId: '', ticketId: 'TKT-FAKE-9' });
  assert.equal(referred.linkedId, 'TKT-FAKE-9');
  assert.equal(normalizeEnquiry({ ...eq, replyDraft: '', draft: 'info_card' }).replyDraft, 'info_card');
  assert.equal(normalizeEnquiry({ ...eq, question: '', note: 'Fake note' }).question, 'Fake note');
  assert.equal(normalizeEnquiry({ ...eq, date: '', dateAsked: '2026-02-03' }).date, '2026-02-03');
});

test('5 boolean/array enquiry identity is junk, never a forged id', () => {
  assert.equal(normalizeEnquiry({ ...eq, id: true }), null);
  assert.equal(normalizeEnquiry({ ...eq, id: ['EQ-FAKE-1'] }), null);
  assert.equal(normalizeEnquiry({ ...eq, customerId: false }), null);
});

test('6 enquiry CSV neutralises formulas and quotes CR cells', () => {
  assert.ok(enquiryCsv([{ ...eq, question: '=2+2' }]).includes("'=2+2"));
  assert.ok(enquiryCsv([{ ...eq, question: 'a\rb' }]).includes('"a\rb"'));
});

test('7 enquiry HTML escapes single quotes', () => {
  const html = enquiryHtml([{ ...eq, customerName: "Fake O'Brien" }]);
  assert.ok(html.includes('O&#39;Brien'));
  assert.ok(!html.includes("O'Brien"));
});

test('8 forged enquiry summary counts read as zero, never undefined/NaN', () => {
  const text = enquirySummaryText({ total: 'x', pending: undefined, answered: -2, referred: NaN });
  assert.equal(text, '0 enquiries recorded · 0 pending · 0 answered · 0 referred to a ticket, case, or request queue.');
});

test('9 pending queue survives null filters; bare Mohalla is no mohalla', () => {
  assert.equal(pendingEnquiries([eq], null).length, 1);
  assert.equal(enquiryMohallaKey('Mohalla'), null);
});

test('10 deposit amount and date fold Urdu digits', () => {
  assert.equal(normalizeDeposit({ ...dep, amount: '۳۰۰۰' }).amountCents, 300000);
  assert.equal(validDepositDate('۲۰۲۶-۰۱-۰۵'), '2026-01-05');
});

test('11 deposit amount is a plain decimal: commas read, hex/scientific/array refused', () => {
  assert.equal(normalizeDeposit({ ...dep, amount: '3,000' }).amountCents, 300000);
  assert.equal(normalizeDeposit({ ...dep, amount: '0x10' }), null);
  assert.equal(normalizeDeposit({ ...dep, amount: '1e9' }), null);
  assert.equal(normalizeDeposit({ ...dep, amount: [3000] }), null);
});

test('12 unsafe-integer cents refused; negative amount never formats as money', () => {
  assert.equal(normalizeDeposit({ ...dep, amountCents: '9007199254740993' }), null);
  assert.equal(formatDepositAmount(-5000), 'not recorded');
});

test('13 deposit device/status and filters ignore case and spacing', () => {
  const row = normalizeDeposit({ ...dep, deviceType: 'ONU', status: 'Held' });
  assert.equal(row.deviceType, 'onu');
  assert.equal(row.status, 'held');
  assert.equal(depositsFiltered([dep], { status: 'Held', deviceType: 'ONU' }).length, 1);
});

test('14 boolean/array deposit identity and serial are junk', () => {
  assert.equal(normalizeDeposit({ ...dep, serial: true }), null);
  assert.equal(normalizeDeposit({ ...dep, id: ['DEP-FAKE-1'] }), null);
});

test('15 deposit CSV neutralises formulas; HTML escapes single quotes', () => {
  assert.ok(depositCsv([{ ...dep, customerName: '=cmd' }]).includes("'=cmd"));
  assert.ok(depositHtml([{ ...dep, customerName: "Fake O'Brien" }]).includes('O&#39;Brien'));
});

test('16 forged deposit summary and null filters never crash or print undefined', () => {
  assert.equal(
    depositSummaryText({ total: undefined, held: 'x', refunded: -1, applied: NaN }),
    '0 deposits recorded — 0 held (not recorded), 0 refunded, 0 applied.',
  );
  assert.equal(depositsFiltered([dep], null).length, 1);
  assert.equal(depositMohallaKey('Mohalla'), null);
});

test('17 refunded deposit reads payment/concession fallback ids', () => {
  const row = normalizeDeposit({ ...dep, status: 'refunded', linkedId: '', paymentId: 'PAY-FAKE-1' });
  assert.equal(row.linkedId, 'PAY-FAKE-1');
});

test('18 enquiry channel whats-app reads as whatsapp', () => {
  assert.equal(normalizeEnquiry({ ...eq, channel: 'whats-app' }).channel, 'whatsapp');
  assert.equal(normalizeEnquiry({ ...eq, channel: 'Whats App' }).channel, 'whatsapp');
});

test('19 guarantor name strips control/bidi spoofing; phone folds Urdu digits', () => {
  assert.equal(sanitizeLandlordOrGuarantorName('Fake\u202EName\tX\u0007Y'), 'FakeName XY');
  assert.equal(sanitizeLandlordPhone('۰۳۰۰۱۲۳۴۵۶۷'), '03001234567');
  const capped = sanitizeLandlordOrGuarantorName(`${'A'.repeat(99)}😀B`);
  assert.equal(Array.from(capped).length, 100);
});

test('20 tenant deposit risk reads Urdu/comma deposits, ignores boolean/array junk', () => {
  const tenant = { residenceType: 'tenant', routerOwnership: 'isp-owned' };
  assert.equal(tenantDepositRisk({ ...tenant, securityDeposit: '۳۰۰۰' }), false);
  assert.equal(tenantDepositRisk({ ...tenant, securityDeposit: '3,000' }), false);
  assert.equal(tenantDepositRisk({ ...tenant, securityDeposit: true }), true);
  assert.equal(tenantDepositRisk({ ...tenant, securityDeposit: [3000] }), true);
});
