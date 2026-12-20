// Add Customer enquiry/guarantor/deposit re-audit JS batch pins
// (pattern-fake data only). 20 verified fixes across
// enquiry-log.js, occupancy-guarantor.js and deposit-register.js:
// fullwidth folding, date bounds, placeholder refusal,
// bidi/fullwidth identity, camel/zero-width spellings,
// getter-throw rows and integer-cents money formatting.
// No CSS, no i18n, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validEnquiryDate, normalizeEnquiry, normalizeEnquiryList,
  findEnquiry, pendingEnquiries, enquiryHtml,
} from '../enquiry-log.js';
import {
  validDepositDate, normalizeDeposit, normalizeDepositList,
  findDeposit, depositsFiltered, depositHtml, formatDepositAmount,
} from '../deposit-register.js';
import {
  sanitizeLandlordOrGuarantorName, sanitizeLandlordPhone,
  normalizeOccupancyFields, hasOccupancyRecord, tenantDepositRisk,
} from '../occupancy-guarantor.js';

const eq = {
  id: 'EQ-FAKE-1', customerId: 'CUST-FAKE-1', type: 'package_info',
  status: 'pending', date: '2026-01-05', question: 'Fake sawal',
};
const dep = {
  id: 'DEP-FAKE-1', customerId: 'CUST-FAKE-1', deviceType: 'onu',
  serial: 'SN-FAKE-1', amount: 3000, dateTaken: '2026-01-05', status: 'held',
};
const getterRow = (good) => {
  const row = { ...good };
  Object.defineProperty(row, 'id', { get() { throw new Error('fake getter'); } });
  return row;
};

test('1 enquiry date folds fullwidth digits', () => {
  assert.equal(validEnquiryDate('２０２６-０１-０５'), '2026-01-05');
});

test('2 enquiry date outside 2000-2099 is no date', () => {
  assert.equal(validEnquiryDate('1999-12-31'), null);
  assert.equal(validEnquiryDate('2100-01-01'), null);
  assert.equal(normalizeEnquiry({ ...eq, date: '1999-01-01' }).date, null);
});

test('3 enquiry placeholder id/customer/link refused, real fallback wins', () => {
  assert.equal(normalizeEnquiry({ ...eq, id: '-' }), null);
  assert.equal(normalizeEnquiry({ ...eq, customerId: 'N/A' }), null);
  assert.equal(normalizeEnquiry({ ...eq, status: 'referred_ticket', linkedId: '-' }), null);
  assert.equal(
    normalizeEnquiry({ ...eq, status: 'referred_ticket', linkedId: '-', ticketId: 'TKT-FAKE-9' }).linkedId,
    'TKT-FAKE-9',
  );
});

test('4 enquiry bidi/control/fullwidth identity is the same record', () => {
  const row = normalizeEnquiry({ ...eq, id: 'EQ\u202e-FAKE-1', customerId: 'CUST\u200b-FAKE-1' });
  assert.equal(row.id, 'EQ-FAKE-1');
  assert.equal(row.customerId, 'CUST-FAKE-1');
  const list = normalizeEnquiryList([eq, { ...eq, id: 'ＥＱ-FAKE-1', question: 'Doosra' }]);
  assert.equal(list.length, 1);
  assert.ok(findEnquiry(list, 'EQ\u202e-FAKE-1'));
});

test('5 enquiry type/status/draft camel and zero-width spellings canonical', () => {
  const row = normalizeEnquiry({
    ...eq, type: 'paymentHistory', status: 'referredTicket',
    linkedId: 'TKT-FAKE-1', replyDraft: 'balanceReply',
  });
  assert.equal(row.type, 'payment_history');
  assert.equal(row.status, 'referred_ticket');
  assert.equal(row.replyDraft, 'balance_reply');
  assert.equal(normalizeEnquiry({ ...eq, status: 'pen\u200bding' }).status, 'pending');
});

test('6 enquiry getter-throw row is refused, queue survives', () => {
  assert.equal(normalizeEnquiry(getterRow(eq)), null);
  assert.equal(normalizeEnquiryList([getterRow(eq), { ...eq, id: 'EQ-FAKE-2' }]).length, 1);
});

test('7 enquiry placeholder name/mohalla falls back and reads unassigned', () => {
  const row = normalizeEnquiry({ ...eq, customerName: 'N/A', mohalla: 'unknown' });
  assert.equal(row.customerName, '');
  assert.equal(row.mohalla, '');
  assert.equal(row.mohallaKey, null);
  assert.ok(enquiryHtml([row]).includes('CUST-FAKE-1'));
  assert.equal(pendingEnquiries([row], { mohalla: 'Unassigned' }).length, 1);
});

