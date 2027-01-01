// Receipt unify batch (Chief 2026-12-20 14:16 + 14:19 + 14:22 PKT).
// Dummy/pattern-fake data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPngReceiptModel, computePngReceiptLayout, PNG_RECEIPT_WIDTH, PNG_RECEIPT_DESIGN_WIDTH } from '../png-receipt.js';
import { generatePaymentReceiptHtml } from '../receipt.js';
import { buildBillReminderModel, computeBillReminderLayout, BILL_REMINDER_WIDTH } from '../bill-reminder.js';
import { buildPackageReminderModel, computePackageReminderLayout } from '../package-reminder.js';
import { buildHistoryPrintedStatementHtml } from '../history-printed-statement.js';

const LRI = '\u2066';
const cust = { name: 'Dummy Customer', mohalla: 'Dummy Mohalla', zone: 'Zone 1', packageSpeed: '20 Mbps' };
const receipt = { customerName: 'Dummy Customer', customerId: '101', customerPhone: '0300 1112223', package: '20 Mbps Fiber', speedMbps: '20', paidAmount: 1500, nominalPrice: 1500, paymentMethod: 'Easypaisa', transactionId: 'TXN-DUMMY-123', senderLabel: 'Dummy Sender', paymentDate: '2026-12-20', servicePeriodStart: '2026-12-01', receiptNumber: 'REC-DUMMY-1', status: 'PAID', balanceDueCents: 0, arrearsBreakdown: { previousArrears: 0, packageAmount: 1500, totalDue: 1500, paidAmount: 1500 }, urduNote: 'شکریہ' };

test('1 number seedha: phone/txn/helpline LRI isolate, pill ltr', () => {
  const layout = computePngReceiptLayout(buildPngReceiptModel(receipt, cust, {}));
  assert.ok(layout.commands.some((c) => c.type === 'text' && c.text.includes(LRI) && c.text.includes('0300')));
  assert.match(generatePaymentReceiptHtml(receipt, { format: 'thermal-80' }), /dir="ltr"><bdi>0300/);
  const br = computeBillReminderLayout(buildBillReminderModel({ ...cust, customerNumber: 101, phone: '0300 1112223' }, { amount: 1500 }));
  assert.ok(br.commands.some((c) => c.type === 'text' && c.ltr && c.text.includes(LRI)));
});

test('2 legacy retire: royal purple unified header, SHAHDARA FIBER NETWORK', () => {
  const layout = computePngReceiptLayout(buildPngReceiptModel(receipt, cust, {}));
  assert.ok(layout.commands.some((c) => c.type === 'rect' && c.fill === '#4c1d95'));
  assert.ok(layout.commands.some((c) => c.type === 'text' && c.text === 'SHAHDARA FIBER NETWORK' && c.align === 'center'));
});

test('3 duplicate speed ek jagah', () => {
  const model = buildPngReceiptModel(receipt, cust, {});
  assert.equal((model.packageLine.match(/Mbps/g) || []).length, 1);
  for (const format of ['thermal-80', 'a4']) {
    const html = generatePaymentReceiptHtml(receipt, { format }).split('receipt-terms')[0];
    assert.equal((html.match(/Mbps/g) || []).length, 1, format);
  }
});

test('4 balance 0 hide, baqi balance red', () => {
  const model = buildPngReceiptModel(receipt, cust, {});
  assert.equal(model.financial.some((r) => /Remaining Balance|Previous Balance/.test(r.label)), false);
  assert.doesNotMatch(generatePaymentReceiptHtml(receipt, { format: 'thermal-80' }), /Balance Due/);
  const due = buildPngReceiptModel({ ...receipt, status: 'PARTIAL', balanceDueCents: 50000 }, cust, {});
  const row = due.financial.find((r) => /Remaining Balance/.test(r.label));
  assert.ok(row && row.color === '#dc2626');
});

