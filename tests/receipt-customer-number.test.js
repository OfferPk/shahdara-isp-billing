// G38e re-pin: 8px padding/margin in space-token form (value-identical).
// G38d re-pin: 10px padding/margin in space-token form (value-identical).
// G38c re-pin: 12/16/20 padding/margin in space-token form (value-identical).
/**
 * receipt-customer-number.test.js — receipt customer number + official
 * name/number setting + one-page receipt print (user asks 2026-12-02).
 *
 * 1. The payment receipt prints the customer's own phone number
 *    (Customer Number) on all three surfaces — A4 HTML, thermal-80,
 *    thermal-58 — and on the PNG receipt image model/layout. When the
 *    customer has no phone, the field renders NOWHERE: no blank row, no
 *    'Not recorded', no label at all (the user's explicit instruction,
 *    which overrides the ROADMAP 'Not recorded' convention for this one
 *    field only — Area keeps its convention).
 * 2. A settings modal (More menu > Official Name & Number) saves the
 *    official name + number into state.settings, where all receipt
 *    readers already look; the saved values flow into the receipt
 *    header. Twelve new bizid_* i18n keys, EN + UR.
 * 3. A standard receipt prints as exactly ONE page: the print CSS
 *    removes the app from the print flow (display:none, not just
 *    visibility:hidden) and un-fixes the print area. The real
 *    print-to-PDF page count is proven by the e2e spec
 *    tests/e2e/receipt-print-one-page.spec.mjs; this file pins the CSS
 *    rules so a later edit cannot silently reintroduce the blank pages.
 *
 * Synthetic data only — the numbers below are fixtures, not real ones.
 * This file pins NO parity total (the G5a sweep counts files holding
 * the current total; this file must stay out of that count).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPaymentReceipt, generatePaymentReceiptHtml } from '../receipt.js';
import { buildPngReceiptModel, computePngReceiptLayout } from '../png-receipt.js';
import { TRANSLATIONS } from '../nav-language.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const PHONE = '03001234567';

function receiptFixture({ phone = PHONE } = {}) {
  const payment = { id: 'pay-1', amount: 2000, date: '2026-10-05', method: 'Cash' };
  const bill = { id: 'bill-2026-10', month: '2026-10', dueAmount: 2000, status: 'pending', payments: [payment] };
  const customer = {
    id: 'synthetic-customer', customerNumber: 42, name: 'Synthetic Customer',
    phone, packageSpeed: '5 Mbps', packageHistory: [], bills: [bill]
  };
  return { customer, bill, payment, receipt: buildPaymentReceipt(customer, bill, payment) };
}

function receiptFixtureNoPhone() {
  const { customer, bill, payment } = receiptFixture({ phone: '' });
  delete customer.phone;
  return { customer, bill, payment, receipt: buildPaymentReceipt(customer, bill, payment) };
}

// ---------------------------------------------------------------- snapshot

test('snapshot: buildPaymentReceipt carries customerPhone from customer.phone', () => {
  const { receipt } = receiptFixture();
  assert.equal(receipt.customerPhone, PHONE);
  const noPhone = receiptFixtureNoPhone();
  assert.equal(noPhone.receipt.customerPhone, '', 'no phone key -> empty string');
  const blank = receiptFixture({ phone: '   ' });
  assert.equal(blank.receipt.customerPhone, '', 'whitespace-only phone -> empty string');
});

// ---------------------------------------------------------------- A4 HTML

test('A4: Customer Number row prints with the phone, directly after Customer Name', () => {
  const { receipt } = receiptFixture();
  const html = generatePaymentReceiptHtml(receipt, { format: 'a4' });
  assert.ok(html.includes('Customer Number / کسٹمر نمبر'), 'A4 carries the label');
  assert.ok(html.includes(PHONE), 'A4 carries the phone');
  const nameAt = html.indexOf('Customer Name / صارف کا نام');
  const numberAt = html.indexOf('Customer Number / کسٹمر نمبر');
  const areaAt = html.indexOf('Area / علاقہ');
  assert.ok(nameAt !== -1 && numberAt > nameAt && areaAt > numberAt, 'row order is Name -> Number -> Area');
});

test('A4: no phone means NO Customer Number field at all — no label, no blank row', () => {
  const { receipt } = receiptFixtureNoPhone();
  const html = generatePaymentReceiptHtml(receipt, { format: 'a4' });
  assert.ok(!html.includes('Customer Number'), 'label must not render without a phone');
  assert.ok(!html.includes(PHONE), 'phone must not render without a phone');
  // The contrast the user did NOT ask to change: Area still shows its
  // convention value on the same receipt.
  assert.ok(html.includes('Not recorded'), 'Area keeps its Not recorded convention');
});

// ---------------------------------------------------------------- thermal

test('thermal-80: Customer Number row prints with the phone; hidden without one', () => {
  const withPhone = generatePaymentReceiptHtml(receiptFixture().receipt, { format: 'thermal-80' });
  assert.ok(withPhone.includes('Customer Number / کسٹمر نمبر'), 'thermal-80 carries the label');
  assert.ok(withPhone.includes(PHONE), 'thermal-80 carries the phone');
  const withoutPhone = generatePaymentReceiptHtml(receiptFixtureNoPhone().receipt, { format: 'thermal-80' });
  assert.ok(!withoutPhone.includes('Customer Number'), 'thermal-80 hides the label without a phone');
});

test('thermal-58: Number row prints with the phone; hidden without one', () => {
  const withPhone = generatePaymentReceiptHtml(receiptFixture().receipt, { format: 'thermal-58' });
  assert.ok(withPhone.includes('Number / نمبر'), 'thermal-58 carries the short label');
  assert.ok(withPhone.includes(PHONE), 'thermal-58 carries the phone');
  const withoutPhone = generatePaymentReceiptHtml(receiptFixtureNoPhone().receipt, { format: 'thermal-58' });
  assert.ok(!withoutPhone.includes('Number / نمبر'), 'thermal-58 hides the label without a phone');
});

// ---------------------------------------------------------------- PNG

test('PNG: model carries customerPhone; layout draws the row only when set', () => {
  const { receipt, customer } = receiptFixture();
  const model = buildPngReceiptModel(receipt, customer);
  assert.equal(model.customerPhone, PHONE, 'model carries the phone');
  assert.equal(model.subLabels.phone, 'Customer Number / کسٹمر نمبر', 'subLabels carries the phone label');
  const layout = computePngReceiptLayout(model);
  const drawn = layout.commands.filter((c) => c.type === 'text').map((c) => c.text);
  assert.ok(drawn.some((t) => t.includes(PHONE)), 'layout draws the phone value LRI isolate');
  assert.ok(drawn.some((text) => text.includes('Customer Number')), 'layout draws the phone label');

  const bare = receiptFixtureNoPhone();
  const bareModel = buildPngReceiptModel(bare.receipt, bare.customer);
  assert.equal(bareModel.customerPhone, '', 'model is empty without a phone');
  const bareLayout = computePngReceiptLayout(bareModel);
  const bareDrawn = bareLayout.commands.filter((c) => c.type === 'text').map((c) => c.text);
  assert.ok(!bareDrawn.some((text) => text.includes('Customer Number')), 'layout draws no phone label without a phone');
  assert.ok(!bareDrawn.includes(PHONE), 'layout draws no phone value without a phone');
});

// ---------------------------------------------------------------- branding

test('branding: saved official name + number flow into the receipt header', () => {
  const { receipt } = receiptFixture();
  const html = generatePaymentReceiptHtml(receipt, {
    format: 'a4', businessName: 'Synthetic Fiber Net', businessPhone: '03450009988'
  });
  assert.ok(html.includes('Synthetic Fiber Net'), 'saved name prints in the header');
  assert.ok(html.includes('Tel: 03450009988'), 'saved number prints in the header meta line');
});

// ---------------------------------------------------------------- settings UI

const BIZID_KEYS = [
  'bizid_menu', 'bizid_title', 'bizid_subtitle',
  'bizid_name_label', 'bizid_name_placeholder', 'bizid_name_help',
  'bizid_phone_label', 'bizid_phone_placeholder', 'bizid_phone_help',
  'bizid_save', 'bizid_cancel', 'bizid_saved'
];

test('i18n: every bizid_* key exists in EN and UR, non-empty', () => {
  assert.equal(BIZID_KEYS.length, 12, 'twelve business-identity keys');
  for (const key of BIZID_KEYS) {
    assert.equal(typeof TRANSLATIONS.en[key], 'string', `EN key ${key} exists`);
    assert.ok(TRANSLATIONS.en[key].length > 0, `EN key ${key} non-empty`);
    assert.equal(typeof TRANSLATIONS.ur[key], 'string', `UR key ${key} exists`);
    assert.ok(TRANSLATIONS.ur[key].length > 0, `UR key ${key} non-empty`);
  }
});

test('settings UI: More-menu button, dialog, and app.js controller wiring exist', () => {
  const html = read('index.html');
  assert.ok(html.includes('id="mobileMoreBusinessIdentityBtn"'), 'menu button exists');
  assert.ok(html.includes('data-mobile-more="business-identity"'), 'menu button carries the action');
  assert.ok(html.includes('data-i18n="bizid_menu"'), 'menu button is translated');
  assert.ok(html.includes('id="businessIdentityModal"'), 'dialog exists');
  assert.ok(html.includes('id="businessIdentityForm"'), 'form exists');
  assert.ok(html.includes('id="settingBusinessName"'), 'name input exists');
  assert.ok(html.includes('id="settingBusinessPhone"'), 'phone input exists');

  const appJs = read('app.js');
  assert.ok(appJs.includes('window.businessIdentityController'), 'controller is exposed on window');
  assert.ok(appJs.includes("state.settings?.businessName || 'Shahdara ISP'"), 'name input prefills with the effective value');
  assert.ok(appJs.includes("state.settings?.businessPhone || '0300-1234567'"), 'phone input prefills with the effective value');
  assert.ok(appJs.includes('settings: { ...(state.settings || {}), businessName, businessPhone }'), 'save writes both values into state.settings');
  assert.ok(appJs.includes("toast(t('bizid_saved'))"), 'save toasts the saved message');
});

// ---------------------------------------------------------------- one-page print CSS

test('print CSS: the app leaves the print flow on receipt print; the area is absolute, not fixed', () => {
  const css = read('styles.css');
  assert.ok(
    css.includes('body.printing-receipt > *:not(#receiptPrintArea){display:none!important}'),
    'receipt print hides every direct body child except the print area'
  );
  assert.ok(
    css.includes('body.printing-receipt #receiptPrintArea{display:block!important;position:absolute;top:0;left:0;'),
    'print area is absolute (a fixed area repeats onto every page)'
  );
  assert.ok(
    !css.includes('body.printing-receipt #receiptPrintArea{display:block!important;position:fixed;'),
    'no fixed print area rule remains'
  );
});

test('print CSS: the receipt is tightened for print so the standard receipt fits one A4 page', () => {
  const css = read('styles.css');
  // Spacing only — no font-size or line-height change, so Urdu glyphs
  // never clip and the screen receipt is untouched.
  for (const rule of [
    'body.printing-receipt .receipt-fields{gap:6px 22px;margin:var(--space-4) 0 var(--space-3)}',
    'body.printing-receipt .receipt-field dt{margin-bottom:2px}',
    'body.printing-receipt .receipt-field dd{min-height:20px;padding:1px 0 2px}',
    'body.printing-receipt .receipt-head{padding-bottom:var(--space-3)}',
    'body.printing-receipt .receipt-terms{margin-top:var(--space-2-5);padding-top:var(--space-2)}',
    'body.printing-receipt .receipt-signatures{margin-top:var(--space-2-5);padding-top:var(--space-2)}'
  ]) {
    assert.ok(css.includes(rule), `print compaction rule present: ${rule}`);
  }
});

test('print CSS: .receipt-sheet may break, so an over-long receipt splits cleanly', () => {
  const css = read('styles.css');
  const start = css.indexOf('/* Printable receipt enhancements */');
  const end = css.indexOf('/* Table & Roster Pagination */', start);
  assert.ok(start !== -1 && end !== -1, 'printable receipt enhancements block exists');
  const block = css.slice(start, end);
  assert.ok(!block.includes('.receipt-sheet {'), 'the sheet itself carries no break-inside:avoid rule');
  assert.ok(block.includes('.receipt-head, .receipt-fields, .receipt-reminder, .receipt-terms'), 'inner blocks still refuse to split');
});