test('8 deposit date and amount fold fullwidth digits and comma', () => {
  assert.equal(validDepositDate('２０２６-０１-０５'), '2026-01-05');
  assert.equal(normalizeDeposit({ ...dep, amount: '３，０００' }).amountCents, 300000);
});

test('9 deposit date before 2000 is refused half-formed', () => {
  assert.equal(validDepositDate('1999-12-31'), null);
  assert.equal(normalizeDeposit({ ...dep, dateTaken: '1999-01-01' }), null);
});

test('10 deposit placeholder id/customer/serial refused', () => {
  assert.equal(normalizeDeposit({ ...dep, id: 'null' }), null);
  assert.equal(normalizeDeposit({ ...dep, customerId: '-' }), null);
  assert.equal(normalizeDeposit({ ...dep, serial: 'N/A' }), null);
});

test('11 deposit bidi/fullwidth identity and serial are the same record', () => {
  const row = normalizeDeposit({ ...dep, id: 'DEP\u202e-FAKE-1', serial: 'ＳＮ\u200b-FAKE-1' });
  assert.equal(row.id, 'DEP-FAKE-1');
  assert.equal(row.serial, 'SN-FAKE-1');
  const list = normalizeDepositList([dep, { ...dep, id: 'ＤＥＰ-FAKE-1', serial: 'SN-FAKE-2' }]);
  assert.equal(list.length, 1);
  assert.ok(findDeposit(list, 'DEP\u202e-FAKE-1'));
});

test('12 deposit other-device and zero-width status spellings canonical', () => {
  assert.equal(normalizeDeposit({ ...dep, deviceType: 'Other Device' }).deviceType, 'other');
  assert.equal(depositsFiltered([{ ...dep, deviceType: 'other' }], { deviceType: 'other_device' }).length, 1);
  assert.equal(normalizeDeposit({ ...dep, status: 'hel\u200bd' }).status, 'held');
});

test('13 deposit getter-throw row is refused, register survives', () => {
  assert.equal(normalizeDeposit(getterRow(dep)), null);
  assert.equal(normalizeDepositList([getterRow(dep), { ...dep, id: 'DEP-FAKE-2' }]).length, 1);
});

test('14 deposit placeholder link/reason refused, name/mohalla/connection cleaned', () => {
  assert.equal(normalizeDeposit({ ...dep, status: 'refunded', linkedId: '-' }), null);
  assert.equal(normalizeDeposit({ ...dep, status: 'applied', reason: 'unknown' }), null);
  const row = normalizeDeposit({ ...dep, customerName: 'unknown', mohalla: 'N/A', connectionId: '-' });
  assert.equal(row.customerName, '');
  assert.equal(row.mohalla, '');
  assert.equal(row.mohallaKey, null);
  assert.equal(row.connectionId, '');
  assert.ok(depositHtml([row]).includes('CUST-FAKE-1'));
});

test('15 deposit amount format needs safe integer cents', () => {
  assert.equal(formatDepositAmount(100.5), 'not recorded');
  assert.equal(formatDepositAmount('600000'), 'not recorded');
  assert.equal(formatDepositAmount(9007199254740993), 'not recorded');
  assert.equal(formatDepositAmount(600000), 'Rs. 6,000');
});

test('16 guarantor placeholder name/phone read as not recorded', () => {
  assert.equal(sanitizeLandlordOrGuarantorName('N/A'), '');
  assert.equal(sanitizeLandlordPhone('---'), '');
  assert.equal(hasOccupancyRecord({ landlordOrGuarantorName: 'unknown', landlordPhone: 'null' }), false);
});

test('17 guarantor phone folds fullwidth digits', () => {
  assert.equal(sanitizeLandlordPhone('０３００-１２３４５６７'), '0300-1234567');
});

test('18 guarantor getter-throw customer degrades, never crashes', () => {
  const customer = {};
  Object.defineProperty(customer, 'residenceType', { get() { throw new Error('fake'); } });
  Object.defineProperty(customer, 'landlordPhone', { get() { throw new Error('fake'); } });
  const fields = normalizeOccupancyFields(customer);
  assert.equal(fields.residenceType, '');
  assert.equal(fields.landlordPhone, '');
  assert.equal(tenantDepositRisk(customer), false);
});

test('19 tenant deposit in fullwidth digits clears the risk', () => {
  assert.equal(
    tenantDepositRisk({ residenceType: 'tenant', routerOwnership: 'isp-owned', securityDeposit: '３，０００' }),
    false,
  );
});

test('20 enquiry channel zero-width/fullwidth spellings canonical', () => {
  assert.equal(normalizeEnquiry({ ...eq, channel: 'Whats\u200bApp' }).channel, 'whatsapp');
  assert.equal(normalizeEnquiry({ ...eq, channel: 'ｐhone' }).channel, 'phone');
});
