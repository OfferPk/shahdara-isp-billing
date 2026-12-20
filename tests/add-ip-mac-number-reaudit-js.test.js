// Add Customer IP/MAC/number-change re-audit JS batch — 20 verified fixes.
// Pattern-fake data only: synthetic IPs, MACs and ascending-digit numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidIpv4, ipv4HintState } from '../ipv4-validation.js';
import { isFullMacAddress, isRandomizedMac, macOuiPrefix, macOuiVendor, normalizeMacHex } from '../mac-oui-lookup.js';
import {
  annotateNumberChangeEntry, currentNumberForCustomer, isStrictNumberChangeDate,
  normalizeNumberChangeEntry, normalizeNumberChangeList, numberChangeDigits,
  numberChangeLogSectionHtml, numberChangesForCustomer, numberForCustomerOnDate,
  recordNumberChangeEntry,
} from '../number-change-log.js';

const base = {
  id: 'NCL-1', customerId: 'CUST-1', oldNumber: '03012345678',
  newNumber: '03019876543', changeDate: '2026-11-06', recordedBy: 'Saad', annotations: [],
};

test('1 ip fullwidth digits fold', () => {
  assert.equal(isValidIpv4('１９２．１６８．１．１'), true);
  assert.equal(ipv4HintState('１９２．１６８').tip, true);
});

test('2 ip tatweel and isolate marks drop', () => {
  assert.equal(isValidIpv4('192\u0640.168\u2066.1.1'), true);
});

test('3 ip placeholder variants read empty', () => {
  for (const value of ['not_set', 'N.A.', '\u2014', 'ｎｏｔ ｓｅｔ', 'notset', 'pending']) {
    assert.equal(ipv4HintState(value).empty, true, value);
    assert.equal(isValidIpv4(value), false, value);
  }
});

test('4 ip spaces around dots fold', () => {
  assert.equal(isValidIpv4('192 . 168 . 1 . 1'), true);
  assert.equal(isValidIpv4('192\u00A0.\u00A0168.1.1'), true);
});

test('5 mac fullwidth hex folds', () => {
  assert.equal(macOuiVendor('Ｃ８：３Ａ：３５：１１：２２：３３'), 'Tenda');
});

test('6 mac tatweel and isolate marks drop', () => {
  assert.equal(macOuiVendor('C8\u0640:3A\u2066:35:11:22:33'), 'Tenda');
});

test('7 mac separator variants fold', () => {
  assert.equal(macOuiVendor('C8\u20143A\u201435\u201411\u201422\u201433'), 'Tenda');
  assert.equal(macOuiVendor('C8\u22123A\u221235\u221211\u221222\u221233'), 'Tenda');
  assert.equal(macOuiVendor('C83A\u20243511\u20242233'), 'Tenda');
});

test('8 mac whitespace separators fold', () => {
  assert.equal(macOuiVendor('C8\u00A03A\u00A035\u00A011\u00A022\u00A033'), 'Tenda');
  assert.equal(macOuiVendor('C8  3A\t35  11\t22  33'), 'Tenda');
});

test('9 mac zero and broadcast are not a full address', () => {
  assert.equal(isFullMacAddress('00:00:00:00:00:00'), false);
  assert.equal(isFullMacAddress('FF:FF:FF:FF:FF:FF'), false);
  assert.equal(macOuiPrefix('00:00:00:00:00:00'), null);
  assert.equal(isFullMacAddress('C8:3A:35:11:22:33'), true);
});

test('10 mac absurd length is refused', () => {
  assert.equal(normalizeMacHex('C83A351122334'), null);
  assert.equal(normalizeMacHex('C8:3A:35:11:22:33:44'), null);
  assert.equal(isRandomizedMac('02:11:22:33:44:55:66'), false);
});

test('11 number-change throwing getters are safe', () => {
  const evil = { ...base };
  Object.defineProperty(evil, 'annotations', { get() { throw new Error('boom'); } });
  const kept = normalizeNumberChangeEntry(evil);
  assert.ok(kept);
  assert.equal(kept.annotations.length, 0);
  const bad = {};
  Object.defineProperty(bad, 'id', { get() { throw new Error('boom'); } });
  assert.equal(normalizeNumberChangeEntry(bad), null);
  assert.equal(normalizeNumberChangeList([bad, base]).length, 1);
  const cust = {};
  Object.defineProperty(cust, 'id', { get() { throw new Error('boom'); } });
  assert.equal(typeof numberChangeLogSectionHtml(cust, [base]), 'string');
});

