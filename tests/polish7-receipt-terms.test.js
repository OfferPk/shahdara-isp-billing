import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  RECEIPT_TERMS_PHRASE,
  RECEIPT_SUPPORT_LINE,
  receiptTermsNoteText,
  receiptTermsNoteHtml,
  receiptSupportNumberSpaced
} from '../receipt-terms.js';
import { renderQuickCollectReceiptCardHtml, formatQuickCollectWhatsAppReceipt } from '../nav-quick-collect.js';
import {
  formatSplitTenderWhatsAppText,
  renderSplitReceiptCardHtml,
  generateSplitTenderReceiptHtml
} from '../split-tender-collect.js';
import { createReceiptWhatsAppDraft } from '../profile-ui.js';
import { buildPaymentReceipt, generatePaymentReceiptHtml, RECEIPT_URDU_NOTE } from '../receipt.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

// The exact terms phrase, pinned word for word (user's wording,
// 2026-11-06). It carries no digits, so it is safe to pin in full.
const TERMS_PHRASE =
  'شرائط و ضوابط کے تحت پانچ تاریخ تک اگر انٹرنیٹ کی فیس ادا نہ ہو تو عارضی نیٹ بند ہو گا، فیس ادا کرنے پہ نیٹ دوبارہ بحال ہو گا';
// The support line is pinned by its label + a phone-number PATTERN
// only: the real support number lives solely in receipt-terms.js
// (a disclosed exemption in the privacy ratchet) and must never be
// re-typed in a test file. Label reworded 2026-12-06 at the user's
// dictation ('انٹرنیٹ خراب ہونے کی صورت میں...' replaces 'ٹیکنیکل
// سپورٹ کے لیے...'); the number is unchanged.
const SUPPORT_LABEL = 'انٹرنیٹ خراب ہونے کی صورت میں سعد سے رابطہ کریں:';
const PHONE_PATTERN = /\+92 3\d{2} \d{7}/;

test('the terms phrase is pinned exactly as the user wrote it', () => {
  assert.equal(RECEIPT_TERMS_PHRASE, TERMS_PHRASE);
  assert.equal(receiptTermsNoteText().startsWith(TERMS_PHRASE), true);
});

test('the support line carries the support label and a Pakistani mobile number', () => {
  assert.equal(RECEIPT_SUPPORT_LINE.startsWith(SUPPORT_LABEL), true);
  assert.match(RECEIPT_SUPPORT_LINE, PHONE_PATTERN);
  assert.match(RECEIPT_SUPPORT_LINE, /\+92 3\d{2} \d{7}$/);
});

test('receiptSupportNumberSpaced derives the spaced local form from the support line, never re-typed (QC image receipt helpline, user decision 2026-12-02)', () => {
  // Expected value derived from the single source, the same way the
  // success screen derives its local form below — the digits are
  // never re-typed here (the privacy ratchet's rule for this number).
  // Chief 2027-01-02: pehla number wahi purana, doosra alag satar.
  const firstNumber = RECEIPT_SUPPORT_LINE.split('\n')[0];
  const local = `0${firstNumber.replace(/\D/g, '').slice(2)}`;
  const expected = `${local.slice(0, 4)} ${local.slice(4)}`;
  assert.equal(receiptSupportNumberSpaced(), expected);
  assert.match(receiptSupportNumberSpaced(), /^0\d{3} \d{7}$/);
});

test('the plain-text block is the phrase, then the support line, in that order', () => {
  const text = receiptTermsNoteText();
  assert.equal(text, `${TERMS_PHRASE}\n${RECEIPT_SUPPORT_LINE}`);
  assert.ok(text.indexOf(TERMS_PHRASE) < text.indexOf(SUPPORT_LABEL));
  assert.equal(text.split('\n').length, 3); // terms + Saad dono number alag satar
});

test('the HTML block is an escaped RTL Urdu note in the existing receipt-note styling', () => {
  const html = receiptTermsNoteHtml();
  assert.ok(html.startsWith('<div class="receipt-urdu-notice" dir="rtl" lang="ur">'));
  assert.ok(html.includes(TERMS_PHRASE));
  assert.ok(html.includes(SUPPORT_LABEL));
  assert.match(html, PHONE_PATTERN);
  assert.equal(html.includes('<script'), false);
});

