// Customers billing JS batch (2026-12-18): billing-register.js +
// billing-ledger-presentation.js guards. Pattern-fake data only.
// 20 numbered fixes, each probed against the pre-fix code first:
//  1 period/status/print-format case+padding ('ALL', ' last3 ', 'A4')
//  2 Urdu-digit months + whole-integer bounded month shift
//  3 duplicate customer / duplicate bill month counted once
//  4 duplicate payment id settles its ticket charge once
//  5 archived rows flagged, still counted (golden-ledger pin)
//  6 non-array customers/bills/payments never crash the register
//  7 customer number / name / mobile / package text guards
//  8 amount guard: bool/hex/Infinity/object are not money, Urdu is
//  9 overpaid balance clamps at 0, paid never exceeds the bill
// 10 CSV rows: null rows skipped, formula cells neutralised
// 11 CSV filename cannot carry path separators
// 12 CSV note stays one row (newline/comma labels flattened)
// 13 print: null rows skipped, totals/partners/brand sanitised+deduped
// 14 payment-method group: only a real string can be digital
// 15 cross-payer chosen: bool/object/zero never count as chosen
// 16 form-field filter: non-object input invents no numeric keys
// 17 owed text cents guard (bool/hex/Infinity 0, Urdu digits value)
// 18 legend/type-class: case variants + unknown reads as payment
// 19 short ref: lowercase / Urdu-digit receipt ref canonicalised
// 20 summary + running note: null rows uncounted, cents guarded
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  billingRegisterCsvFilename,
  billingRegisterCsvNote,
  billingRegisterCsvRows,
  billingRegisterMonths,
  buildBillingRegister,
  buildBillingRegisterPrintHtml,
  normalizeBillingRegisterPeriod,
  normalizeBillingRegisterPrintFormat,
  normalizeBillingRegisterStatus,
  shiftBillingRegisterMonth,
  validBillingRegisterMonth
} from '../billing-register.js';
import {
  filterPaymentFormFieldsForMethod,
  filteredHistorySummaryText,
  historyEntryRunningNoteText,
  historyEntryShortRef,
  historyEntryTypeClass,
  historyOwedText,
  historyTypeLegendText,
  paymentFormCrossPayerChosen,
  paymentMethodGroup
} from '../billing-ledger-presentation.js';

const cust = (extra = {}) => ({
  id: 'c-fake-1', customerNumber: 12, name: 'Fake One', phone: '0300-0000000',
  packageSpeed: '10 Mbps', archived: false,
  bills: [{ month: '2026-12', dueAmount: 1500, payments: [{ id: 'p1', amount: 1500, date: '2026-12-05' }] }],
  ...extra
});
const register = (state, extra = {}) => buildBillingRegister(state, { period: 'this', status: 'all', currentMonth: '2026-12', ...extra });

test('1 choice normalizers accept case and padding, reject non-strings', () => {
  assert.equal(normalizeBillingRegisterStatus('ALL'), 'all');
  assert.equal(normalizeBillingRegisterStatus(' Paid '), 'paid');
  assert.equal(normalizeBillingRegisterPeriod(' last3 '), 'last3');
  assert.equal(normalizeBillingRegisterPrintFormat('A4'), 'a4');
  assert.equal(normalizeBillingRegisterPrintFormat(' 80MM '), '80mm');
  assert.equal(normalizeBillingRegisterStatus(true), 'paid');
  assert.equal(normalizeBillingRegisterPeriod(['last3']), 'this');
});

test('2 Urdu-digit months work; shift delta must be a bounded integer', () => {
  assert.equal(validBillingRegisterMonth('۲۰۲۶-۱۲'), true);
  assert.equal(validBillingRegisterMonth('0000-01'), false);
  assert.deepEqual(billingRegisterMonths('last3', '۲۰۲۶-۱۲'), ['2026-10', '2026-11', '2026-12']);
  assert.equal(shiftBillingRegisterMonth('2026-12', 1), '2027-01');
  assert.equal(shiftBillingRegisterMonth('2026-12', NaN), null);
  assert.equal(shiftBillingRegisterMonth('2026-12', 1.5), null);
  assert.equal(shiftBillingRegisterMonth('2026-12', '2'), null);
  assert.equal(shiftBillingRegisterMonth('2026-12', true), null);
  assert.equal(shiftBillingRegisterMonth('2026-12', 120000), null);
});

test('3 duplicate customer record and duplicate bill month count once', () => {
  const dupCustomer = register({ customers: [cust(), cust()] });
  assert.equal(dupCustomer.rows.length, 1);
  assert.equal(dupCustomer.periodBillCount, 1);
  assert.equal(dupCustomer.totals.totalBilled, 1500);
  const dupBill = register({ customers: [cust({
    bills: [
      { month: '2026-12', dueAmount: 1500, payments: [{ id: 'p1', amount: 1500 }] },
      { month: '2026-12', dueAmount: 1500, payments: [{ id: 'p1', amount: 1500 }] }
    ]
  })] });
  assert.equal(dupBill.rows.length, 1);
  assert.equal(dupBill.totals.totalPaid, 1500);
});