test('12 number-change fullwidth digits and date fold', () => {
  assert.equal(numberChangeDigits('０３０１２３４５６７８'), '3012345678');
  assert.equal(isStrictNumberChangeDate('２０２６－１１－０６'), true);
  assert.equal(normalizeNumberChangeEntry({ ...base, newNumber: '０３０１２３４５６７８' }), null);
  assert.equal(numberForCustomerOnDate([base], 'CUST-1', '２０２６-１１-０６'), base.newNumber);
});

test('13 number-change 0092 writing is canonical', () => {
  assert.equal(numberChangeDigits('00923012345678'), '3012345678');
  assert.equal(normalizeNumberChangeEntry({ ...base, oldNumber: '00923012345678', newNumber: '03012345678' }), null);
});

test('14 number-change placeholder variants are refused', () => {
  for (const value of ['not_set', 'N.A.', '\u2014', 'ｎｏｔ ｓｅｔ', 'not\u0640set']) {
    assert.equal(normalizeNumberChangeEntry({ ...base, oldNumber: value }), null, value);
    assert.equal(normalizeNumberChangeEntry({ ...base, recordedBy: value }).recordedBy, '', value);
  }
});

test('15 number-change absurd years are refused', () => {
  for (const value of ['0000-01-01', '1899-12-31', '9999-12-31', '2101-01-01']) {
    assert.equal(isStrictNumberChangeDate(value), false, value);
  }
  assert.equal(normalizeNumberChangeEntry({ ...base, changeDate: '9999-12-31' }), null);
  assert.equal(isStrictNumberChangeDate('2026-11-06'), true);
});

test('16 number-change canonical duplicate record is refused', () => {
  // Double-submit of the same change under a fresh id / customer
  // writing / +92 writing never appends a second entry. A stored
  // list is still counted as recorded (plan358 summary pin).
  assert.equal(recordNumberChangeEntry([base], {
    ...base, id: 'NCL-2', customerId: 'cust 1', newNumber: '+92 301 987 6543',
  }).length, 1);
  assert.equal(recordNumberChangeEntry([base], { ...base, id: 'NCL-9' }).length, 1);
  assert.equal(normalizeNumberChangeList([base, { ...base, id: 'NCL-2' }]).length, 2);
});

test('17 number-change canonical id and customer lookup', () => {
  assert.equal(numberChangesForCustomer([{ ...base, customerId: 'CUST-001' }], 'cust 001').length, 1);
  assert.equal(numberChangesForCustomer([base], 'ＣＵＳＴ-１').length, 1);
  assert.equal(annotateNumberChangeEntry([base], 'ncl 1', 'Confirmed', '2026-11-07')[0].annotations.length, 1);
});

test('18 number-change same-day natural id is current', () => {
  assert.equal(currentNumberForCustomer([
    { ...base, id: 'NCL-2', newNumber: '03011111111' },
    { ...base, id: 'NCL-3', oldNumber: '03011111111', newNumber: '03012222222' },
  ], 'CUST-1'), '03012222222');
  assert.equal(currentNumberForCustomer([
    { ...base, id: 'NCL-9', newNumber: '03011111111' },
    { ...base, id: 'NCL-10', oldNumber: '03011111111', newNumber: '03012222222' },
  ], 'CUST-1'), '03012222222');
});

test('19 number-change letters and stub numbers are refused', () => {
  assert.equal(normalizeNumberChangeEntry({ ...base, oldNumber: 'abc', newNumber: 'def' }), null);
  assert.equal(normalizeNumberChangeEntry({ ...base, oldNumber: '123', newNumber: '456' }), null);
  assert.ok(normalizeNumberChangeEntry(base));
});

test('20 number-change annotation canonical duplicates dedupe', () => {
  const kept = normalizeNumberChangeEntry({
    ...base,
    annotations: [
      { text: 'Confirmed.', date: '2026-11-07' },
      { text: 'confirmed', date: '2026-11-07' },
      { text: 'Ｃｏｎｆｉｒｍｅｄ', date: '2026-11-07' },
    ],
  });
  assert.equal(kept.annotations.length, 1);
});