test('5 footer clip nahi: package + png footer room', () => {
  const pkg = computePackageReminderLayout(buildPackageReminderModel({ ...cust, customerNumber: 101 }, { amount: 1500 }));
  const foot = pkg.commands.filter((c) => c.type === 'text').at(-1);
  assert.ok(pkg.height - foot.y >= 28);
  const layout = computePngReceiptLayout(buildPngReceiptModel(receipt, cust, {}));
  assert.ok(layout.designHeight - layout.footerY >= 40);
});

test('6 QC width 1200 (1080-1200), Bill Reminder 1600', () => {
  assert.equal(PNG_RECEIPT_WIDTH, 1200);
  assert.equal(BILL_REMINDER_WIDTH, 1600);
});

test('7 PAID stamp emerald opacity right side, customer grid', () => {
  const layout = computePngReceiptLayout(buildPngReceiptModel(receipt, cust, {}));
  const seal = layout.commands.find((c) => c.type === 'seal');
  assert.equal(seal.color, '#0e7a5f');
  assert.ok(seal.opacity > 0 && seal.opacity < 1);
  assert.ok(seal.cx > PNG_RECEIPT_DESIGN_WIDTH * 0.6);
});

test('8 Detailed Statement deep forest gold, method txn sender subline, urdu footer', () => {
  const stmt = buildHistoryPrintedStatementHtml({ customerName: 'Dummy Customer', customerNumber: '101', printDate: '2026-12-20', entries: [{ date: '2026-12-20', type: 'payment', amountCents: 150000, method: 'Easypaisa', ref: 'TXN-DUMMY-123', sender: 'Dummy Sender', runningBalanceCents: 0 }] });
  assert.match(stmt, /#0b3d2e/); assert.match(stmt, /#c9a227/);
  assert.ok(stmt.includes('Easypaisa') && stmt.includes(LRI) && stmt.includes('Dummy Sender'));
  assert.match(stmt, /Noto Nastaliq Urdu/);
});

test('9 Pakistan flag vector 3:2 top-right, emoji nahi, title centered', () => {
  const layout = computePngReceiptLayout(buildPngReceiptModel(receipt, cust, {}));
  const flag = layout.commands.find((c) => c.type === 'pakistanFlag');
  assert.ok(flag && flag.w / flag.h === 1.5 && flag.x > PNG_RECEIPT_DESIGN_WIDTH * 0.8 && flag.y < 100);
  const stmt = buildHistoryPrintedStatementHtml({ customerName: 'Dummy', printDate: '2026-12-20', entries: [] });
  assert.ok(stmt.includes('pk-flag') && stmt.includes('viewBox="0 0 60 40"') && stmt.includes('text-align:center'));
  assert.ok(!stmt.includes('\u{1F1F5}'));
});

test('10 recent pill 30 tap44, All underline, FAB padding 96', () => {
  const css = readFileSync(new URL('../dashboard.css', import.meta.url), 'utf8');
  assert.match(css, /\.recent-payment-pill\s*\{[^}]*height:\s*calc\(var\(--space-6\) \+ var\(--space-1-5\)\)/);
  assert.match(css, /\.recent-payment-pill::after\s*\{[^}]*inset:\s*calc\(-1 \* \(var\(--space-1-5\) \+ var\(--border-width\)\)\) 0/);
  assert.match(css, /\.recent-payment-pill\[data-recent-filter="all"\]\.is-active\s*\{[^}]*text-decoration:\s*underline/);
  assert.match(css, /#billingDashboard\s*\{[^}]*padding-bottom:\s*calc\(var\(--space-8\) \+ var\(--space-8\) \+ var\(--space-8\)\)/);
});

test('11 footer lazmi line exact dono receipts', () => {
  const layout = computePngReceiptLayout(buildPngReceiptModel(receipt, cust, {}));
  assert.ok(layout.commands.some((c) => c.type === 'text' && c.text === 'Computer generated receipt ! Shukriya! ❤'));
  const stmt = buildHistoryPrintedStatementHtml({ customerName: 'Dummy', printDate: '2026-12-20', entries: [] });
  assert.ok(stmt.includes('Computer generated receipt ! Shukriya.'));
});