test('4 duplicate payment id settles its ticket charge once', () => {
  const payment = { id: 'p-ticket', amount: 1700, date: '2026-12-05', ticketCharges: [{ ticketId: 'TKT-999', amount: 200 }] };
  const result = register({ customers: [cust({
    bills: [{ month: '2026-12', dueAmount: 1500, payments: [payment, { ...payment }] }]
  })] });
  assert.equal(result.rows[0].ticketChargesPaid, 200);
  assert.equal(result.ticketTotals.totalTicketChargesPaid, 200);
});

test('5 archived rows are flagged and still counted', () => {
  const result = register({ customers: [cust(), cust({ id: 'c-fake-2', customerNumber: 13, archived: true })] });
  assert.equal(result.rows.length, 2);
  assert.equal(result.periodBillCount, 2);
  assert.equal(result.rows.find((row) => row.customerNumber === 12).archived, false);
  assert.equal(result.rows.find((row) => row.customerNumber === 13).archived, true);
});

test('6 non-array customers/bills/payments never crash', () => {
  assert.deepEqual(register({ customers: { a: cust() } }).rows, []);
  assert.deepEqual(register({ customers: [cust({ bills: { month: '2026-12' } })] }).rows, []);
  const result = register({ customers: [cust({
    bills: [{ month: '2026-12', dueAmount: 1500, payments: 'x' }]
  })] });
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].ticketChargesPaid, 0);
});

test('7 customer fields: Urdu number reads, bool/object text reads blank', () => {
  const row = register({ customers: [cust({
    customerNumber: '۱۲', name: { x: 1 }, phone: true, packageSpeed: ['10 Mbps']
  })] }).rows[0];
  assert.equal(row.customerNumber, 12);
  assert.equal(row.reference, '#12 · 2026-12');
  assert.equal(row.customerName, '');
  assert.equal(row.mobile, '');
  assert.equal(row.packageSpeed, '');
});

test('8 amount guard in CSV: bool/hex/Infinity are 0, Urdu digits are money', () => {
  const [row] = billingRegisterCsvRows({ rows: [{
    reference: '#12 · 2026-12', customerName: 'Fake', mobile: '', packageSpeed: '',
    month: '2026-12', billAmount: '0x10', paidAmount: true, status: 'paid',
    ticketChargesPaid: '۵۰۰'
  }] });
  assert.equal(row.billAmount, 0);
  assert.equal(row.paidAmount, 0);
  assert.equal(row.ticketChargesPaid, 500);
  assert.equal(row.collectedAmount, 500);
  const [inf] = billingRegisterCsvRows({ rows: [{ billAmount: Infinity, paidAmount: '۱۵۰۰.۵۰', status: 'partial' }] });
  assert.equal(inf.billAmount, 0);
  assert.equal(inf.paidAmount, 1500.5);
});

test('9 overpaid bill: balance clamps at 0 and paid never exceeds bill', () => {
  const row = register({ customers: [cust({
    bills: [{ month: '2026-12', dueAmount: 1500, payments: [{ id: 'p1', amount: 2000, date: '2026-12-05' }] }]
  })] }).rows[0];
  assert.ok(row.balanceDue >= 0);
  assert.ok(row.paidAmount <= row.billAmount);
});