test('purity fence: the terms module imports nothing and reads no storage, clock or network', () => {
  const source = read('receipt-terms.js');
  assert.equal(/^\s*import\s/m.test(source), false);
  assert.equal(source.includes('localStorage'), false);
  assert.equal(source.includes('sessionStorage'), false);
  assert.equal(source.includes('fetch('), false);
  assert.equal(source.includes('new Date('), false);
  assert.equal(source.includes('Date.now('), false);
  assert.equal(source.includes('document.'), false);
  assert.equal(source.includes('window.'), false);
  assert.equal(source.includes('OLT'), false);
});

test('neighbour fence: the terms module never names a caller module', () => {
  const source = read('receipt-terms.js');
  for (const name of ['nav-quick-collect', 'profile-ui', 'split-tender', 'pending-receipt', 'nav-quick-profile']) {
    assert.equal(source.includes(name), false, `module must not reference ${name}`);
  }
});

test('wiring: every receipt renderer imports the terms module and calls its helper', () => {
  const receiptJs = read('receipt.js');
  assert.ok(receiptJs.includes("from './receipt-terms.js'"));
  // Plan 577: re-pinned 3 → 6 — 3 main layouts (thermal-58, thermal-80,
  // A4) + 3 secondary sheets (kist, settlement, offset). The pin's
  // intent is one call per printable receipt sheet; only the sheet
  // count grows.
  assert.equal((receiptJs.match(/receiptTermsNoteHtml\(\)/g) || []).length, 6, 'one call per printable receipt sheet (3 main layouts + 3 secondary sheets — Plan 577)');

  const split = read('split-tender-collect.js');
  assert.ok(split.includes("from './receipt-terms.js'"));
  // Polish 21: the split QC card site passes { contactActions: true },
  // so the bare-call form no longer appears there — the wiring intent
  // (every renderer calls the helper) is what this pins.
  assert.ok(split.includes('receiptTermsNoteHtml('));
  assert.ok(split.includes('receiptTermsNoteText()'));

  const qc = read('nav-quick-collect.js');
  assert.ok(qc.includes("from './receipt-terms.js'"));
  // Receipt-instructions move (2026-12-05): the ordinary QC card no
  // longer renders the terms block at all, so its receiptTermsNoteHtml
  // call site is gone by design — the modal card carries no Urdu
  // blocks any more. The wiring intent for this module is now the
  // TEXT helper: the canvas image (generateReceiptImageBlob, terms
  // box) + the WhatsApp draft both call receiptTermsNoteText().
  assert.ok(!qc.includes('receiptTermsNoteHtml('), 'the QC card terms HTML call site must be gone (modal carries no terms block any more)');
  assert.ok(qc.includes('receiptTermsNoteText()'));

  const profileUi = read('profile-ui.js');
  assert.ok(profileUi.includes("from './receipt-terms.js'"));
  assert.ok(profileUi.includes('receiptTermsNoteText()'));

  const quickProfile = read('nav-quick-profile.js');
  assert.ok(quickProfile.includes("from './receipt-terms.js'"));
  assert.ok(quickProfile.includes('receiptTermsNoteText()'));
});

// --- shared fixtures (generic names only, no real customers) --------------

const QC_RECEIPT = {
  receiptNumber: 'RCPT-99-202611-01',
  customerName: 'Test Customer',
  customerNumber: 99,
  amount: 2000,
  date: '2026-11-05',
  method: 'Easypaisa',
  month: '2026-11',
  area: 'Unassigned',
  // Hide-zero-remaining: the fixture is a PARTIAL receipt (PKR 1,000
  // still owed) so the Remaining Balance row renders — a fully-paid
  // card hides the row, and the ordering assertion below ("the terms
  // sit at the foot of the card", after the row) would pass vacuously
  // against a -1 index. The draft test below reads the same fixture
  // and does not depend on the balance.
  newTotalDues: 1000,
  paidBy: 'Self'
};

const SPLIT_COMBINED = {
  splitGroupId: 'grp-test-1',
  customerId: '99',
  customerNumber: 99,
  customerName: 'Test Customer',
  customerNameUrdu: '',
  phone: '03001234567',
  area: 'Unassigned',
  month: '2026-11',
  date: '2026-11-05',
  package: '5 Mbps',
  legs: [
    { leg: 1, paymentId: 'pay-a', receiptNumber: 'RCPT-1', method: 'Cash', amount: 1000, transactionId: '', date: '2026-11-05', voided: false },
    { leg: 2, paymentId: 'pay-b', receiptNumber: 'RCPT-2', method: 'Easypaisa', amount: 1000, transactionId: '58247157439', date: '2026-11-05', voided: false }
  ],
  totalReceivedCents: 200000,
  totalReceived: 2000,
  balanceDueCents: 100000,
  status: 'PARTIAL'
};

