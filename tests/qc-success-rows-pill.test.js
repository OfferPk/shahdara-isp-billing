// QC SUCCESS ROWS — CONTAINER (user, 2026-11-21, as redesigned
// 2026-12-03, Thread Z): on the Quick Collect Cash "Payment Recorded
// Successfully" screen the six detail fields (Customer, Mobile
// Number, Date & Method, Month, Area / Location, Next due date) are
// compact rows in ONE clean card container — the 2026-11-21 pill
// restyle (999px pill rows, 0.875rem values) is superseded by the
// 16:15 spec item 1 (one container, compact flex rows with hairline
// dividers; the hero rows stay 1.75rem). Customer and Mobile Number
// each get their own full-width row (a long name never crowds the
// phone); the Change link sits INLINE next to the phone number inside
// the Mobile Number row; the Area selector stays inline inside the
// Area / Location row.
// Synthetic data only — no real customer names, no realistic phone
// numbers (pattern-fake digits only: 03012345678 family).
// NOT a pinning file: no parity literals in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderQuickCollectReceiptCardHtml } from '../nav-quick-collect.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const stylesSrc = read('styles.css');

const FAKE_PHONE = '03012345678';

function baseReceipt(overrides = {}) {
  return {
    customerName: 'Test Customer',
    customerNumber: 42,
    customerId: 'seed-001',
    phone: FAKE_PHONE,
    amount: 1000,
    month: '2026-11',
    area: 'Charyaa',
    date: '2026-11-21',
    method: 'Cash',
    receiptSequence: 246,
    payableRemaining: 0,
    newTotalDues: 0,
    ...overrides,
  };
}

function cardHtml(receipt = baseReceipt(), opts = {}) {
  return renderQuickCollectReceiptCardHtml(receipt, {
    whatsappPhone: FAKE_PHONE,
    nextDueDateText: '05/12/2026',
    ...opts,
  });
}