test('10 CSV rows skip nulls and neutralise formula cells', () => {
  const rows = billingRegisterCsvRows({ rows: [null, 'x', {
    reference: '=cmd', customerName: '+Fake', mobile: '@0300', packageSpeed: '-10 Mbps',
    month: '2026-12', billAmount: 1500, paidAmount: 1500, status: '=paid', ticketChargesPaid: 0
  }] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reference, "'=cmd");
  assert.equal(rows[0].customer, "'+Fake");
  assert.equal(rows[0].mobile, "'@0300");
  assert.equal(rows[0].package, "'-10 Mbps");
  assert.equal(rows[0].status, '');
});

test('11 CSV filename cannot carry path separators', () => {
  assert.equal(
    billingRegisterCsvFilename({ period: '../../etc', status: 'x/y' }),
    'billing-register-this-paid_filtered.csv'
  );
  assert.equal(
    billingRegisterCsvFilename({ period: 'LAST3', status: 'ALL' }),
    'billing-register-last3-all_filtered.csv'
  );
});

test('12 CSV note stays one row despite newline/comma labels', () => {
  const note = billingRegisterCsvNote(
    { rows: [{}], periodBillCount: 2, months: ['2026-12'], period: 'this', status: 'paid' },
    { periodLabel: 'a\nb', statusLabel: 'x,y' }
  );
  assert.ok(!note.includes('\n'));
  assert.ok(note.includes('showing 1 of 2 bills'));
});

test('13 print sheet skips null rows and sanitises totals/partners/brand', () => {
  const html = buildBillingRegisterPrintHtml(
    { rows: [null, { reference: '#12 · 2026-12', customerName: 'Fake', month: '2026-12', billAmount: '0x10', paidAmount: true, balanceDue: Infinity, ticketChargesPaid: '۵۰۰', status: 'paid' }],
      totals: { count: 'x', totalBilled: '0x10', totalPaid: true }, months: ['2026-12'], period: 'this', status: 'paid' },
    { partners: ['Fake A', 'Fake A', ' fake a ', { x: 1 }, true], businessName: { x: 1 }, businessPhone: true }
  );
  assert.ok(!html.includes('[object Object]'));
  assert.ok(html.includes('Shahdara ISP'));
  assert.equal((html.match(/class="sig"/g) || []).length, 2); // prepared + one partner
});

test('14 payment-method group: only a real string can be digital', () => {
  assert.equal(paymentMethodGroup('JazzCash'), 'digital');
  assert.equal(paymentMethodGroup({ toString: () => 'JazzCash' }), 'cash');
  assert.equal(paymentMethodGroup(true), 'cash');
  assert.equal(paymentMethodGroup(123), 'cash');
  assert.equal(paymentMethodGroup(['JazzCash']), 'cash');
});

test('15 cross-payer chosen: bool/object/zero never count', () => {
  assert.equal(paymentFormCrossPayerChosen({ payerName: true }), false);
  assert.equal(paymentFormCrossPayerChosen({ payerCustomerId: { x: 1 } }), false);
  assert.equal(paymentFormCrossPayerChosen({ payerCustomerId: 0 }), false);
  assert.equal(paymentFormCrossPayerChosen({ payerCustomerId: 'c-fake-1' }), true);
  assert.equal(paymentFormCrossPayerChosen({ payerName: ' Fake ' }), true);
  assert.equal(paymentFormCrossPayerChosen([]), false);
});

test('16 form-field filter: non-object input invents no keys', () => {
  assert.deepEqual(Object.keys(filterPaymentFormFieldsForMethod('Cash', ['a', 'b'])).filter((k) => /^\d+$/.test(k)), []);
  const fields = filterPaymentFormFieldsForMethod('Cash', 'x');
  assert.equal(fields.transactionId, undefined);
  assert.equal(fields.crossPayment, undefined);
});

test('17 owed text cents guard', () => {
  assert.equal(historyOwedText(true), 'Still owed PKR 0');
  assert.equal(historyOwedText('0x10'), 'Still owed PKR 0');
  assert.equal(historyOwedText(Infinity), 'Still owed PKR 0');
  assert.equal(historyOwedText(-Infinity), 'Still owed PKR 0');
  assert.equal(historyOwedText('۵۰۰۰۰'), 'Still owed PKR 500');
  assert.equal(historyOwedText(-100000), 'Credit PKR 1,000');
});

test('18 legend and type class normalise case; unknown reads as payment', () => {
  const legend = historyTypeLegendText([
    { type: 'CHARGE' }, { type: ' Payment ' }, { type: 'mystery' }, null,
    { type: 'payment', voided: true }
  ]);
  assert.ok(legend.startsWith('Charge 1 · Payment 3'));
  assert.ok(legend.includes('Voided: 1'));
  assert.equal(historyEntryTypeClass({ type: 'CHARGE' }), 'hist-type-charge');
  assert.equal(historyEntryTypeClass({ type: 'mystery' }), 'hist-type-payment');
});

test('19 short ref canonicalises lowercase and Urdu digits', () => {
  assert.equal(historyEntryShortRef({ ref: 'rcpt-12-202612-3' }), 'RCPT-12-202612-3');
  assert.equal(historyEntryShortRef({ ref: 'RCPT-۱۲-۲۰۲۶۱۲-۳' }), 'RCPT-12-202612-3');
  assert.equal(historyEntryShortRef({ ref: 'BILL-1' }), '');
  assert.equal(historyEntryShortRef({ ref: 123 }), '');
});

test('20 summary counts real entries only; running note cents guarded', () => {
  assert.ok(filteredHistorySummaryText([null, undefined, 'x']).startsWith('0 entries'));
  assert.equal(historyEntryRunningNoteText({ runningBalanceCents: true }), 'Settled');
  assert.equal(historyEntryRunningNoteText({ runningBalanceCents: '0x10' }), 'Settled');
  assert.equal(historyEntryRunningNoteText({ runningBalanceCents: '۵۰۰۰۰' }), 'Still owed PKR 500');
});