test('Quick Collect success card shows NEITHER the terms phrase nor the support line any more (they moved to the image)', () => {
  // Receipt-instructions move (2026-12-05): the terms block left the
  // modal entirely — the card carries no terms phrase, no support
  // line, no local form and no contact links any more. The text
  // renders on the canvas receipt image instead (plan576 G10 pins it
  // there); the WhatsApp draft + printed receipt keep it (pinned
  // below in this file).
  const html = renderQuickCollectReceiptCardHtml({ ...QC_RECEIPT });
  assert.ok(!html.includes(TERMS_PHRASE), 'card must not carry the terms phrase any more');
  assert.ok(!html.includes(SUPPORT_LABEL), 'card must not carry the support line any more');
  // Chief 2027-01-02: pehla number wahi purana, doosra alag satar.
  const firstNumber = RECEIPT_SUPPORT_LINE.split('\n')[0];
  const local = `0${firstNumber.replace(/\D/g, '').slice(2)}`;
  assert.ok(!html.includes(local), 'card must not show the local form any more');
  assert.ok(!html.includes(RECEIPT_SUPPORT_LINE.match(/[+\d][\d ]*$/)[0]), 'card must not show the spaced international form');
  assert.ok(!html.includes('wa.me/') && !html.includes('tel:+'), 'card must not carry the contact links any more');
  assert.ok(html.includes('qc-receipt-card'));
});

test('Quick Collect WhatsApp draft carries the terms phrase and the support line before the closing divider', () => {
  const { text } = formatQuickCollectWhatsAppReceipt({ ...QC_RECEIPT });
  assert.ok(text.includes(TERMS_PHRASE));
  assert.ok(text.includes(SUPPORT_LABEL));
  assert.match(text, PHONE_PATTERN);
  assert.ok(text.indexOf(TERMS_PHRASE) > text.indexOf('Shukriya! ❤ Thank you for your prompt payment.'));
  assert.ok(text.indexOf(TERMS_PHRASE) < text.lastIndexOf('━━━━━━━━━━━━━━━━━━━━━━━━'));
});

test('split-tender WhatsApp text carries the terms phrase and the support line', () => {
  const text = formatSplitTenderWhatsAppText(SPLIT_COMBINED);
  assert.ok(text.includes(TERMS_PHRASE));
  assert.ok(text.includes(SUPPORT_LABEL));
  assert.match(text, PHONE_PATTERN);
  assert.ok(text.indexOf(TERMS_PHRASE) > text.indexOf('Shukriya! ❤ Thank you for your prompt payment.'));
  assert.ok(text.indexOf(TERMS_PHRASE) < text.lastIndexOf('━━━━━━━━━━━━━━━━━━━━━━━━'));
});

test('split-tender card shows NEITHER terms line any more; the printable sheet still shows both', () => {
  // Receipt-instructions move (2026-12-05): the split QC card lost
  // its terms block too — no phrase, no support line, no local form,
  // no contact links. The printable sheet keeps both lines (the move
  // is modal → canvas image only; printed receipt + draft keep the
  // text).
  const card = renderSplitReceiptCardHtml(SPLIT_COMBINED);
  assert.ok(!card.includes(TERMS_PHRASE), 'split card must not carry the terms phrase any more');
  assert.ok(!card.includes(SUPPORT_LABEL), 'split card must not carry the support line any more');
  // Chief 2027-01-02: pehla number wahi purana, doosra alag satar.
  const firstNumber = RECEIPT_SUPPORT_LINE.split('\n')[0];
  const local = `0${firstNumber.replace(/\D/g, '').slice(2)}`;
  assert.ok(!card.includes(local), 'split QC card must not show the local form any more');
  assert.ok(!card.includes('wa.me/') && !card.includes('tel:+'), 'split QC card must not carry the contact links any more');

  const sheet = generateSplitTenderReceiptHtml(SPLIT_COMBINED);
  assert.ok(sheet.includes(TERMS_PHRASE));
  assert.ok(sheet.includes(SUPPORT_LABEL));
  assert.match(sheet, PHONE_PATTERN);
});

