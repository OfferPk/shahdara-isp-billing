import test from 'node:test';
import assert from 'node:assert/strict';

import {
  finitePickerDuesCents, formatPickerDuesAmount, pickerDuesEnrichment,
  pickerDuesText, pickerDuesLineHtml, pickerDuesTextForMatches,
  pickerRowStatusForMatches,
} from '../picker-dues.js';
import { addPaymentDuesFigures } from '../add-payment-dues-buttons.js';

// Pattern-fake data only. 20 verified fixes: probe on the original
// modules failed 0/20, after the batch 20/20.
const alloc = (byMonth) => ({
  allocations: { forMonth: (id, month) => ({ balanceDueCents: byMonth[month] ?? 0 }) },
  referenceDate: new Date('2026-10-07T10:00:00Z'),
  currentMonth: '2026-10',
});
const dueCustomer = (id, month = '2026-10') => ({
  id, name: 'Ahmed Raza', bills: [{ month, dueAmount: 1500, dueDate: '2026-10-10', payments: [] }],
});

test('1 picker negative cents are a credit, never bill dues', () => {
  assert.equal(finitePickerDuesCents(-50000), null);
  assert.equal(formatPickerDuesAmount(-50000), null);
  assert.equal(pickerDuesText({ duesCents: -50000, statusLabels: ['Due'] }), 'PKR 0 bill dues · Due');
});

test('2 picker minus-zero and sub-cent negative print plain zero', () => {
  assert.ok(Object.is(finitePickerDuesCents(-0.4), 0));
  assert.equal(formatPickerDuesAmount(-0), 'PKR 0');
});

test('3 picker unsafe huge cents refused, not printed wrong', () => {
  assert.equal(finitePickerDuesCents(1e21), null);
  assert.equal(formatPickerDuesAmount(Number.MAX_SAFE_INTEGER + 100), null);
});

test('4 picker duplicate labels deduped case/ZWSP variant', () => {
  assert.equal(
    pickerDuesText({ duesCents: 100, statusLabels: ['Due', ' due ', 'Du\u200be', 'Suspended'] }),
    'PKR 1 bill dues · Due · Suspended',
  );
});

test('5 picker label newline/bidi forge collapsed to one line', () => {
  assert.equal(
    pickerDuesText({ duesCents: 100, statusLabels: ['Over\ndue\u202e', 'Paid\tup'] }),
    'PKR 1 bill dues · Over due · Paid up',
  );
});

test('6 picker non-string labels dropped, never object text', () => {
  assert.equal(
    pickerDuesText({ duesCents: 100, statusLabels: [123, {}, null, true, 'Due'] }),
    'PKR 1 bill dues · Due',
  );
});

test('7 picker placeholder labels dropped', () => {
  assert.equal(
    pickerDuesText({ duesCents: 100, statusLabels: ['N/A', 'unknown', '—', '-', 'Due'] }),
    'PKR 1 bill dues · Due',
  );
});

test('8 picker line html non-object enrichment renders nothing', () => {
  assert.equal(pickerDuesLineHtml([]), '');
  assert.equal(pickerDuesLineHtml('Due'), '');
  assert.equal(pickerDuesLineHtml(5), '');
});

test('9 picker numeric customer id matches string and numeric match', () => {
  assert.equal(pickerDuesTextForMatches([{ id: 42, bills: [] }], [{ id: '42' }], {}).size, 1);
  assert.ok(pickerDuesTextForMatches([{ id: '42', bills: [] }], [{ id: 42 }], {}).has('42'));
});

test('10 picker spaced/ZWSP/Urdu-digit customer id folds to match', () => {
  assert.equal(
    pickerDuesTextForMatches([{ id: ' c-\u200b١ ', bills: [] }], [{ id: 'c-1' }], {}).size, 1,
  );
});

test('11 picker deleted/archived sole customer skipped, active duplicate wins', () => {
  assert.equal(pickerDuesTextForMatches([{ id: 'c1', archived: true, bills: [] }], [{ id: 'c1' }], {}).size, 0);
  const lines = pickerDuesTextForMatches(
    [{ ...dueCustomer('c1', '2026-09'), deleted: true }, dueCustomer('c1', '2026-10')],
    [{ id: 'c1' }],
    alloc({ '2026-09': 99900, '2026-10': 150000 }),
  );
  assert.ok(lines.get('c1').includes('PKR 1,500'));
});

test('12 picker duplicate match case/ZWSP variant counted once', () => {
  assert.equal(
    pickerDuesTextForMatches([{ id: 'c-1', bills: [] }], [{ id: 'C-1' }, { id: 'c-\u200b1' }], {}).size, 1,
  );
});

test('13 picker status map labels are a normalized copy', () => {
  const ctx = alloc({ '2026-10': 150000 });
  const labels = pickerRowStatusForMatches([dueCustomer('c1')], [{ id: 'c1' }], ctx);
  assert.deepEqual(labels.get('c1'), ['Due']);
  labels.get('c1').push('Tampered');
  assert.deepEqual(
    pickerRowStatusForMatches([dueCustomer('c1')], [{ id: 'c1' }], ctx).get('c1'), ['Due'],
  );
});

test('14 picker enrichment array customer and damaged context safe', () => {
  assert.deepEqual(pickerDuesEnrichment([], null), { duesCents: 0, statusLabels: [] });
  assert.deepEqual(pickerDuesEnrichment(dueCustomer('c1'), 'bad'), { duesCents: 0, statusLabels: ['Paid up'] });
});

test('15 picker primitive match ids accepted', () => {
  assert.equal(
    pickerDuesTextForMatches([{ id: 'c1', bills: [] }, { id: 42, bills: [] }], ['c1', 42], {}).size, 2,
  );
});

test('16 add-payment Urdu/Arabic/fullwidth digit string fills', () => {
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '۳۰۰۰' }), { full: 3000, half: 1500 });
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '٣٠٠٠' }), { full: 3000, half: 1500 });
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '３０００' }), { full: 3000, half: 1500 });
});

test('17 add-payment grouped amount string fills', () => {
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '3,000' }), { full: 3000, half: 1500 });
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '1,500.50' }), { full: 1500.5, half: 750 });
});

test('18 add-payment hex/scientific/array/object figures refused', () => {
  for (const bad of ['0x10', '1e4', [3000], { valueOf: () => 3000 }]) {
    assert.deepEqual(addPaymentDuesFigures({ fullDues: bad }), { full: null, half: null });
  }
});

test('19 add-payment sub-paisa refused, paisa kept', () => {
  assert.deepEqual(addPaymentDuesFigures({ fullDues: 1500.555 }), { full: null, half: null });
  assert.deepEqual(addPaymentDuesFigures({ fullDues: '1500.555' }), { full: null, half: null });
  assert.deepEqual(addPaymentDuesFigures({ fullDues: 1500.55 }), { full: 1500.55, half: 750 });
});

test('20 add-payment ZWSP/bidi padded grouped string folds, placeholder refused', () => {
  assert.deepEqual(addPaymentDuesFigures({ fullDues: ' \u200b3,000\u202e ' }), { full: 3000, half: 1500 });
  assert.deepEqual(addPaymentDuesFigures({ fullDues: 'N/A' }), { full: null, half: null });
});
