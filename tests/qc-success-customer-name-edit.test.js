// QC SUCCESS MODAL 6 FIXES (user, 2026-12-05 — 5 visual bugs + the
// customer-name edit): item 6 — a pencil (✎) beside the customer name
// on the success card, so a name can be corrected right there, exactly
// like the phone / date / next-due Change controls. The edit updates
// the CUSTOMER RECORD via updateCustomerProfile (the phone edit's
// canonical path), so the corrected name sticks everywhere — directory,
// future receipts, profile — never a receipt-only display override.
// The WhatsApp draft is rebuilt on every card re-render and the
// receipt image is generated fresh per click, so both pick the new
// name up automatically. The pencil's aria-label reuses the existing
// prof_edit_name_title key — no new i18n key, parity unchanged.
// Pattern-fake data only: Test Customer, 03012345678 family.
// NOT a pinning file: no parity literals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';
import { renderSplitReceiptCardHtml } from '../split-tender-collect.js';
import { TRANSLATIONS } from '../nav-language.js';
import { receiptShareDraftFor, receiptShareDraftMatchesReceipt, receiptShareDraftText } from '../receipt-share-draft.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');
const quickCollectSrc = read('nav-quick-collect.js');
const splitSrc = read('split-tender-collect.js');
const { en } = TRANSLATIONS;

function ruleBlock(src, selector) {
  const at = src.indexOf(selector);
  if (at < 0) return '';
  const open = src.indexOf('{', at);
  const close = src.indexOf('}', open);
  return src.slice(open + 1, close);
}

function baseReceipt(overrides = {}) {
  return {
    id: 'receipt-12',
    receiptNumber: 'RCPT-12-202611-01',
    receiptSequence: 42,
    amount: 1195,
    customerId: 'cust-37',
    customerName: 'Test Customer',
    customerNumber: 42,
    date: '2026-11-08',
    month: '2026-11',
    method: 'Easypaisa',
    area: 'Sodaa',
    payableRemaining: 0,
    newTotalDues: 0,
    phone: '03012345678',
    transactionId: 'TXN123456',
    salesTaxCents: 19500,
    ...overrides,
  };
}

function baseSplit(overrides = {}) {
  return {
    customerName: 'Test Customer',
    customerNumber: 37,
    area: 'Sodaa',
    totalReceived: 3000,
    balanceDueCents: 0,
    payableRemainingCents: 0,
    legs: [
      { leg: 1, method: 'Cash', amount: 2000, receiptNumber: 'RCPT-12-202611-01' },
      { leg: 2, method: 'Easypaisa', amount: 1000, receiptNumber: 'RCPT-12-202611-02' },
    ],
    ...overrides,
  };
}

/** The Customer row (single card) or the Customer item (split card). */
function customerRowOf(html) {
  const at = html.indexOf('>Customer<');
  if (at < 0) return '';
  // Anchor on the row/item div itself: the single-card Customer row
  // nests its two lines in inner divs (3 glitches, 2026-12-05), so
  // the nearest '<div' before the label is Line 1, not the row. The
  // anchor covers the single row (qc-receipt-amount-row) and the
  // split item (qc-receipt-item).
  const start = html.lastIndexOf('<div class="qc-receipt-', at);
  if (start < 0) return '';
  // Match the closing </div> by depth (the inner line divs nest).
  // Rows without nested divs return the same slice as before.
  let depth = 0;
  let i = start;
  while (i < html.length) {
    const open = html.indexOf('<div', i);
    const close = html.indexOf('</div>', i);
    if (close < 0) return '';
    if (open >= 0 && open < close) { depth++; i = open + 4; }
    else { depth--; if (depth === 0) return html.slice(start, close); i = close + 6; }
  }
  return '';
}

