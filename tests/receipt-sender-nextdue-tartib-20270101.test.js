// Chief 2027-01-01 receipt tartib (16:41 / 16:43 / 16:45 PKT):
// (1) sender account last 4 digits in plain words —
//     "Account last 4 digit: 3310", never the code-like "(…3310)";
// (2) Sender directly under the customer name;
// (3) Next due date directly under today's date;
// (4) Shukriya at the bottom carries the heart ❤.
// Pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatQuickCollectWhatsAppReceipt, renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';
import { formatSplitTenderWhatsAppText, renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { generatePaymentReceiptHtml } from '../receipt.js';
import { paymentSenderLabel } from '../core.js';
import { paymentMethodSenderLabelOf } from '../payment-method-detail.js';
import { senderLabelOf } from '../wallet-reconciliation.js';

const receipt = {
  id: 'receipt-tartib', receiptNumber: 'RCPT-TARTIB-01', amount: 3000,
  customerId: 'cust-42', customerName: 'Synthetic Customer', customerNumber: 42,
  date: '2027-01-01', month: '2027-01', billingMonth: '2027-01',
  method: 'JazzCash', area: 'Sodaa', phone: '03012345678',
  payableRemaining: 0, newTotalDues: 0, transactionId: 'TXN-1111111111',
  senderTitle: 'Hamza', senderDigits: '3310',
  senderLabel: 'Hamza · Account last 4 digit: 3310',
  nextDueDate: '2027-02-05',
};

test('sender label builders agree in plain words; empty stays empty', () => {
  for (const build of [paymentSenderLabel, paymentMethodSenderLabelOf, senderLabelOf]) {
    assert.equal(build({ senderTitle: 'Hamza', senderDigits: '3310' }), 'Hamza · Account last 4 digit: 3310');
    assert.equal(build({ senderDigits: '3310' }), 'Account last 4 digit: 3310');
    assert.equal(build({ senderTitle: 'Hamza' }), 'Hamza');
    assert.equal(build({}), '');
    assert.equal(build(null), '');
  }
});

test('WhatsApp draft: next due under date, sender under customer, Shukriya heart', () => {
  const { text } = formatQuickCollectWhatsAppReceipt(receipt);
  const lines = text.split('\n');
  const dateAt = lines.findIndex((l) => l.includes('*Date:*'));
  const dueAt = lines.findIndex((l) => l.includes('Next due date'));
  const customerAt = lines.findIndex((l) => l.includes('*Customer:*'));
  const senderAt = lines.findIndex((l) => l.includes('Sender / بھیجنے والا'));
  assert.ok(dateAt >= 0 && dueAt === dateAt + 1, 'next due directly under date');
  assert.ok(lines[dueAt].includes('05/02/2027'), 'next due date formatted');
  assert.ok(customerAt >= 0 && senderAt === customerAt + 1, 'sender directly under customer');
  assert.ok(lines[senderAt].includes('Hamza · Account last 4 digit: 3310'), 'plain-words digits');
  assert.ok(!text.includes('(…3310)'), 'code form gone');
  assert.ok(text.includes('Shukriya! ❤'), 'bottom Shukriya carries the heart');
  // No threaded next-due date → no line, never a guessed date.
  const noDue = formatQuickCollectWhatsAppReceipt({ ...receipt, nextDueDate: null }).text;
  assert.ok(!noDue.includes('Next due date'), 'absent next due hides the line');
  const badDue = formatQuickCollectWhatsAppReceipt({ ...receipt, nextDueDate: '2027-02-30' }).text;
  assert.ok(!badDue.includes('Next due date'), 'invalid next due hides the line');
});

test('QC success card: sender under customer, next due under date row', () => {
  const html = renderQuickCollectReceiptCardHtml(receipt, { nextDueDateText: '05/02/2027' });
  const customerAt = html.indexOf('Synthetic Customer');
  const senderAt = html.indexOf('data-qc-receipt-sender');
  const dateAt = html.indexOf('Date &amp; Method') >= 0 ? html.indexOf('Date &amp; Method') : html.indexOf('Date & Method');
  const dueAt = html.indexOf('Next due date');
  assert.ok(customerAt >= 0 && senderAt > customerAt, 'sender row after customer');
  assert.ok(senderAt < dateAt, 'sender row before the date row (directly under customer)');
  assert.ok(dateAt >= 0 && dueAt > dateAt, 'next due after the date row');
  assert.ok(html.includes('Account last 4 digit: 3310'), 'plain-words pill');
});

test('split draft + card: sender under customer, next due under date, heart', () => {
  const combined = {
    customerName: 'Synthetic Customer', customerNumber: 42, area: 'Sodaa',
    month: '2027-01', date: '2027-01-01', totalReceived: 3000,
    balanceDueCents: 0, payableRemainingCents: 0, status: 'PAID',
    legs: [
      { leg: 1, method: 'Cash', amount: 2000, receiptNumber: 'RCPT-T-01', senderLabel: '' },
      { leg: 2, method: 'JazzCash', amount: 1000, receiptNumber: 'RCPT-T-02', senderLabel: 'Hamza · Account last 4 digit: 3310' },
    ],
  };
  const text = formatSplitTenderWhatsAppText(combined, '2027-02-05');
  const lines = text.split('\n');
  const customerAt = lines.findIndex((l) => l.includes('*Customer:*'));
  const senderAt = lines.findIndex((l) => l.includes('Sender / بھیجنے والا'));
  const dateAt = lines.findIndex((l) => l.includes('*Date:*'));
  const dueAt = lines.findIndex((l) => l.includes('Next due date'));
  assert.ok(senderAt === customerAt + 1, 'split sender directly under customer');
  assert.ok(dueAt === dateAt + 1, 'split next due directly under date');
  assert.ok(text.includes('Shukriya! ❤'), 'split Shukriya heart');
  const html = renderSplitReceiptCardHtml(combined, '', { nextDueDateText: '05/02/2027' });
  assert.ok(html.indexOf('Synthetic Customer') < html.indexOf('data-qc-receipt-sender'), 'split card sender after customer');
  assert.ok(html.indexOf('data-qc-receipt-sender') < html.indexOf('Area / Location'), 'split card sender directly under customer');
  assert.ok(html.indexOf('>Date<') < html.indexOf('Next due date'), 'split card next due after date');
  assert.ok(html.indexOf('Next due date') < html.indexOf('Package') || !html.includes('>Package<'), 'split card next due directly under date');
});

test('printed receipt: sender under name, next due under date, Shukriya heart', () => {
  const printed = {
    receiptNumber: 'RCPT-TARTIB-01', customerId: 42, customerName: 'Synthetic Customer',
    customerPhone: '03012345678', area: 'Sodaa', package: '15Mbps Unlimited',
    billingMonth: '2027-01', paymentDate: '2027-01-01', nextDueDate: '2027-02-05',
    paymentMethod: 'JazzCash', transactionId: 'TXN-1111111111',
    senderLabel: 'Hamza · Account last 4 digit: 3310',
    nominalPrice: 3000, paidAmount: 3000, balanceDueCents: 0, status: 'PAID',
    totalBilled: 3000,
  };
  for (const format of ['thermal-58', 'thermal-80', 'a4']) {
    const html = generatePaymentReceiptHtml(printed, { format });
    const nameAt = html.indexOf('Synthetic Customer');
    const senderAt = html.indexOf('Hamza · Account last 4 digit: 3310');
    const dateAt = html.indexOf('2027-01-01');
    const dueAt = html.indexOf('Next due date');
    assert.ok(nameAt >= 0 && senderAt > nameAt, `${format}: sender after name`);
    assert.ok(dateAt >= 0 && dueAt > dateAt, `${format}: next due after date`);
    assert.ok(html.includes('شکریہ! ❤'), `${format}: Shukriya heart at the bottom`);
    assert.ok(!html.includes('(…3310)'), `${format}: code form gone`);
  }
});
