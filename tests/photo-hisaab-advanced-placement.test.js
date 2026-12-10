/**
 * photo-hisaab-advanced-placement.test.js - Photo se Hisaab advanced:
 * the scanner moved OUT of Home Hisaab into Quick Collect (payments)
 * and Expenses (bills). Source pins for the placement — the button
 * ids, the two lazy controllers, the prefill functions, the mode
 * gating in the scanner — plus the receipt-send path the payment
 * flow ends on (the QC success screen's share button).
 *
 * No customer data anywhere in this file.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const indexSrc = readFileSync(join(dir, '..', 'index.html'), 'utf8');
const appSrc = readFileSync(join(dir, '..', 'app.js'), 'utf8');
const qcSrc = readFileSync(join(dir, '..', 'nav-quick-collect.js'), 'utf8');
const scannerSrc = readFileSync(join(dir, '..', 'photo-hisaab-scanner.js'), 'utf8');

test('placement: the Home Hisaab button is gone; the two scan buttons exist', () => {
  assert.ok(!indexSrc.includes('id="photoHisaabBtn"'), 'no Home Hisaab scan button remains');
  assert.ok(indexSrc.includes('id="quickCollectScanReceiptBtn"'), 'the Quick Collect scan button exists');
  assert.ok(indexSrc.includes('id="expenseScanBillBtn"'), 'the Expenses scan button exists');
  // Both new buttons reuse the existing key — no new i18n key, parity stays 5,290.
  assert.ok(indexSrc.includes('id="quickCollectScanReceiptBtn" class="secondary-button" type="button" data-i18n="photo_hisaab_scan"'));
  // Expenses 6-screens polish (2026-12-06, D1): the scan button gains a
  // Camera SVG + the data-i18n moves to an inner label span (a data-i18n
  // on the button would wipe the icon on language apply).
  assert.ok(indexSrc.includes('id="expenseScanBillBtn" class="secondary-button btn-sm" type="button"><span class="ds-action-icon" data-ds-icon="Camera" aria-hidden="true"></span><span data-i18n="photo_hisaab_scan">Photo se Hisaab</span>'));
});

test('placement: the QC scan button sits on the form step, before the digital fields', () => {
  const scanAt = indexSrc.indexOf('id="quickCollectScanReceiptBtn"');
  const digitalAt = indexSrc.indexOf('id="quickCollectDigitalFields"');
  assert.ok(scanAt !== -1 && digitalAt !== -1, 'both ids exist');
  assert.ok(scanAt < digitalAt, 'the scan button comes before the digital-fields block');
});

test('placement: the Expenses scan button sits in the Expense manager heading', () => {
  const headingAt = indexSrc.indexOf('id="expensesHeading"');
  const scanAt = indexSrc.indexOf('id="expenseScanBillBtn"');
  assert.ok(headingAt !== -1 && scanAt !== -1, 'both ids exist');
  assert.ok(scanAt > headingAt, 'the scan button follows the Expense manager heading');
  assert.ok(scanAt - headingAt < 2000, 'the button is in the same heading block, not elsewhere');
});

test('placement: app.js has the two lazy controllers and the two prefill functions, no Hisaab controller', () => {
  assert.ok(!appSrc.includes('function getPhotoHisaabController'), 'the old Hisaab controller is gone');
  assert.ok(appSrc.includes('function getPhotoHisaabQcController'), 'the Quick Collect controller exists');
  assert.ok(appSrc.includes("mode: 'payment'"), 'the QC controller scans in payment mode');
  assert.ok(appSrc.includes('function getPhotoHisaabExpensesController'), 'the Expenses controller exists');
  assert.ok(appSrc.includes("mode: 'expense'"), 'the Expenses controller scans in expense mode');
  assert.ok(appSrc.includes('function prefillExpenseFormFromScan'), 'the ledger-form prefill exists');
  assert.ok(appSrc.includes('function prefillUpstreamBillFormFromScan'), 'the upstream-form prefill exists');
  assert.ok(appSrc.includes("$('#expenseScanBillBtn')"), 'the Expenses button is bound');
  assert.ok(appSrc.includes('onScanReceipt: () => getPhotoHisaabQcController().open()'), 'the QC setup passes the scan opener');
  // The scanner module is still statically imported (dist budget: a
  // dynamic import would add a lazy chunk over the 25-file budget).
  assert.ok(appSrc.includes("import { setupPhotoHisaabScanner } from './photo-hisaab-scanner.js'"));
});

test('placement: the upstream prefill creates the provider first, then renders, then sets the inputs', () => {
  const fnAt = appSrc.indexOf('function prefillUpstreamBillFormFromScan');
  assert.ok(fnAt !== -1, 'the function exists');
  const body = appSrc.slice(fnAt, fnAt + 2500);
  assert.ok(body.includes('addUpstreamProvider'), 'a missing provider is created first');
  assert.ok(body.includes('upstreamSelectedProviderId = provider.id'), 'the provider is selected');
  assert.ok(body.includes("upstreamEditBillId = ''"), 'the form is a fresh bill, not an edit');
  assert.ok(body.indexOf('renderUpstream()') < body.indexOf("$('#upstreamBillDate')"), 'render rebuilds the form BEFORE the inputs are set');
  assert.ok(body.includes("$('#upstreamBillAmount')"), 'the amount input is set');
  assert.ok(body.includes("$('#upstreamBillMonth')"), 'the bill-month input is set');
});

test('placement: the QC controller exposes prefillFromScan and wires the scan button', () => {
  assert.ok(qcSrc.includes('prefillFromScan,'), 'prefillFromScan is on the controller return');
  assert.ok(qcSrc.includes('function applyScannedPaymentPrefill'), 'the form-fill function exists');
  assert.ok(qcSrc.includes('function prefillFromScan'), 'the scanner-facing entry exists');
  assert.ok(qcSrc.includes("document.getElementById('quickCollectScanReceiptBtn')"), 'the scan button is wired');
  assert.ok(qcSrc.includes('onScanReceipt'), 'the onScanReceipt option exists');
  assert.ok(qcSrc.includes('prefillFromScan: () => {}'), 'the null-modal fallback is a noop');
  // The prefill never writes: no inbox/payment write call in the fill path.
  const fillAt = qcSrc.indexOf('function applyScannedPaymentPrefill');
  const fillBody = qcSrc.slice(fillAt, fillAt + 3000);
  assert.ok(!fillBody.includes('recordInboxPayment('), 'the prefill never records a payment');
  assert.ok(!fillBody.includes('applyScannedPayment('), 'the prefill never applies a scanned payment');
});

test('placement: the scanner takes a mode + onPrefill and refuses wrong-kind photos with a named hint', () => {
  assert.ok(scannerSrc.includes('const mode = options.mode'), 'the scanner takes a mode');
  assert.ok(scannerSrc.includes('const onPrefill = options.onPrefill'), 'the scanner takes an onPrefill');
  assert.ok(scannerSrc.includes('This is a bill photo — scan it from Expenses, not Quick Collect.'), 'a bill in Quick Collect is refused with a named hint');
  assert.ok(scannerSrc.includes('This is a payment receipt — scan it from Quick Collect, not Expenses.'), 'a receipt in Expenses is refused with a named hint');
  assert.ok(scannerSrc.includes("if (mode === 'payment') return ['payment']"), 'payment mode offers only the payment type');
  assert.ok(scannerSrc.includes("if (mode === 'expense') return ['nayatel', 'electricity', 'shop']"), 'expense mode offers the three bill types');
  assert.ok(scannerSrc.includes("'payment-total-mismatch': 'The total does not match the amount + fee"), 'the total-mismatch warning has a message');
  assert.ok(scannerSrc.includes('Matched by name — check the customer.'), 'a name match is flagged on the summary');
  assert.ok(scannerSrc.includes('Confirm fills the Quick Collect form; Save records it.'), 'the payment summary says Confirm prefills, Save records');
  assert.ok(scannerSrc.includes('Confirm fills the expense form; submit records it.'), 'the expense summary says Confirm prefills, submit records');
});

test('receipt-send: the QC success screen can send the receipt to the customer', () => {
  // The end of the payment flow the user asked for: after Confirm +
  // QC Save, the success screen's Share button sends the receipt PNG
  // to the customer (Web Share to WhatsApp, PNG download fallback).
  assert.ok(indexSrc.includes('id="quickCollectShareImageBtn"'), 'the success step has the share-image button');
  assert.ok(qcSrc.includes("getElementById('quickCollectShareImageBtn')"), 'the share button is wired');
  const shareAt = qcSrc.indexOf('// Share Receipt as Image / PNG download');
  assert.ok(shareAt !== -1, 'the share handler is present');
  const shareBody = qcSrc.slice(shareAt, shareAt + 4000);
  assert.ok(shareBody.includes('navigator.share'), 'the share uses the Web Share sheet (WhatsApp)');
  assert.ok(shareBody.includes('generateReceiptImageBlob'), 'the shared file is the rendered receipt PNG');
  assert.ok(shareBody.includes('markReceiptShared'), 'the share is recorded on the receipt');
});