test('name edit: pencil on the single card — before the crown, Change-pill treatment, Pencil icon', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt());
  const row = customerRowOf(html);
  assert.ok(row, 'card must carry a Customer row');
  assert.ok(row.includes('data-qc-edit-customer-name'), 'Customer row must carry the name pencil');
  assert.ok(row.includes('class="qc-change-pill change-btn qc-name-edit-btn"'), 'pencil must use the Change-pill treatment');
  assert.ok(row.includes('aria-label="Edit customer name"'), 'pencil must be labelled Edit customer name');
  assert.ok(row.includes('<svg'), 'pencil must render the Pencil SVG (not a text glyph)');
  assert.ok(row.indexOf('data-qc-edit-customer-name') < row.indexOf('qc-vip-badge'), 'pencil must sit before the crown badge');
  assert.ok(quickCollectSrc.includes("dsIcon('Pencil', 12)"), 'pencil must be the dsIcon Pencil at 12px');
  // The icon-only pill centres its SVG (a bare inline SVG would sit
  // on the text baseline); the pill treatment already carries
  // flex-shrink: 0, so the pencil never wraps alone under the name.
  const btn = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill.qc-name-edit-btn {');
  assert.ok(btn.includes('display: inline-flex'), 'pencil pill must be inline-flex');
  assert.ok(btn.includes('align-items: center'), 'pencil pill must centre the icon vertically');
  const svg = ruleBlock(stylesSrc, '#quickCollectModal.qc-success-open .qc-change-pill.qc-name-edit-btn svg {');
  assert.ok(svg.includes('display: block'), 'pencil SVG must be block (no baseline gap)');
});

test('name edit: no pencil without a customerId — there is nobody to edit', () => {
  const receipt = baseReceipt();
  delete receipt.customerId;
  const html = renderQuickCollectReceiptCardHtml(receipt);
  assert.ok(!html.includes('data-qc-edit-customer-name'), 'a receipt with no customer must carry no name pencil');
  assert.ok(html.includes('Test Customer'), 'the name must still show');
});

test('name edit: pencil on the split card when editable, none when not', () => {
  const editable = renderSplitReceiptCardHtml(baseSplit(), '', { canEdit: true });
  const row = customerRowOf(editable);
  assert.ok(row, 'split card must carry a Customer item');
  assert.ok(row.includes('data-qc-edit-customer-name'), 'split card must carry the name pencil when editable');
  assert.ok(row.includes('class="qc-change-pill change-btn qc-name-edit-btn"'), 'split pencil must use the same Change-pill treatment');
  assert.ok(row.indexOf('data-qc-edit-customer-name') < row.indexOf('qc-vip-badge'), 'split pencil must sit before the crown badge');
  assert.ok(splitSrc.includes("dsIcon('Pencil', 12)"), 'split pencil must be the dsIcon Pencil at 12px');
  const locked = renderSplitReceiptCardHtml(baseSplit());
  assert.ok(!locked.includes('data-qc-edit-customer-name'), 'split card must carry no pencil when not editable');
});

test('name edit: editor replaces the value — input prefilled, 100-char cap, Save/Cancel, error slot', () => {
  const html = renderQuickCollectReceiptCardHtml(baseReceipt(), {
    editingCustomerName: true,
    customerNameEditValue: 'Test Customer',
  });
  const row = customerRowOf(html);
  assert.ok(row, 'card must carry a Customer row in edit mode');
  assert.ok(row.includes('data-qc-customer-name-input'), 'edit mode must show the name input');
  assert.ok(row.includes('value="Test Customer"'), 'input must be prefilled with the current name');
  assert.ok(row.includes('maxlength="100"'), 'input must cap at the 100-char profile cap');
  assert.ok(row.includes('aria-label="Customer name"'), 'input must be labelled Customer name');
  assert.ok(row.includes('data-qc-customer-name-save'), 'edit mode must offer Save');
  assert.ok(row.includes('data-qc-customer-name-cancel'), 'edit mode must offer Cancel');
  assert.ok(!row.includes('data-qc-edit-customer-name'), 'edit mode must hide the pencil (no pencil-while-editing)');
  const withError = renderQuickCollectReceiptCardHtml(baseReceipt(), {
    editingCustomerName: true,
    customerNameEditValue: '',
    customerNameEditError: 'Enter a customer name to save.',
  });
  const errorRow = customerRowOf(withError);
  assert.ok(errorRow.includes('data-qc-customer-name-error'), 'an empty save must show the inline error');
  assert.ok(errorRow.includes('Enter a customer name to save.'), 'the error must name the missing name');
  // The split card's editor is the same shape (input + Save/Cancel
  // inside the value, mirroring the split date editor).
  const split = renderSplitReceiptCardHtml(baseSplit(), '', {
    canEdit: true,
    editingCustomerName: true,
    customerNameEditValue: 'Test Customer',
  });
  const splitRow = customerRowOf(split);
  assert.ok(splitRow.includes('data-qc-customer-name-input'), 'split edit mode must show the name input');
  assert.ok(splitRow.includes('data-qc-customer-name-save'), 'split edit mode must offer Save');
  assert.ok(splitRow.includes('data-qc-customer-name-cancel'), 'split edit mode must offer Cancel');
});