/** The enclosing <div> around a label's first occurrence. */
function rowOf(html, label) {
  const at = html.indexOf(label);
  if (at < 0) return '';
  // Anchor on the row div itself: the Customer row nests its two lines
  // in inner divs (3 glitches, 2026-12-05), so the nearest '<div'
  // before the label is Line 1, not the row.
  const start = html.lastIndexOf('<div class="qc-receipt-amount-row', at);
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

function pillCount(html) {
  return (html.match(/qc-amount-pill/g) || []).length;
}

test('C1: Customer renders as a compact container row on its own full-width row', () => {
  const html = cardHtml();
  const row = rowOf(html, '>Customer<');
  assert.ok(row, 'card must carry a Customer row');
  assert.ok(row.includes('Test Customer'), 'row must show the customer name');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Customer row must be a container row');
  assert.ok(!row.includes('qc-amount-pill'), 'Customer row must not be a pill row any more (container row now)');
  assert.ok(!row.includes('qc-receipt-item'), 'Customer row must leave the grid (own full-width row, Req 2)');
  assert.ok(!row.includes('class="qc-receipt-amount"'), 'Customer value must be compact text-sm, not the 1.3rem hero size (Req 1)');
});

test('C2: Mobile Number renders as a compact container row, Change inline next to the number', () => {
  const html = cardHtml();
  const row = rowOf(html, 'Mobile Number');
  assert.ok(row, 'card must carry a Mobile Number row');
  assert.ok(row.includes(FAKE_PHONE), 'row must show the saved number');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Mobile Number row must be a container row');
  assert.ok(!row.includes('qc-amount-pill'), 'Mobile Number row must not be a pill row any more');
  assert.ok(!row.includes('qc-receipt-item'), 'Mobile Number row must leave the grid (own full-width row, Req 2)');
  assert.ok(!row.includes('class="qc-receipt-amount"'), 'phone value must be compact text-sm, not the hero size (Req 1)');
  assert.ok(row.includes('data-qc-edit-phone'), 'Change button must survive the restyle');
  assert.ok(row.includes('qc-phone-saved'), 'saved number must stay green');
  assert.ok(row.includes('qc-change-pill'), 'Change button must carry the Change-pill look');
  // Inline, not on its own line: the Change button lives INSIDE the
  // phone value strong, right after the number.
  assert.ok(row.indexOf(FAKE_PHONE) < row.indexOf('data-qc-edit-phone'), 'Change must come after the number');
  assert.ok(row.indexOf('data-qc-edit-phone') < row.indexOf('</strong>'), 'Change must sit inside the phone value, not on its own line');
});

test('C3: Date & Method renders as a compact container row', () => {
  const html = cardHtml();
  const row = rowOf(html, 'Date &amp; Method');
  assert.ok(row, 'card must carry a Date & Method row');
  assert.ok(row.includes('21/11/2026'), 'row must show the date');
  assert.ok(row.includes('Cash'), 'row must show the method');
  assert.ok(row.includes('qc-method-badge'), 'row must show the method as a colour-coded badge');
  assert.ok(!row.includes(' · '), 'no orphaned dot separator (the method is a badge now, 16:15 item 4)');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Date & Method row must be a container row');
  assert.ok(!row.includes('qc-amount-pill'), 'Date & Method row must not be a pill row any more');
  assert.ok(!row.includes('qc-receipt-item'), 'Date & Method row must leave the grid');
  assert.ok(!row.includes('class="qc-receipt-amount"'), 'value must be compact text-sm, not the hero size (Req 1)');
});

test('C4: Month renders as a compact container row', () => {
  const html = cardHtml();
  const row = rowOf(html, '>Month<');
  assert.ok(row, 'card must carry a Month row');
  assert.ok(row.includes('November'), 'row must show the month name');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Month row must be a container row');
  assert.ok(!row.includes('qc-amount-pill'), 'Month row must not be a pill row any more');
  assert.ok(!row.includes('qc-receipt-item'), 'Month row must leave the grid');
  assert.ok(!row.includes('class="qc-receipt-amount"'), 'value must be compact text-sm, not the hero size (Req 1)');
});

test('C5: Area / Location renders as a compact container row, select kept working', () => {
  const html = cardHtml();
  const row = rowOf(html, 'Area / Location');
  assert.ok(row, 'card must carry an Area / Location row');
  assert.ok(row.includes('quickCollectAreaSelect'), 'row must keep the area select');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Area row must be a container row');
  assert.ok(!row.includes('qc-amount-pill'), 'Area row must not be a pill row any more');
  assert.ok(!row.includes('qc-receipt-item'), 'Area row must leave the grid');
});

test('C6: Next due date renders as a compact container row', () => {
  const html = cardHtml();
  const row = rowOf(html, 'Next due date');
  assert.ok(row, 'card must carry a Next due date row');
  assert.ok(row.includes('05/12/2026'), 'row must show the next due date');
  assert.ok(row.includes('qc-nextdue-pill'), 'next due date must read as the blue date pill (D-26)');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Next due date row must be a container row');
  assert.ok(!row.includes('qc-amount-pill'), 'Next due date row must not be a pill row any more');
  assert.ok(!row.includes('qc-receipt-item'), 'Next due date row must leave the grid');
  assert.ok(!row.includes('class="qc-receipt-amount"'), 'value must be compact text-sm, not the hero size (Req 1)');
});

test('C7: the card carries 0 pill rows — the hero + container rows replace them', () => {
  const html = cardHtml();
  assert.equal(pillCount(html), 0, 'no pill rows on the single card (hero + container rows replace the 8 pills)');
  assert.ok(html.includes('qc-hero'), 'hero replaces the Receipt No. + Amount Collected pill rows');
  assert.ok(html.includes('qc-summary-container'), 'container replaces the six detail pill rows');
});

test('C8 (Req 2): Customer and Mobile Number are on SEPARATE full-width container rows — a long name never crowds the phone', () => {
  const html = cardHtml();
  const customerRow = rowOf(html, '>Customer<');
  const phoneRow = rowOf(html, 'Mobile Number');
  assert.ok(customerRow && phoneRow, 'both rows present');
  assert.ok(customerRow !== phoneRow, 'Customer and Mobile Number must be different rows');
  assert.ok(customerRow.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Customer must be its own container row');
  assert.ok(phoneRow.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Mobile Number must be its own container row');
  assert.ok(!customerRow.includes(FAKE_PHONE), 'Customer row must not contain the phone number');
  assert.ok(!phoneRow.includes('Test Customer'), 'Mobile row must not contain the customer name');
  // Long-name fixture: a very long customer name still renders in
  // its own container row and the phone row stays separate — the row
  // must wrap, not overflow (node has no layout engine, so the wrap
  // guards are pinned in CSS below).
  const longName = 'Test Customer With A Very Long Name That Keeps Going';
  const longHtml = cardHtml(baseReceipt({ customerName: longName }));
  const longCustomerRow = rowOf(longHtml, '>Customer<');
  const longPhoneRow = rowOf(longHtml, 'Mobile Number');
  assert.ok(longCustomerRow.includes(longName), 'long name must render in full in its own container row');
  assert.ok(longCustomerRow.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'long-name Customer row must stay a container row');
  assert.ok(longCustomerRow !== longPhoneRow, 'long name must not crowd the phone row');
  assert.ok(!longPhoneRow.includes(longName), 'phone row must not contain the long name');
  // The wrap guards are pinned in CSS: the label never shrinks
  // (flex-shrink: 0, item 17) and the value reads end-aligned with
  // tabular numerals. The probe measured a 28-char single-token name
  // with no overflow on the governing stylesheet, so no further
  // min-width / overflow-wrap rule is added here.
  const labelRuleAt = stylesSrc.indexOf('#quickCollectModal.qc-success-open .qc-summary-container .qc-receipt-label {');
  assert.ok(labelRuleAt >= 0, 'container label rule must exist');
  const labelRule = stylesSrc.slice(labelRuleAt, stylesSrc.indexOf('}', labelRuleAt));
  assert.ok(labelRule.includes('flex-shrink: 0'), 'label must never shrink (item 17)');
  const valueRuleAt = stylesSrc.indexOf('#quickCollectModal.qc-success-open .qc-summary-container .qc-meta-val {');
  assert.ok(valueRuleAt >= 0, 'container value rule must exist');
  const valueRule = stylesSrc.slice(valueRuleAt, stylesSrc.indexOf('}', valueRuleAt));
  assert.ok(valueRule.includes('text-align: end'), 'value must read end-aligned (logical right)');
  assert.ok(valueRule.includes('font-variant-numeric: tabular-nums'), 'value must use tabular numerals');
});

test('C9 (Req 3): the Area select sits INLINE inside its container row, chevron kept', () => {
  const html = cardHtml();
  const row = rowOf(html, 'Area / Location');
  assert.ok(row, 'card must carry an Area / Location row');
  assert.ok(row.includes('<select id="quickCollectAreaSelect"'), 'select element must be inside the container row');
  assert.ok(row.includes('qc-area-chevron'), 'select chevron must survive');
  assert.ok(row.includes('qc-receipt-amount-row qc-receipt-detail-row'), 'Area row must be a container row');
});

test('S1: the hero replaces the Receipt No. + Amount Collected pill rows', () => {
  // QC success modal redesign (2026-12-03, D-hero (b)): the two pill
  // rows are gone — the hero REPLACES them (no duplication).
  const html = cardHtml();
  assert.ok(!html.includes('qc-receipt-number-row'), 'Receipt No. pill row must be gone (replaced by the hero badge)');
  assert.ok(!html.includes('Amount Collected'), 'Amount Collected pill row must be gone (replaced by the hero amount)');
  assert.ok(html.includes('qc-hero'), 'card must carry the hero');
  assert.ok(html.includes('qc-receipt-badge'), 'hero must carry the receipt badge');
  assert.ok(html.includes('Receipt #0246'), 'badge must show the global sequence');
  assert.ok(html.includes('PKR 1,000'), 'hero must show the amount');
});

test('S2: the phone inline editor still renders input + Save / Cancel', () => {
  const html = cardHtml(baseReceipt(), { editingPhone: true, phoneEditValue: FAKE_PHONE });
  assert.ok(html.includes('data-qc-phone-input'), 'editor input present');
  assert.ok(html.includes('data-qc-phone-save'), 'editor Save present');
  assert.ok(html.includes('data-qc-phone-cancel'), 'editor Cancel present');
});

test('B1: the Area select still offers the mohallas with the current area selected', () => {
  const html = cardHtml();
  assert.ok(html.includes('<select id="quickCollectAreaSelect"'), 'area select present');
  assert.ok(html.includes('value="CHARYAA" selected'), 'current area stays selected (canonical stored form is uppercase)');
  assert.ok(html.includes('Unassigned'), 'Unassigned option still offered');
});

test('B2: a partial receipt still shows the Still-owed row', () => {
  const html = cardHtml(baseReceipt({ payableRemaining: 500, newTotalDues: 500 }));
  assert.ok(html.includes('PKR 500'), 'Still-owed figure shown');
});