test('profile WhatsApp draft carries the terms phrase and the support line after the 5th-date reminder', () => {
  const draft = createReceiptWhatsAppDraft('+92 300 123 4567', {
    customerName: 'Test Customer', customerNumber: 3, amount: 2000, date: '2026-10-05', method: 'Cash', month: '2026-10',
    billStatus: 'paid', billAmount: 2000, balanceDueCents: 0, billDueDate: '2026-10-05'
  });
  assert.ok(draft);
  assert.ok(draft.message.includes(TERMS_PHRASE));
  assert.ok(draft.message.includes(SUPPORT_LABEL));
  assert.match(draft.message, PHONE_PATTERN);
  assert.ok(draft.message.indexOf(TERMS_PHRASE) > draft.message.indexOf('Please pay by the 5th'));
});

test('clipboard fallback (no phone saved) carries the terms phrase and the support line', async () => {
  const { executeReceiptWhatsAppShare } = await import('../nav-quick-profile.js');
  const mockStorage = {
    store: {},
    getItem(k) { return this.store[k] ?? null; },
    setItem(k, v) { this.store[k] = String(v); },
    removeItem(k) { delete this.store[k]; }
  };
  let copied = '';
  const mockClipboard = { async writeText(text) { copied = text; } };
  const result = await executeReceiptWhatsAppShare(
    { id: 'synthetic-customer-1', name: 'Test Customer', customerNumber: 99, phone: '' },
    { id: 'pay-fallback-1', customerId: 'synthetic-customer-1', amount: 2000, date: '2026-11-05', method: 'Cash', month: '2026-11' },
    { storage: mockStorage, windowObj: {}, clipboardObj: mockClipboard }
  );
  assert.equal(result.method, 'clipboard');
  assert.ok(result.message.includes(TERMS_PHRASE));
  assert.ok(result.message.includes(SUPPORT_LABEL));
  assert.match(result.message, PHONE_PATTERN);
  assert.equal(copied, result.message, 'the same text reaches the clipboard');
});

test('printed receipt (A4, thermal-80, thermal-58) shows the terms phrase and the support line', () => {
  const bill = { id: 'bill-2026-08', month: '2026-08', dueAmount: 2000, status: 'pending', payments: [] };
  const payment = { id: 'pay-print-1', amount: 2000, date: '2026-08-07', method: 'Cash' };
  bill.payments = [payment];
  const customer = { id: 'synthetic-customer', customerNumber: 42, name: 'Synthetic Customer', packageSpeed: '5 Mbps', packageHistory: [], bills: [bill] };
  const receipt = buildPaymentReceipt(customer, bill, payment);
  assert.equal(receipt.urduNote, RECEIPT_URDU_NOTE, 'the stored note is untouched — the terms render beside it');

  for (const format of ['a4', 'thermal-80', 'thermal-58']) {
    const html = generatePaymentReceiptHtml(receipt, { format, businessName: 'Shahdara Fiber Net' });
    assert.ok(html.includes(TERMS_PHRASE), `${format} carries the terms phrase`);
    assert.ok(html.includes(SUPPORT_LABEL), `${format} carries the support line`);
    assert.match(html, PHONE_PATTERN, `${format} carries the support number`);
    assert.ok(html.indexOf(TERMS_PHRASE) > html.indexOf(RECEIPT_URDU_NOTE), `${format} shows the terms after the existing note`);
  }
});

test('building a draft never changes any bill, payment, or customer record', () => {
  const receipt = {
    customerName: 'Test Customer', customerNumber: 3, amount: 2000, date: '2026-10-05', method: 'Cash', month: '2026-10',
    billStatus: 'paid', billAmount: 2000, balanceDueCents: 0, billDueDate: '2026-10-05'
  };
  const before = JSON.stringify(receipt);
  const draft = createReceiptWhatsAppDraft('+92 300 123 4567', receipt);
  assert.ok(draft);
  assert.equal(JSON.stringify(receipt), before, 'the draft is display text only');
  const qcBefore = JSON.stringify(QC_RECEIPT);
  formatQuickCollectWhatsAppReceipt({ ...QC_RECEIPT });
  assert.equal(JSON.stringify(QC_RECEIPT), qcBefore);
});