test('name edit: save writes the customer record + spreads the new name onto the receipt (never display-only)', () => {
  // The delegated save branch: record first, then the snapshot, then
  // the re-render + toast — the phone edit's exact shape.
  assert.ok(quickCollectSrc.includes("updateCustomerProfile(getState(), activeReceipt.customerId, { name: value })"), 'save must write the customer record via updateCustomerProfile');
  assert.ok(quickCollectSrc.includes('activeReceipt = { ...activeReceipt, customerName: value }'), 'save must spread the new name onto the receipt snapshot');
  assert.ok(quickCollectSrc.includes('splitTender: { ...activeReceipt.splitTender, customerName: value }'), 'save must spread the new name onto the split combined object too');
  assert.ok(quickCollectSrc.includes("onToast(qcText('qc_receipt_name_updated', 'Customer name updated.')"), 'save must toast Customer name updated.');
  assert.ok(quickCollectSrc.includes("customerNameEditError = qcText('qc_receipt_name_enter', 'Enter a customer name to save.')"), 'an empty name must be refused inline');
  assert.ok(quickCollectSrc.includes("focusEditorInput('[data-qc-customer-name-input]')"), 'the editor must focus its input on open and on error');
  // The open branch pre-fills from the receipt and drops the other
  // editors (one editor at a time, like the phone/date/next-due set).
  assert.ok(quickCollectSrc.includes("customerNameEditValue = String(activeReceipt.customerName ?? '')"), 'open must pre-fill from the receipt name');
  assert.ok(quickCollectSrc.includes("editingCustomerName = true"), 'open must set the editing flag');
  // The name is the one field that may never be blanked — the profile
  // writer throws on an empty name (core.js), so a blank save can
  // never wipe it even if the inline guard is bypassed.
  const coreSrc = read('core.js');
  assert.ok(coreSrc.includes("if (!name) throw new Error('Customer name cannot be empty.')"), 'profile writer must refuse an empty name');
});

test('name edit: the rebuilt draft carries the new name (never a stale draft)', () => {
  // The draft is rebuilt from the receipt on every card re-render, so
  // a rename flows into the WhatsApp text with no extra work — and
  // the match check proves a stale draft can never pass as current.
  // (The share text is the dispatch's own build from the receipt, so
  // the renamed text carries the new name too.)
  const renamed = baseReceipt({ customerName: 'Customer Two' });
  const renamedText = [
    'PAYMENT RECEIPT',
    'Receipt No: RCPT-12-202611-01',
    'Customer: Customer Two (#42)',
    'Amount Received: PKR 1,195',
    'Payment Method: Easypaisa',
    'Date: 2026-11-08',
  ].join('\n');
  const draft = receiptShareDraftFor(renamed, renamedText);
  assert.ok(draft, 'a renamed receipt must still build a draft');
  assert.ok(receiptShareDraftText(draft).includes('Customer: Customer Two (#42)'), 'the rebuilt draft must carry the new name');
  assert.equal(receiptShareDraftMatchesReceipt(draft, renamed), true, 'the rebuilt draft must match the renamed receipt');
  assert.equal(receiptShareDraftMatchesReceipt(draft, baseReceipt()), false, 'the rebuilt draft must not match the old-name receipt');
});

test('name edit: aria-label reuses the existing Edit key — no new i18n key', () => {
  assert.equal(en.prof_edit_name_title, 'Edit customer name', 'the existing key must read Edit customer name');
  assert.ok(quickCollectSrc.includes("t('prof_edit_name_title')"), 'single card must label the pencil from the existing key');
  assert.ok(splitSrc.includes("t('prof_edit_name_title')"), 'split card must label the pencil from the existing key');
});
